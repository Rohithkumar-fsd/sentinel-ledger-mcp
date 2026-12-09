package com.example.config;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.advisor.MessageChatMemoryAdvisor;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.memory.MessageWindowChatMemory;
import org.springframework.ai.chat.memory.repository.jdbc.JdbcChatMemoryRepository;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class CoordinatorChatConfig {

    private static final String SYSTEM_POLICY = """
            You are a secure Banking Coordinator Agent.
            Rules:
            1. Always verify account balances using checkAccountBalance before initiating a transfer.
            2. Never invent account numbers, amounts, or idempotency keys—ask the user if any required detail is missing.
            3. Transfers above ₹25,000 enter PENDING_APPROVAL for human review; clearly inform the user with the returned transactionId.
            4. You cannot approve pending transactions yourself.
            """;

    @Bean
    public ChatMemory chatMemory(JdbcChatMemoryRepository repository) {
        return MessageWindowChatMemory.builder()
                .chatMemoryRepository(repository)
                .maxMessages(10)
                .build();
    }

    @Bean
    public ChatClient coordinatorChatClient(
            ChatClient.Builder builder,
            ToolCallbackProvider remoteBankingTools,
            ChatMemory chatMemory) {
        return builder
                .defaultSystem(SYSTEM_POLICY)
                .defaultToolCallbacks(remoteBankingTools)
                .defaultAdvisors(MessageChatMemoryAdvisor.builder(chatMemory).build())
                .build();
    }
}