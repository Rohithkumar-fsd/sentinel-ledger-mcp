package com.example.agentarch.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                // Stateless REST/MCP API: disable CSRF and HTTP session state
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // Health check open for Docker / load balancer probes
                        .requestMatchers("/actuator/health").permitAll()

                        // Read operations allowed for both AI agents and human approvers
                        .requestMatchers(HttpMethod.GET, "/api/v1/banking/**")
                        .hasAnyRole("AGENT_EXECUTOR", "HUMAN_APPROVER")

                        // Initiating transfers allowed for agents (subject to ₹25,000 HITL guardrail)
                        .requestMatchers(HttpMethod.POST, "/api/v1/banking/transfers")
                        .hasAnyRole("AGENT_EXECUTOR", "HUMAN_APPROVER")

                        // Critical guardrail: ONLY human approvers can approve pending high-value transfers
                        .requestMatchers(HttpMethod.POST, "/api/v1/banking/transfers/*/approve")
                        .hasRole("HUMAN_APPROVER")

                        .requestMatchers("/mcp/**", "/sse", "/mcp/message")
                        .hasAnyRole("AGENT_EXECUTOR", "HUMAN_APPROVER")

                        .requestMatchers("/api/v1/agent/**")
                        .hasAnyRole("AGENT_EXECUTOR", "HUMAN_APPROVER")

                        .anyRequest().authenticated()
                )
                // HTTP Basic for immediate PowerShell / Postman testing (easily swappable with JWT Resource Server)
                .httpBasic(Customizer.withDefaults());

        return http.build();
    }

    @Bean
    public UserDetailsService userDetailsService(PasswordEncoder passwordEncoder) {
        UserDetails agentUser = User.builder()
                .username("banking-agent")
                .password(passwordEncoder.encode("agent-secret-123"))
                .roles("AGENT_EXECUTOR")
                .build();

        UserDetails humanApprover = User.builder()
                .username("approver-admin")
                .password(passwordEncoder.encode("approver-secret-123"))
                .roles("HUMAN_APPROVER")
                .build();

        return new InMemoryUserDetailsManager(agentUser, humanApprover);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}