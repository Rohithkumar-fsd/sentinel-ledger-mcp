
package com.example.agentarch.repository;

import com.example.agentarch.entity.BankingTransaction;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface TransactionRepository
        extends JpaRepository<BankingTransaction, UUID> {
    Optional<BankingTransaction> findByIdempotencyKey(String idempotencyKey);

    // In TransactionRepository.java
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM BankingTransaction t WHERE t.id = :id")
    Optional<BankingTransaction> findByIdForUpdate(@Param("id") UUID id);
}
