import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import type { ChatMessage, ResilienceSnapshot } from '../types/sentinel';
import { MarkdownMessage } from '../components/MarkdownMessage';
import { StatusBadge } from '../components/StatusBadge';
import { TelemetryCard } from '../components/TelemetryCard';

interface CommandCenterPageProps {
  conversationId: string;
  messages: ChatMessage[];
  isSending: boolean;
  onSendMessage: (text: string) => Promise<void>;
  onNewSession: () => void;
  resilience: ResilienceSnapshot;
  isPolling: boolean;
  onTogglePolling: () => void;
  onRefreshResilience: () => void;
}

const QUICK_PROMPTS = [
  'Check balance of ACC1001001',
  'Transfer ₹500 to ACC1001002 for utility',
  'Test high-value transfer (₹50,000)',
];

const SCENARIO_CARDS = [
  {
    title: 'Inspect Account Balance',
    prompt: 'Check balance of ACC1001001',
    route: 'Coordinator → coreLedgerMcp',
    expected: 'ALLOW',
    description: 'Read-only ledger query with pessimistic lock check.',
    icon: Wallet,
  },
  {
    title: 'Settle Utility Transfer',
    prompt: 'Transfer ₹500 to ACC1001002 for utility',
    route: 'Coordinator → fraudRiskMcp → coreLedgerMcp',
    expected: 'ALLOW',
    description: 'Low-value transfer cleared by velocity rules and settled.',
    icon: ShieldCheck,
  },
  {
    title: 'High-Value Escalation',
    prompt: 'Test high-value transfer (₹50,000)',
    route: 'Coordinator → fraudRiskMcp → HITL Queue',
    expected: 'REQUIRE_APPROVAL',
    description: 'Exceeds automated threshold; routes to Approvals Queue.',
    icon: ShieldAlert,
  },
];

function formatTime(iso: string): string {
  try {
    const cleaned = iso.replace(/\[.*\]$/, '');
    const d = new Date(cleaned);
    if (Number.isNaN(d.getTime())) return '--:--:--';
    return d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--:--';
  }
}

export const CommandCenterPage: React.FC<CommandCenterPageProps> = ({
  conversationId,
  messages,
  isSending,
  onSendMessage,
  onNewSession,
  resilience,
  isPolling,
  onTogglePolling,
  onRefreshResilience,
}) => {
  const [input, setInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  const handleChipClick = async (prompt: string) => {
    if (isSending) return;
    await onSendMessage(prompt);
  };

  const coreCb = resilience.circuitBreakers.coreLedgerMcp;
  const fraudCb = resilience.circuitBreakers.fraudRiskMcp;
  const coreBh = resilience.bulkheads.coreLedgerMcp;
  const fraudBh = resilience.bulkheads.fraudRiskMcp;
  const totalFreePermits =
    (coreBh?.availableConcurrentCalls ?? 2) + (fraudBh?.availableConcurrentCalls ?? 2);
  const totalMaxPermits =
    (coreBh?.maxAllowedConcurrentCalls ?? 2) + (fraudBh?.maxAllowedConcurrentCalls ?? 2);

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Left Pane (65%): AI Banking Agent Chat */}
      <section className="flex min-h-0 flex-1 flex-col border-b border-[#E4E4E7] bg-white lg:w-[65%] lg:flex-none lg:border-b-0 lg:border-r">
        {/* Chat Header */}
        <header className="flex items-center justify-between border-b border-[#E4E4E7] bg-white px-6 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-[#09090B]">
                Coordinator Agent Console
              </h2>
              <span className="rounded-md border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[10px] font-medium text-[#52525B]">
                Spring AI + MCP
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-[#71717A]">
              session: {conversationId}
            </p>
          </div>
          <button
            type="button"
            onClick={onNewSession}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:bg-[#FAFAFA]"
          >
            <Plus className="h-3.5 w-3.5" />
            New Session
          </button>
        </header>

        {/* Compact Executive KPI Strip */}
        <div className="grid grid-cols-3 divide-x divide-[#E4E4E7] border-b border-[#E4E4E7] bg-[#FAFAFA]">
          <div className="px-5 py-2.5">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
              Core Ledger Breaker
            </p>
            <div className="mt-1 flex items-center justify-between">
              <span className="tabular-nums font-mono text-xs font-semibold text-[#09090B]">
                {coreCb?.failureRate ?? '0.0%'} fail
              </span>
              <StatusBadge label={coreCb?.state ?? 'CLOSED'} showDot />
            </div>
          </div>
          <div className="px-5 py-2.5">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
              Fraud Risk Breaker
            </p>
            <div className="mt-1 flex items-center justify-between">
              <span className="tabular-nums font-mono text-xs font-semibold text-[#09090B]">
                {fraudCb?.failureRate ?? '0.0%'} fail
              </span>
              <StatusBadge label={fraudCb?.state ?? 'CLOSED'} showDot />
            </div>
          </div>
          <div className="px-5 py-2.5">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
              MCP Bulkhead Pool
            </p>
            <div className="mt-1 flex items-center justify-between">
              <span className="tabular-nums font-mono text-xs font-semibold text-[#09090B]">
                {totalFreePermits} / {totalMaxPermits} permits free
              </span>
              <span className="font-mono text-[10px] text-emerald-700">READY</span>
            </div>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-[#FAFAFA] px-6 py-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-center">
              <div className="mx-auto w-full max-w-2xl space-y-5">
                <div className="text-center">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#71717A]">
                    Deterministic Financial Guardrails
                  </p>
                  <h3 className="mt-1.5 text-lg font-semibold tracking-tight text-[#09090B]">
                    Orchestrate Ledger & Fraud MCP Tools
                  </h3>
                  <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-[#52525B]">
                    Select a scenario below or enter a custom banking instruction to trace live
                    Resilience4j circuit breakers, bulkhead permits, and W3C spans.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {SCENARIO_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.title}
                        type="button"
                        disabled={isSending}
                        onClick={() => handleChipClick(card.prompt)}
                        className="group flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[#09090B] hover:shadow-md disabled:opacity-50"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] text-[#09090B] transition group-hover:bg-[#09090B] group-hover:text-white">
                              <Icon className="h-4 w-4" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-[#A1A1AA] transition group-hover:text-[#09090B]" />
                          </div>
                          <h4 className="mt-3 text-xs font-semibold text-[#09090B]">
                            {card.title}
                          </h4>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#71717A]">
                            {card.description}
                          </p>
                        </div>

                        <div className="mt-4 space-y-2 border-t border-[#F4F4F5] pt-2.5">
                          <p className="truncate font-mono text-[10px] text-[#52525B]">
                            {card.route}
                          </p>
                          <StatusBadge label={card.expected} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#09090B] shadow-sm">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[82%] rounded-xl border px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                      isUser
                        ? 'border-[#09090B] bg-[#09090B] text-white'
                        : 'border-[#E4E4E7] bg-white text-[#09090B]'
                    }`}
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`tabular-nums font-mono text-[10px] uppercase tracking-wider ${
                          isUser ? 'text-zinc-400' : 'text-[#71717A]'
                        }`}
                      >
                        {isUser ? 'Operator' : 'Coordinator Agent'} • {formatTime(msg.timestamp)}
                        {msg.latencyMs !== undefined ? ` • ${msg.latencyMs}ms` : ''}
                        {msg.isMocked ? ' • preview' : ''}
                      </span>
                      {msg.detectedStatuses && msg.detectedStatuses.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {msg.detectedStatuses.map((status) => (
                            <StatusBadge key={status} label={status} showDot />
                          ))}
                        </div>
                      )}
                    </div>

                    {isUser ? (
                      <p className="text-sm leading-relaxed text-white">{msg.content}</p>
                    ) : (
                      <MarkdownMessage content={msg.content} />
                    )}
                  </div>

                  {isUser && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#09090B] text-white">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex items-center gap-3">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#09090B]">
                <Bot className="h-4 w-4" />
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#E4E4E7] bg-white px-4 py-2.5 text-xs font-medium text-[#09090B] shadow-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#09090B]" />
                <span>Orchestrating MCP tools...</span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Quick-Action Chips & Input Bar */}
        <div className="border-t border-[#E4E4E7] bg-white px-6 py-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isSending}
                onClick={() => handleChipClick(prompt)}
                className="rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1 text-xs font-medium text-[#52525B] transition hover:border-[#09090B] hover:bg-white hover:text-[#09090B] disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Instruct Sentinel Agent (e.g., Check balance of ACC1001001)..."
              disabled={isSending}
              className="flex-1 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-4 py-2.5 text-sm text-[#09090B] placeholder-[#A1A1AA] outline-none transition focus:border-[#09090B] focus:bg-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="inline-flex items-center gap-2 rounded-xl bg-[#09090B] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#27272A] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </section>

      {/* Right Pane (35%): Live Resilience Telemetry */}
      <aside className="flex min-h-0 flex-1 flex-col bg-[#FAFAFA] lg:w-[35%] lg:flex-none">
        <header className="flex items-center justify-between border-b border-[#E4E4E7] bg-white px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-[#09090B]">
              Live Resilience Telemetry
            </h2>
            <p className="text-[11px] text-[#71717A]">
              {isPolling ? 'Polling Actuator every 3s' : 'Polling paused'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePolling}
              title={isPolling ? 'Pause live polling' : 'Resume live polling'}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#09090B] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:bg-[#FAFAFA]"
            >
              {isPolling ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-amber-600" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onRefreshResilience}
              title="Refresh now"
              className="rounded-lg border border-[#E4E4E7] bg-white p-1.5 text-[#52525B] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:bg-[#FAFAFA] hover:text-[#09090B]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <TelemetryCard
            title="coreLedgerMcp"
            subtitle="Accounts & Settlement (:8080)"
            circuitBreaker={resilience.circuitBreakers.coreLedgerMcp}
            bulkhead={resilience.bulkheads.coreLedgerMcp}
          />
          <TelemetryCard
            title="fraudRiskMcp"
            subtitle="Velocity & Anomaly (:8083)"
            circuitBreaker={resilience.circuitBreakers.fraudRiskMcp}
            bulkhead={resilience.bulkheads.fraudRiskMcp}
          />

          {/* Mini Scrollable Recent Resilience Events Feed */}
          <div className="rounded-xl border border-[#E4E4E7] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                Recent Resilience Events
              </h3>
              <span className="tabular-nums font-mono text-[10px] text-[#A1A1AA]">
                {resilience.events.length} events
              </span>
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {resilience.events.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#71717A]">
                  No Resilience4j events recorded yet.
                </p>
              ) : (
                resilience.events.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#09090B]">
                          {evt.source}
                        </span>
                        <StatusBadge label={evt.type} />
                      </div>
                      {evt.detail && (
                        <p className="mt-1 truncate font-mono text-[10px] text-[#71717A]">
                          {evt.detail}
                        </p>
                      )}
                    </div>
                    <span className="tabular-nums shrink-0 font-mono text-[10px] text-[#71717A]">
                      {formatTime(evt.creationTime)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
