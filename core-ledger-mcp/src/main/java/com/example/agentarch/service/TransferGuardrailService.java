package com.example.agentarch.service;

import com.example.agentarch.dto.TransferRequest;
import com.example.agentarch.dto.TransferResponse;
import com.example.agentarch.entity.Account;
import com.example.agentarch.entity.BankingTransaction;
import com.example.agentarch.repository.AccountRepository;
import com.example.agentarch.repository.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class TransferGuardrailService {

    private static final BigDecimal HITL_APPROVAL_THRESHOLD = new BigDecimal("25000.00");

    private final TransferService transferService;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    @Transactional
    public TransferResponse initiateTransfer(TransferRequest request,String idempotencyKey) {

        String fromAcc = request.fromAccountNumber();
        String toAcc = request.toAccountNumber();
        String firstLock = fromAcc.compareTo(toAcc) < 0 ? fromAcc : toAcc;
        String secondLock = fromAcc.compareTo(toAcc) < 0 ? toAcc : fromAcc;

        Account lockedFirst = accountRepository.findByAccountNumberForUpdate(firstLock)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + firstLock));
        Account lockedSecond = accountRepository.findByAccountNumberForUpdate(secondLock)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + secondLock));

        // 2. Check idempotency AFTER acquiring the lock (prevents simultaneous duplicate debits)
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            var existing = transactionRepository.findByIdempotencyKey(idempotencyKey);
            if (existing.isPresent()) {
                BankingTransaction tx = existing.get();
                return new TransferResponse(
                        tx.getId(),
                        tx.getFromAccount().getAccountNumber(),
                        tx.getToAccount().getAccountNumber(),
                        tx.getAmount(),
                        tx.getStatus(),
                        "Idempotent replay: returning existing transaction.",
                        tx.getCreatedAt()
                );
            }
        }

        if (request.amount().compareTo(HITL_APPROVAL_THRESHOLD) > 0) {
            Account source = accountRepository.findByAccountNumber(request.fromAccountNumber())
                    .orElseThrow(() -> new IllegalArgumentException("Source account not found"));
            Account destination = accountRepository.findByAccountNumber(request.toAccountNumber())
                    .orElseThrow(() -> new IllegalArgumentException("Destination account not found"));

            BankingTransaction pendingTx = new BankingTransaction();
            pendingTx.setId(UUID.randomUUID());
            pendingTx.setFromAccount(source);
            pendingTx.setToAccount(destination);
            pendingTx.setAmount(request.amount());
            pendingTx.setTransactionType("TRANSFER");
            pendingTx.setStatus("PENDING_APPROVAL");
            pendingTx.setIdempotencyKey(idempotencyKey);
            pendingTx.setDescription(request.description());
            pendingTx.setCreatedAt(LocalDateTime.now());

            BankingTransaction saved = transactionRepository.save(pendingTx);

            return new TransferResponse(
                    saved.getId(),
                    source.getAccountNumber(),
                    destination.getAccountNumber(),
                    saved.getAmount(),
                    "PENDING_APPROVAL",
                    "Transfer exceeds ₹25,000 limit; awaiting human-in-the-loop approval.",
                    saved.getCreatedAt()
            );
        }

        BankingTransaction completed = transferService.executeTransfer(
                request.fromAccountNumber(),
                request.toAccountNumber(),
                request.amount(),
                request.description()
        );
        completed.setIdempotencyKey(idempotencyKey);
        transactionRepository.save(completed);

        return new TransferResponse(
                completed.getId(),
                completed.getFromAccount().getAccountNumber(),
                completed.getToAccount().getAccountNumber(),
                completed.getAmount(),
                completed.getStatus(),
                "Transfer completed immediately.",
                completed.getCreatedAt()
        );
    }

    @Transactional
    public TransferResponse approvePendingTransfer(UUID transactionId) {
        BankingTransaction pendingTx = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found: " + transactionId));

        if (!"PENDING_APPROVAL".equals(pendingTx.getStatus())) {
            throw new IllegalStateException("Transaction is not awaiting approval (current status: " + pendingTx.getStatus() + ")");
        }

        // Execute the actual locked debit/credit now that human approval is granted
        BankingTransaction executed = transferService.executeTransfer(
                pendingTx.getFromAccount().getAccountNumber(),
                pendingTx.getToAccount().getAccountNumber(),
                pendingTx.getAmount(),
                pendingTx.getDescription()
        );

        String approverUsername = SecurityContextHolder.getContext().getAuthentication().getName();
        pendingTx.setStatus("APPROVED");
        pendingTx.setApprovedBy(approverUsername);
        transactionRepository.save(pendingTx);

        return new TransferResponse(
                executed.getId(),
                executed.getFromAccount().getAccountNumber(),
                executed.getToAccount().getAccountNumber(),
                executed.getAmount(),
                executed.getStatus(),
                "Approved transfer executed successfully.",
                executed.getCreatedAt()
        );
    }
}