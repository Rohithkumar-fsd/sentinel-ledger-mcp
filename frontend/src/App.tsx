import React, { useCallback, useEffect, useState } from 'react';
import type {
  ApprovalItem,
  ChatMessage,
  NavTab,
  ResilienceSnapshot,
  TraceLogEntry,
} from './types/sentinel';
import {
  extractStatusKeywords,
  fetchResilienceSnapshot,
  sendAgentChat,
} from './services/api';
import {
  INITIAL_APPROVALS,
  INITIAL_TRACE_LOGS,
  getMockResilienceSnapshot,
} from './services/mockData';
import { Sidebar } from './components/Sidebar';
import { CommandCenterPage } from './pages/CommandCenterPage';
import { ApprovalsQueuePage } from './pages/ApprovalsQueuePage';
import { ResilienceHealthPage } from './pages/ResilienceHealthPage';
import { TraceOutboxPage } from './pages/TraceOutboxPage';

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `conv-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `conv-${Math.random().toString(36).slice(2, 10)}`;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('command-center');
  const [conversationId, setConversationId] = useState<string>(createSessionId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);

  const [useMockMode, setUseMockMode] = useState(true);
  const [isPolling, setIsPolling] = useState(true);
  const [resilience, setResilience] = useState<ResilienceSnapshot>(
    getMockResilienceSnapshot
  );

  const [approvals, setApprovals] = useState<ApprovalItem[]>(INITIAL_APPROVALS);
  const [traceLogs, setTraceLogs] = useState<TraceLogEntry[]>(INITIAL_TRACE_LOGS);

  const refreshResilience = useCallback(async () => {
    const snapshot = await fetchResilienceSnapshot(useMockMode);
    setResilience(snapshot);
  }, [useMockMode]);

  useEffect(() => {
    refreshResilience();
  }, [refreshResilience]);

  useEffect(() => {
    if (!isPolling) return;
    const timer = window.setInterval(() => {
      refreshResilience();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isPolling, refreshResilience]);

  const handleNewSession = () => {
    setConversationId(createSessionId());
    setMessages([]);
  };

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
      conversationId,
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);

    const idempotencyKey = `idem-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    const traceId = Array.from({ length: 32 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');

    try {
      const result = await sendAgentChat(
        { conversationId, message: text },
        useMockMode
      );
      const replyText = result.data.response;
      const detectedStatuses = extractStatusKeywords(replyText);

      const agentMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'agent',
        content: replyText,
        timestamp: new Date().toISOString(),
        conversationId,
        latencyMs: result.latencyMs,
        detectedStatuses,
        isMocked: result.isMocked,
      };

      setMessages((prev) => [...prev, agentMsg]);

      const primaryStatus = detectedStatuses[0] ?? 'COMPLETED';
      setTraceLogs((prev) => [
        {
          id: `tr-${Date.now()}`,
          timestamp: new Date().toISOString(),
          operation: 'POST /api/v1/agent/chat',
          conversationId,
          idempotencyKey,
          traceId,
          status: primaryStatus,
          latencyMs: result.latencyMs,
          summary: text,
        },
        ...prev,
      ]);

      if (detectedStatuses.includes('REQUIRE_APPROVAL')) {
        const newTransferId = `TXN-${Math.floor(10000 + Math.random() * 89999)}`;
        setApprovals((prev) => [
          {
            transferId: newTransferId,
            sourceAccount: 'ACC1001001',
            targetAccount: 'ACC1001002',
            amountInr: 50000,
            riskReason: 'Escalated during live Coordinator Agent orchestration',
            trigger: 'High Fraud Score',
            status: 'REQUIRE_APPROVAL',
            idempotencyKey,
            conversationId,
            createdAt: new Date().toISOString(),
            fraudScore: 0.84,
            payload: {
              conversationId,
              prompt: text,
              agentDecision: 'REQUIRE_APPROVAL',
            },
          },
          ...prev,
        ]);
      }

      refreshResilience();
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Unable to reach coordinator-agent';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-err`,
          role: 'agent',
          content: `**SERVICE_UNAVAILABLE**\n\nFailed to reach \`coordinator-agent\` (${errMsg}). Enable **Preview Fallback** in the sidebar to test offline, or start \`coordinator-agent\` on port \`8082\`.`,
          timestamp: new Date().toISOString(),
          conversationId,
          detectedStatuses: ['SERVICE_UNAVAILABLE'],
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleApprove = (transferId: string) => {
    setApprovals((prev) =>
      prev.map((item) =>
        item.transferId === transferId ? { ...item, status: 'APPROVED' } : item
      )
    );
    setTraceLogs((prev) => [
      {
        id: `tr-appr-${Date.now()}`,
        timestamp: new Date().toISOString(),
        operation: `APPROVAL ${transferId}`,
        conversationId,
        idempotencyKey: `idem-appr-${transferId.toLowerCase()}`,
        traceId: Array.from({ length: 32 }, () =>
          Math.floor(Math.random() * 16).toString(16)
        ).join(''),
        status: 'ALLOW',
        latencyMs: 38,
        summary: `Operator approved escalated transfer ${transferId}`,
      },
      ...prev,
    ]);
  };

  const handleReject = (transferId: string) => {
    setApprovals((prev) =>
      prev.map((item) =>
        item.transferId === transferId ? { ...item, status: 'REJECTED' } : item
      )
    );
    setTraceLogs((prev) => [
      {
        id: `tr-rej-${Date.now()}`,
        timestamp: new Date().toISOString(),
        operation: `REJECT ${transferId}`,
        conversationId,
        idempotencyKey: `idem-rej-${transferId.toLowerCase()}`,
        traceId: Array.from({ length: 32 }, () =>
          Math.floor(Math.random() * 16).toString(16)
        ).join(''),
        status: 'BLOCK',
        latencyMs: 22,
        summary: `Operator rejected escalated transfer ${transferId}`,
      },
      ...prev,
    ]);
  };

  const pendingApprovalsCount = approvals.filter(
    (a) => a.status === 'REQUIRE_APPROVAL'
  ).length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#FAFAFA] text-[#09090B]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        pendingApprovalsCount={pendingApprovalsCount}
        health={resilience.health}
        isMockFallback={resilience.isMockFallback}
        useMockMode={useMockMode}
        onToggleMockMode={() => setUseMockMode((prev) => !prev)}
      />

      <main className="min-w-0 flex-1 overflow-hidden">
        {activeTab === 'command-center' && (
          <CommandCenterPage
            conversationId={conversationId}
            messages={messages}
            isSending={isSending}
            onSendMessage={handleSendMessage}
            onNewSession={handleNewSession}
            resilience={resilience}
            isPolling={isPolling}
            onTogglePolling={() => setIsPolling((prev) => !prev)}
            onRefreshResilience={refreshResilience}
          />
        )}

        {activeTab === 'approvals' && (
          <ApprovalsQueuePage
            approvals={approvals}
            onApprove={handleApprove}
            onReject={handleReject}
          />
        )}

        {activeTab === 'resilience' && (
          <ResilienceHealthPage
            resilience={resilience}
            useMockMode={useMockMode}
            onRefresh={refreshResilience}
          />
        )}

        {activeTab === 'trace-outbox' && <TraceOutboxPage logs={traceLogs} />}
      </main>
    </div>
  );
};

export default App;
