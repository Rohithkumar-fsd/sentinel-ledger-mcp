import React from 'react';
import {
  Activity,
  GitBranch,
  ShieldAlert,
  ShieldCheck,
  TerminalSquare,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { HealthStatus, NavTab } from '../types/sentinel';
import { BACKEND_DISPLAY_URL } from '../services/api';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  pendingApprovalsCount: number;
  health: HealthStatus;
  isMockFallback: boolean;
  useMockMode: boolean;
  onToggleMockMode: () => void;
}

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  pendingApprovalsCount,
  health,
  isMockFallback,
  useMockMode,
  onToggleMockMode,
}) => {
  const navItems: NavItem[] = [
    { id: 'command-center', label: 'Command Center', icon: TerminalSquare },
    {
      id: 'approvals',
      label: 'Approvals Queue',
      icon: ShieldAlert,
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
    },
    { id: 'resilience', label: 'Resilience & Health', icon: Activity },
    { id: 'trace-outbox', label: 'Trace & Outbox', icon: GitBranch },
  ];

  const isUp = health.status === 'UP' && !isMockFallback;

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-[#E4E4E7] bg-white">
      {/* Brand Header */}
      <div className="flex items-center gap-3 border-b border-[#E4E4E7] px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#09090B] text-white shadow-sm">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-[13px] font-semibold tracking-tight text-[#09090B]">
            Sentinel Ledger
          </h1>
          <p className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#71717A]">
            MCP Control Plane
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary Navigation">
        <p className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-widest text-[#A1A1AA]">
          Platform
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`group flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-all ${
                isActive
                  ? 'bg-[#09090B] text-white shadow-sm'
                  : 'text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-[#71717A] group-hover:text-[#09090B]'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`tabular-nums rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    isActive
                      ? 'bg-white text-[#09090B]'
                      : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Connection & Demo Fallback Controls */}
      <div className="space-y-2.5 border-t border-[#E4E4E7] p-3.5">
        <div className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2">
          <div>
            <p className="text-[11px] font-medium text-[#09090B]">Preview Fallback</p>
            <p className="text-[10px] text-[#71717A]">Mock if offline</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={useMockMode}
            onClick={onToggleMockMode}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${
              useMockMode
                ? 'border-[#09090B] bg-[#09090B]'
                : 'border-zinc-300 bg-zinc-200'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                useMockMode ? 'translate-x-4' : 'translate-x-0.5'
              } mt-[1px]`}
            />
          </button>
        </div>

        {/* Live Connection Pill */}
        <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isUp ? (
                <Wifi className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-amber-600" />
              )}
              <span className="text-xs font-medium text-[#09090B]">
                {isUp ? 'Coordinator Live' : isMockFallback ? 'Preview Mode' : 'Offline'}
              </span>
            </div>
            <span className="relative flex h-2 w-2">
              {isUp && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isUp
                    ? 'bg-emerald-600'
                    : isMockFallback
                      ? 'bg-amber-500'
                      : 'bg-rose-600'
                }`}
              />
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[10px] text-[#71717A]">
            {BACKEND_DISPLAY_URL}
          </p>
        </div>
      </div>
    </aside>
  );
};
