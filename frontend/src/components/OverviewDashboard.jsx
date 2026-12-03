import React from 'react';
import {
  Activity,
  CheckCircle2,
  Folder,
  HardDrive,
  Plus,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { formatBytes } from '../api.js';
import ChunkPipelineVisualizer from './ChunkPipelineVisualizer.jsx';

/**
 * DOJS-inspired Control Plane Overview: Welcome banner, Recent Objects,
 * Storage Buckets quick-select, and Live gRPC Storage Nodes summary.
 */
export default function OverviewDashboard({
  buckets,
  objects,
  nodes,
  usage,
  onNavigate,
  onSelectBucket,
  onVerify,
}) {
  const healthyCount = nodes.filter((n) => n.status === 'HEALTHY').length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Welcome Banner */}
      <div className="doss-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 rounded-full mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Welcome to DOSS
          </span>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Store, replicate, and verify objects across gRPC nodes
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {healthyCount} of {nodes.length || 3} storage nodes online ·{' '}
            {usage ? `${formatBytes(usage.used_bytes)} used of ${formatBytes(usage.quota_bytes)}` : 'Cluster ready'}
          </p>
        </div>
        <button
          onClick={() => onNavigate('drive')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          Upload Object
        </button>
      </div>

      {/* Live Chunking & Replication Pipeline */}
      <ChunkPipelineVisualizer nodes={nodes} uploading={false} uploadPct={0} activeFile={null} />

      {/* 2-Column Overview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Recent Objects */}
        <div className="lg:col-span-7 doss-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Objects</h2>
            <button
              onClick={() => onNavigate('drive')}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View all →
            </button>
          </div>
          {objects.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No objects uploaded yet. Open Object Drive to upload your first file.
            </div>
          ) : (
            <div className="space-y-2">
              {objects.slice(0, 6).map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {o.key}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {formatBytes(o.size_bytes)} · {o.chunk_count}c / RF={o.replication_factor} ·{' '}
                      {o.sha256.slice(0, 10)}...
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                      <CheckCircle2 className="w-3 h-3" />
                      Replicated
                    </span>
                    <button
                      onClick={() => onVerify(o)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Buckets & Nodes */}
        <div className="lg:col-span-5 space-y-5">
          <div className="doss-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Folder className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Your Buckets
              </h2>
              <button
                onClick={() => onNavigate('drive')}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            <div className="space-y-2">
              {buckets.slice(0, 4).map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    onSelectBucket(b);
                    onNavigate('drive');
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-blue-300 dark:hover:border-blue-700 text-xs cursor-pointer transition"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-100">{b.name}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                    {b.visibility || 'private'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="doss-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Server className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Storage Nodes
              </h2>
              <button
                onClick={() => onNavigate('cluster')}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Inspect
              </button>
            </div>
            <div className="space-y-2">
              {nodes.map((n) => (
                <div
                  key={n.node_id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-xs"
                >
                  <div>
                    <p className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {n.node_id}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400">{n.grpc_addr}</p>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      n.status === 'HEALTHY'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                    }`}
                  >
                    {n.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
