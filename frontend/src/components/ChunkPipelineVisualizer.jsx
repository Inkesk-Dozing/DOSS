import React from 'react';
import { ArrowRight, Cpu, FileUp, HardDrive, ShieldCheck } from 'lucide-react';

/**
 * Dark telemetry strip illustrating the live DOSS chunking & gRPC replication pipeline.
 */
export default function ChunkPipelineVisualizer({ nodes, uploading, uploadPct, activeFile }) {
  const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY');

  return (
    <div className="doss-dark-panel rounded-2xl p-4 sm:p-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Distributed Chunking &amp; Replication Pipeline
          </h3>
        </div>
        <span className="text-[11px] font-mono text-indigo-300">
          {uploading
            ? `Replicating${activeFile ? ` "${activeFile}"` : ''} · ${uploadPct > 0 ? `${uploadPct}%` : 'Streaming...'}`
            : `${healthyNodes.length}/${nodes.length || 3} gRPC Nodes Online · RF=${Math.min(3, Math.max(1, healthyNodes.length))}`}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-7 items-center gap-3 text-xs">
        {/* Stage 1: Client Payload */}
        <div className="md:col-span-2 p-3 rounded-xl bg-white/[0.05] border border-white/10 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
            <FileUp className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-white truncate">
              {uploading && activeFile ? activeFile : 'Client Object'}
            </p>
            <p className="text-[11px] font-mono text-slate-400">Multipart / Chunked</p>
          </div>
        </div>

        <div className="hidden md:flex justify-center">
          <ArrowRight className={`w-4 h-4 text-indigo-400 ${uploading ? 'animate-flow' : ''}`} />
        </div>

        {/* Stage 2: SHA-256 Chunker */}
        <div className="md:col-span-2 p-3 rounded-xl bg-white/[0.05] border border-white/10 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-white">SHA-256 Chunker</p>
            <p className="text-[11px] font-mono text-slate-400">Content-Addressed Digests</p>
          </div>
        </div>

        <div className="hidden md:flex justify-center">
          <ArrowRight className={`w-4 h-4 text-emerald-400 ${uploading ? 'animate-flow' : ''}`} />
        </div>

        {/* Stage 3: gRPC Storage Nodes */}
        <div className="md:col-span-1 flex md:flex-col gap-1.5">
          {(nodes.length > 0 ? nodes.slice(0, 3) : [{ node_id: 'node-1', status: 'HEALTHY' }, { node_id: 'node-2', status: 'HEALTHY' }, { node_id: 'node-3', status: 'HEALTHY' }]).map((n) => (
            <div
              key={n.node_id}
              className={`flex-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono flex items-center justify-between gap-2 ${
                n.status === 'HEALTHY'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <HardDrive className="w-3 h-3 shrink-0" />
                {n.node_id}
              </span>
              <ShieldCheck className="w-3 h-3 shrink-0 opacity-80" />
            </div>
          ))}
        </div>
      </div>

      {uploading && (
        <div className="mt-3 w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400 rounded-full transition-all duration-300"
            style={{ width: `${Math.max(12, uploadPct)}%` }}
          />
        </div>
      )}
    </div>
  );
}
