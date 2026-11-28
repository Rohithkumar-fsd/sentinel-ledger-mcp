package com.example.controller;

import com.example.service.PiiRedactionService;
import com.example.service.PromptGuardrailService;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/agent")
@RequiredArgsConstructor
public class CoordinatorChatController {

    private final PromptGuardrailService promptGuardrailService;
    private final PiiRedactionService piiRedactionService;
    private final ChatClient coordinatorChatClient;

    @PostMapping("/chat")
    public ResponseEntity<Map> chat(@RequestBody Map<String, String> payload) {
        String rawPrompt = payload.get("message");
        String sessionKey = payload.getOrDefault("conversationId", UUID.randomUUID().toString());
        String scopedConversationId = "coordinator:" + sessionKey;

        promptGuardrailService.validatePrompt(rawPrompt);
        String sanitizedPrompt = piiRedactionService.redact(rawPrompt);

        String rawReply = coordinatorChatClient.prompt()
                .user(sanitizedPrompt)
                .advisors(a -> a.param(ChatMemory.CONVERSATION_ID, scopedConversationId))
                .call()
                .content();

        String safeReply = piiRedactionService.redact(rawReply);

        return ResponseEntity.ok(Map.of(
                "conversationId", sessionKey,
                "sanitizedInput", sanitizedPrompt,
                "response", safeReply
        ));
    }
}