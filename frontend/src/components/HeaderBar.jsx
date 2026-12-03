import React from 'react';
import { Database, HardDrive, Layers, LogOut, Server, Users } from 'lucide-react';

/**
 * Dark top command bar providing navigation tabs, WebSocket telemetry badge, and user session controls.
 */
export default function HeaderBar({ user, tab, setTab, liveConnected, onLogout }) {
  const navItems = [
    ['drive', 'Object Drive', HardDrive],
    ['usage', 'Storage Usage', Database],
    ['cluster', 'Node Health', Server],
    ...(user.role === 'admin' ? [['admin', 'Admin Console', Users]] : []),
  ];

  return (
    <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur-xl border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
          <Layers className="w-4 h-4" />
        </div>
        <span className="font-semibold text-base tracking-tight text-white">DOSS</span>
        <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/25">
          {user.role}
        </span>
      </div>

      <nav className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-1 rounded-xl">
        {navItems.map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              tab === id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </nav>

      <div className="flex items-center gap-3">
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full border ${
            liveConnected
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-900 text-slate-400 border-slate-700'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              liveConnected ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
            }`}
          />
          {liveConnected ? 'WS Live' : 'HTTP'}
        </span>
        <span className="text-xs text-slate-300 hidden md:inline">{user.email}</span>
        <button
          onClick={onLogout}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
