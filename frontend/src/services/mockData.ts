import type {
  ApprovalItem,
  BulkheadInstance,
  CircuitBreakerEventItem,
  CircuitBreakerInstance,
  ResilienceSnapshot,
  TraceLogEntry,
} from '../types/sentinel';

export const MOCK_CIRCUIT_BREAKERS: Record<string, CircuitBreakerInstance> = {
  coreLedgerMcp: {
    name: 'coreLedgerMcp',
    state: 'CLOSED',
    failureRate: '0.0%',
    failureRateNumeric: 0,
    slowCallRate: '0.0%',
    bufferedCalls: 6,
    failedCalls: 0,
    slowCalls: 0,
    notPermittedCalls: 0,
    slidingWindowSize: 6,
    failureRateThreshold: 50,
  },
  fraudRiskMcp: {
    name: 'fraudRiskMcp',
    state: 'HALF_OPEN',
    failureRate: '33.3%',
    failureRateNumeric: 33.3,
    slowCallRate: '0.0%',
    bufferedCalls: 6,
    failedCalls: 2,
    slowCalls: 0,
    notPermittedCalls: 1,
    slidingWindowSize: 6,
    failureRateThreshold: 50,
  },
};

export const MOCK_BULKHEADS: Record<string, BulkheadInstance> = {
  coreLedgerMcp: {
    name: 'coreLedgerMcp',
    availableConcurrentCalls: 2,
    maxAllowedConcurrentCalls: 2,
  },
  fraudRiskMcp: {
    name: 'fraudRiskMcp',
    availableConcurrentCalls: 1,
    maxAllowedConcurrentCalls: 2,
  },
};

export function createMockEvents(): CircuitBreakerEventItem[] {
  const now = Date.now();
  return [
    {
      id: 'evt-1',
      source: 'coreLedgerMcp',
      category: 'circuit-breaker',
      type: 'SUCCESS',
      creationTime: new Date(now - 4000).toISOString(),
      detail: '24ms execution',
    },
    {
      id: 'evt-2',
      source: 'fraudRiskMcp',
      category: 'bulkhead',
      type: 'CALL_PERMITTED',
      creationTime: new Date(now - 11000).toISOString(),
      detail: 'Permit acquired (1/2)',
    },
    {
      id: 'evt-3',
      source: 'fraudRiskMcp',
      category: 'circuit-breaker',
      type: 'STATE_TRANSITION',
      creationTime: new Date(now - 26000).toISOString(),
      detail: 'OPEN -> HALF_OPEN',
    },
    {
      id: 'evt-4',
      source: 'fraudRiskMcp',
      category: 'bulkhead',
      type: 'CALL_REJECTED',
      creationTime: new Date(now - 42000).toISOString(),
      detail: 'BulkheadFullException',
    },
  ];
}

export function getMockResilienceSnapshot(): ResilienceSnapshot {
  return {
    circuitBreakers: structuredClone(MOCK_CIRCUIT_BREAKERS),
    bulkheads: structuredClone(MOCK_BULKHEADS),
    events: createMockEvents(),
    health: {
      status: 'OFFLINE',
      checkedAt: new Date().toISOString(),
    },
    isMockFallback: true,
  };
}

export function generateMockAgentReply(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('balance') || lower.includes('1001001')) {
    return `**Account Balance Summary (Preview Mode)**\n\n- **Account:** \`ACC1001001\`\n- **Status:** \`ALLOW\` — **ACTIVE**\n- **Available Balance:** **₹1,42,850.00**\n- **Ledger Guardrail:** Pessimistic lock verified, 0 pending holds.`;
  }
  if (lower.includes('50,000') || lower.includes('50000') || lower.includes('high-value')) {
    return `**Transfer Escalated — Human-in-the-Loop**\n\n- **Decision:** \`REQUIRE_APPROVAL\`\n- **Route:** \`ACC1001001\` → \`ACC1001002\`\n- **Amount:** **₹50,000.00**\n- **Reason:** Exceeds automated threshold / elevated fraud velocity score (**0.84**).\n- **Action:** Queued in **Approvals Queue** with idempotency key \`idem-50k-9f3a\`.`;
  }
  if (lower.includes('500') || lower.includes('transfer')) {
    return `**Transfer Settled Successfully (Preview Mode)**\n\n- **Decision:** \`ALLOW\`\n- **Route:** \`ACC1001001\` → \`ACC1001002\`\n- **Amount:** **₹500.00** (Utility)\n- **Idempotency Key:** \`idem-util-7c21b\`\n- **Updated Balance:** **₹1,42,350.00**`;
  }
  return `**Sentinel Coordinator Agent (Preview Mode)**\n\nBackend at \`http://localhost:8082\` is currently unreachable, so preview telemetry is active.\n\n- **Status:** \`SERVICE_UNAVAILABLE\` (live MCP tools offline)\n- Try starting \`coordinator-agent\` on port \`8082\` or test the quick-action prompt chips above.`;
}

export const INITIAL_APPROVALS: ApprovalItem[] = [
  {
    transferId: 'TXN-98421',
    sourceAccount: 'ACC1001001',
    targetAccount: 'ACC1001009',
    amountInr: 50000,
    riskReason: 'High-value transfer exceeds ₹25,000 automated settlement limit (score 0.86)',
    trigger: 'High Fraud Score',
    status: 'REQUIRE_APPROVAL',
    idempotencyKey: 'idem-7f9a21c4-882b-41e0-9c12-10a8b94f0121',
    conversationId: 'conv-8841-a2f0',
    createdAt: new Date(Date.now() - 1000 * 60 * 4).toISOString(),
    fraudScore: 0.86,
    payload: {
      tool: 'executeTransfer',
      sourceAccountId: 'ACC1001001',
      targetAccountId: 'ACC1001009',
      amount: 50000,
      currency: 'INR',
      memo: 'High-value vendor settlement',
      fraudDecision: 'REQUIRE_APPROVAL',
    },
  },
  {
    transferId: 'TXN-98418',
    sourceAccount: 'ACC1001003',
    targetAccount: 'ACC1001002',
    amountInr: 18500,
    riskReason: 'fraudRiskMcp circuit breaker OPEN — fail-closed guardrail escalated to human review',
    trigger: 'Circuit Breaker Fallback',
    status: 'REQUIRE_APPROVAL',
    idempotencyKey: 'idem-3b14e092-12a4-4d91-b032-77c109e2a410',
    conversationId: 'conv-8839-c912',
    createdAt: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
    fraudScore: 0.62,
    payload: {
      tool: 'executeTransfer',
      sourceAccountId: 'ACC1001003',
      targetAccountId: 'ACC1001002',
      amount: 18500,
      currency: 'INR',
      memo: 'Invoice #4412',
      fraudDecision: 'REQUIRE_APPROVAL',
      fallbackReason: 'CallNotPermittedException: fraudRiskMcp is OPEN',
    },
  },
  {
    transferId: 'TXN-98409',
    sourceAccount: 'ACC1001001',
    targetAccount: 'ACC1001004',
    amountInr: 12000,
    riskReason: '3rd outbound transfer within 120 seconds from source account',
    trigger: 'Velocity Threshold',
    status: 'APPROVED',
    idempotencyKey: 'idem-9c01d844-5f11-4a2b-8119-44e910c3d822',
    conversationId: 'conv-8812-d401',
    createdAt: new Date(Date.now() - 1000 * 60 * 38).toISOString(),
    fraudScore: 0.54,
    payload: {
      tool: 'executeTransfer',
      sourceAccountId: 'ACC1001001',
      targetAccountId: 'ACC1001004',
      amount: 12000,
      currency: 'INR',
      memo: 'Treasury rebalance',
      fraudDecision: 'REQUIRE_APPROVAL',
      reviewedBy: 'ops-analyst@sentinel.local',
    },
  },
];

export const INITIAL_TRACE_LOGS: TraceLogEntry[] = [
  {
    id: 'tr-1',
    timestamp: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
    operation: 'POST /api/v1/agent/chat',
    conversationId: 'conv-8841-a2f0',
    idempotencyKey: 'idem-7f9a21c4-882b-41e0-9c12-10a8b94f0121',
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    status: 'REQUIRE_APPROVAL',
    latencyMs: 412,
    summary: 'Evaluated ₹50,000 transfer ACC1001001 → ACC1001009; escalated by fraudRiskMcp',
  },
  {
    id: 'tr-2',
    timestamp: new Date(Date.now() - 1000 * 60 * 9).toISOString(),
    operation: 'POST /api/v1/agent/chat',
    conversationId: 'conv-8840-b118',
    idempotencyKey: 'idem-2a44c810-91e2-47c3-a901-66b210f4c109',
    traceId: '8a1c4e920b7d31f0c41289ab710293ef',
    status: 'ALLOW',
    latencyMs: 189,
    summary: 'Settled ₹500 utility transfer ACC1001001 → ACC1001002 via coreLedgerMcp',
  },
  {
    id: 'tr-3',
    timestamp: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
    operation: 'MCP fraudRiskMcp.evaluateRisk',
    conversationId: 'conv-8839-c912',
    idempotencyKey: 'idem-3b14e092-12a4-4d91-b032-77c109e2a410',
    traceId: 'c9102f84a12b4901e8821034abcd9012',
    status: 'SERVICE_UNAVAILABLE',
    latencyMs: 14,
    summary: 'Circuit breaker OPEN on fraudRiskMcp; fail-closed fallback triggered',
  },
];
