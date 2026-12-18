import React, { useState } from 'react';
import { Check, Copy, ExternalLink, GitBranch } from 'lucide-react';
import type { TraceLogEntry } from '../types/sentinel';
import { ZIPKIN_URL } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';

interface TraceOutboxPageProps {
  logs: TraceLogEntry[];
}

export const TraceOutboxPage: React.FC<TraceOutboxPageProps> = ({ logs }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#FAFAFA]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] bg-white px-6 py-4">
        <div>
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#09090B]" />
            <h2 className="text-base font-semibold text-[#09090B]">
              Trace & Outbox Log
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#71717A]">
            W3C traceparent correlation across coordinator-agent, fraud-risk-mcp, and core-ledger-mcp.
          </p>
        </div>

        <a
          href={ZIPKIN_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-[#09090B] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1A365D]"
        >
          <span>Open Zipkin (:9411)</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </header>

      <div className="flex-1 overflow-auto p-6">
        <div className="overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-[0_1px_2px_rgba(10,37,64,0.04)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Operation</th>
                <th className="px-4 py-3">Conversation ID</th>
                <th className="px-4 py-3">Idempotency Key</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8EE]">
              {logs.map((entry) => (
                <tr key={entry.id} className="transition hover:bg-[#FAFAFA]">
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-[#71717A]">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-mono text-xs font-medium text-[#09090B]">
                      {entry.operation}
                    </p>
                    <p className="mt-0.5 max-w-md truncate text-[11px] text-[#71717A]">
                      {entry.summary}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(`conv-${entry.id}`, entry.conversationId)}
                      className="inline-flex items-center gap-1.5 rounded border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-1 font-mono text-[11px] text-[#09090B] transition hover:border-[#0A2540]"
                      title="Copy conversationId"
                    >
                      <span className="max-w-[130px] truncate">{entry.conversationId}</span>
                      {copiedId === `conv-${entry.id}` ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3 text-[#8792A2]" />
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(`idem-${entry.id}`, entry.idempotencyKey)}
                      className="inline-flex items-center gap-1.5 rounded border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-1 font-mono text-[11px] text-[#52525B] transition hover:border-[#0A2540]"
                      title="Copy idempotencyKey"
                    >
                      <span className="max-w-[150px] truncate">{entry.idempotencyKey}</span>
                      {copiedId === `idem-${entry.id}` ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3 text-[#8792A2]" />
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge label={entry.status} showDot />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-medium text-[#09090B]">
                    {entry.latencyMs} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
