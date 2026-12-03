import React from 'react';
import { ArrowRight, Cpu, FileUp, HardDrive, ShieldCheck } from 'lucide-react';

/**
 * Adaptive light/dark telemetry strip illustrating the live DOSS chunking & gRPC replication pipeline.
 */
export default function ChunkPipelineVisualizer({ nodes, uploading, uploadPct, activeFile }) {
  const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY');
  const displayNodes =
    nodes.length > 0
      ? nodes.slice(0, 3)
      : [
  { node_id: 'node-1', status: 'HEALTHY' },
  { node_id: 'node-2', status: 'HEALTHY' },
  { node_id: 'node-3', status: 'HEALTHY' },
        ];

  return (
      <div className="doss-pipeline-card rounded-2xl p-4 sm:p-5 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Distributed Chunking &amp; Replication Pipeline
            </h3>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 text-blue-700 dark:text-blue-300 font-medium">
            {uploading
              ? `Replicating${activeFile ? ` "${activeFile}"` : ''} · ${uploadPct > 0 ? `${uploadPct}%` : 'Streaming...'}`
              : `${healthyNodes.length}/${nodes.length || 3} gRPC Nodes Online · RF=${Math.min(3, Math.max(1, healthyNodes.length))}`}
          </span>
        </div>

          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 text-xs">
            <div className="flex-1 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <FileUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white truncate">
                  {uploading && activeFile ? activeFile : 'Client Object'}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Multipart / Chunked</p>
              </div>
            </div>

            <div className="hidden md:flex items-center justify-center px-1">
              <ArrowRight className={`w-4 h-4 text-blue-500 ${uploading ? 'animate-flow' : ''}`} />
            </div>

            <div className="flex-1 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white">SHA-256 Chunker</p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Content-Addressed Digests</p>
              </div>
            </div>

            <div className="hidden md:flex items-center justify-center px-1">
              <ArrowRight className={`w-4 h-4 text-emerald-500 ${uploading ? 'animate-flow' : ''}`} />
            </div>

              <div className="flex-1 grid grid-cols-3 md:grid-cols-1 gap-1.5">
                {displayNodes.map((n) => (
                  <div
                    key={n.node_id}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-mono flex items-center justify-between gap-2 bg-white dark:bg-slate-900 ${n.status === 'HEALTHY'
                        ? 'border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                      }`}
                  >
                    <span className="flex items-center gap-1.5 truncate font-medium">
                      <HardDrive className="w-3 h-3 shrink-0" />
                      {n.node_id}
                    </span>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  </div>
                ))}
              </div>
            </div>

            {uploading && (
                <div className="mt-3.5 w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(12, uploadPct)}%` }}
                  />
                </div>
      )}
              </div>
            );
}
