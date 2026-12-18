import React, { useState } from 'react';
import {
  Activity,
  Flame,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type {
  BulkheadInstance,
  BurstTestItemResult,
  CircuitBreakerInstance,
  ResilienceSnapshot,
} from '../types/sentinel';
import { sendAgentChat } from '../services/api';
import { BulkheadMeter } from '../components/BulkheadMeter';
import { StatusBadge } from '../components/StatusBadge';

interface ResilienceHealthPageProps {
  resilience: ResilienceSnapshot;
  useMockMode: boolean;
  onRefresh: () => void;
}

interface DetailedServiceCardProps {
  name: string;
  endpoint: string;
  cb?: CircuitBreakerInstance;
  bh?: BulkheadInstance;
}

const DetailedServiceCard: React.FC<DetailedServiceCardProps> = ({
  name,
  endpoint,
  cb,
  bh,
}) => {
  const state = cb?.state ?? 'CLOSED';

  const metrics = [
    { label: 'Sliding Window Size', value: cb?.slidingWindowSize ?? 6 },
    { label: 'Failure Rate Threshold', value: `${cb?.failureRateThreshold ?? 50}%` },
    { label: 'Buffered Calls', value: cb?.bufferedCalls ?? 0 },
    { label: 'Failed Calls', value: cb?.failedCalls ?? 0, warn: (cb?.failedCalls ?? 0) > 0 },
    {
      label: 'Not Permitted Calls',
      value: cb?.notPermittedCalls ?? 0,
      warn: (cb?.notPermittedCalls ?? 0) > 0,
    },
    {
      label: 'Available Concurrent Calls',
      value: `${bh?.availableConcurrentCalls ?? 2} / ${bh?.maxAllowedConcurrentCalls ?? 2}`,
    },
  ];

  return (
    <div className="rounded-xl border border-[#E4E4E7] bg-white p-5 shadow-[0_1px_2px_rgba(10,37,64,0.04)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-mono text-sm font-semibold text-[#09090B]">{name}</h3>
            <StatusBadge label={state} showDot pulse={state !== 'CLOSED'} />
          </div>
          <p className="mt-1 font-mono text-xs text-[#71717A]">{endpoint}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-[#71717A]">Failure Rate</p>
          <p className="font-mono text-lg font-semibold text-[#09090B]">
            {cb?.failureRate ?? '0.0%'}
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2.5"
          >
            <p className="text-[11px] text-[#71717A]">{m.label}</p>
            <p
              className={`mt-1 font-mono text-sm font-semibold ${
                m.warn ? 'text-rose-600' : 'text-[#09090B]'
              }`}
            >
              {m.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3">
        <BulkheadMeter
          available={bh?.availableConcurrentCalls ?? 2}
          maxAllowed={bh?.maxAllowedConcurrentCalls ?? 2}
        />
      </div>
    </div>
  );
};

export const ResilienceHealthPage: React.FC<ResilienceHealthPageProps> = ({
  resilience,
  useMockMode,
  onRefresh,
}) => {
  const [isRunningBurst, setIsRunningBurst] = useState(false);
  const [burstResults, setBurstResults] = useState<BurstTestItemResult[]>([]);

  const handleRunBurstTest = async () => {
    if (isRunningBurst) return;
    setIsRunningBurst(true);
    setBurstResults([]);

    const requests = Array.from({ length: 5 }).map(async (_, idx) => {
      const start = performance.now();
      const conversationId = `burst-${Date.now()}-${idx + 1}`;
      try {
        const res = await sendAgentChat(
          {
            conversationId,
            message: `Burst check #${idx + 1}: Check balance of ACC1001001`,
          },
          useMockMode
        );
        const text = res.data.response || '';
        const upper = text.toUpperCase();
        const isRejected =
          upper.includes('SERVICE_UNAVAILABLE') ||
          upper.includes('BULKHEAD') ||
          upper.includes('BLOCK') ||
          upper.includes('NOT PERMITTED');

        return {
          requestIndex: idx + 1,
          outcome: isRejected ? 'REJECTED' : 'PERMITTED',
          latencyMs: res.latencyMs,
          httpStatus: 200,
          message: text.slice(0, 140),
        } satisfies BurstTestItemResult;
      } catch (err) {
        const latencyMs = Math.round(performance.now() - start);
        const errMsg = err instanceof Error ? err.message : 'Request rejected';
        return {
          requestIndex: idx + 1,
          outcome: 'REJECTED',
          latencyMs,
          message: errMsg,
        } satisfies BurstTestItemResult;
      }
    });

    const settled = await Promise.allSettled(requests);
    const mapped: BurstTestItemResult[] = settled.map((item, idx) =>
      item.status === 'fulfilled'
        ? item.value
        : {
            requestIndex: idx + 1,
            outcome: 'ERROR',
            latencyMs: 0,
            message: String(item.reason),
          }
    );

    setBurstResults(mapped);
    setIsRunningBurst(false);
    onRefresh();
  };

  const permittedResults = burstResults.filter((r) => r.outcome === 'PERMITTED');
  const rejectedResults = burstResults.filter((r) => r.outcome !== 'PERMITTED');

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#FAFAFA]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] bg-white px-6 py-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-[#09090B]" />
            <h2 className="text-base font-semibold text-[#09090B]">
              Resilience & Health Chaos Console
            </h2>
            <StatusBadge label={resilience.health.status} showDot />
          </div>
          <p className="mt-0.5 text-xs text-[#71717A]">
            Resilience4j circuit breaker windows, semaphore bulkheads, and concurrent burst testing.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-medium text-[#09090B] shadow-[0_1px_2px_rgba(10,37,64,0.04)] transition hover:bg-[#FAFAFA]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Actuator
          </button>

          <button
            type="button"
            onClick={handleRunBurstTest}
            disabled={isRunningBurst}
            className="inline-flex items-center gap-2 rounded-lg bg-[#09090B] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1A365D] disabled:opacity-60"
          >
            {isRunningBurst ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span>{isRunningBurst ? 'Firing 5 Requests...' : 'Run Concurrency Burst Test'}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        {/* Detailed MCP Service Cards */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <DetailedServiceCard
            name="coreLedgerMcp"
            endpoint="http://localhost:8080/mcp"
            cb={resilience.circuitBreakers.coreLedgerMcp}
            bh={resilience.bulkheads.coreLedgerMcp}
          />
          <DetailedServiceCard
            name="fraudRiskMcp"
            endpoint="http://localhost:8083/mcp"
            cb={resilience.circuitBreakers.fraudRiskMcp}
            bh={resilience.bulkheads.fraudRiskMcp}
          />
        </div>

        {/* Concurrency Burst Test Breakdown */}
        <section className="rounded-xl border border-[#E4E4E7] bg-white p-5 shadow-[0_1px_2px_rgba(10,37,64,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-3.5">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-semibold text-[#09090B]">
                Concurrency Burst Test Results (5 Parallel Requests)
              </h3>
            </div>
            {burstResults.length > 0 && (
              <div className="flex items-center gap-2">
                <StatusBadge label={`${permittedResults.length} PERMITTED`} />
                <StatusBadge
                  label={`${rejectedResults.length} REJECTED / FALLBACK`}
                />
              </div>
            )}
          </div>

          {burstResults.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#71717A]">
              Click <span className="font-semibold text-[#09090B]">Run Concurrency Burst Test</span>{' '}
              to dispatch 5 simultaneous <code className="rounded bg-[#FAFAFA] px-1 py-0.5 font-mono text-[#09090B]">POST /api/v1/agent/chat</code>{' '}
              calls via <code className="rounded bg-[#FAFAFA] px-1 py-0.5 font-mono text-[#09090B]">Promise.allSettled</code> and observe bulkhead saturation.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Permitted Column */}
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="h-4 w-4" />
                    Permitted ({permittedResults.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {permittedResults.length === 0 ? (
                    <p className="text-xs text-[#71717A]">No permitted requests.</p>
                  ) : (
                    permittedResults.map((r) => (
                      <div
                        key={r.requestIndex}
                        className="rounded-md border border-[#E4E4E7] bg-white px-3 py-2"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-medium text-[#09090B]">Req #{r.requestIndex}</span>
                          <span className="font-semibold text-emerald-700">{r.latencyMs} ms</span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[#71717A]">
                          {r.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Rejected / Fallback Column */}
              <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                    <Flame className="h-4 w-4" />
                    Rejected / Fallback ({rejectedResults.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {rejectedResults.length === 0 ? (
                    <p className="text-xs text-[#71717A]">
                      All 5 requests were permitted within bulkhead capacity.
                    </p>
                  ) : (
                    rejectedResults.map((r) => (
                      <div
                        key={r.requestIndex}
                        className="rounded-md border border-[#E4E4E7] bg-white px-3 py-2"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-medium text-[#09090B]">Req #{r.requestIndex}</span>
                          <span className="font-semibold text-rose-700">{r.latencyMs} ms</span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[#71717A]">
                          {r.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
