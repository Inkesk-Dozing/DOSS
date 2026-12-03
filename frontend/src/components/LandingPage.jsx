import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Database,
  HardDrive,
  Layers,
  Moon,
  Server,
  ShieldCheck,
  Sun,
  XCircle,
} from 'lucide-react';

/**
 * Public landing page inspired by clean cloud-console ergonomics:
 * hero with live curl snippet + storage pipeline slice, Core Architecture cards,
 * and Without/With DOSS comparison.
 */
export default function LandingPage({ theme, toggleTheme, onOpenConsole, isAuthenticated }) {
  const [copied, setCopied] = useState(false);

  const curlSnippet = `curl -X POST http://localhost:8080/api/buckets/default-drive/objects \\
  -H "Authorization: Bearer $DOSS_TOKEN" \\
  -F "file=@report.pdf" \\
  -F "is_public=false"`;

  const copyCurl = () => {
    navigator.clipboard.writeText(curlSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const stages = [
    ['01', 'ingest_payload', 'Multipart or resumable chunk stream', 'express-api'],
    ['02', 'split_chunks', 'Deterministic binary chunk slicing', 'chunker'],
    ['03', 'sha256_digest', 'Content-addressed SHA-256 hashing', 'node:crypto'],
    ['04', 'grpc_replicate', 'Parallel PutChunk across 3 nodes', 'grpc-pool'],
    ['05', 'verify_quorum', 'Audit log + Socket.IO live broadcast', 'event-bus'],
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 px-6 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <Layers className="w-4 h-4" />
            </div>
            <span className="font-bold text-base tracking-tight">DOSS</span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300">
            <a href="#architecture" className="hover:text-slate-950 dark:hover:text-white transition">
              Architecture
            </a>
            <a href="#why-doss" className="hover:text-slate-950 dark:hover:text-white transition">
              Why DOSS
            </a>
            <button
              onClick={onOpenConsole}
              className="hover:text-slate-950 dark:hover:text-white transition cursor-pointer"
            >
              Object Drive
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition"
              title="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button
              onClick={onOpenConsole}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
            >
              {isAuthenticated ? 'Control Plane' : 'Open Control Plane'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="px-6 pt-16 pb-14 max-w-6xl mx-auto w-full animate-fade-in">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">DOSS</h1>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 mb-7">
            Distributed object storage with the integrity of SHA-256 and the speed of gRPC.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onOpenConsole}
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer transition"
            >
              Open Control Plane
            </button>
            <a
              href="#architecture"
              className="px-5 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Explore Architecture
            </a>
          </div>
        </div>

        {/* 2-Column Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: cURL & Stack Pills */}
          <div className="lg:col-span-6 space-y-4">
            <div className="doss-card rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold">
                    cURL
                  </span>
                  <span>POST /api/buckets/:id/objects</span>
                </div>
                <button
                  onClick={copyCurl}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto leading-relaxed">
                {curlSnippet}
              </pre>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                ['METADATA STORE', 'MongoDB 7'],
                ['DATA PLANE', '3x gRPC Nodes'],
                ['INTEGRITY', 'SHA-256 + RF=3'],
              ].map(([k, v]) => (
                <div key={k} className="doss-card rounded-xl p-3.5 text-center">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    {k}
                  </p>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{v}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Production Replication Pipeline Card */}
          <div className="lg:col-span-6 doss-card rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  REPLICATION VERTICAL SLICE
                </p>
                <h3 className="text-sm font-semibold">Object Chunk &amp; Replication Pipeline</h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />5 Stages
              </span>
            </div>

            <div className="space-y-2">
              {stages.map(([num, name, desc, tag]) => (
                <div
                  key={num}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {num} {name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {desc}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 shrink-0">
                    {tag}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Core Architecture */}
      <section id="architecture" className="px-6 py-14 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-zinc-900/30">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold tracking-tight mb-1.5">Core Architecture</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Built for durability, tenant isolation, and zero silent data corruption.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              [
                Database,
                'Authoritative Metadata',
                'MongoDB 7 + Mongoose schemas tracking users, buckets, object manifests, chunk replica maps, and cluster audit logs.',
                'text-blue-600 bg-blue-50 dark:bg-blue-500/15 dark:text-blue-400',
              ],
              [
                Server,
                'gRPC Storage Nodes',
                'Independent storage daemons implementing PutChunk, GetChunk, VerifyChunk, and Heartbeat over Protocol Buffers.',
                'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-400',
              ],
              [
                ShieldCheck,
                'Zero-Trust Integrity',
                'Salted bcrypt auth, JWT access/refresh tokens, RBAC, quota enforcement, and on-demand SHA-256 replica verification.',
                'text-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-400',
              ],
            ].map(([Icon, title, desc, iconStyle]) => (
              <div key={title} className="doss-card rounded-xl p-6">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-4 ${iconStyle}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-semibold mb-1.5">{title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why DOSS */}
      <section id="why-doss" className="px-6 py-14 border-t border-slate-200/80 dark:border-slate-800">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold tracking-tight mb-1.5">Why DOSS</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Replace fragile single-disk uploads with replicated, verifiable object storage.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="doss-card rounded-xl p-6">
              <p className="text-[10px] font-mono uppercase tracking-wider text-rose-500 mb-1">
                WITHOUT DOSS
              </p>
              <h3 className="text-sm font-semibold mb-4">Single-server local disk uploads</h3>
              <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                {[
                  'Single disk failure causes immediate data loss (SPOF)',
                  'Silent bit-rot goes undetected until files fail to open',
                  'No per-tenant storage quotas or RBAC isolation',
                  'Zero real-time visibility into storage node health',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="doss-card rounded-xl p-6 border-blue-200 dark:border-blue-900/60">
              <p className="text-[10px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
                WITH DOSS
              </p>
              <h3 className="text-sm font-semibold mb-4">Distributed gRPC object storage</h3>
              <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                {[
                  'SHA-256 content-hashed chunks replicated across 3 gRPC nodes',
                  'On-demand replica checksum verification & automatic failover reads',
                  'JWT + RBAC + tenant quotas + S3-compatible REST adapter',
                  'Live Socket.IO telemetry for node heartbeats and audit trails',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <footer className="mt-auto px-6 py-8 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-zinc-900/40">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">Ready to inspect live object replication?</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open the Control Plane to manage buckets, verify checksums, and monitor gRPC nodes.
            </p>
          </div>
          <button
            onClick={onOpenConsole}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition"
          >
            <HardDrive className="w-3.5 h-3.5" />
            Open Control Plane
          </button>
        </div>
      </footer>
    </div>
  );
}
