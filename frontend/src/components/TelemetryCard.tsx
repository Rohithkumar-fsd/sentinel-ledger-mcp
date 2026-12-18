import React from 'react';
import { Server } from 'lucide-react';
import type { BulkheadInstance, CircuitBreakerInstance } from '../types/sentinel';
import { BulkheadMeter } from './BulkheadMeter';
import { StatusBadge } from './StatusBadge';

interface TelemetryCardProps {
  title: string;
  subtitle: string;
  circuitBreaker?: CircuitBreakerInstance;
  bulkhead?: BulkheadInstance;
}

export const TelemetryCard: React.FC<TelemetryCardProps> = ({
  title,
  subtitle,
  circuitBreaker,
  bulkhead,
}) => {
  const state = circuitBreaker?.state ?? 'CLOSED';
  const failurePct = circuitBreaker?.failureRateNumeric ?? 0;

  return (
    <div className="rounded-xl border border-[#E4E4E7] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] text-[#09090B]">
            <Server className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-mono text-xs font-semibold text-[#09090B]">
              {title}
            </h3>
            <p className="truncate text-[11px] text-[#71717A]">{subtitle}</p>
          </div>
        </div>
        <StatusBadge label={state} showDot pulse={state !== 'CLOSED'} />
      </div>

      {/* Failure Rate Bar */}
      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#52525B]">Failure Rate</span>
          <span className="tabular-nums font-mono font-semibold text-[#09090B]">
            {circuitBreaker?.failureRate ?? '0.0%'}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F4F4F5]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              failurePct >= 50
                ? 'bg-rose-600'
                : failurePct > 0
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
            }`}
            style={{ width: `${Math.min(100, Math.max(failurePct, 3))}%` }}
          />
        </div>
      </div>

      {/* Counters */}
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-2 text-center">
        <div>
          <p className="text-[10px] font-medium text-[#71717A]">Buffered</p>
          <p className="tabular-nums font-mono text-xs font-semibold text-[#09090B]">
            {circuitBreaker?.bufferedCalls ?? 0}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#71717A]">Failed</p>
          <p
            className={`tabular-nums font-mono text-xs font-semibold ${
              (circuitBreaker?.failedCalls ?? 0) > 0 ? 'text-rose-600' : 'text-[#09090B]'
            }`}
          >
            {circuitBreaker?.failedCalls ?? 0}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#71717A]">Blocked</p>
          <p
            className={`tabular-nums font-mono text-xs font-semibold ${
              (circuitBreaker?.notPermittedCalls ?? 0) > 0
                ? 'text-amber-700'
                : 'text-[#09090B]'
            }`}
          >
            {circuitBreaker?.notPermittedCalls ?? 0}
          </p>
        </div>
      </div>

      {/* Bulkhead Permit Meter */}
      <div className="mt-3.5">
        <BulkheadMeter
          available={bulkhead?.availableConcurrentCalls ?? 2}
          maxAllowed={bulkhead?.maxAllowedConcurrentCalls ?? 2}
          compact
        />
      </div>
    </div>
  );
};
