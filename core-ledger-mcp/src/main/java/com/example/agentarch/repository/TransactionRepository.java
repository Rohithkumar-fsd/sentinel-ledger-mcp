
package com.example.agentarch.repository;

import com.example.agentarch.entity.BankingTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface TransactionRepository
        extends JpaRepository<BankingTransaction, UUID> {
    Optional<BankingTransaction> findByIdempotencyKey(String idempotencyKey);
}
