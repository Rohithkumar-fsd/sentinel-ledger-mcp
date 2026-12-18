import axios from 'axios';
import type {
  AgentChatRequest,
  AgentChatResponse,
  BulkheadInstance,
  CircuitBreakerEventItem,
  CircuitBreakerInstance,
  CircuitBreakerState,
  HealthStatus,
  ResilienceSnapshot,
  StatusKeyword,
} from '../types/sentinel';
import {
  generateMockAgentReply,
  getMockResilienceSnapshot,
} from './mockData';

// In dev, Vite proxies /api and /actuator to VITE_API_BASE_URL (default http://localhost:8082)
// so relative URLs avoid CORS issues. In production builds, use VITE_API_BASE_URL if provided.
const BASE_URL = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8082';

export const BACKEND_DISPLAY_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8082';

export const ZIPKIN_URL = 'http://localhost:9411';

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const STATUS_KEYWORDS: StatusKeyword[] = [
  'REQUIRE_APPROVAL',
  'SERVICE_UNAVAILABLE',
  'BLOCK',
  'ALLOW',
];

export function extractStatusKeywords(text: string): StatusKeyword[] {
  const upper = text.toUpperCase();
  return STATUS_KEYWORDS.filter((kw) => upper.includes(kw));
}

function normalizeTimestamp(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return new Date().toISOString();
  // Java ZonedDateTime.toString() appends [ZoneId] e.g. 2026-12-18T14:35:12.123+05:30[Asia/Calcutta]
  const stripped = raw.replace(/\[.*\]$/, '');
  const parsed = new Date(stripped);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function parsePercentage(raw: unknown): { label: string; numeric: number } {
  if (typeof raw === 'number') {
    const val = raw < 0 ? 0 : raw;
    return { label: `${val.toFixed(1)}%`, numeric: val };
  }
  if (typeof raw === 'string') {
    const parsed = parseFloat(raw.replace('%', ''));
    if (Number.isNaN(parsed) || parsed < 0) {
      return { label: '0.0%', numeric: 0 };
    }
    return { label: `${parsed.toFixed(1)}%`, numeric: parsed };
  }
  return { label: '0.0%', numeric: 0 };
}

export async function sendAgentChat(
  payload: AgentChatRequest,
  useMockFallback: boolean
): Promise<{ data: AgentChatResponse; latencyMs: number; isMocked: boolean }> {
  const start = performance.now();
  try {
    const res = await apiClient.post<AgentChatResponse>('/api/v1/agent/chat', payload);
    const latencyMs = Math.round(performance.now() - start);
    return { data: res.data, latencyMs, isMocked: false };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    if (useMockFallback) {
      await new Promise((r) => setTimeout(r, 420));
      return {
        data: {
          conversationId: payload.conversationId,
          response: generateMockAgentReply(payload.message),
        },
        latencyMs: Math.round(performance.now() - start),
        isMocked: true,
      };
    }
    throw Object.assign(err instanceof Error ? err : new Error('Request failed'), {
      latencyMs,
    });
  }
}

export async function fetchResilienceSnapshot(
  useMockFallback: boolean
): Promise<ResilienceSnapshot> {
  try {
    const [
      cbRes,
      cbEventsRes,
      bhRes,
      bhCoreEventsRes,
      bhFraudEventsRes,
      healthRes,
    ] = await Promise.all([
      apiClient.get('/actuator/circuitbreakers'),
      apiClient.get('/actuator/circuitbreakerevents'),
      apiClient.get('/actuator/bulkheads'),
      apiClient.get('/actuator/bulkheadevents/coreLedgerMcp').catch(() => ({ data: {} })),
      apiClient.get('/actuator/bulkheadevents/fraudRiskMcp').catch(() => ({ data: {} })),
      apiClient.get('/actuator/health'),
    ]);

    const rawCbs = cbRes.data?.circuitBreakers ?? {};
    const circuitBreakers: Record<string, CircuitBreakerInstance> = {};

    for (const [name, metrics] of Object.entries<Record<string, unknown>>(rawCbs)) {
      const failure = parsePercentage(metrics.failureRate);
      const slow = parsePercentage(metrics.slowCallRate);
      circuitBreakers[name] = {
        name,
        state: ((metrics.state as string) || 'CLOSED') as CircuitBreakerState,
        failureRate: failure.label,
        failureRateNumeric: failure.numeric,
        slowCallRate: slow.label,
        bufferedCalls: Number(metrics.bufferedCalls ?? 0),
        failedCalls: Number(metrics.failedCalls ?? 0),
        slowCalls: Number(metrics.slowCalls ?? 0),
        notPermittedCalls: Number(metrics.notPermittedCalls ?? 0),
        slidingWindowSize: Number(metrics.slidingWindowSize ?? 6),
        failureRateThreshold: Number(metrics.failureRateThreshold ?? 50),
      };
    }

    const rawBhs = bhRes.data?.bulkheads ?? {};
    const bulkheads: Record<string, BulkheadInstance> = {};
    for (const [name, metrics] of Object.entries<Record<string, unknown>>(rawBhs)) {
      bulkheads[name] = {
        name,
        availableConcurrentCalls: Number(metrics.availableConcurrentCalls ?? 0),
        maxAllowedConcurrentCalls: Number(metrics.maxAllowedConcurrentCalls ?? 2),
      };
    }

    const events: CircuitBreakerEventItem[] = [];

    const rawCbEvents = cbEventsRes.data?.circuitBreakerEvents ?? [];
    if (Array.isArray(rawCbEvents)) {
      rawCbEvents.forEach((evt: Record<string, unknown>, idx: number) => {
        events.push({
          id: `cb-${evt.creationTime ?? idx}-${idx}`,
          source: String(evt.circuitBreakerName ?? 'unknown'),
          category: 'circuit-breaker',
          type: String(evt.type ?? 'EVENT'),
          creationTime: normalizeTimestamp(evt.creationTime),
          detail: evt.stateTransition
            ? String(evt.stateTransition)
            : evt.errorMessage
              ? String(evt.errorMessage)
              : evt.durationInMs !== undefined
                ? `${evt.durationInMs}ms`
                : undefined,
        });
      });
    }

    const collectBhEvents = (rawData: Record<string, unknown>, fallbackName: string) => {
      const list = rawData?.bulkheadEvents ?? [];
      if (Array.isArray(list)) {
        list.forEach((evt: Record<string, unknown>, idx: number) => {
          events.push({
            id: `bh-${fallbackName}-${evt.creationTime ?? idx}-${idx}`,
            source: String(evt.bulkheadName ?? fallbackName),
            category: 'bulkhead',
            type: String(evt.type ?? 'EVENT'),
            creationTime: normalizeTimestamp(evt.creationTime),
          });
        });
      }
    };

    collectBhEvents(bhCoreEventsRes.data ?? {}, 'coreLedgerMcp');
    collectBhEvents(bhFraudEventsRes.data ?? {}, 'fraudRiskMcp');

    events.sort(
      (a, b) => new Date(b.creationTime).getTime() - new Date(a.creationTime).getTime()
    );

    const health: HealthStatus = {
      status: (healthRes.data?.status as HealthStatus['status']) || 'UP',
      checkedAt: new Date().toISOString(),
      details: healthRes.data?.components,
    };

    return {
      circuitBreakers,
      bulkheads,
      events: events.slice(0, 40),
      health,
      isMockFallback: false,
    };
  } catch {
    if (useMockFallback) {
      return getMockResilienceSnapshot();
    }
    return {
      circuitBreakers: {},
      bulkheads: {},
      events: [],
      health: { status: 'OFFLINE', checkedAt: new Date().toISOString() },
      isMockFallback: false,
    };
  }
}
