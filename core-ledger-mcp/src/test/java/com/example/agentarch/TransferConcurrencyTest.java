package com.example.agentarch;

import com.example.agentarch.dto.TransferRequest;
import com.example.agentarch.entity.Account;
import com.example.agentarch.repository.AccountRepository;
import com.example.agentarch.service.TransferGuardrailService;
import com.example.agentarch.service.TransferService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class TransferConcurrencyTest {

    @Autowired
    private TransferService transferService;

    @Autowired
    private TransferGuardrailService transferGuardrailService;

    @Autowired
    private AccountRepository accountRepository;

    @Test
    void shouldHandleBidirectionalConcurrentTransfersWithoutDeadlockOrBalanceDrift() throws Exception {
        String accA = "ACC1001001";
        String accB = "ACC1001002";
        int threadCount = 20;

        // 1. Capture initial balances
        Account initialA = accountRepository.findByAccountNumber(accA).orElseThrow();
        Account initialB = accountRepository.findByAccountNumber(accB).orElseThrow();
        BigDecimal initialTotal = initialA.getBalance().add(initialB.getBalance());

        System.out.printf("INITIAL -> %s: %s | %s: %s | TOTAL: %s%n",
                accA, initialA.getBalance(), accB, initialB.getBalance(), initialTotal);

        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startGun = new CountDownLatch(1);
        List<Future<String>> futures = new ArrayList<>();

        // 2. Submit 10 transfers A -> B (₹100) and 10 transfers B -> A (₹100) simultaneously
        for (int i = 0; i < threadCount; i++) {
            final boolean forward = (i % 2 == 0);
            final String from = forward ? accA : accB;
            final String to = forward ? accB : accA;
            final String idempotencyKey = "stress-test-" + UUID.randomUUID();

            futures.add(executor.submit(() -> {
                readyLatch.countDown();
                startGun.await(); // Release all 20 threads at the exact same instant
                transferService.executeTransfer(from, to, new BigDecimal("100.00"), idempotencyKey);
                return "OK";
            }));
        }

        // Wait for all 20 threads to line up at the starting gate, then fire
        assertTrue(readyLatch.await(5, TimeUnit.SECONDS), "Threads did not initialize in time");
        startGun.countDown();

        int successCount = 0;
        List<Throwable> errors = new ArrayList<>();
        for (Future<String> future : futures) {
            try {
                if ("OK".equals(future.get(15, TimeUnit.SECONDS))) {
                    successCount++;
                }
            } catch (ExecutionException e) {
                errors.add(e.getCause());
            }
        }
        executor.shutdown();

        // 3. Verify final balances & invariant
        Account finalA = accountRepository.findByAccountNumber(accA).orElseThrow();
        Account finalB = accountRepository.findByAccountNumber(accB).orElseThrow();
        BigDecimal finalTotal = finalA.getBalance().add(finalB.getBalance());

        System.out.printf("FINAL   -> %s: %s | %s: %s | TOTAL: %s | SUCCESS: %d/%d%n",
                accA, finalA.getBalance(), accB, finalB.getBalance(), finalTotal, successCount, threadCount);

        errors.forEach(Throwable::printStackTrace);

        assertEquals(0, errors.size(), "Expected zero deadlocks or lock timeouts");
        assertEquals(threadCount, successCount, "All 20 concurrent transfers should succeed");
        assertEquals(0, initialTotal.compareTo(finalTotal),
                "Total funds across both accounts must remain strictly conserved");
    }

    @Test
    void shouldEnforceIdempotencyUnderSimultaneousDuplicateRequests() throws Exception {
        String accA = "ACC1001001";
        String accB = "ACC1001002";
        String sharedKey = "idem-race-" + UUID.randomUUID();
        int duplicateThreads = 10;

        BigDecimal beforeA = accountRepository.findByAccountNumber(accA).orElseThrow().getBalance();
        BigDecimal beforeB = accountRepository.findByAccountNumber(accB).orElseThrow().getBalance();

        ExecutorService executor = Executors.newFixedThreadPool(duplicateThreads);
        CountDownLatch startGun = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();

        for (int i = 0; i < duplicateThreads; i++) {
            futures.add(executor.submit(() -> {
                startGun.await();
                transferGuardrailService.initiateTransfer(new TransferRequest(accA, accB, new BigDecimal("250.00"),"Utility paylload"), sharedKey);
                return null;
            }));
        }

        startGun.countDown();
        for (Future<?> f : futures) {
            f.get(10, TimeUnit.SECONDS);
        }
        executor.shutdown();

        BigDecimal afterA = accountRepository.findByAccountNumber(accA).orElseThrow().getBalance();
        BigDecimal afterB = accountRepository.findByAccountNumber(accB).orElseThrow().getBalance();

        // Exactly ONE ₹250 debit/credit should occur despite 10 concurrent identical calls
        assertEquals(0, beforeA.subtract(new BigDecimal("250.00")).compareTo(afterA));
        assertEquals(0, beforeB.add(new BigDecimal("250.00")).compareTo(afterB));
    }
}