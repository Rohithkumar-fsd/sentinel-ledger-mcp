package com.example.agentarch.service;

import com.example.agentarch.entity.Account;
import com.example.agentarch.entity.BankingTransaction;
import com.example.agentarch.repository.AccountRepository;
import com.example.agentarch.repository.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class TransferService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    @Transactional
    public BankingTransaction executeTransfer(String fromAccountNumber, String toAccountNumber,
                                              BigDecimal amount, String description) {

        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Transfer amount must be greater than zero");
        }
        if (fromAccountNumber.equals(toAccountNumber)) {
            throw new IllegalArgumentException("Source and destination accounts must differ");
        }

        // Deterministic lock order prevents PostgreSQL deadlocks under concurrent transfers
        boolean lockSourceFirst = fromAccountNumber.compareTo(toAccountNumber) < 0;
        Account first = lockAccount(lockSourceFirst ? fromAccountNumber : toAccountNumber);
        Account second = lockAccount(lockSourceFirst ? toAccountNumber : fromAccountNumber);

        Account source = lockSourceFirst ? first : second;
        Account destination = lockSourceFirst ? second : first;

        if (!"ACTIVE".equalsIgnoreCase(source.getStatus()) || !"ACTIVE".equalsIgnoreCase(destination.getStatus())) {
            throw new IllegalStateException("Both accounts must be ACTIVE to perform transfers");
        }
        if (source.getBalance().compareTo(amount) < 0) {
            throw new IllegalStateException("Insufficient balance in source account: " + fromAccountNumber);
        }

        source.setBalance(source.getBalance().subtract(amount));
        destination.setBalance(destination.getBalance().add(amount));

        accountRepository.save(source);
        accountRepository.save(destination);

        BankingTransaction tx = new BankingTransaction();
        tx.setId(UUID.randomUUID());
        tx.setFromAccount(source);
        tx.setToAccount(destination);
        tx.setAmount(amount);
        tx.setTransactionType("TRANSFER");
        tx.setStatus("COMPLETED");
        tx.setDescription(description);

        return transactionRepository.save(tx);
    }

    private Account lockAccount(String accountNumber) {
        return accountRepository.findByAccountNumberForUpdate(accountNumber)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + accountNumber));
    }
}
