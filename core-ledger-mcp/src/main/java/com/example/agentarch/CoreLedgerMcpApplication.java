package com.example.agentarch;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class CoreLedgerMcpApplication {

	public static void main(String[] args) {
		SpringApplication.run(CoreLedgerMcpApplication.class, args);
	}

}
