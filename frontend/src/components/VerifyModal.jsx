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
                  <h3 className="font-semibold text-base text-slate-900 dark:text-white">
                    Integrity Verification:{' '}
                    <span className="font-mono text-blue-600 dark:text-blue-400">{verifyTarget.key}</span>
                  </h3>
                  <button
                    onClick={onClose}
                    className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer transition"
                  >
                    Close
                  </button>
                </div>

                    {!verifyResults ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Verifying SHA-256 checksums across replicas...
                      </p>
                    ) : (
                      <div className="space-y-3 max-h-96 overflow-y-auto">
                        {verifyResults.map((c) => (
                          <div
                            key={c.chunk_id}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                          >
                            <div className="flex justify-between text-xs mb-2">
                              <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                                Chunk #{c.chunk_index}
                              </span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-mono font-medium">
                                {c.healthy_replicas}/{c.total_replicas} healthy replicas
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {c.node_statuses.map((ns) => (
                                <span
                                  key={ns.node_id}
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono ${ns.exists && ns.valid
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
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
