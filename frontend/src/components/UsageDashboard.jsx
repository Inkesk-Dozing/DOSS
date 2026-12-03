import React from 'react';
import { formatBytes } from '../api.js';

/**
 * Storage Usage Dashboard with KPI cards, animated quota progress bar,
 * and per-bucket storage breakdown.
 */
export default function UsageDashboard({ usage }) {
  if (!usage) return null;

  const kpis = [
    ['Used Storage', formatBytes(usage.used_bytes), `of ${formatBytes(usage.quota_bytes)}`],
    ['Total Objects', String(usage.total_objects), 'Logical objects'],
    ['Total Chunks', String(usage.total_chunks), 'Content-addressed'],
    ['Total Replicas', String(usage.total_replicas), 'Across storage nodes'],
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map(([label, val, sub]) => (
          <div key={label} className="doss-card rounded-2xl p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
            <p className="text-2xl font-bold mt-1 text-slate-900 dark:text-white">{val}</p>
            <p className="text-[11px] text-slate-400 mt-1">{sub}</p>
          </div>
        ))}
      </div>

          <div className="doss-card rounded-2xl p-5">
            <div className="flex justify-between text-xs mb-2.5">
              <span className="text-slate-700 dark:text-slate-200 font-semibold">
                Tenant Quota Utilization
              </span>
              <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                {usage.utilization_percent}%
              </span>
            </div>
            <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700">
              <div
                className="h-full bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 rounded-full transition-all duration-700 ease-out"
                style={{ width: `${Math.min(100, usage.utilization_percent)}%` }}
              />
            </div>
          </div>

        <div className="doss-card rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Per-Bucket Breakdown
          </h3>
          <table className="w-full text-xs text-left">
            <thead className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Bucket</th>
                <th className="py-2">Objects</th>
                <th className="py-2">Used Storage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usage.buckets.map((b) => (
                <tr key={b.bucket_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                  <td className="py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                    {b.bucket_name}
                  </td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-300">{b.object_count}</td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-300 font-mono">
                    {formatBytes(b.used_bytes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      );
}
