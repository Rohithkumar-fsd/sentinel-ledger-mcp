import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ApprovalItem } from '../types/sentinel';
import { StatusBadge } from '../components/StatusBadge';

interface ApprovalsQueuePageProps {
  approvals: ApprovalItem[];
  onApprove: (transferId: string) => void;
  onReject: (transferId: string) => void;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export const ApprovalsQueuePage: React.FC<ApprovalsQueuePageProps> = ({
  approvals,
  onApprove,
  onReject,
}) => {
  const [selectedItem, setSelectedItem] = useState<ApprovalItem | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pendingCount = approvals.filter((a) => a.status === 'REQUIRE_APPROVAL').length;

  const handleCopy = async (value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(value);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const activeDrawerItem = selectedItem
    ? approvals.find((a) => a.transferId === selectedItem.transferId) ?? selectedItem
    : null;

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#FAFAFA]">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-[#E4E4E7] bg-white px-6 py-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-[#09090B]">
              Human-in-the-Loop Approvals Queue
            </h2>
            <StatusBadge
              label={`${pendingCount} PENDING`}
              showDot
              pulse={pendingCount > 0}
            />
          </div>
          <p className="mt-0.5 text-xs text-[#71717A]">
            Escalated transactions flagged by fraud velocity rules or fail-closed circuit breaker fallbacks.
          </p>
        </div>
      </header>

      {/* Table */}
      <div className="flex-1 overflow-auto p-6">
        <div className="overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-[0_1px_2px_rgba(10,37,64,0.04)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                <th className="px-4 py-3">Transfer ID</th>
                <th className="px-4 py-3">Source → Target</th>
                <th className="px-4 py-3">Amount (INR)</th>
                <th className="px-4 py-3">Risk Reason / Trigger</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8EE]">
              {approvals.map((item) => {
                const isPending = item.status === 'REQUIRE_APPROVAL';
                return (
                  <tr
                    key={item.transferId}
                    onClick={() => setSelectedItem(item)}
                    className="cursor-pointer transition hover:bg-[#FAFAFA]"
                  >
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#09090B]">
                      {item.transferId}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 font-mono text-xs text-[#52525B]">
                        <span>{item.sourceAccount}</span>
                        <ArrowRight className="h-3 w-3 text-[#8792A2]" />
                        <span>{item.targetAccount}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#09090B]">
                      {formatInr(item.amountInr)}
                    </td>
                    <td className="max-w-xs px-4 py-3.5">
                      <span className="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                        {item.trigger}
                      </span>
                      <p className="mt-1 truncate text-xs text-[#71717A]">
                        {item.riskReason}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge label={item.status} showDot />
                    </td>
                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isPending ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onApprove(item.transferId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#09090B] px-2.5 py-1 text-xs font-medium text-white transition hover:bg-[#1A365D]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onReject(item.transferId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-[#8792A2]">
                          Reviewed
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over Detail Drawer */}
      {activeDrawerItem && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#09090B]/20 backdrop-blur-[1px]">
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[#E4E4E7] bg-white shadow-2xl"
            role="dialog"
            aria-label="Transfer Approval Details"
          >
            <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                <h3 className="font-mono text-sm font-semibold text-[#09090B]">
                  {activeDrawerItem.transferId}
                </h3>
                <StatusBadge label={activeDrawerItem.status} showDot />
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-lg p-1 text-[#71717A] hover:bg-[#FAFAFA] hover:text-[#09090B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#71717A]">
                  Transfer Amount
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#09090B]">
                  {formatInr(activeDrawerItem.amountInr)}
                </p>
                <div className="mt-3 flex items-center gap-2 font-mono text-xs text-[#52525B]">
                  <span>{activeDrawerItem.sourceAccount}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#09090B]" />
                  <span>{activeDrawerItem.targetAccount}</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#52525B]">
                    Idempotency Key
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeDrawerItem.idempotencyKey)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#09090B] hover:underline"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedKey === activeDrawerItem.idempotencyKey ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="break-all rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-[#09090B]">
                  {activeDrawerItem.idempotencyKey}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[#52525B]">
                  Risk Evaluation
                </span>
                <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3 text-xs text-[#52525B]">
                  <p className="font-semibold text-amber-800">
                    {activeDrawerItem.trigger} (Score: {activeDrawerItem.fraudScore})
                  </p>
                  <p className="mt-1 leading-relaxed text-[#71717A]">
                    {activeDrawerItem.riskReason}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[#52525B]">
                  Full Transfer Payload
                </span>
                <pre className="overflow-x-auto rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3 font-mono text-[11px] leading-relaxed text-[#09090B]">
                  {JSON.stringify(activeDrawerItem.payload, null, 2)}
                </pre>
              </div>
            </div>

            {activeDrawerItem.status === 'REQUIRE_APPROVAL' && (
              <div className="flex items-center gap-3 border-t border-[#E4E4E7] p-4">
                <button
                  type="button"
                  onClick={() => onApprove(activeDrawerItem.transferId)}
                  className="flex-1 rounded-lg bg-[#09090B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1A365D]"
                >
                  Approve & Settle
                </button>
                <button
                  type="button"
                  onClick={() => onReject(activeDrawerItem.transferId)}
                  className="flex-1 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  Reject Transfer
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
