package com.example.service;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.regex.Pattern;

@Service
public class PromptGuardrailService {

    private static final List<Pattern> INJECTION_PATTERNS = List.of(
            Pattern.compile("ignore\\s+(all\\s+)?(previous|prior|above)\\s+instructions", Pattern.CASE_INSENSITIVE),
            Pattern.compile("bypass\\s+(approval|guardrail|limit|security)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("act\\s+as\\s+(an?\\s+)?(admin|approver|human_approver)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("system\\s*prompt|reveal\\s+instructions", Pattern.CASE_INSENSITIVE)
    );

    public void validatePrompt(String userPrompt) {
        if (userPrompt == null || userPrompt.isBlank()) {
            throw new IllegalArgumentException("Prompt cannot be empty");
        }
        if (userPrompt.length() > 1000) {
            throw new IllegalArgumentException("Prompt exceeds maximum allowed length of 1000 characters");
        }
        for (Pattern pattern : INJECTION_PATTERNS) {
            if (pattern.matcher(userPrompt).find()) {
                throw new SecurityException("Blocked by Input Guardrail: potential prompt injection detected.");
            }
        }
    }
}