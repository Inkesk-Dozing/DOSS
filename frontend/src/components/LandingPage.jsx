import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Copy,
  Database,
  FileCode2,
  HardDrive,
  Layers,
  Lock,
  Moon,
  Radio,
  Server,
  ShieldCheck,
  Sun,
  XCircle,
  Zap,
} from 'lucide-react';

const API_EXAMPLES = [
  {
    id: 'upload',
    label: 'Upload & Replicate',
    endpoint: 'POST /api/buckets/:id/objects',
    code: `curl -X POST http://localhost:8080/api/buckets/default-drive/objects \\
  -H "Authorization: Bearer $DOSS_TOKEN" \\
  -F "file=@architecture-deck.pdf" \\
  -F "is_public=false"`,
  },
  {
    id: 'verify',
    label: 'Verify SHA-256',
    endpoint: 'POST /api/objects/:objectId/verify',
    code: `curl -X POST http://localhost:8080/api/objects/obj_94f1c/verify \\
  -H "Authorization: Bearer $DOSS_TOKEN"

# -> { "healthy_replicas": 3, "total_replicas": 3, "valid": true }`,
  },
  {
    id: 'presign',
    label: 'Presigned URL',
    endpoint: 'POST /api/objects/:objectId/presign',
    code: `curl -X POST http://localhost:8080/api/objects/obj_94f1c/presign \\
  -H "Authorization: Bearer $DOSS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"expires_in": 300}'`,
  },
  {
    id: 's3',
    label: 'S3 Adapter',
    endpoint: 'PUT /s3/:bucket/:key',
    code: `curl -X PUT http://localhost:8080/s3/default-drive/releases/v1.tar.gz \\
  -H "Authorization: Bearer $DOSS_TOKEN" \\
  --data-binary @v1.tar.gz`,
  },
];

/**
 * Humaan-inspired editorial product landing page for DOSS:
 * communicates the problem statement, chunk-replicated gRPC architecture,
 * interactive API examples, and direct Log in / Sign up entry points.
 */
export default function LandingPage({
  theme,
  toggleTheme,
  isAuthenticated,
  onLogin,
  onSignup,
  onOpenConsole,
}) {
  const [activeApi, setActiveApi] = useState(API_EXAMPLES[0]);
  const [copied, setCopied] = useState(false);

  const copySnippet = () => {
    navigator.clipboard.writeText(activeApi.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const stages = [
    ['01', 'ingest_payload', 'Multipart or resumable chunked upload', 'express-api'],
    ['02', 'split_chunks', 'Deterministic binary slicing (256 KiB+)', 'chunker'],
    ['03', 'sha256_digest', 'Content-addressed SHA-256 per chunk', 'node:crypto'],
    ['04', 'grpc_replicate', 'Parallel PutChunk across 3 storage nodes', 'grpc-pool'],
    ['05', 'verify_quorum', 'Audit log + live Socket.IO telemetry', 'event-bus'],
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800 px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <Layers className="w-4 h-4" />
            </div>
            <span className="font-bold text-base tracking-tight">DOSS</span>
            <span className="hidden sm:inline-block text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              v1.5
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-slate-600 dark:text-slate-300">
            <a href="#problem" className="hover:text-slate-950 dark:hover:text-white transition">
              Problem &amp; Solution
            </a>
            <a href="#architecture" className="hover:text-slate-950 dark:hover:text-white transition">
              Architecture
            </a>
            <a href="#capabilities" className="hover:text-slate-950 dark:hover:text-white transition">
              Capabilities
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition"
              title="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            {isAuthenticated ? (
              <button
                onClick={onOpenConsole}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
              >
                Open Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                <button
                  onClick={onLogin}
                  className="px-4 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition"
                >
                  Log in
                </button>
                <button
                  onClick={onSignup}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
                >
                  Sign up
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Editorial Hero */}
      <section className="px-6 pt-16 sm:pt-24 pb-16 max-w-6xl mx-auto w-full animate-fade-in">
        <div className="max-w-3xl mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300 text-[11px] font-mono mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 animate-pulse" />
            DISTRIBUTED OBJECT STORAGE · gRPC + SHA-256
          </div>

          <h1
            className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08] mb-6"
            style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
          >
            Store once.{' '}
            <span className="text-blue-600 dark:text-blue-400">Replicate everywhere.</span>{' '}
            Verify every byte.
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl mb-8">
            DOSS eliminates single-disk failures and silent data corruption by slicing objects into
            content-addressed SHA-256 chunks, replicating them across independent gRPC storage
            nodes, and enforcing multi-tenant quotas with real-time Socket.IO observability.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            {isAuthenticated ? (
              <button
                onClick={onOpenConsole}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-600/20 cursor-pointer transition"
              >
                Open Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                <button
                  onClick={onSignup}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-semibold shadow-md cursor-pointer transition"
                >
                  Create Tenant Account
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={onLogin}
                  className="px-6 py-3 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer transition"
                >
                  Log in to Console
                </button>
              </>
            )}
            <a
              href="#problem"
              className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              Read Architecture ↓
            </a>
          </div>
        </div>

        {/* Interactive API + Pipeline Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Interactive API Switcher */}
          <div className="lg:col-span-6 space-y-4">
            <div className="doss-card rounded-2xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70">
                <div className="flex flex-wrap gap-1">
                  {API_EXAMPLES.map((ex) => (
                    <button
                      key={ex.id}
                      onClick={() => setActiveApi(ex)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                        activeApi.id === ex.id
                          ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs border border-slate-200 dark:border-slate-700'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={copySnippet}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/70 text-[11px] font-mono text-slate-400">
                {activeApi.endpoint}
              </div>
              <pre className="p-4 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto leading-relaxed">
                {activeApi.code}
              </pre>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                ['CONTROL PLANE', 'Express MVC'],
                ['DATA PLANE', '3x gRPC Nodes'],
                ['INTEGRITY', 'SHA-256 + RF=3'],
              ].map(([k, v]) => (
                <div key={k} className="doss-card rounded-2xl p-4">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    {k}
                  </p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{v}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Live 5-Stage Pipeline Card */}
          <div className="lg:col-span-6 doss-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  WRITE &amp; REPLICATION LIFECYCLE
                </p>
                <h3 className="text-sm font-semibold">Object Chunk &amp; Replication Pipeline</h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                5 Stages
              </span>
            </div>

            <div className="space-y-2.5">
              {stages.map(([num, name, desc, tag]) => (
                <div
                  key={num}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-blue-300 dark:hover:border-blue-700 transition"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {num} {name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {desc}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 shrink-0">
                    {tag}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Problem Statement & Solution */}
      <section
        id="problem"
        className="px-6 py-16 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-zinc-900/30"
      >
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-10">
            <p className="text-[11px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-2">
              THE PROBLEM WE SOLVE
            </p>
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight mb-3"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Single-server file storage breaks at scale.
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Storing unstructured uploads on one local filesystem creates a single point of failure,
              leaves silent bit-rot undetected, and lacks multi-tenant governance.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="doss-card rounded-2xl p-6">
              <p className="text-[10px] font-mono uppercase tracking-wider text-rose-500 mb-1">
                TRADITIONAL SINGLE-DISK STORAGE
              </p>
              <h3 className="text-base font-semibold mb-4">Fragile &amp; unverified uploads</h3>
              <ul className="space-y-3 text-xs text-slate-600 dark:text-slate-400">
                {[
                  'One disk or node crash permanently takes down stored files (SPOF)',
                  'Silent bit-rot corrupts payloads without any checksum mismatch detection',
                  'No per-tenant storage quotas, RBAC roles, or public/private object ACLs',
                  'Zero live telemetry into storage node health, latency, or audit history',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="doss-card rounded-2xl p-6 border-blue-200 dark:border-blue-900/60">
              <p className="text-[10px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
                THE DOSS ARCHITECTURE
              </p>
              <h3 className="text-base font-semibold mb-4">Content-addressed &amp; gRPC-replicated</h3>
              <ul className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
                {[
                  'Splits every file into chunks and replicates across 3 independent gRPC nodes',
                  'Computes SHA-256 digests per chunk with on-demand replica verification & failover',
                  'Enforces bcrypt + JWT access/refresh auth, RBAC, and tenant byte quotas',
                  'Streams node heartbeats and cluster audit events via EventEmitter + Socket.IO',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Core Architecture */}
      <section id="architecture" className="px-6 py-16 border-t border-slate-200/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-xl mx-auto mb-12">
            <p className="text-[11px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-2">
              SYSTEM ARCHITECTURE
            </p>
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight mb-2"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Decoupled Control Plane &amp; Data Plane
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Built for durability, horizontal storage scaling, and deterministic integrity.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              [
                Database,
                'Authoritative Metadata',
                'MongoDB 7 + Mongoose schemas with compound indexes tracking users, buckets, object manifests, chunk replica maps, and audit logs.',
                'text-blue-600 bg-blue-50 dark:bg-blue-500/15 dark:text-blue-400',
              ],
              [
                Server,
                'gRPC Storage Nodes',
                'Independent storage daemons implementing PutChunk, GetChunk, VerifyChunk, DeleteChunk, and Heartbeat over Protocol Buffers.',
                'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-400',
              ],
              [
                ShieldCheck,
                'Zero-Trust Security',
                'Salted bcrypt hashing, HS256 JWT access tokens + revocable refresh tokens, RBAC, and HMAC-SHA256 presigned URLs.',
                'text-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-400',
              ],
            ].map(([Icon, title, desc, iconStyle]) => (
              <div key={title} className="doss-card rounded-2xl p-6">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${iconStyle}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold mb-2">{title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Bento */}
      <section
        id="capabilities"
        className="px-6 py-16 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-zinc-900/30"
      >
        <div className="max-w-6xl mx-auto">
          <div className="mb-10">
            <p className="text-[11px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-2">
              PRODUCTION CAPABILITIES
            </p>
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Everything needed for modern object storage
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              [Zap, 'Resumable Chunked Uploads', 'Init, stream binary chunk parts, track progress, and commit atomically.'],
              [FileCode2, 'HTTP Range (206) & ETag', 'Byte-range streaming for media players plus 304 conditional caching.'],
              [Lock, 'Presigned URLs & ACLs', 'Time-bounded HMAC-SHA256 share links and per-object public/private toggles.'],
              [HardDrive, 'S3-Compatible Adapter', 'Drop-in /s3/:bucket/:key REST endpoints alongside the native API.'],
              [Radio, 'Live Socket.IO Telemetry', 'Real-time node heartbeat updates and audit log broadcasts to the console.'],
              [Activity, '15-Test E2E Suite', 'Verified with Vitest + Supertest across gRPC nodes and Express routes.'],
            ].map(([Icon, title, desc]) => (
              <div key={title} className="doss-card rounded-2xl p-5">
                <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400 mb-3" />
                <h3 className="text-xs font-semibold mb-1">{title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <footer className="mt-auto px-6 py-10 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold">Ready to store and verify objects with DOSS?</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in with a seeded account or register a new tenant to explore live replication.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <button
                onClick={onOpenConsole}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition"
              >
                Open Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                <button
                  onClick={onLogin}
                  className="px-5 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer transition"
                >
                  Log in
                </button>
                <button
                  onClick={onSignup}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition"
                >
                  Sign up
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
