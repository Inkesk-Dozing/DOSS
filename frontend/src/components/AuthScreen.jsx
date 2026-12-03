import React from 'react';
import { ArrowLeft, Lock } from 'lucide-react';

/**
 * Clean centered authentication card matching the light/dark console aesthetic,
 * with quick-fill seeded demo accounts and a back link to the landing page.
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
  onBackHome,
}) {
  return (
          <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100">
            <div className="w-full max-w-md doss-card rounded-2xl p-7 shadow-lg animate-fade-in">
              {onBackHome && (
                <button
                  type="button"
                  onClick={onBackHome}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Home
                </button>
              )}

              <div className="flex items-center gap-2.5 mb-5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                    <h1 className="text-base font-bold text-slate-900 dark:text-white">DOSS Control Plane</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sign in to manage buckets, objects, and gRPC nodes
                    </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 mb-5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`py-1.5 text-xs rounded-lg font-semibold transition cursor-pointer ${authMode === 'login'
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`py-1.5 text-xs rounded-lg font-semibold transition cursor-pointer ${authMode === 'register'
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                >
                  Create Account
                </button>
              </div>

                  {error && (
                    <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                      {error}
                    </div>
                  )}

                    <form onSubmit={onSubmit} className="space-y-3.5">
                      {authMode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
                placeholder="Alex Rivera"
                required
              />
            </div>
                      )}
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Email address
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Password
                        </label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold text-sm text-white shadow-sm transition cursor-pointer"
                      >
                        {authMode === 'login' ? 'Sign In' : 'Create Tenant Account'}
                      </button>
                    </form>

                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 mb-2">
                        Seeded evaluation accounts
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('login');
                            setEmail('user@doss.io');
                            setPassword('User@123');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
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
                          className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-medium text-amber-700 dark:text-amber-300 transition cursor-pointer"
                        >
                          Cluster Admin
                        </button>
                      </div>
                    </div>
                </div>
              </div>
              );
}
