import React from 'react';
import {
  Activity,
  Database,
  FileText,
  FolderTree,
  HardDrive,
  Layers,
  LayoutDashboard,
  LogOut,
  Server,
  Users,
} from 'lucide-react';

/**
 * Clean left navigation sidebar grouped by Storage, Cluster, and Admin sections,
 * with signed-in user info and sign-out action anchored at the bottom.
 */
export default function Sidebar({ user, tab, setTab, onLogout }) {
  const storageNav = [
    ['overview', 'Overview', LayoutDashboard],
    ['drive', 'Object Drive', HardDrive],
    ['usage', 'Storage Usage', Database],
  ];

  const clusterNav = [
    ['cluster', 'Node Health', Server],
    ...(user.role === 'admin' ? [['logs', 'Audit Logs', FileText]] : []),
  ];

  const adminNav =
    user.role === 'admin'
      ? [
          ['admin', 'Users & Nodes', Users],
          ['tree', 'Storage Tree', FolderTree],
        ]
      : [];

  const renderGroup = (title, items) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-5">
        <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {title}
        </p>
        <div className="space-y-0.5">
          {items.map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <aside className="w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-zinc-950 flex flex-col justify-between min-h-screen sticky top-0 h-screen">
      <div className="p-4 overflow-y-auto">
        <div className="flex items-center gap-2.5 px-2 mb-6">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <Layers className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">
            DOSS
          </span>
        </div>

        {renderGroup('Storage', storageNav)}
        {renderGroup('Cluster', clusterNav)}
        {renderGroup('Admin', adminNav)}
      </div>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        <div className="px-2.5 py-2 mb-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {user.email}
          </p>
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {user.role}
          </p>
        </div>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
