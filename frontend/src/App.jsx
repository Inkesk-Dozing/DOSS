import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { CheckCircle2 } from 'lucide-react';
import { api } from './api.js';
import LandingPage from './components/LandingPage.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import Sidebar from './components/Sidebar.jsx';
import HeaderBar from './components/HeaderBar.jsx';
import OverviewDashboard from './components/OverviewDashboard.jsx';
import ObjectDrive from './components/ObjectDrive.jsx';
import UsageDashboard from './components/UsageDashboard.jsx';
import ClusterMonitor from './components/ClusterMonitor.jsx';
import AdminConsole from './components/AdminConsole.jsx';
import PreviewModal from './components/PreviewModal.jsx';
import VerifyModal from './components/VerifyModal.jsx';

/**
 * Root DOSS Web Console orchestrator: manages theme (light/dark),
 * Landing <-> Control Plane navigation, auth session, and WebSocket telemetry.
 */
export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('doss_theme') || 'light');
  const [view, setView] = useState('landing');
  const [token, setToken] = useState(() => localStorage.getItem('doss_token'));
  const [refreshToken, setRefreshToken] = useState(() => localStorage.getItem('doss_refresh'));
  const [user, setUser] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [tab, setTab] = useState('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
  const [activeFile, setActiveFile] = useState(null);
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

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('doss_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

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
      setView('console');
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
    setActiveFile(file.name);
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
      setActiveFile(null);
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
    navigator.clipboard.writeText(`${base}/api/public/objects/${obj.id}`);
    notify('Public download link copied');
  }

  function copyViewUrl(obj) {
    const base = api.baseUrl || window.location.origin;
    navigator.clipboard.writeText(`${base}/api/public/objects/${obj.id}/view`);
    notify('Watch/view link copied');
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

  if (view === 'landing') {
    return (
      <LandingPage
        theme={theme}
        toggleTheme={toggleTheme}
        isAuthenticated={Boolean(token && user)}
        onLogin={() => {
          setAuthMode('login');
          setView('console');
        }}
        onSignup={() => {
          setAuthMode('register');
          setView('console');
        }}
        onOpenConsole={() => setView('console')}
      />
    );
  }

  if (!token || !user) {
    return (
      <AuthScreen
        authMode={authMode}
        setAuthMode={setAuthMode}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        fullName={fullName}
        setFullName={setFullName}
        error={error}
        onSubmit={handleAuth}
        onBackHome={() => setView('landing')}
      />
    );
  }

  const filteredObjects = objects.filter((o) =>
    o.key.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
      <div className="min-h-screen flex bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Sidebar
        user={user}
        tab={tab}
        setTab={setTab}
        onLogout={logout}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <HeaderBar
          liveConnected={liveConnected}
          theme={theme}
          toggleTheme={toggleTheme}
          onGoHome={() => setView('landing')}
          onOpenMobile={() => setMobileNavOpen(true)}
        />

          {toast && (
            <div className="fixed bottom-5 right-5 z-50 bg-slate-900 dark:bg-slate-800 border border-emerald-500/40 text-emerald-300 px-4 py-2.5 rounded-xl shadow-2xl text-xs font-medium flex items-center gap-2 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {toast}
            </div>
          )}

        {error && (
              <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex justify-between items-center">
                <span>{error}</span>
                <button onClick={() => setError(null)} className="underline font-medium cursor-pointer">
                  Dismiss
                </button>
              </div>
            )}

            <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
              {tab === 'overview' && (
                <OverviewDashboard
                  buckets={buckets}
                  objects={objects}
                  nodes={nodes}
                  usage={usage}
                  onNavigate={setTab}
                  onSelectBucket={selectBucket}
                  onVerify={handleVerify}
                />
              )}

              {tab === 'drive' && (
                <ObjectDrive
                  buckets={buckets}
                  selectedBucket={selectedBucket}
                  onSelectBucket={selectBucket}
                  newBucketName={newBucketName}
                  setNewBucketName={setNewBucketName}
                  onCreateBucket={handleCreateBucket}
                  onDeleteBucket={(id) => api.deleteBucket(token, id).then(() => loadAll(token, user.role))}
                  objects={filteredObjects}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  uploadPublic={uploadPublic}
                  setUploadPublic={setUploadPublic}
                  uploading={uploading}
                  uploadPct={uploadPct}
                  activeFile={activeFile}
                  dragActive={dragActive}
                  setDragActive={setDragActive}
                  onUploadFile={uploadSingleFile}
                  onToggleVisibility={(o) =>
                    api.toggleVisibility(token, o.id, !o.is_public).then(() => selectBucket(selectedBucket))
                  }
                  onToggleViewable={(o) =>
                    api.toggleViewable(token, o.id, !o.is_viewable).then(() => selectBucket(selectedBucket))
                  }
                  onPreview={handlePreview}
                  onCopyPublicUrl={copyPublicUrl}
                  onCopyViewUrl={copyViewUrl}
                  onVerify={handleVerify}
                  onDownload={(o) => api.downloadObject(token, o.id, o.key)}
                  onDeleteObject={(id) => api.deleteObject(token, id).then(() => loadAll(token, user.role))}
                  nodes={nodes}
                />
              )}

            {tab === 'usage' && <UsageDashboard usage={usage} />}

            {tab === 'cluster' && (
              <ClusterMonitor
                nodes={nodes}
                isAdmin={user.role === 'admin'}
                onRunHealthCheck={() =>
                  api.triggerHealthCheck(token).then((n) => {
                    setNodes(n);
                    notify('Health sweep completed');
                  })
                }
              />
            )}

            {(tab === 'admin' || tab === 'tree' || tab === 'logs') && user.role === 'admin' && (
              <AdminConsole
                section={tab}
                newNodeId={newNodeId}
                setNewNodeId={setNewNodeId}
                newNodeAddr={newNodeAddr}
                setNewNodeAddr={setNewNodeAddr}
                onRegisterNode={(e) => {
                  e.preventDefault();
                  api.registerNode(token, newNodeId, newNodeAddr).then((n) => {
                    setNodes(n);
                    setNewNodeId('');
                    setNewNodeAddr('');
                    notify('Storage node registered');
                  });
                }}
                allUsers={allUsers}
                onIncreaseQuota={(u) =>
                  api.updateUserQuota(token, u.id, u.quota_bytes + 1024 * 1024 * 1024).then(() => {
                    notify('Quota increased by 1 GiB');
                    loadAll(token, user.role);
                  })
                }
                storageTree={storageTree}
                onRefreshTree={() => api.getAdminStorageTree(token).then(setStorageTree)}
                expandedUsers={expandedUsers}
                setExpandedUsers={setExpandedUsers}
                expandedBuckets={expandedBuckets}
                setExpandedBuckets={setExpandedBuckets}
                onPreview={handlePreview}
                onVerify={handleVerify}
                onDownload={(o) => api.downloadObject(token, o.id, o.key)}
                onDeleteObject={(id) => api.deleteObject(token, id).then(() => loadAll(token, user.role))}
                auditLogs={auditLogs}
              />
            )}
          </main>
        </div>

        <PreviewModal
          previewTarget={previewTarget}
          previewData={previewData}
          onDownload={(o) => api.downloadObject(token, o.id, o.key)}
          onClose={closePreview}
        />

        <VerifyModal
          verifyTarget={verifyTarget}
          verifyResults={verifyResults}
          onClose={() => setVerifyTarget(null)}
        />
      </div>
      );
}
