const API_BASE =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:8080' : '');

async function request(path, token, init) {
  const headers = {
    ...(init?.headers || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
    const isRawBinary = init?.body instanceof Blob || init?.body instanceof ArrayBuffer || init?.body instanceof Uint8Array;
    if (!(init?.body instanceof FormData) && !isRawBinary && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(text || `Request failed (${res.status})`);
    }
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
    listBucketObjectsWithPrefix: (token, bucketId, prefix = '', limit = 50, cursor = '') => {
      const qs = new URLSearchParams();
      if (prefix) qs.set('prefix', prefix);
      if (limit) qs.set('limit', String(limit));
      if (cursor) qs.set('cursor', cursor);
      return request(`/api/buckets/${bucketId}/objects?${qs.toString()}`, token);
    },
    createPresignedDownloadUrl: (token, objectId, expires_in = 300) =>
      request(`/api/objects/${objectId}/presign`, token, {
        method: 'POST',
        body: JSON.stringify({ expires_in }),
      }),
        uploadObject: async (token, bucketId, file, isPublic, onProgress) => {
          const CHUNK_SIZE = 1.5 * 1024 * 1024; // 1.5 MiB chunks (safe for Vercel 4.5MB limit)
          if (file.size <= 2.5 * 1024 * 1024) {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('is_public', String(isPublic));
            return request(`/api/buckets/${bucketId}/objects`, token, {
              method: 'POST',
              body: fd,
            });
          }

          const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
          const { upload_id } = await request(`/api/buckets/${bucketId}/uploads/init`, token, {
            method: 'POST',
            body: JSON.stringify({
              key: file.name,
              content_type: file.type || 'application/octet-stream',
              size_bytes: file.size,
              total_chunks: totalChunks,
              is_public: isPublic,
            }),
          });

          for (let i = 0; i < totalChunks; i++) {
            const slice = file.slice(i * CHUNK_SIZE, Math.min(file.size, (i + 1) * CHUNK_SIZE));
            await request(`/api/uploads/${upload_id}/chunk/${i}`, token, {
              method: 'POST',
              headers: { 'Content-Type': 'application/octet-stream' },
              body: slice,
            });
            if (onProgress) onProgress(Math.round(((i + 1) / totalChunks) * 100));
          }

          return request(`/api/uploads/${upload_id}/complete`, token, {
            method: 'POST',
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
        fetchObjectPreview: async (token, objectId) => {
          const res = await fetch(`${API_BASE}/api/objects/${objectId}/download?inline=1`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error('Failed to load preview');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          return { blob, url, contentType: res.headers.get('Content-Type') || blob.type };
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
        toggleViewable: (token, objectId, is_viewable) =>
          request(`/api/objects/${objectId}/viewable`, token, {
            method: 'PATCH',
            body: JSON.stringify({ is_viewable }),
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
