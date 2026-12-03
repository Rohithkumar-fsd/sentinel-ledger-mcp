package com.example.agentarch.controller;

import com.example.agentarch.dto.TransferRequest;
import com.example.agentarch.dto.TransferResponse;
import com.example.agentarch.entity.Account;
import com.example.agentarch.repository.AccountRepository;
import com.example.agentarch.service.TransferGuardrailService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/banking")
@RequiredArgsConstructor
public class BankingController {

    private final AccountRepository accountRepository;
    private final TransferGuardrailService guardrailService;

    @GetMapping("/accounts/{accountNumber}")
    public ResponseEntity<Map> getAccountBalance(@PathVariable String accountNumber) {
        Account account = accountRepository.findByAccountNumber(accountNumber)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + accountNumber));

        return ResponseEntity.ok(Map.of(
                "accountNumber", account.getAccountNumber(),
                "balance", account.getBalance(),
                "currency", account.getCurrency(),
                "status", account.getStatus()
        ));
    }

    @PostMapping("/transfers")
    public ResponseEntity<TransferResponse> transfer(
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody TransferRequest request) {
        return ResponseEntity.ok(guardrailService.initiateTransfer(request, idempotencyKey));
    }

    @PostMapping("/{transactionId}/approve")
    public ResponseEntity<TransferResponse> approveTransfer(@PathVariable UUID transactionId) {
        return ResponseEntity.ok(guardrailService.approvePendingTransfer(transactionId));
    }

    @PostMapping("/{transactionId}/reject")
    public ResponseEntity<TransferResponse> rejectTransfer(
            @PathVariable UUID transactionId,
            @RequestParam(required = false) String reason) {
        return ResponseEntity.ok(guardrailService.rejectPendingTransfer(transactionId, reason));
    }
}