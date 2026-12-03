import React from 'react';
import { Database, HardDrive, Layers, LogOut, Server, Users } from 'lucide-react';

/**
 * Frosted top navigation bar providing tab switching, WebSocket telemetry badge, and session controls.
 */
export default function HeaderBar({ user, tab, setTab, liveConnected, onLogout }) {
  const navItems = [
    ['drive', 'Object Drive', HardDrive],
    ['usage', 'Storage Usage', Database],
    ['cluster', 'Node Health', Server],
    ...(user.role === 'admin' ? [['admin', 'Admin Console', Users]] : []),
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/80 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-sm shadow-indigo-600/20">
          <Layers className="w-4 h-4" />
        </div>
        <span className="font-bold text-base tracking-tight text-slate-900">DOSS</span>
        <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
          {user.role}
        </span>
      </div>

      <nav className="flex items-center gap-1 bg-slate-100/90 border border-slate-200/80 p-1 rounded-xl">
        {navItems.map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              tab === id
                ? 'bg-white text-indigo-600 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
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
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-100 text-slate-600 border-slate-200'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
            }`}
          />
          {liveConnected ? 'WS Live' : 'HTTP'}
        </span>
        <span className="text-xs text-slate-600 font-medium hidden md:inline">{user.email}</span>
        <button
          onClick={onLogout}
          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
