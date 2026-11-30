import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  HardDrive,
  Layers,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { api, formatBytes } from './api.js';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('doss_token'));
  const [refreshToken, setRefreshToken] = useState(() => localStorage.getItem('doss_refresh'));
  const [user, setUser] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [tab, setTab] = useState('drive');
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('user@doss.io');
  const [password, setPassword] = useState('User@123');
  const [fullName, setFullName] = useState('');

  const [buckets, setBuckets] = useState([]);
  const [selectedBucket, setSelectedBucket] = useState(null);
  const [objects, setObjects] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [newBucketName, setNewBucketName] = useState('');
  const [uploadPublic, setUploadPublic] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [dragActive, setDragActive] = useState(false);

  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyResults, setVerifyResults] = useState(null);
  const [previewTarget, setPreviewTarget] = useState(null);
  const [previewData, setPreviewData] = useState(null);

  const [usage, setUsage] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [storageTree, setStorageTree] = useState([]);
  const [expandedUsers, setExpandedUsers] = useState({});
  const [expandedBuckets, setExpandedBuckets] = useState({});
  const [newNodeId, setNewNodeId] = useState('');
  const [newNodeAddr, setNewNodeAddr] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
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
            localStorage.setItem('doss_token', refreshed.token);
            setToken(refreshed.token);
            return;
          } catch {
            // Refresh failed
          }
        }
        localStorage.removeItem('doss_token');
        localStorage.removeItem('doss_refresh');
        setToken(null);
        setRefreshToken(null);
      });
  }, [token]);

  useEffect(() => {
    if (!token || !user) return;
    if (!import.meta.env.DEV && import.meta.env.VITE_ENABLE_WS !== 'true') return;
    const base = api.baseUrl || window.location.origin;
    const socket = io(base, { transports: ['websocket', 'polling'] });
    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on('node:health', (updatedNodes) => setNodes(updatedNodes));
    socket.on('audit:new', (entry) => setAuditLogs((prev) => [entry, ...prev].slice(0, 100)));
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
        const [uList, logs, tree] = await Promise.all([
          api.listUsers(tok),
          api.listAuditLogs(tok),
          api.getAdminStorageTree(tok),
        ]);
        setAllUsers(uList);
        setAuditLogs(logs);
        setStorageTree(tree);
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
          : await api.register(email, fullName || 'DOSS User', password);
      localStorage.setItem('doss_token', res.token);
      if (res.refresh_token) {
        localStorage.setItem('doss_refresh', res.refresh_token);
        setRefreshToken(res.refresh_token);
      }
      setToken(res.token);
      setUser(res.user);
    } catch (err) {
      setError(err.message);
    }
  }

  function logout() {
    if (token) api.logout(token, refreshToken).catch(() => { });
    localStorage.removeItem('doss_token');
    localStorage.removeItem('doss_refresh');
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

  async function uploadSingleFile(file) {
    if (!token || !selectedBucket || !file) return;
    setUploading(true);
    setUploadPct(0);
    setError(null);
    try {
      await api.uploadObject(token, selectedBucket.id, file, uploadPublic, setUploadPct);
      notify(`Chunked & replicated "${file.name}"`);
      const [objs, uStats] = await Promise.all([
        api.listObjects(token, selectedBucket.id),
        api.getUsage(token),
      ]);
      setObjects(objs);
      setUsage(uStats);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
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

  function copyPublicUrl(obj) {
    const base = api.baseUrl || window.location.origin;
    const url = `${base}/api/public/objects/${obj.id}`;
    navigator.clipboard.writeText(url);
    notify('Public download link copied');
  }

  async function handlePreview(obj) {
    if (!token) return;
    setPreviewTarget(obj);
    setPreviewData(null);
    try {
      const { blob, url, contentType } = await api.fetchObjectPreview(token, obj.id);
      const isText =
        contentType.startsWith('text/') ||
        contentType.includes('json') ||
        /\.(txt|md|json|js|jsx|css|html|csv|log|yml|yaml|proto|sql)$/i.test(obj.key);
      const text = isText ? await blob.text() : null;
      setPreviewData({ url, contentType, text });
    } catch (err) {
      setPreviewTarget(null);
      setError(err.message);
    }
  }

  function closePreview() {
    if (previewData?.url) URL.revokeObjectURL(previewData.url);
    setPreviewTarget(null);
    setPreviewData(null);
  }

  const filteredObjects = objects.filter((o) =>
    o.key.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  if (!token || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md doss-card rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-7">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">DOSS</h1>
              <p className="text-xs text-zinc-400">Distributed Object Storage System</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 mb-6 bg-zinc-950/90 border border-white/5 p-1 rounded-xl">
            <button
              onClick={() => setAuthMode('login')}
              className={`py-1.5 text-xs rounded-lg font-medium transition cursor-pointer ${authMode === 'login' ? 'bg-indigo-600 text-white shadow' : 'text-zinc-400 hover:text-white'
                }`}
            >
              Sign In
            </button>
            <button
              onClick={() => setAuthMode('register')}
              className={`py-1.5 text-xs rounded-lg font-medium transition cursor-pointer ${authMode === 'register' ? 'bg-indigo-600 text-white shadow' : 'text-zinc-400 hover:text-white'
                }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950/80 border border-white/10 text-sm focus:outline-none focus:border-indigo-500 transition"
                  placeholder="Alex Rivera"
                  required
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950/80 border border-white/10 text-sm focus:outline-none focus:border-indigo-500 transition"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950/80 border border-white/10 text-sm focus:outline-none focus:border-indigo-500 transition"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-medium text-sm text-white shadow-lg shadow-indigo-500/20 transition cursor-pointer"
            >
              {authMode === 'login' ? 'Sign In to Console' : 'Create Tenant Account'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/5">
            <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-2.5">Quick Access</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('user@doss.io');
                  setPassword('User@123');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/5 text-xs text-zinc-200 transition cursor-pointer"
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
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/5 text-xs text-amber-300 transition cursor-pointer"
              >
                Cluster Admin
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
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-[#09090b]/80 backdrop-blur-xl px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Layers className="w-4 h-4" />
          </div>
          <span className="font-semibold text-base tracking-tight text-white">DOSS</span>
          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
            {user.role}
          </span>
        </div>

        <nav className="flex items-center gap-1 bg-zinc-900/70 border border-white/5 p-1 rounded-xl">
          {navItems.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${tab === id
                ? 'bg-indigo-600 text-white shadow'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full border ${liveConnected
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
              : 'bg-zinc-900 text-zinc-400 border-white/10'
              }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${liveConnected ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                }`}
            />
            {liveConnected ? 'WS Live' : 'HTTP'}
          </span>
          <span className="text-xs text-zinc-400 hidden sm:inline">{user.email}</span>
          <button
            onClick={logout}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-zinc-900 border border-emerald-500/40 text-emerald-300 px-4 py-2.5 rounded-xl shadow-2xl text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {error && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {tab === 'drive' && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <div className="doss-card rounded-2xl p-4 h-fit">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3 flex items-center gap-2">
                <FolderPlus className="w-3.5 h-3.5 text-indigo-400" />
                Storage Buckets
              </h2>
              <form onSubmit={handleCreateBucket} className="flex gap-2 mb-4">
                <input
                  value={newBucketName}
                  onChange={(e) => setNewBucketName(e.target.value)}
                  placeholder="bucket-name"
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-zinc-950/80 border border-white/10 text-xs focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium cursor-pointer transition"
                >
                  Create
                </button>
              </form>
              <div className="space-y-1">
                {buckets.map((b) => (
                  <div
                    key={b.id}
                    onClick={() => selectBucket(b)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition ${selectedBucket?.id === b.id
                      ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                      : 'hover:bg-white/5 text-zinc-300 border border-transparent'
                      }`}
                  >
                    <span className="truncate">{b.name}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        api.deleteBucket(token, b.id).then(() => loadAll(token, user.role));
                      }}
                      className="text-zinc-500 hover:text-rose-400 p-1 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 space-y-5">
              {selectedBucket && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    if (e.dataTransfer.files?.[0]) uploadSingleFile(e.dataTransfer.files[0]);
                  }}
                  className={`doss-dropzone rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 ${dragActive ? 'doss-dropzone-active' : ''
                    }`}
                >
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Bucket: <span className="font-mono text-indigo-300">{selectedBucket.name}</span>
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Drag & drop a file here to chunk, SHA-256 hash, and replicate across nodes
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={uploadPublic}
                        onChange={(e) => setUploadPublic(e.target.checked)}
                        className="accent-indigo-500"
                      />
                      Public ACL
                    </label>
                    <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white cursor-pointer transition shadow-lg shadow-indigo-500/20">
                      <Upload className="w-3.5 h-3.5" />
                      {uploading ? (uploadPct > 0 ? `Replicating ${uploadPct}%...` : 'Replicating...') : 'Upload Object'}
                      <input
                        type="file"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => {
                          if (e.target.files?.[0]) uploadSingleFile(e.target.files[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}

              <div className="doss-card rounded-2xl p-5">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h3 className="text-sm font-semibold text-zinc-200">
                    Objects ({filteredObjects.length})
                  </h3>
                  <div className="relative w-64">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter objects..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-zinc-950/80 border border-white/10 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {filteredObjects.length === 0 ? (
                  <div className="text-center py-14 text-zinc-500 border border-dashed border-white/10 rounded-xl">
                    <FileText className="w-9 h-9 mx-auto mb-2 opacity-40" />
                    <p className="text-xs">No objects found in this bucket.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-[11px] uppercase tracking-wider text-zinc-500 border-b border-white/5">
                        <tr>
                          <th className="py-2.5 pr-4">Object Key</th>
                          <th className="py-2.5 pr-4">Size</th>
                          <th className="py-2.5 pr-4">Distribution</th>
                          <th className="py-2.5 pr-4">SHA-256</th>
                          <th className="py-2.5 pr-4">ACL</th>
                          <th className="py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredObjects.map((o) => (
                          <tr key={o.id} className="hover:bg-white/[0.02] transition">
                            <td className="py-3 pr-4 font-medium text-zinc-100">{o.key}</td>
                            <td className="py-3 pr-4 text-zinc-400">{formatBytes(o.size_bytes)}</td>
                            <td className="py-3 pr-4 text-zinc-400 font-mono">
                              {o.chunk_count}c / RF={o.replication_factor}
                            </td>
                            <td className="py-3 pr-4 font-mono text-zinc-400">
                              {o.sha256.slice(0, 12)}...
                            </td>
                            <td className="py-3 pr-4">
                              <button
                                onClick={() =>
                                  api
                                    .toggleVisibility(token, o.id, !o.is_public)
                                    .then(() => selectBucket(selectedBucket))
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] cursor-pointer transition ${o.is_public
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-zinc-800/80 text-zinc-300 border border-white/5'
                                  }`}
                              >
                                {o.is_public ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                {o.is_public ? 'Public' : 'Private'}
                              </button>
                            </td>
                            <td className="py-3 text-right space-x-1">
                              <button
                                onClick={() => handlePreview(o)}
                                className="p-1.5 rounded-lg hover:bg-white/5 text-sky-400 cursor-pointer"
                                title="Preview file"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {o.is_public && (
                                <button
                                  onClick={() => copyPublicUrl(o)}
                                  className="p-1.5 rounded-lg hover:bg-white/5 text-zinc-300 cursor-pointer"
                                  title="Copy public link"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => handleVerify(o)}
                                className="p-1.5 rounded-lg hover:bg-white/5 text-emerald-400 cursor-pointer"
                                title="Verify chunk & replica checksums"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => api.downloadObject(token, o.id, o.key)}
                                className="p-1.5 rounded-lg hover:bg-white/5 text-indigo-400 cursor-pointer"
                                title="Download"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  api.deleteObject(token, o.id).then(() => loadAll(token, user.role))
                                }
                                className="p-1.5 rounded-lg hover:bg-white/5 text-rose-400 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          </div>
        )}

        {tab === 'usage' && usage && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[
                ['Used Storage', formatBytes(usage.used_bytes), `of ${formatBytes(usage.quota_bytes)}`],
                ['Total Objects', String(usage.total_objects), 'Logical objects'],
                ['Total Chunks', String(usage.total_chunks), 'Content-addressed'],
                ['Total Replicas', String(usage.total_replicas), 'Across storage nodes'],
              ].map(([label, val, sub]) => (
                <div key={label} className="doss-card rounded-2xl p-5">
                  <p className="text-xs text-zinc-400">{label}</p>
                  <p className="text-2xl font-semibold mt-1 text-white">{val}</p>
                  <p className="text-[11px] text-zinc-500 mt-1">{sub}</p>
                </div>
              ))}
            </div>

            <div className="doss-card rounded-2xl p-5">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-zinc-300 font-medium">Quota Utilization</span>
                <span className="font-mono text-indigo-300">{usage.utilization_percent}%</span>
              </div>
              <div className="w-full h-2.5 bg-zinc-950 rounded-full overflow-hidden border border-white/5">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 rounded-full transition-all"
                  style={{ width: `${Math.min(100, usage.utilization_percent)}%` }}
                />
              </div>
            </div>

            <div className="doss-card rounded-2xl p-5">
              <h3 className="text-sm font-semibold mb-4">Per-Bucket Breakdown</h3>
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] uppercase tracking-wider text-zinc-500 border-b border-white/5">
                  <tr>
                    <th className="py-2">Bucket</th>
                    <th className="py-2">Objects</th>
                    <th className="py-2">Used Storage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {usage.buckets.map((b) => (
                    <tr key={b.bucket_id}>
                      <td className="py-2.5 font-medium text-zinc-200">{b.bucket_name}</td>
                      <td className="py-2.5 text-zinc-400">{b.object_count}</td>
                      <td className="py-2.5 text-zinc-400 font-mono">{formatBytes(b.used_bytes)}</td>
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
                <h2 className="text-base font-semibold flex items-center gap-2 text-white">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  Storage Node Health Monitor
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Real-time heartbeat telemetry across distributed storage nodes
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
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-medium cursor-pointer transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Run Heartbeat Sweep
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {nodes.map((n) => {
                const pct =
                  n.capacity_bytes > 0
                    ? Math.min(100, (n.used_bytes / n.capacity_bytes) * 100)
                    : 0;
                return (
                  <div key={n.node_id} className="doss-card rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-sm text-white">{n.node_id}</span>
                      <span
                        className={`text-[11px] font-mono px-2.5 py-0.5 rounded-full ${n.status === 'HEALTHY'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          }`}
                      >
                        {n.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-zinc-400 mb-4">{n.grpc_addr}</p>
                    <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden mb-3">
                      <div
                        className="h-full bg-indigo-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300 font-mono">
                      <div>Chunks: {n.chunk_count}</div>
                      <div>RTT: {n.latency_ms >= 0 ? `${n.latency_ms}ms` : 'N/A'}</div>
                      <div>Used: {formatBytes(n.used_bytes)}</div>
                      <div>Cap: {formatBytes(n.capacity_bytes)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'admin' && user.role === 'admin' && (
          <div className="space-y-6">
            <div className="doss-card rounded-2xl p-5">
              <h3 className="text-sm font-semibold mb-3">Register Storage Node</h3>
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
                  className="px-3 py-2 rounded-xl bg-zinc-950/80 border border-white/10 text-xs"
                  required
                />
                <input
                  value={newNodeAddr}
                  onChange={(e) => setNewNodeAddr(e.target.value)}
                  placeholder="127.0.0.1:50054"
                  className="flex-1 px-3 py-2 rounded-xl bg-zinc-950/80 border border-white/10 text-xs"
                  required
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium cursor-pointer"
                >
                  Register Node
                </button>
              </form>
            </div>

            <div className="doss-card rounded-2xl p-5">
              <h3 className="text-sm font-semibold mb-3">Tenants & Storage Quotas</h3>
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] uppercase tracking-wider text-zinc-500 border-b border-white/5">
                  <tr>
                    <th className="py-2">Email</th>
                    <th className="py-2">Role</th>
                    <th className="py-2">Used</th>
                    <th className="py-2">Quota</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {allUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 text-zinc-200">{u.email}</td>
                      <td className="py-2.5 font-mono text-zinc-400">{u.role}</td>
                      <td className="py-2.5 font-mono text-zinc-400">{formatBytes(u.used_bytes || 0)}</td>
                      <td className="py-2.5 font-mono text-zinc-400">{formatBytes(u.quota_bytes)}</td>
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
                          className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs cursor-pointer"
                        >
                          +1 GiB
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="doss-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold">Tenant Storage Tree Explorer</h3>
                  <p className="text-xs text-zinc-400">
                    Expand any tenant to inspect their buckets and uploaded objects
                  </p>
                </div>
                <button
                  onClick={() => api.getAdminStorageTree(token).then(setStorageTree)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs cursor-pointer"
                >
                  Refresh Tree
                </button>
              </div>
              <div className="space-y-2">
                {storageTree.map((u) => {
                  const uOpen = Boolean(expandedUsers[u.id]);
                  return (
                    <div
                      key={u.id}
                      className="rounded-xl bg-zinc-950/70 border border-white/5 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedUsers((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                        }
                        className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-white/[0.03] cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          {uOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                          )}
                          <Users className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="font-medium text-zinc-100">{u.email}</span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                            {u.role}
                          </span>
                        </div>
                        <span className="font-mono text-zinc-400">
                          {u.buckets.length} buckets · {formatBytes(u.used_bytes)} /{' '}
                          {formatBytes(u.quota_bytes)}
                        </span>
                      </button>

                      {uOpen && (
                        <div className="pl-7 pr-3 pb-3 space-y-1.5 border-t border-white/5 pt-2">
                          {u.buckets.length === 0 ? (
                            <p className="text-xs text-zinc-500 pl-2">No buckets</p>
                          ) : (
                            u.buckets.map((b) => {
                              const bOpen = Boolean(expandedBuckets[b.id]);
                              return (
                                <div
                                  key={b.id}
                                  className="rounded-lg bg-zinc-900/60 border border-white/5"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedBuckets((prev) => ({
                                        ...prev,
                                        [b.id]: !prev[b.id],
                                      }))
                                    }
                                    className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-white/[0.03] cursor-pointer"
                                  >
                                    <div className="flex items-center gap-2">
                                      {bOpen ? (
                                        <ChevronDown className="w-3 h-3 text-zinc-400" />
                                      ) : (
                                        <ChevronRight className="w-3 h-3 text-zinc-400" />
                                      )}
                                      <Folder className="w-3.5 h-3.5 text-amber-400" />
                                      <span className="font-mono text-zinc-200">{b.name}</span>
                                    </div>
                                    <span className="font-mono text-zinc-400">
                                      {b.objects.length} objects · {formatBytes(b.used_bytes)}
                                    </span>
                                  </button>

                                  {bOpen && (
                                    <div className="pl-7 pr-2 pb-2 space-y-1">
                                      {b.objects.length === 0 ? (
                                        <p className="text-[11px] text-zinc-500 py-1">Empty bucket</p>
                                      ) : (
                                        b.objects.map((o) => (
                                          <div
                                            key={o.id}
                                            className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-zinc-950/80 text-[11px]"
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <FileText className="w-3 h-3 text-zinc-400 shrink-0" />
                                              <span className="truncate text-zinc-200 font-medium">
                                                {o.key}
                                              </span>
                                              <span className="font-mono text-zinc-500">
                                                {formatBytes(o.size_bytes)} · {o.chunk_count}c/RF=
                                                {o.replication_factor}
                                              </span>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                              <button
                                                onClick={() => handlePreview(o)}
                                                className="p-1 hover:bg-white/5 text-sky-400 rounded cursor-pointer"
                                                title="Preview file"
                                              >
                                                <Eye className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                onClick={() => handleVerify(o)}
                                                className="p-1 hover:bg-white/5 text-emerald-400 rounded cursor-pointer"
                                                title="Verify integrity"
                                              >
                                                <ShieldCheck className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                onClick={() => api.downloadObject(token, o.id, o.key)}
                                                className="p-1 hover:bg-white/5 text-indigo-400 rounded cursor-pointer"
                                                title="Download"
                                              >
                                                <Download className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                onClick={() =>
                                                  api
                                                    .deleteObject(token, o.id)
                                                    .then(() => loadAll(token, user.role))
                                                }
                                                className="p-1 hover:bg-white/5 text-rose-400 rounded cursor-pointer"
                                                title="Delete"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="doss-card rounded-2xl p-5">
              <h3 className="text-sm font-semibold mb-3">Audit Trail</h3>
              <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
                {auditLogs.map((l) => (
                  <div
                    key={l.id}
                    className="flex justify-between p-2.5 rounded-xl bg-zinc-950/70 border border-white/5"
                  >
                    <div>
                      <span className="font-mono font-semibold text-indigo-300">{l.action}</span>{' '}
                      <span className="text-zinc-400">by {l.actor_email}</span> — {l.details}
                    </div>
                    <span className="text-zinc-500 font-mono">
                      {new Date(l.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {previewTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="doss-card rounded-2xl max-w-4xl w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="font-semibold text-base text-white">
                  Preview: <span className="font-mono text-indigo-300">{previewTarget.key}</span>
                </h3>
                <p className="text-[11px] font-mono text-zinc-400">
                  {previewTarget.content_type} · {formatBytes(previewTarget.size_bytes)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => api.downloadObject(token, previewTarget.id, previewTarget.key)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white cursor-pointer"
                >
                  Download
                </button>
                <button
                  onClick={closePreview}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            {!previewData ? (
              <div className="py-16 text-center text-xs text-zinc-400">
                Reassembling chunks from storage nodes...
              </div>
            ) : previewData.text !== null ? (
              <pre className="p-4 rounded-xl bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-200 max-h-[70vh] overflow-auto whitespace-pre-wrap">
                {previewData.text}
              </pre>
            ) : previewData.contentType.startsWith('image/') ? (
              <div className="flex justify-center bg-zinc-950/80 rounded-xl p-4 border border-white/10">
                <img
                  src={previewData.url}
                  alt={previewTarget.key}
                  className="max-h-[70vh] rounded-lg object-contain"
                />
              </div>
            ) : previewData.contentType.startsWith('video/') ? (
              <video
                src={previewData.url}
                controls
                autoPlay
                className="w-full max-h-[70vh] rounded-xl bg-black border border-white/10"
              />
            ) : previewData.contentType.startsWith('audio/') ? (
              <div className="p-8 bg-zinc-950 rounded-xl border border-white/10 flex justify-center">
                <audio src={previewData.url} controls autoPlay className="w-full" />
              </div>
            ) : previewData.contentType === 'application/pdf' ? (
              <iframe
                src={previewData.url}
                title={previewTarget.key}
                className="w-full h-[70vh] rounded-xl border border-white/10 bg-white"
              />
            ) : (
              <div className="py-12 text-center text-xs text-zinc-400 bg-zinc-950/70 rounded-xl border border-white/10">
                Preview is not supported for <span className="font-mono">{previewData.contentType}</span>. Use Download above.
              </div>
            )}
          </div>
        </div>
      )}

      {verifyTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="doss-card rounded-2xl max-w-2xl w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-semibold text-base text-white">
                Integrity Verification: <span className="font-mono text-indigo-300">{verifyTarget.key}</span>
              </h3>
              <button
                onClick={() => setVerifyTarget(null)}
                className="text-zinc-400 hover:text-white text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
            {!verifyResults ? (
              <p className="text-xs text-zinc-400">Verifying SHA-256 checksums across replicas...</p>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {verifyResults.map((c) => (
                  <div
                    key={c.chunk_id}
                    className="p-3.5 rounded-xl bg-zinc-950/80 border border-white/5"
                  >
                    <div className="flex justify-between text-xs mb-2">
                      <span className="font-mono text-zinc-300">Chunk #{c.chunk_index}</span>
                      <span className="text-emerald-400 font-mono">
                        {c.healthy_replicas}/{c.total_replicas} healthy replicas
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {c.node_statuses.map((ns) => (
                        <span
                          key={ns.node_id}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono ${ns.exists && ns.valid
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
      )}
    </div>
  );
}
