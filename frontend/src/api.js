const API_BASE =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:8080' : '');

async function request(path, token, init) {
  const headers = {
    ...(init?.headers || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (!(init?.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.message || `Request failed (${res.status})`);
  }
  return json.data;
}

export const api = {
  baseUrl: API_BASE,
  login: (email, password) =>
    request('/api/auth/login', null, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email, full_name, password) =>
    request('/api/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ email, full_name, password }),
    }),
  refreshToken: (refresh_token) =>
    request('/api/auth/refresh', null, {
      method: 'POST',
      body: JSON.stringify({ refresh_token }),
    }),
  logout: (token, refresh_token) =>
    request('/api/auth/logout', token, {
      method: 'POST',
      body: JSON.stringify({ refresh_token }),
    }),
  getMe: (token) => request('/api/users/me', token),
  getUsage: (token) => request('/api/dashboard/usage', token),
  listBuckets: (token) => request('/api/buckets', token),
  createBucket: (token, name, visibility) =>
    request('/api/buckets', token, {
      method: 'POST',
      body: JSON.stringify({ name, visibility }),
    }),
  deleteBucket: (token, bucketId) =>
    request(`/api/buckets/${bucketId}`, token, { method: 'DELETE' }),
  listObjects: (token, bucketId) =>
    request(`/api/buckets/${bucketId}/objects`, token),
  uploadObject: (token, bucketId, file, isPublic) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('is_public', String(isPublic));
    return request(`/api/buckets/${bucketId}/objects`, token, {
      method: 'POST',
      body: fd,
    });
  },
  downloadObject: async (token, objectId, filename) => {
    const res = await fetch(`${API_BASE}/api/objects/${objectId}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
  verifyObject: (token, objectId) =>
    request(`/api/objects/${objectId}/verify`, token, {
      method: 'POST',
    }),
  toggleVisibility: (token, objectId, is_public) =>
    request(`/api/objects/${objectId}/visibility`, token, {
      method: 'PATCH',
      body: JSON.stringify({ is_public }),
    }),
  deleteObject: (token, objectId) =>
    request(`/api/objects/${objectId}`, token, { method: 'DELETE' }),
  listNodes: (token) => request('/api/admin/nodes', token),
  triggerHealthCheck: (token) =>
    request('/api/admin/nodes/health-check', token, { method: 'POST' }),
  registerNode: (token, node_id, grpc_addr) =>
    request('/api/admin/nodes', token, {
      method: 'POST',
      body: JSON.stringify({ node_id, grpc_addr }),
    }),
  listUsers: (token) => request('/api/admin/users', token),
  updateUserQuota: (token, userId, quota_bytes) =>
    request(`/api/admin/users/${userId}/quota`, token, {
      method: 'PATCH',
      body: JSON.stringify({ quota_bytes }),
    }),
  listAuditLogs: (token) => request('/api/admin/audit-logs', token),
  getAdminStorageTree: (token) => request('/api/admin/storage-tree', token),
};

export function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 2)} ${sizes[i]}`;
}
