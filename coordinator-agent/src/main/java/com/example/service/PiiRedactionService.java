package com.example.service;

import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class PiiRedactionService {

    private static final Map<Pattern, String> PII_RULES = new LinkedHashMap<>();

    static {
        // Indian PAN Card (e.g., ABCDE1234F)
        PII_RULES.put(Pattern.compile("\\b[A-Z]{5}[0-9]{4}[A-Z]\\b"), "<IN_PAN>");
        // Indian Aadhaar (12 digits, optional spaces/hyphens)
        PII_RULES.put(Pattern.compile("\\b[2-9]{1}[0-9]{3}[\\s-]?[0-9]{4}[\\s-]?[0-9]{4}\\b"), "<IN_AADHAAR>");
        // Credit / Debit Card (13-19 digits)
        PII_RULES.put(Pattern.compile("\\b(?:\\d[ -]*?){13,16}\\b"), "<CARD_NUMBER>");
        // Email Address
        PII_RULES.put(Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}"), "<EMAIL>");
        // Indian Mobile Number (+91 or 10-digit starting 6-9)
        PII_RULES.put(Pattern.compile("(?:\\+91[\\s-]?)?\\b[6-9]\\d{9}\\b"), "<PHONE_NUMBER>");
    }

    public String redact(String text) {
        if (text == null || text.isBlank()) {
            return text;
        }
        String sanitized = text;
        for (Map.Entry<Pattern, String> rule : PII_RULES.entrySet()) {
            sanitized = rule.getKey().matcher(sanitized).replaceAll(rule.getValue());
        }
        return sanitized;
    }
}