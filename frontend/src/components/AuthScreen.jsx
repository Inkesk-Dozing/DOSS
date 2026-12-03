import React from 'react';
import { Layers, Server, ShieldCheck, Zap } from 'lucide-react';

/**
 * Split-panel authentication screen with a dark architectural overview
 * on the left and a crisp light tenant sign-in/registration form on the right.
 */
export default function AuthScreen({
  authMode,
  setAuthMode,
  email,
  setEmail,
  password,
  setPassword,
  fullName,
  setFullName,
  error,
  onSubmit,
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-3xl overflow-hidden shadow-2xl border border-slate-200/80 animate-fade-in">
        {/* Left: Dark Architectural Showcase */}
        <div className="doss-dark-panel p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white">DOSS</h1>
                <p className="text-xs text-slate-400">Distributed Object Storage System</p>
              </div>
            </div>

            <h2 className="text-2xl font-semibold text-white leading-snug mb-3">
              Fault-tolerant object storage across gRPC nodes.
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed mb-8">
              Files are split into content-addressed SHA-256 chunks, replicated across independent storage nodes, and monitored in real time.
            </p>

            <div className="space-y-3">
              {[
                [ShieldCheck, 'SHA-256 Chunk Integrity', 'End-to-end verification across replicas'],
                [Server, '3-Node gRPC Replication', 'Automatic failover & heartbeat telemetry'],
                [Zap, 'JWT + RBAC + Quotas', 'Multi-tenant isolation & S3-compatible API'],
              ].map(([Icon, title, desc]) => (
                <div
                  key={title}
                  className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/[0.07]"
                >
                  <Icon className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-medium text-white">{title}</p>
                    <p className="text-[11px] text-slate-400">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] font-mono text-slate-500 mt-8">
            Control Plane: Express MVC · Data Plane: gRPC
          </p>
        </div>

        {/* Right: Light Form Panel */}
        <div className="bg-white p-8 sm:p-10 flex flex-col justify-center">
          <div className="grid grid-cols-2 gap-1 mb-6 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`py-2 text-xs rounded-lg font-semibold transition cursor-pointer ${
                authMode === 'login'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={`py-2 text-xs rounded-lg font-semibold transition cursor-pointer ${
                authMode === 'register'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:bg-white transition"
                  placeholder="Alex Rivera"
                  required
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:bg-white transition"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:bg-white transition"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 font-semibold text-sm text-white shadow-md shadow-indigo-600/20 transition cursor-pointer"
            >
              {authMode === 'login' ? 'Sign In to Console' : 'Create Tenant Account'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 mb-2.5">
              Quick Demo Access
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('user@doss.io');
                  setPassword('User@123');
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 transition cursor-pointer"
              >
                Tenant User
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('admin@doss.io');
                  setPassword('Admin@123');
                }}
                className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-xs font-medium text-amber-800 transition cursor-pointer"
              >
                Cluster Admin
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
