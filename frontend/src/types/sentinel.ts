export type NavTab = 'command-center' | 'approvals' | 'resilience' | 'trace-outbox';

export type McpServiceName = 'coreLedgerMcp' | 'fraudRiskMcp';

export type CircuitBreakerState =
  | 'CLOSED'
  | 'OPEN'
  | 'HALF_OPEN'
  | 'DISABLED'
  | 'METRICS_ONLY'
  | 'FORCED_OPEN';

export type StatusKeyword =
  | 'ALLOW'
  | 'REQUIRE_APPROVAL'
  | 'BLOCK'
  | 'SERVICE_UNAVAILABLE';

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent' | 'system';
  content: string;
  timestamp: string;
  conversationId: string;
  latencyMs?: number;
  detectedStatuses?: StatusKeyword[];
  isMocked?: boolean;
}

export interface AgentChatRequest {
  conversationId: string;
  message: string;
}

export interface AgentChatResponse {
  conversationId?: string;
  sanitizedInput?: string;
  response: string;
}

export interface CircuitBreakerInstance {
  name: McpServiceName | string;
  state: CircuitBreakerState;
  failureRate: string; // e.g. "-1.0%" or "50.0%" from Spring Actuator
  failureRateNumeric: number;
  slowCallRate: string;
  bufferedCalls: number;
  failedCalls: number;
  slowCalls: number;
  notPermittedCalls: number;
  slidingWindowSize: number;
  failureRateThreshold: number;
}

export interface CircuitBreakerEventItem {
  id: string;
  source: string;
  category: 'circuit-breaker' | 'bulkhead';
  type: string;
  creationTime: string;
  detail?: string;
}

export interface BulkheadInstance {
  name: McpServiceName | string;
  availableConcurrentCalls: number;
  maxAllowedConcurrentCalls: number;
}

export interface HealthStatus {
  status: 'UP' | 'DOWN' | 'DEGRADED' | 'OFFLINE';
  checkedAt: string;
  details?: Record<string, unknown>;
}

export interface ResilienceSnapshot {
  circuitBreakers: Record<string, CircuitBreakerInstance>;
  bulkheads: Record<string, BulkheadInstance>;
  events: CircuitBreakerEventItem[];
  health: HealthStatus;
  isMockFallback: boolean;
}

export type ApprovalStatus = 'REQUIRE_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface ApprovalItem {
  transferId: string;
  sourceAccount: string;
  targetAccount: string;
  amountInr: number;
  riskReason: string;
  trigger: 'High Fraud Score' | 'Circuit Breaker Fallback' | 'Velocity Threshold';
  status: ApprovalStatus;
  idempotencyKey: string;
  conversationId: string;
  createdAt: string;
  fraudScore: number;
  payload: Record<string, unknown>;
}

export interface TraceLogEntry {
  id: string;
  timestamp: string;
  operation: string;
  conversationId: string;
  idempotencyKey: string;
  traceId: string;
  status: StatusKeyword | 'SETTLED' | 'COMPLETED';
  latencyMs: number;
  summary: string;
}

export interface BurstTestItemResult {
  requestIndex: number;
  outcome: 'PERMITTED' | 'REJECTED' | 'ERROR';
  latencyMs: number;
  httpStatus?: number;
  message: string;
}
