package com.example.agentarch.mcp;

import com.example.agentarch.dto.TransferRequest;
import com.example.agentarch.dto.TransferResponse;
import com.example.agentarch.entity.Account;
import com.example.agentarch.repository.AccountRepository;
import com.example.agentarch.service.TransferGuardrailService;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class BankingMcpTools {

    private final AccountRepository accountRepository;
    private final TransferGuardrailService guardrailService;

    @Tool(description = "Check the current balance, currency, and status of a bank account by account number.")
    public Map<String, Object> checkAccountBalance(
            @ToolParam(description = "Bank account number, e.g., ACC1001001") String accountNumber) throws InterruptedException {

        Thread.sleep(3000);
        Account account = accountRepository.findByAccountNumber(accountNumber)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + accountNumber));

        return Map.of(
                "accountNumber", account.getAccountNumber(),
                "balance", account.getBalance(),
                "currency", account.getCurrency(),
                "status", account.getStatus()
        );
    }

    @Tool(description = "Initiate a money transfer between two accounts. Transfers above ₹25,000 are automatically held in PENDING_APPROVAL for human review.")
    public TransferResponse initiateMoneyTransfer(
            @ToolParam(description = "Sender account number") String fromAccountNumber,
            @ToolParam(description = "Recipient account number") String toAccountNumber,
            @ToolParam(description = "Transfer amount in INR (must be >= 1.00)") BigDecimal amount,
            @ToolParam(description = "Reason or description for the transfer") String description,
            @ToolParam(description = "Unique idempotency key for this transfer attempt to prevent duplicate debits") String idempotencyKey) {

        TransferRequest request = new TransferRequest(fromAccountNumber, toAccountNumber, amount, description);
        return guardrailService.initiateTransfer(request, idempotencyKey);
    }
}