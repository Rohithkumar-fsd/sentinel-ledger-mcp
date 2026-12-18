import React from 'react';

type BadgeVariant = 'emerald' | 'amber' | 'rose' | 'indigo' | 'slate';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  indigo: 'bg-slate-100 text-[#0A2540] border-slate-300',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  emerald: 'bg-emerald-600',
  amber: 'bg-amber-600',
  rose: 'bg-rose-600',
  indigo: 'bg-[#0A2540]',
  slate: 'bg-slate-500',
};

export function resolveStatusVariant(status: string): BadgeVariant {
  const normalized = status.toUpperCase();
  if (
    normalized === 'CLOSED' ||
    normalized === 'ALLOW' ||
    normalized === 'ACTIVE' ||
    normalized === 'APPROVED' ||
    normalized === 'UP' ||
    normalized === 'SETTLED' ||
    normalized === 'PERMITTED' ||
    normalized === 'COMPLETED' ||
    normalized === 'SUCCESS' ||
    normalized === 'CALL_PERMITTED'
  ) {
    return 'emerald';
  }
  if (
    normalized === 'HALF_OPEN' ||
    normalized === 'REQUIRE_APPROVAL' ||
    normalized === 'DEGRADED' ||
    normalized === 'STATE_TRANSITION'
  ) {
    return 'amber';
  }
  if (
    normalized === 'OPEN' ||
    normalized === 'FORCED_OPEN' ||
    normalized === 'BLOCK' ||
    normalized === 'REJECTED' ||
    normalized === 'SERVICE_UNAVAILABLE' ||
    normalized === 'DOWN' ||
    normalized === 'OFFLINE' ||
    normalized === 'CALL_REJECTED' ||
    normalized === 'ERROR'
  ) {
    return 'rose';
  }
  if (normalized === 'METRICS_ONLY' || normalized === 'DISABLED') {
    return 'indigo';
  }
  return 'slate';
}

interface StatusBadgeProps {
  label: string;
  showDot?: boolean;
  pulse?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  showDot = false,
  pulse = false,
  className = '',
}) => {
  const variant = resolveStatusVariant(label);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tracking-tight ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {showDot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && (
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${DOT_CLASSES[variant]}`}
            />
          )}
          <span
            className={`relative inline-flex h-1.5 w-1.5 rounded-full ${DOT_CLASSES[variant]}`}
          />
        </span>
      )}
      {label}
    </span>
  );
};
