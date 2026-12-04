import React from 'react';
import { ArrowLeft, Menu, Moon, Sun } from 'lucide-react';

/**
 * Slim top bar inside the Control Plane with mobile menu toggle, Home navigation,
 * Dark/Light toggle, and WS telemetry badge.
 */
export default function HeaderBar({ liveConnected, theme, toggleTheme, onGoHome, onOpenMobile }) {
  return (
    <header className="sticky top-0 z-20 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenMobile}
          className="md:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
          aria-label="Open navigation"
        >
          <Menu className="w-4 h-4" />
        </button>
        <button
          onClick={onGoHome}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">Home</span>
        </button>
      </div>

      <div className="flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full border ${
            liveConnected
              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
            }`}
          />
          {liveConnected ? 'WS Live' : 'HTTP'}
        </span>

        <button
          onClick={toggleTheme}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition"
          title="Toggle Dark / Light theme"
        >
          {theme === 'dark' ? (
            <Sun className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-slate-600" />
          )}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </div>
    </header>
  );
}
