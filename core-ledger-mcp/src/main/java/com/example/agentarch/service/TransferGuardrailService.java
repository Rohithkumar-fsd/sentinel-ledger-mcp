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
    private final OutboxRecorderService outboxRecorderService;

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
            outboxRecorderService.recordTransferEvent("TransferPendingApproval",saved);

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
        outboxRecorderService.recordTransferEvent("TransferCompleted", completed);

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
        // 1. Lock the pending transaction row first so two approvals cannot race
        BankingTransaction pendingTx = transactionRepository.findByIdForUpdate(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found: " + transactionId));

        if (!"PENDING_APPROVAL".equals(pendingTx.getStatus())) {
            throw new IllegalStateException("Transaction is not awaiting approval (current status: " + pendingTx.getStatus() + ")");
        }

        // 2. Acquire canonical account locks before moving funds
        String fromAcc = pendingTx.getFromAccount().getAccountNumber();
        String toAcc = pendingTx.getToAccount().getAccountNumber();
        String firstLock = fromAcc.compareTo(toAcc) < 0 ? fromAcc : toAcc;
        String secondLock = fromAcc.compareTo(toAcc) < 0 ? toAcc : fromAcc;

        accountRepository.findByAccountNumberForUpdate(firstLock)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + firstLock));
        accountRepository.findByAccountNumberForUpdate(secondLock)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + secondLock));

        Account source = accountRepository.findByAccountNumber(fromAcc)
                .orElseThrow(() -> new IllegalArgumentException("Source account not found"));
        Account destination = accountRepository.findByAccountNumber(toAcc)
                .orElseThrow(() -> new IllegalArgumentException("Destination account not found"));

        if (source.getBalance().compareTo(pendingTx.getAmount()) < 0) {
            throw new IllegalStateException("Insufficient funds to settle approved transfer.");
        }

        // 3. Settle balances and update the SAME pendingTx row (avoids duplicate ledger entries)
        source.setBalance(source.getBalance().subtract(pendingTx.getAmount()));
        destination.setBalance(destination.getBalance().add(pendingTx.getAmount()));
        accountRepository.save(source);
        accountRepository.save(destination);

        var auth = SecurityContextHolder.getContext().getAuthentication();
        String approverUsername = (auth != null && auth.isAuthenticated()) ? auth.getName() : "HITL_USER";

        pendingTx.setStatus("COMPLETED");
        pendingTx.setApprovedBy(approverUsername);
        BankingTransaction settled = transactionRepository.save(pendingTx);
        outboxRecorderService.recordTransferEvent("TransferCompleted", settled);

        return new TransferResponse(
                settled.getId(),
                fromAcc,
                toAcc,
                settled.getAmount(),
                settled.getStatus(),
                "Approved transfer executed successfully.",
                settled.getCreatedAt()
        );
    }

    @Transactional
    public TransferResponse rejectPendingTransfer(UUID transactionId, String reason) {
        BankingTransaction pendingTx = transactionRepository.findByIdForUpdate(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found: " + transactionId));

        if (!"PENDING_APPROVAL".equals(pendingTx.getStatus())) {
            throw new IllegalStateException("Transaction is not awaiting approval (current status: " + pendingTx.getStatus() + ")");
        }

        var auth = SecurityContextHolder.getContext().getAuthentication();
        String approverUsername = (auth != null && auth.isAuthenticated()) ? auth.getName() : "HITL_USER";

        pendingTx.setStatus("REJECTED");
        pendingTx.setApprovedBy(approverUsername);
        BankingTransaction rejected = transactionRepository.save(pendingTx);
        outboxRecorderService.recordTransferEvent("TransferRejected", rejected);

        return new TransferResponse(
                rejected.getId(),
                rejected.getFromAccount().getAccountNumber(),
                rejected.getToAccount().getAccountNumber(),
                rejected.getAmount(),
                rejected.getStatus(),
                reason != null && !reason.isBlank() ? "Transfer rejected: " + reason : "Transfer rejected by user.",
                rejected.getCreatedAt()
        );
    }
}