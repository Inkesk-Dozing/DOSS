import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Activity,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileText,
  FolderPlus,
  Globe,
  HardDrive,
  Lock,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { api, formatBytes } from './api.js';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('vm_token'));
  const [refreshToken, setRefreshToken] = useState(() => localStorage.getItem('vm_refresh'));
  const [user, setUser] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [tab, setTab] = useState('drive');
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('user@vaultmesh.io');
  const [password, setPassword] = useState('User@123');
  const [fullName, setFullName] = useState('');

  const [buckets, setBuckets] = useState([]);
  const [selectedBucket, setSelectedBucket] = useState(null);
  const [objects, setObjects] = useState([]);
  const [newBucketName, setNewBucketName] = useState('');
  const [uploadPublic, setUploadPublic] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyResults, setVerifyResults] = useState(null);

  const [usage, setUsage] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [newNodeId, setNewNodeId] = useState('');
  const [newNodeAddr, setNewNodeAddr] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!token) return;
    api
      .getMe(token)
      .then((u) => {
        setUser(u);
        loadAll(token, u.role);
      })
      .catch(async () => {
        if (refreshToken) {
          try {
            const refreshed = await api.refreshToken(refreshToken);
            localStorage.setItem('vm_token', refreshed.token);
            setToken(refreshed.token);
            return;
          } catch {
            // Refresh failed
          }
        }
        localStorage.removeItem('vm_token');
        localStorage.removeItem('vm_refresh');
        setToken(null);
        setRefreshToken(null);
      });
  }, [token]);

  useEffect(() => {
    if (!token || !user) return;
    const socket = io(api.baseUrl, { transports: ['websocket', 'polling'] });
    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on('node:health', (updatedNodes) => {
      setNodes(updatedNodes);
    });
    socket.on('audit:new', (entry) => {
      setAuditLogs((prev) => [entry, ...prev].slice(0, 100));
    });
    return () => {
      socket.disconnect();
      setLiveConnected(false);
    };
  }, [token, user?.id]);

  async function loadAll(tok, role) {
    try {
      const [bList, uStats, nList] = await Promise.all([
        api.listBuckets(tok),
        api.getUsage(tok),
        api.listNodes(tok),
      ]);
      setBuckets(bList);
      setUsage(uStats);
      setNodes(nList);
      if (bList.length > 0) {
        const target = bList[0];
        setSelectedBucket((prev) => (prev && bList.find((b) => b.id === prev.id) ? prev : target));
        const objs = await api.listObjects(tok, target.id);
        setObjects(objs);
      } else {
        setSelectedBucket(null);
        setObjects([]);
      }
      if (role === 'admin') {
        const [uList, logs] = await Promise.all([api.listUsers(tok), api.listAuditLogs(tok)]);
        setAllUsers(uList);
        setAuditLogs(logs);
      }
    } catch (e) {
      setError(e.message);
    }
  }

  async function selectBucket(b) {
    if (!token) return;
    setSelectedBucket(b);
    const objs = await api.listObjects(token, b.id);
    setObjects(objs);
  }

  async function handleAuth(e) {
    e.preventDefault();
    setError(null);
    try {
      const res =
        authMode === 'login'
          ? await api.login(email, password)
          : await api.register(email, fullName || 'Cloud User', password);
      localStorage.setItem('vm_token', res.token);
      if (res.refresh_token) {
        localStorage.setItem('vm_refresh', res.refresh_token);
        setRefreshToken(res.refresh_token);
      }
      setToken(res.token);
      setUser(res.user);
    } catch (err) {
      setError(err.message);
    }
  }

  function logout() {
    if (token) {
      api.logout(token, refreshToken).catch(() => {});
    }
    localStorage.removeItem('vm_token');
    localStorage.removeItem('vm_refresh');
    setToken(null);
    setRefreshToken(null);
    setUser(null);
  }

  async function handleCreateBucket(e) {
    e.preventDefault();
    if (!token || !newBucketName.trim()) return;
    try {
      await api.createBucket(token, newBucketName.trim(), 'private');
      setNewBucketName('');
      notify('Bucket created');
      loadAll(token, user.role);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpload(e) {
    if (!token || !selectedBucket || !e.target.files?.[0]) return;
    setUploading(true);
    setError(null);
    try {
      const file = e.target.files[0];
      await api.uploadObject(token, selectedBucket.id, file, uploadPublic);
      notify(`Uploaded & replicated "${file.name}"`);
      const objs = await api.listObjects(token, selectedBucket.id);
      setObjects(objs);
      const uStats = await api.getUsage(token);
      setUsage(uStats);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleVerify(obj) {
    if (!token) return;
    setVerifyTarget(obj);
    setVerifyResults(null);
    try {
      const res = await api.verifyObject(token, obj.id);
      setVerifyResults(res);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!token || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400">
              <Cloud className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">VaultMesh</h1>
              <p className="text-xs text-slate-400">Distributed Object Storage Platform</p>
            </div>
          </div>

          <div className="flex gap-2 mb-6 bg-slate-950 p-1 rounded-lg">
            <button
              onClick={() => setAuthMode('login')}
              className={`flex-1 py-1.5 text-sm rounded-md font-medium transition ${
                authMode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => setAuthMode('register')}
              className={`flex-1 py-1.5 text-sm rounded-md font-medium transition ${
                authMode === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-indigo-500"
                  placeholder="Jane Doe"
                  required
                />
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-medium text-sm transition cursor-pointer"
            >
              {authMode === 'login' ? 'Sign In to VaultMesh' : 'Create Account'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-800">
            <p className="text-xs text-slate-400 mb-2">Quick Demo Credentials:</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('user@vaultmesh.io');
                  setPassword('User@123');
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                Demo User
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('admin@vaultmesh.io');
                  setPassword('Admin@123');
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 cursor-pointer"
              >
                Demo Admin
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    ['drive', 'Object Drive', HardDrive],
    ['usage', 'Storage Usage', Database],
    ['cluster', 'Node Health', Server],
    ...(user.role === 'admin' ? [['admin', 'Admin Console', Users]] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Cloud className="w-6 h-6 text-indigo-400" />
          <span className="font-bold text-lg tracking-tight">VaultMesh</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            {user.role.toUpperCase()}
          </span>
        </div>

        <nav className="flex items-center gap-1">
          {navItems.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                tab === id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <span
            className={`text-xs px-2 py-0.5 rounded-full border ${
              liveConnected
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {liveConnected ? 'Live WS' : 'Offline'}
          </span>
          <span className="text-xs text-slate-400">{user.email}</span>
          <button
            onClick={logout}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {toast}
        </div>
      )}

      {error && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {tab === 'drive' && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <h2 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-indigo-400" />
                Buckets
              </h2>
              <form onSubmit={handleCreateBucket} className="flex gap-2 mb-4">
                <input
                  value={newBucketName}
                  onChange={(e) => setNewBucketName(e.target.value)}
                  placeholder="new-bucket"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium cursor-pointer"
                >
                  Add
                </button>
              </form>
              <div className="space-y-1">
                {buckets.map((b) => (
                  <div
                    key={b.id}
                    onClick={() => selectBucket(b)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm cursor-pointer transition ${
                      selectedBucket?.id === b.id
                        ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                        : 'hover:bg-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="truncate">{b.name}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        api.deleteBucket(token, b.id).then(() => loadAll(token, user.role));
                      }}
                      className="text-slate-500 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-semibold">
                    {selectedBucket ? `Bucket: ${selectedBucket.name}` : 'Select a bucket'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Automatic chunking, SHA-256 verification, and multi-node gRPC replication
                  </p>
                </div>

                {selectedBucket && (
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={uploadPublic}
                        onChange={(e) => setUploadPublic(e.target.checked)}
                      />
                      Public ACL
                    </label>
                    <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium cursor-pointer transition">
                      <Upload className="w-4 h-4" />
                      {uploading ? 'Chunking & Replicating...' : 'Upload File'}
                      <input type="file" className="hidden" onChange={handleUpload} disabled={uploading} />
                    </label>
                  </div>
                )}
              </div>

              {objects.length === 0 ? (
                <div className="text-center py-16 text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  <FileText className="w-10 h-10 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No objects in this bucket yet. Upload a file to begin.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 pr-4">Object Key</th>
                        <th className="py-2.5 pr-4">Size</th>
                        <th className="py-2.5 pr-4">Chunks / RF</th>
                        <th className="py-2.5 pr-4">SHA-256</th>
                        <th className="py-2.5 pr-4">ACL</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {objects.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-800/30">
                          <td className="py-3 pr-4 font-medium text-slate-200">{o.key}</td>
                          <td className="py-3 pr-4 text-slate-400">{formatBytes(o.size_bytes)}</td>
                          <td className="py-3 pr-4 text-slate-400">
                            {o.chunk_count} chunks · RF={o.replication_factor}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-400">
                            {o.sha256.slice(0, 14)}…
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              onClick={() =>
                                api
                                  .toggleVisibility(token, o.id, !o.is_public)
                                  .then(() => selectBucket(selectedBucket))
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs cursor-pointer ${
                                o.is_public
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {o.is_public ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                              {o.is_public ? 'Public' : 'Private'}
                            </button>
                          </td>
                          <td className="py-3 text-right space-x-1">
                            <button
                              onClick={() => handleVerify(o)}
                              className="p-1.5 rounded-lg hover:bg-slate-800 text-emerald-400 cursor-pointer"
                              title="Verify chunk & replica checksums"
                            >
                              <ShieldCheck className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => api.downloadObject(token, o.id, o.key)}
                              className="p-1.5 rounded-lg hover:bg-slate-800 text-indigo-400 cursor-pointer"
                              title="Download"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() =>
                                api.deleteObject(token, o.id).then(() => loadAll(token, user.role))
                              }
                              className="p-1.5 rounded-lg hover:bg-slate-800 text-rose-400 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'usage' && usage && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[
                ['Used Storage', formatBytes(usage.used_bytes), `of ${formatBytes(usage.quota_bytes)}`],
                ['Total Objects', String(usage.total_objects), 'Logical files'],
                ['Total Chunks', String(usage.total_chunks), 'Content-addressed'],
                ['Total Replicas', String(usage.total_replicas), 'Across storage nodes'],
              ].map(([label, val, sub]) => (
                <div key={label} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                  <p className="text-xs text-slate-400">{label}</p>
                  <p className="text-2xl font-bold mt-1">{val}</p>
                  <p className="text-xs text-slate-500 mt-1">{sub}</p>
                </div>
              ))}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex justify-between text-sm mb-2">
                <span>Quota Utilization</span>
                <span className="font-mono">{usage.utilization_percent}%</span>
              </div>
              <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, usage.utilization_percent)}%` }}
                />
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h3 className="font-semibold mb-4">Per-Bucket Breakdown</h3>
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Bucket</th>
                    <th className="py-2">Objects</th>
                    <th className="py-2">Used Bytes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {usage.buckets.map((b) => (
                    <tr key={b.bucket_id}>
                      <td className="py-2.5 font-medium">{b.bucket_name}</td>
                      <td className="py-2.5 text-slate-400">{b.object_count}</td>
                      <td className="py-2.5 text-slate-400">{formatBytes(b.used_bytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'cluster' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Activity className="w-5 h-5 text-emerald-400" />
                  Storage Node Health Monitor
                </h2>
                <p className="text-xs text-slate-400">
                  Live gRPC heartbeat telemetry across distributed storage nodes
                </p>
              </div>
              {user.role === 'admin' && (
                <button
                  onClick={() =>
                    api.triggerHealthCheck(token).then((n) => {
                      setNodes(n);
                      notify('Health sweep completed');
                    })
                  }
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Run Heartbeat Sweep
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {nodes.map((n) => (
                <div key={n.node_id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-semibold">{n.node_id}</span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                        n.status === 'HEALTHY'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {n.status}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-400 mb-3">{n.grpc_addr}</p>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                    <div>Chunks: {n.chunk_count}</div>
                    <div>Latency: {n.latency_ms >= 0 ? `${n.latency_ms} ms` : 'N/A'}</div>
                    <div>Used: {formatBytes(n.used_bytes)}</div>
                    <div>Cap: {formatBytes(n.capacity_bytes)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'admin' && user.role === 'admin' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h3 className="font-semibold mb-3">Register Storage Node</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  api.registerNode(token, newNodeId, newNodeAddr).then((n) => {
                    setNodes(n);
                    setNewNodeId('');
                    setNewNodeAddr('');
                    notify('Storage node registered');
                  });
                }}
                className="flex flex-wrap gap-3"
              >
                <input
                  value={newNodeId}
                  onChange={(e) => setNewNodeId(e.target.value)}
                  placeholder="node-4"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm"
                  required
                />
                <input
                  value={newNodeAddr}
                  onChange={(e) => setNewNodeAddr(e.target.value)}
                  placeholder="127.0.0.1:50054"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm"
                  required
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium cursor-pointer"
                >
                  Register Node
                </button>
              </form>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h3 className="font-semibold mb-3">Users & Storage Quotas</h3>
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Email</th>
                    <th className="py-2">Role</th>
                    <th className="py-2">Used</th>
                    <th className="py-2">Quota</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {allUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5">{u.email}</td>
                      <td className="py-2.5 text-slate-400">{u.role}</td>
                      <td className="py-2.5 text-slate-400">{formatBytes(u.used_bytes || 0)}</td>
                      <td className="py-2.5 text-slate-400">{formatBytes(u.quota_bytes)}</td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() =>
                            api
                              .updateUserQuota(token, u.id, u.quota_bytes + 1024 * 1024 * 1024)
                              .then(() => {
                                notify('Quota increased by 1 GiB');
                                loadAll(token, user.role);
                              })
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer"
                        >
                          +1 GiB Quota
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h3 className="font-semibold mb-3">Recent Audit Logs</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                {auditLogs.map((l) => (
                  <div key={l.id} className="flex justify-between p-2 rounded-lg bg-slate-950">
                    <div>
                      <span className="font-semibold text-indigo-300">{l.action}</span>{' '}
                      <span className="text-slate-400">by {l.actor_email}</span> — {l.details}
                    </div>
                    <span className="text-slate-500">{new Date(l.created_at).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {verifyTarget && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-semibold text-lg">Integrity Check: {verifyTarget.key}</h3>
              <button
                onClick={() => setVerifyTarget(null)}
                className="text-slate-400 hover:text-white text-sm cursor-pointer"
              >
                Close
              </button>
            </div>
            {!verifyResults ? (
              <p className="text-sm text-slate-400">Verifying SHA-256 checksums across replicas…</p>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {verifyResults.map((c) => (
                  <div key={c.chunk_id} className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="flex justify-between text-xs mb-2">
                      <span className="font-mono">Chunk #{c.chunk_index}</span>
                      <span className="text-emerald-400">
                        {c.healthy_replicas}/{c.total_replicas} healthy replicas
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {c.node_statuses.map((ns) => (
                        <span
                          key={ns.node_id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs ${
                            ns.exists && ns.valid
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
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
      )}
    </div>
  );
}
