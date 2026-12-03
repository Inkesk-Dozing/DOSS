import React from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { formatBytes } from '../api.js';

/**
 * Storage Node Health Monitor showing live gRPC node heartbeats, latency, and capacity.
 */
export default function ClusterMonitor({ nodes, isAdmin, onRunHealthCheck }) {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="doss-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2 text-slate-900 dark:text-white">
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-pulse" />
            Storage Node Health Monitor
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time heartbeat telemetry across distributed gRPC storage nodes
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={onRunHealthCheck}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer transition shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Run Heartbeat Sweep
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {nodes.map((n) => {
          const pct =
            n.capacity_bytes > 0
              ? Math.min(100, (n.used_bytes / n.capacity_bytes) * 100)
              : 0;
          const healthy = n.status === 'HEALTHY';
          return (
            <div key={n.node_id} className="doss-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-sm text-slate-900 dark:text-white">
                  {n.node_id}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full border ${
                    healthy
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      healthy ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                    }`}
                  />
                  {n.status}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 mb-4">{n.grpc_addr}</p>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-3">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono">
                <div>Chunks: {n.chunk_count}</div>
                <div>RTT: {n.latency_ms >= 0 ? `${n.latency_ms}ms` : 'N/A'}</div>
                <div>Used: {formatBytes(n.used_bytes)}</div>
                <div>Cap: {formatBytes(n.capacity_bytes)}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
