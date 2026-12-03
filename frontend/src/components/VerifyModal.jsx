import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

/**
 * Modal displaying SHA-256 checksum verification results across chunk replicas.
 */
export default function VerifyModal({ verifyTarget, verifyResults, onClose }) {
  if (!verifyTarget) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="doss-card rounded-2xl max-w-2xl w-full p-6 shadow-2xl">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-semibold text-base text-slate-900">
            Integrity Verification:{' '}
            <span className="font-mono text-indigo-600">{verifyTarget.key}</span>
          </h3>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer transition"
          >
            Close
          </button>
        </div>

        {!verifyResults ? (
          <p className="text-xs text-slate-500">Verifying SHA-256 checksums across replicas...</p>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {verifyResults.map((c) => (
              <div
                key={c.chunk_id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="flex justify-between text-xs mb-2">
                  <span className="font-mono font-medium text-slate-700">Chunk #{c.chunk_index}</span>
                  <span className="text-emerald-700 font-mono font-medium">
                    {c.healthy_replicas}/{c.total_replicas} healthy replicas
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.node_statuses.map((ns) => (
                    <span
                      key={ns.node_id}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono ${
                        ns.exists && ns.valid
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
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
