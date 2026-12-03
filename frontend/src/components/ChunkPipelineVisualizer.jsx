import React from 'react';
import { ArrowRight, Cpu, FileUp, HardDrive, ShieldCheck } from 'lucide-react';

/**
 * Cohesive light-tinted telemetry strip illustrating the live DOSS chunking & gRPC replication pipeline.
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
    <div className="doss-dark-panel rounded-2xl p-4 sm:p-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Distributed Chunking &amp; Replication Pipeline
          </h3>
        </div>
        <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white border border-indigo-200/80 text-indigo-700 font-medium shadow-2xs">
          {uploading
            ? `Replicating${activeFile ? ` "${activeFile}"` : ''} · ${uploadPct > 0 ? `${uploadPct}%` : 'Streaming...'}`
            : `${healthyNodes.length}/${nodes.length || 3} gRPC Nodes Online · RF=${Math.min(3, Math.max(1, healthyNodes.length))}`}
        </span>
      </div>

      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 text-xs">
        {/* Stage 1: Client Payload */}
        <div className="flex-1 p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
            <FileUp className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 truncate">
              {uploading && activeFile ? activeFile : 'Client Object'}
            </p>
            <p className="text-[11px] font-mono text-slate-500">Multipart / Chunked</p>
          </div>
        </div>

        <div className="hidden md:flex items-center justify-center px-1">
          <ArrowRight className={`w-4 h-4 text-indigo-500 ${uploading ? 'animate-flow' : ''}`} />
        </div>

        {/* Stage 2: SHA-256 Chunker */}
        <div className="flex-1 p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">SHA-256 Chunker</p>
            <p className="text-[11px] font-mono text-slate-500">Content-Addressed Digests</p>
          </div>
        </div>

        <div className="hidden md:flex items-center justify-center px-1">
          <ArrowRight className={`w-4 h-4 text-emerald-500 ${uploading ? 'animate-flow' : ''}`} />
        </div>

        {/* Stage 3: gRPC Storage Nodes */}
        <div className="flex-1 grid grid-cols-3 md:grid-cols-1 gap-1.5">
          {displayNodes.map((n) => (
            <div
              key={n.node_id}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-mono flex items-center justify-between gap-2 bg-white shadow-2xs ${
                n.status === 'HEALTHY'
                  ? 'border-emerald-200 text-emerald-700'
                  : 'border-rose-200 text-rose-700'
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
        <div className="mt-3.5 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-600 via-sky-500 to-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${Math.max(12, uploadPct)}%` }}
          />
        </div>
      )}
    </div>
  );
}
