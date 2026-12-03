import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

/**
 * Modal displaying SHA-256 checksum verification results across chunk replicas.
 */
export default function VerifyModal({ verifyTarget, verifyResults, onClose }) {
  if (!verifyTarget) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="doss-dark-panel rounded-2xl max-w-2xl w-full p-6 shadow-2xl">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-semibold text-base text-white">
            Integrity Verification:{' '}
            <span className="font-mono text-indigo-300">{verifyTarget.key}</span>
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xs cursor-pointer"
          >
            Close
          </button>
        </div>

        {!verifyResults ? (
          <p className="text-xs text-slate-400">Verifying SHA-256 checksums across replicas...</p>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {verifyResults.map((c) => (
              <div
                key={c.chunk_id}
                className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10"
              >
                <div className="flex justify-between text-xs mb-2">
                  <span className="font-mono text-slate-200">Chunk #{c.chunk_index}</span>
                  <span className="text-emerald-400 font-mono">
                    {c.healthy_replicas}/{c.total_replicas} healthy replicas
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.node_statuses.map((ns) => (
                    <span
                      key={ns.node_id}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono ${
                        ns.exists && ns.valid
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                          : 'bg-rose-500/15 text-rose-300 border border-rose-500/25'
                      }`}
                    >
                      {ns.exists && ns.valid ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      {ns.node_id}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
