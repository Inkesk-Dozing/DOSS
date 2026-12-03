import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Folder,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { formatBytes } from '../api.js';

/**
 * Admin Console supporting Users & Nodes, Storage Tree Explorer, and Live Audit Logs views.
 */
export default function AdminConsole({
  section = 'all',
  newNodeId,
  setNewNodeId,
  newNodeAddr,
  setNewNodeAddr,
  onRegisterNode,
  allUsers,
  onIncreaseQuota,
  storageTree,
  onRefreshTree,
  expandedUsers,
  setExpandedUsers,
  expandedBuckets,
  setExpandedBuckets,
  onPreview,
  onVerify,
  onDownload,
  onDeleteObject,
  auditLogs,
}) {
  const showUsersAndNodes = section === 'all' || section === 'admin';
  const showTree = section === 'all' || section === 'tree';
  const showLogs = section === 'all' || section === 'logs';

  return (
    <div className="space-y-6 animate-fade-in">
      {showUsersAndNodes && (
        <>
          <div className="doss-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Register Storage Node
            </h3>
            <form onSubmit={onRegisterNode} className="flex flex-wrap gap-3">
              <input
                value={newNodeId}
                onChange={(e) => setNewNodeId(e.target.value)}
                placeholder="node-4"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                required
              />
              <input
                value={newNodeAddr}
                onChange={(e) => setNewNodeAddr(e.target.value)}
                placeholder="127.0.0.1:50054"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                required
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer transition"
              >
                Register Node
              </button>
            </form>
          </div>

          <div className="doss-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Tenants &amp; Storage Quotas
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Email</th>
                    <th className="py-2">Role</th>
                    <th className="py-2">Used</th>
                    <th className="py-2">Quota</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                      <td className="py-2.5 font-medium text-slate-800 dark:text-slate-100">
                        {u.email}
                      </td>
                      <td className="py-2.5 font-mono text-slate-500 dark:text-slate-400">
                        {u.role}
                      </td>
                      <td className="py-2.5 font-mono text-slate-600 dark:text-slate-300">
                        {formatBytes(u.used_bytes || 0)}
                      </td>
                      <td className="py-2.5 font-mono text-slate-600 dark:text-slate-300">
                        {formatBytes(u.quota_bytes)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => onIncreaseQuota(u)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer transition"
                        >
                          +1 GiB
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

            {showTree && (
        <div className="doss-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Tenant Storage Tree Explorer
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Expand any tenant to inspect their buckets and uploaded objects
              </p>
            </div>
            <button
              onClick={onRefreshTree}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition"
            >
              Refresh Tree
            </button>
          </div>
          <div className="space-y-2">
            {storageTree.map((u) => {
              const uOpen = Boolean(expandedUsers[u.id]);
              return (
                <div
                  key={u.id}
                  className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedUsers((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                    }
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-slate-100/70 dark:hover:bg-slate-800/60 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2">
                      {uOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {u.email}
                      </span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        {u.role}
                      </span>
                    </div>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {u.buckets.length} buckets · {formatBytes(u.used_bytes)} / {formatBytes(u.quota_bytes)}
                    </span>
                  </button>

                  {uOpen && (
                    <div className="pl-7 pr-3 pb-3 space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-2 bg-white dark:bg-zinc-950/60">
                      {u.buckets.length === 0 ? (
                        <p className="text-xs text-slate-400 pl-2">No buckets</p>
                      ) : (
                        u.buckets.map((b) => {
                          const bOpen = Boolean(expandedBuckets[b.id]);
                          return (
                            <div
                              key={b.id}
                              className="rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedBuckets((prev) => ({
                                    ...prev,
                                    [b.id]: !prev[b.id],
                                  }))
                                }
                                className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <div className="flex items-center gap-2">
                                  {bOpen ? (
                                    <ChevronDown className="w-3 h-3 text-slate-400" />
                                  ) : (
                                    <ChevronRight className="w-3 h-3 text-slate-400" />
                                  )}
                                  <Folder className="w-3.5 h-3.5 text-amber-500" />
                                  <span className="font-mono text-slate-800 dark:text-slate-100">
                                    {b.name}
                                  </span>
                                </div>
                                <span className="font-mono text-slate-500 dark:text-slate-400">
                                  {b.objects.length} objects · {formatBytes(b.used_bytes)}
                                </span>
                              </button>

                              {bOpen && (
                                <div className="pl-7 pr-2 pb-2 space-y-1">
                                  {b.objects.length === 0 ? (
                                    <p className="text-[11px] text-slate-400 py-1">Empty bucket</p>
                                  ) : (
                                    b.objects.map((o) => (
                                      <div
                                        key={o.id}
                                        className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-slate-800 text-[11px]"
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                                          <span className="truncate text-slate-800 dark:text-slate-100 font-medium">
                                            {o.key}
                                          </span>
                                          <span className="font-mono text-slate-400">
                                            {formatBytes(o.size_bytes)} · {o.chunk_count}c/RF={o.replication_factor}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            onClick={() => onPreview(o)}
                                            className="p-1 hover:bg-sky-50 dark:hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 rounded cursor-pointer"
                                            title="Preview file"
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => onVerify(o)}
                                            className="p-1 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded cursor-pointer"
                                            title="Verify integrity"
                                          >
                                            <ShieldCheck className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => onDownload(o)}
                                            className="p-1 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded cursor-pointer"
                                            title="Download"
                                          >
                                            <Download className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => onDeleteObject(o.id)}
                                            className="p-1 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded cursor-pointer"
                                            title="Delete"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

          {showLogs && (
            <div className="doss-card rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Live Cluster Audit Logs
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Chronological cluster operations streamed via EventEmitter &amp; Socket.IO
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    {auditLogs.length} events
                  </span>
                </div>
                <div className="space-y-1.5 max-h-[65vh] overflow-y-auto text-xs">
                  {auditLogs.map((l) => (
                    <div
                      key={l.id}
                      className="flex justify-between gap-4 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                    >
                      <div>
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                          {l.action}
                        </span>{' '}
                        <span className="text-slate-500 dark:text-slate-400">by {l.actor_email}</span> —{' '}
                        <span className="text-slate-700 dark:text-slate-200">{l.details}</span>
                      </div>
                      <span className="text-slate-400 font-mono shrink-0">
                        {new Date(l.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
      )}
        </div>
        );
}
