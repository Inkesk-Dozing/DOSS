import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { clusterEvents } from '../events/clusterEvents.js';
import { computeCompositeSha256, selectNodesForChunk, sha256Hex, splitIntoChunks } from '../services/chunker.js';

function setObjectMetadataHeaders(res, obj) {
  res.setHeader('Content-Type', obj.content_type || 'application/octet-stream');
  res.setHeader('Content-Length', String(obj.size_bytes));
  res.setHeader('ETag', `"${obj.sha256}"`);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-DOSS-SHA256', obj.sha256);
  res.setHeader('X-DOSS-Chunk-Count', String(obj.chunk_count));
  if (obj.metadata && typeof obj.metadata === 'object') {
    for (const [k, v] of Object.entries(obj.metadata)) {
      if (/^[a-z0-9-]+$/i.test(k)) res.setHeader(`X-DOSS-Meta-${k}`, String(v));
    }
  }
  if (obj.created_at) {
    const dt = new Date(obj.created_at);
    if (!Number.isNaN(dt.getTime())) {
      res.setHeader('Last-Modified', dt.toUTCString());
    }
  }
}

function isEtagMatch(ifNoneMatchHeader, sha256) {
  if (!ifNoneMatchHeader) return false;
  const tags = String(ifNoneMatchHeader)
    .split(',')
    .map((t) => t.trim().replace(/^W\//i, '').replace(/^"|"$/g, ''));
  return tags.includes('*') || tags.includes(sha256);
}

function signPresignedDownload(secret, objectId, expiresUnix) {
  return crypto.createHmac('sha256', secret).update(`${objectId}:${expiresUnix}`).digest('hex');
}

function verifyPresignedDownload(secret, objectId, expiresRaw, sigRaw) {
  const expires = Number(expiresRaw);
  if (!Number.isInteger(expires) || expires < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = signPresignedDownload(secret, objectId, expires);
  const actualBuf = Buffer.from(String(sigRaw || ''), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signPresignedUpload(secret, bucketId, key, maxBytes, expiresUnix) {
  return crypto
    .createHmac('sha256', secret)
    .update(`upload:${bucketId}:${key}:${maxBytes}:${expiresUnix}`)
    .digest('hex');
}

function verifyPresignedUpload(secret, bucketId, key, maxBytes, expiresRaw, sigRaw) {
  const expires = Number(expiresRaw);
  if (!Number.isInteger(expires) || expires < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = signPresignedUpload(secret, bucketId, key, maxBytes, expires);
  const actualBuf = Buffer.from(String(sigRaw || ''), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function parseByteRange(rangeHeader, totalBytes) {
  if (!rangeHeader || typeof rangeHeader !== 'string') return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match || totalBytes <= 0) return { valid: false };

  const [, startStr, endStr] = match;
  if (startStr === '' && endStr === '') return { valid: false };

  let start;
  let end;
  if (startStr === '') {
    const suffix = Number(endStr);
    if (!Number.isInteger(suffix) || suffix <= 0) return { valid: false };
    start = Math.max(0, totalBytes - suffix);
    end = totalBytes - 1;
  } else {
    start = Number(startStr);
    end = endStr === '' ? totalBytes - 1 : Math.min(Number(endStr), totalBytes - 1);
  }

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= totalBytes || start > end) {
    return { valid: false };
  }
  return { valid: true, start, end };
}

async function fetchVerifiedChunk(cfg, chunk) {
  for (const nodeId of chunk.node_ids) {
    try {
      const res = await cfg.nodePool.getChunk(nodeId, chunk.id);
      if (res.sha256 === chunk.sha256 && sha256Hex(res.data) === chunk.sha256) {
        return res.data;
      }
    } catch {
      // Failover to next replica
    }
  }
  throw new Error(`No healthy replica found for chunk ${chunk.id}`);
}

async function reassembleObject(cfg, obj) {
  const chunks = await cfg.store.getChunksForObject(obj.id);
  const parts = [];

  for (const chunk of chunks) {
    parts.push(await fetchVerifiedChunk(cfg, chunk));
  }

  const full = Buffer.concat(parts);
  if (obj.chunk_count === 1 && sha256Hex(full) !== obj.sha256) {
    throw new Error('Reassembled object failed whole-file SHA-256 integrity check');
  }
  return full;
}

async function reassembleRange(cfg, obj, start, end) {
  const chunks = (await cfg.store.getChunksForObject(obj.id)).sort((a, b) => a.chunk_index - b.chunk_index);
  const slices = [];
  let offset = 0;

  for (const chunk of chunks) {
    const chunkStart = offset;
    const chunkEnd = offset + chunk.size_bytes - 1;
    offset += chunk.size_bytes;

    if (chunkEnd < start || chunkStart > end) continue;

    const data = await fetchVerifiedChunk(cfg, chunk);
    const sliceStart = Math.max(0, start - chunkStart);
    const sliceEnd = Math.min(chunk.size_bytes - 1, end - chunkStart) + 1;
    slices.push(data.subarray(sliceStart, sliceEnd));
  }

  return Buffer.concat(slices);
}

async function serveObjectDownload(cfg, req, res, obj) {
  if (isEtagMatch(req.headers['if-none-match'], obj.sha256)) {
    setObjectMetadataHeaders(res, obj);
    res.status(304).end();
    return;
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const parsed = parseByteRange(rangeHeader, obj.size_bytes);
    if (!parsed || !parsed.valid) {
      res.setHeader('Content-Range', `bytes */${obj.size_bytes}`);
      res.status(416).json({ success: false, message: 'Range Not Satisfiable' });
      return;
    }
    const slice = await reassembleRange(cfg, obj, parsed.start, parsed.end);
    setObjectMetadataHeaders(res, obj);
    res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${obj.size_bytes}`);
    res.setHeader('Content-Length', String(slice.length));
    res.status(206).send(slice);
    return;
  }

  const data = await reassembleObject(cfg, obj);
  const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
  setObjectMetadataHeaders(res, obj);
  res.setHeader('Content-Disposition', `${disposition}; filename="${obj.key}"`);
  res.send(data);
}

export function createStorageController(cfg) {
  const { store, nodePool } = cfg;

  const logAction = async (actorId, actorEmail, action, resource, details) => {
    const entry = {
      id: uuidv4(),
      actor_id: actorId,
      actor_email: actorEmail,
      action,
      resource,
      details,
      created_at: new Date().toISOString(),
    };
    await store.appendAuditLog(entry);
    clusterEvents.emit('audit:new', entry);
  };

  return {
    async getUsageDashboard(req, res) {
      const stats = await store.getUsageDashboard(req.user.id);
      res.json({ success: true, message: 'Usage dashboard retrieved', data: stats });
    },

    async listBuckets(req, res) {
      const buckets = await store.listBucketsForUser(req.user.id);
      res.json({ success: true, message: 'Buckets listed', data: buckets });
    },

    async createBucket(req, res) {
      const name = String(req.body?.name || '')
        .trim()
        .toLowerCase();
      if (name.length < 3 || !/^[a-z0-9-]+$/.test(name)) {
        res.status(400).json({
          success: false,
          message: 'Bucket name must be >=3 chars (lowercase alphanumeric or hyphen)',
        });
        return;
      }
      const visibility = req.body?.visibility === 'public' ? 'public' : 'private';

      try {
        const created = await store.createBucket({
          id: uuidv4(),
          owner_id: req.user.id,
          name,
          visibility,
          created_at: new Date().toISOString(),
        });
        await logAction(req.user.id, req.user.email, 'BUCKET_CREATE', created.id, `Created bucket '${name}'`);
        res.status(201).json({ success: true, message: 'Bucket created', data: created });
      } catch (err) {
        res.status(409).json({ success: false, message: err?.message || 'Conflict' });
      }
    },

    async updateBucket(req, res) {
      const bucket = await store.getBucket(String(req.params.bucketId));
      if (!bucket) {
        res.status(404).json({ success: false, message: 'Bucket not found' });
        return;
      }
      if (bucket.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      if (req.body?.visibility === 'public' || req.body?.visibility === 'private') {
        bucket.visibility = req.body.visibility;
      }
      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        const cleanName = req.body.name.trim().toLowerCase();
        if (cleanName.length < 3 || !/^[a-z0-9-]+$/.test(cleanName)) {
          res.status(400).json({ success: false, message: 'Invalid bucket name' });
          return;
        }
        bucket.name = cleanName;
      }
      res.json({ success: true, message: 'Bucket updated', data: bucket });
    },

    async deleteBucket(req, res) {
      const bucket = await store.getBucket(String(req.params.bucketId));
      if (!bucket) {
        res.status(404).json({ success: false, message: 'Bucket not found' });
        return;
      }
      if (bucket.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const objects = await store.listObjectsInBucket(bucket.id);
      for (const obj of objects) {
        const chunks = await store.getChunksForObject(obj.id);
        for (const c of chunks) {
          for (const nodeId of c.node_ids) {
            await nodePool.deleteChunk(nodeId, c.id).catch(() => {});
          }
        }
      }

      await store.deleteBucket(bucket.id);
      await logAction(req.user.id, req.user.email, 'BUCKET_DELETE', bucket.id, `Deleted bucket '${bucket.name}'`);
      res.json({ success: true, message: 'Bucket deleted' });
    },

    async listObjects(req, res) {
      const bucket = await store.getBucket(String(req.params.bucketId));
      if (!bucket) {
        res.status(404).json({ success: false, message: 'Bucket not found' });
        return;
      }
      if (bucket.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      const allObjects = await store.listObjectsInBucket(bucket.id);
      const prefix = typeof req.query.prefix === 'string' ? req.query.prefix : '';
      const filtered = prefix ? allObjects.filter((o) => o.key.startsWith(prefix)) : allObjects;

      const hasPagination = req.query.limit !== undefined || req.query.cursor !== undefined;
      if (!hasPagination) {
        res.json({ success: true, message: 'Objects listed', data: filtered });
        return;
      }

      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : '';
      const cursorIdx = cursor ? filtered.findIndex((o) => o.id === cursor) : -1;
      const afterCursor = cursorIdx >= 0 ? filtered.slice(cursorIdx + 1) : filtered;
      const rawLimit = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 200) : 50;
      const page = afterCursor.slice(0, limit);
      const next_cursor = afterCursor.length > limit && page.length > 0 ? page[page.length - 1].id : null;

      res.json({ success: true, message: 'Objects listed', data: page, next_cursor });
    },

    async uploadObject(req, res) {
      const bucket = await store.getBucket(String(req.params.bucketId));
      if (!bucket) {
        res.status(404).json({ success: false, message: 'Bucket not found' });
        return;
      }
      if (bucket.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ success: false, message: "Missing 'file' multipart field" });
        return;
      }

      const data = req.file.buffer;
      const totalSize = data.length;
      const usage = await store.getUsageDashboard(req.user.id);
      if (usage.used_bytes + totalSize > usage.quota_bytes) {
        res.status(413).json({ success: false, message: 'Storage quota exceeded' });
        return;
      }

      const nodes = await nodePool.sweepHeartbeats(store);
      clusterEvents.emit('node:health', nodes);
      const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY').map((n) => n.node_id);
      if (healthyNodes.length === 0) {
        res.status(503).json({
          success: false,
          message: 'No healthy storage nodes available to accept chunks',
        });
        return;
      }

      const objectId = uuidv4();
      const fileSha256 = sha256Hex(data);
      const rawChunks = splitIntoChunks(data, cfg.chunkSizeBytes);
      const rf = Math.max(1, Math.min(cfg.replicationFactor, healthyNodes.length));
      const chunkMetas = [];

      for (const chunk of rawChunks) {
        const chunkId = `${objectId}-c${chunk.index}`;
        const targets = selectNodesForChunk(healthyNodes, chunk.index, rf);
        const storedNodes = [];

        for (const nodeId of targets) {
          try {
            await nodePool.putChunk(nodeId, chunkId, chunk.data, chunk.sha256);
            storedNodes.push(nodeId);
          } catch {
            // Continue attempting remaining replicas
          }
        }

        if (storedNodes.length === 0) {
          res.status(502).json({
            success: false,
            message: `Failed to persist chunk ${chunk.index} to any storage node`,
          });
          return;
        }

        chunkMetas.push({
          id: chunkId,
          object_id: objectId,
          chunk_index: chunk.index,
          size_bytes: chunk.data.length,
          sha256: chunk.sha256,
          node_ids: storedNodes,
        });
      }

      const isPublic =
        req.body?.is_public === 'true' ||
        req.body?.is_public === '1' ||
        bucket.visibility === 'public';

      const obj = {
        id: objectId,
        bucket_id: bucket.id,
        owner_id: req.user.id,
        key: req.file.originalname || `object-${objectId}.bin`,
        content_type: req.file.mimetype || 'application/octet-stream',
        size_bytes: totalSize,
        sha256: fileSha256,
        chunk_count: chunkMetas.length,
        replication_factor: rf,
        is_public: isPublic,
        created_at: new Date().toISOString(),
      };

      await store.createObject(obj, chunkMetas);
      await logAction(
        req.user.id,
        req.user.email,
        'OBJECT_UPLOAD',
        objectId,
        `Uploaded '${obj.key}' (${totalSize} bytes, RF=${rf})`
      );
      clusterEvents.emit('object:uploaded', obj);

      res.status(201).json({
        success: true,
        message: 'Object uploaded and replicated',
        data: obj,
      });
    },

    async headObject(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).end();
        return;
      }
      if (!obj.is_public && obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).end();
        return;
      }
      setObjectMetadataHeaders(res, obj);
      res.status(200).end();
    },

    async headPublicObject(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).end();
        return;
      }
      if (!obj.is_public) {
        res.status(403).end();
        return;
      }
      setObjectMetadataHeaders(res, obj);
      res.status(200).end();
    },

    async createPresignedUploadUrl(req, res) {
      const bucket = await store.getBucket(String(req.params.bucketId));
      if (!bucket) {
        res.status(404).json({ success: false, message: 'Bucket not found' });
        return;
      }
      if (bucket.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      const key = String(req.body?.key || '').trim();
      if (!key) {
        res.status(400).json({ success: false, message: 'key is required' });
        return;
      }
      const maxBytes = Math.max(1, Number(req.body?.max_bytes ?? 10 * 1024 * 1024));
      const rawTtl = Number(req.body?.expires_in ?? 300);
      const ttlSeconds = Number.isFinite(rawTtl) ? Math.min(Math.max(Math.floor(rawTtl), 10), 604800) : 300;
      const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
      const secret = cfg.jwtSecret || process.env.JWT_SECRET || 'doss-presign-secret';
      const sig = signPresignedUpload(secret, bucket.id, key, maxBytes, expires);
      const qs = new URLSearchParams({
        bucket_id: bucket.id,
        key,
        max_bytes: String(maxBytes),
        expires: String(expires),
        sig,
      });
      res.status(201).json({
        success: true,
        message: 'Presigned upload URL created',
        data: { url: `/api/presigned/upload?${qs.toString()}`, expires, max_bytes: maxBytes },
      });
    },

    async uploadPresignedObject(req, res) {
      const bucketId = String(req.query.bucket_id || '');
      const key = String(req.query.key || '');
      const maxBytes = Number(req.query.max_bytes || 0);
      const secret = cfg.jwtSecret || process.env.JWT_SECRET || 'doss-presign-secret';
      if (!bucketId || !key || !verifyPresignedUpload(secret, bucketId, key, maxBytes, req.query.expires, req.query.sig)) {
        res.status(403).json({ success: false, message: 'Invalid or expired presigned upload URL' });
        return;
      }
      const bucket = await store.getBucket(bucketId);
      if (!bucket) {
        res.status(404).json({ success: false, message: 'Bucket not found' });
        return;
      }
      const data = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || []);
      if (data.length > maxBytes) {
        res.status(413).json({ success: false, message: 'Payload exceeds presigned max_bytes limit' });
        return;
      }
      const usage = await store.getUsageDashboard(bucket.owner_id);
      if (usage.used_bytes + data.length > usage.quota_bytes) {
        res.status(413).json({ success: false, message: 'Storage quota exceeded' });
        return;
      }
      let nodes = await store.listNodes();
      if (nodes.length === 0) nodes = await nodePool.sweepHeartbeats(store);
      const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY').map((n) => n.node_id);
      if (healthyNodes.length === 0) {
        res.status(503).json({ success: false, message: 'No healthy storage nodes available' });
        return;
      }
      const objectId = uuidv4();
      const fileSha256 = sha256Hex(data);
      const rawChunks = splitIntoChunks(data, cfg.chunkSizeBytes);
      const rf = Math.max(1, Math.min(cfg.replicationFactor, healthyNodes.length));
      const chunkMetas = [];
      for (const chunk of rawChunks) {
        const chunkId = `${objectId}-c${chunk.index}`;
        const targets = selectNodesForChunk(healthyNodes, chunk.index, rf);
        const storedNodes = [];
        for (const nodeId of targets) {
          try {
            await nodePool.putChunk(nodeId, chunkId, chunk.data, chunk.sha256);
            storedNodes.push(nodeId);
          } catch {}
        }
        if (storedNodes.length === 0) {
          res.status(502).json({ success: false, message: `Failed to replicate chunk ${chunk.index}` });
          return;
        }
        chunkMetas.push({ id: chunkId, chunk_index: chunk.index, size_bytes: chunk.data.length, sha256: chunk.sha256, node_ids: storedNodes });
      }
      const obj = {
        id: objectId,
        bucket_id: bucket.id,
        owner_id: bucket.owner_id,
        key,
        content_type: String(req.headers['content-type'] || 'application/octet-stream'),
        size_bytes: data.length,
        sha256: fileSha256,
        chunk_count: chunkMetas.length,
        replication_factor: rf,
        is_public: bucket.visibility === 'public',
        created_at: new Date().toISOString(),
      };
      await store.createObject(obj, chunkMetas.map((c) => ({ ...c, object_id: objectId })));
      res.status(201).json({ success: true, message: 'Presigned object uploaded', data: obj });
    },

    async createPresignedUrl(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const secret = cfg.jwtSecret || process.env.JWT_SECRET || 'doss-presign-secret';
      const rawTtl = Number(req.body?.expires_in ?? 300);
      const ttlSeconds = Number.isFinite(rawTtl) ? Math.min(Math.max(Math.floor(rawTtl), 10), 604800) : 300;
      const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
      const sig = signPresignedDownload(secret, obj.id, expires);

      res.status(201).json({
        success: true,
        message: 'Presigned download URL created',
        data: {
          url: `/api/presigned/${obj.id}?expires=${expires}&sig=${sig}`,
          expires,
          expires_at: new Date(expires * 1000).toISOString(),
        },
      });
    },

    async downloadPresignedObject(req, res) {
      const objectId = String(req.params.objectId);
      const secret = cfg.jwtSecret || process.env.JWT_SECRET || 'doss-presign-secret';
      if (!verifyPresignedDownload(secret, objectId, req.query.expires, req.query.sig)) {
        res.status(403).json({ success: false, message: 'Invalid or expired presigned URL' });
        return;
      }

      const obj = await store.getObject(objectId);
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }

      try {
        await serveObjectDownload(cfg, req, res, obj);
      } catch (err) {
        res.status(502).json({ success: false, message: err?.message || 'Download failed' });
      }
    },

    async downloadObject(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (!obj.is_public && obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      try {
        await serveObjectDownload(cfg, req, res, obj);
      } catch (err) {
        res.status(502).json({ success: false, message: err?.message || 'Download failed' });
      }
    },

    async downloadPublicObject(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (!obj.is_public) {
        res.status(403).json({ success: false, message: 'Object is private; authentication required' });
        return;
      }
      try {
        await serveObjectDownload(cfg, req, res, obj);
      } catch (err) {
        res.status(502).json({ success: false, message: err?.message || 'Download failed' });
      }
    },

    async viewPublicObject(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (!obj.is_viewable) {
        res.status(403).json({ success: false, message: 'Selective viewing is disabled for this object' });
        return;
      }
      try {
        req.query.inline = '1';
        await serveObjectDownload(cfg, req, res, obj);
      } catch (err) {
        res.status(502).json({ success: false, message: err?.message || 'View failed' });
      }
    },

    async verifyObject(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const chunks = await store.getChunksForObject(obj.id);
      const results = [];

      for (const c of chunks) {
        const nodeStatuses = [];
        let healthyReplicas = 0;

        for (const nodeId of c.node_ids) {
          try {
            const v = await nodePool.verifyChunk(nodeId, c.id, c.sha256);
            if (v.exists && v.valid) healthyReplicas++;
            nodeStatuses.push({
              node_id: nodeId,
              exists: v.exists,
              valid: v.valid,
              actual_sha256: v.actual_sha256,
            });
          } catch {
            nodeStatuses.push({
              node_id: nodeId,
              exists: false,
              valid: false,
              actual_sha256: 'UNREACHABLE',
            });
          }
        }

        results.push({
          chunk_id: c.id,
          chunk_index: c.chunk_index,
          expected_sha256: c.sha256,
          healthy_replicas: healthyReplicas,
          total_replicas: c.node_ids.length,
          node_statuses: nodeStatuses,
        });
      }

      res.json({
        success: true,
        message: 'Object integrity verification complete',
        data: results,
      });
    },

    async updateObjectMetadata(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      const incoming = req.body?.metadata;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        res.status(400).json({ success: false, message: 'metadata object required' });
        return;
      }
      const sanitized = {};
      for (const [k, v] of Object.entries(incoming)) {
        const cleanKey = String(k).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
        if (cleanKey) sanitized[cleanKey] = String(v);
      }
      obj.metadata = { ...(obj.metadata || {}), ...sanitized };
      res.json({ success: true, message: 'Object metadata updated', data: { object_id: obj.id, metadata: obj.metadata } });
    },

    async updateObjectVisibility(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const isPublic = Boolean(req.body?.is_public);
      await store.setObjectVisibility(obj.id, isPublic);
      res.json({
        success: true,
        message: 'Object visibility updated',
        data: { object_id: obj.id, is_public: isPublic },
      });
    },

    async updateObjectViewable(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const isViewable = Boolean(req.body?.is_viewable);
      await store.setObjectViewable(obj.id, isViewable);
      res.json({
        success: true,
        message: 'Object watch access updated',
        data: { object_id: obj.id, is_viewable: isViewable },
      });
    },

    async copyObject(req, res) {
      const src = await store.getObject(String(req.params.objectId));
      if (!src) {
        res.status(404).json({ success: false, message: 'Source object not found' });
        return;
      }
      if (!src.is_public && src.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      const targetBucketId = String(req.body?.target_bucket_id || src.bucket_id);
      const targetBucket = await store.getBucket(targetBucketId);
      if (!targetBucket) {
        res.status(404).json({ success: false, message: 'Target bucket not found' });
        return;
      }
      if (targetBucket.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized for target bucket' });
        return;
      }
      const targetKey = String(req.body?.target_key || `${src.key}.copy`).trim();
      const data = await reassembleObject(cfg, src);
      let nodes = await store.listNodes();
      if (nodes.length === 0) nodes = await nodePool.sweepHeartbeats(store);
      const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY').map((n) => n.node_id);
      if (healthyNodes.length === 0) {
        res.status(503).json({ success: false, message: 'No healthy storage nodes available' });
        return;
      }
      const objectId = uuidv4();
      const rawChunks = splitIntoChunks(data, cfg.chunkSizeBytes);
      const rf = Math.max(1, Math.min(cfg.replicationFactor, healthyNodes.length));
      const chunkMetas = [];
      for (const chunk of rawChunks) {
        const chunkId = `${objectId}-c${chunk.index}`;
        const targets = selectNodesForChunk(healthyNodes, chunk.index, rf);
        const storedNodes = [];
        for (const nodeId of targets) {
          try {
            await nodePool.putChunk(nodeId, chunkId, chunk.data, chunk.sha256);
            storedNodes.push(nodeId);
          } catch {}
        }
        chunkMetas.push({ id: chunkId, chunk_index: chunk.index, size_bytes: chunk.data.length, sha256: chunk.sha256, node_ids: storedNodes });
      }
      const copyObj = {
        id: objectId,
        bucket_id: targetBucket.id,
        owner_id: req.user.id,
        key: targetKey,
        content_type: src.content_type,
        size_bytes: src.size_bytes,
        sha256: src.sha256,
        chunk_count: chunkMetas.length,
        replication_factor: rf,
        is_public: targetBucket.visibility === 'public',
        created_at: new Date().toISOString(),
      };
      await store.createObject(copyObj, chunkMetas.map((c) => ({ ...c, object_id: objectId })));
      res.status(201).json({ success: true, message: 'Object copied', data: copyObj });
    },

    async deleteObject(req, res) {
      const obj = await store.getObject(String(req.params.objectId));
      if (!obj) {
        res.status(404).json({ success: false, message: 'Object not found' });
        return;
      }
      if (obj.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const chunks = await store.getChunksForObject(obj.id);
      for (const c of chunks) {
        for (const nodeId of c.node_ids) {
          await nodePool.deleteChunk(nodeId, c.id).catch(() => {});
        }
      }

      await store.deleteObject(obj.id);
      await logAction(req.user.id, req.user.email, 'OBJECT_DELETE', obj.id, `Deleted '${obj.key}'`);
      clusterEvents.emit('object:deleted', { id: obj.id, bucket_id: obj.bucket_id });
      res.json({ success: true, message: 'Object deleted' });
    },

    async initChunkedUpload(req, res) {
      const bucket = await store.getBucket(String(req.params.bucketId));
      if (!bucket) {
        res.status(404).json({ success: false, message: 'Bucket not found' });
        return;
      }
      if (bucket.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const { key, content_type, size_bytes, total_chunks, is_public } = req.body ?? {};
      const totalSize = Number(size_bytes || 0);
      const totalChunks = Number(total_chunks || 1);
      if (!key || totalChunks < 1) {
        res.status(400).json({ success: false, message: 'key and total_chunks >= 1 required' });
        return;
      }

      const usage = await store.getUsageDashboard(req.user.id);
      if (usage.used_bytes + totalSize > usage.quota_bytes) {
        res.status(413).json({ success: false, message: 'Storage quota exceeded' });
        return;
      }

      const uploadId = uuidv4();
      await store.createUploadSession({
        id: uploadId,
        bucket_id: bucket.id,
        owner_id: req.user.id,
        key: String(key),
        content_type: String(content_type || 'application/octet-stream'),
        size_bytes: totalSize,
        is_public: Boolean(is_public) || bucket.visibility === 'public',
        total_chunks: totalChunks,
      });

      res.status(201).json({
        success: true,
        message: 'Chunked upload initialized',
        data: { upload_id: uploadId },
      });
    },

    async uploadChunkPart(req, res) {
      const session = await store.getUploadSession(String(req.params.uploadId));
      if (!session) {
        res.status(404).json({ success: false, message: 'Upload session not found' });
        return;
      }
      if (session.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const chunkIndex = Number(req.params.index);
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.total_chunks) {
        res.status(400).json({ success: false, message: 'Invalid chunk index' });
        return;
      }

      const data = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || []);
      const chunkSha = sha256Hex(data);

      let nodes = await store.listNodes();
      if (nodes.length === 0) {
        nodes = await nodePool.sweepHeartbeats(store);
      }
      const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY').map((n) => n.node_id);
      if (healthyNodes.length === 0) {
        res.status(503).json({ success: false, message: 'No healthy storage nodes available' });
        return;
      }

      const chunkId = `${session.id}-c${chunkIndex}`;
      const rf = Math.max(1, Math.min(cfg.replicationFactor, healthyNodes.length));
      const targets = selectNodesForChunk(healthyNodes, chunkIndex, rf);
      const storedNodes = [];

      await Promise.all(
        targets.map(async (nodeId) => {
          try {
            await nodePool.putChunk(nodeId, chunkId, data, chunkSha);
            storedNodes.push(nodeId);
          } catch {
            // Ignore failed replica if another succeeds
          }
        })
      );

      if (storedNodes.length === 0) {
        res.status(502).json({ success: false, message: `Failed to persist chunk ${chunkIndex}` });
        return;
      }

      await store.addUploadPart(session.id, {
        id: chunkId,
        chunk_index: chunkIndex,
        size_bytes: data.length,
        sha256: chunkSha,
        node_ids: storedNodes,
      });

      res.json({
        success: true,
        message: `Chunk ${chunkIndex} stored`,
        data: { chunk_id: chunkId, chunk_index: chunkIndex, sha256: chunkSha },
      });
    },

    async getChunkedUploadStatus(req, res) {
      const session = await store.getUploadSession(String(req.params.uploadId));
      if (!session) {
        res.status(404).json({ success: false, message: 'Upload session not found' });
        return;
      }
      if (session.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      const uploadedIndices = (session.parts || []).map((p) => p.chunk_index).sort((a, b) => a - b);
      res.json({
        success: true,
        message: 'Upload session retrieved',
        data: {
          upload_id: session.id,
          key: session.key,
          total_chunks: session.total_chunks,
          uploaded_chunks: uploadedIndices,
        },
      });
    },

    async abortChunkedUpload(req, res) {
      const session = await store.getUploadSession(String(req.params.uploadId));
      if (!session) {
        res.status(404).json({ success: false, message: 'Upload session not found' });
        return;
      }
      if (session.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }
      for (const p of session.parts || []) {
        for (const nodeId of p.node_ids || []) {
          await nodePool.deleteChunk(nodeId, p.id).catch(() => {});
        }
      }
      await store.deleteUploadSession(session.id);
      res.json({ success: true, message: 'Chunked upload aborted and chunks cleaned up' });
    },

    async completeChunkedUpload(req, res) {
      const session = await store.getUploadSession(String(req.params.uploadId));
      if (!session) {
        res.status(404).json({ success: false, message: 'Upload session not found' });
        return;
      }
      if (session.owner_id !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ success: false, message: 'Not authorized' });
        return;
      }

      const sortedParts = [...session.parts].sort((a, b) => a.chunk_index - b.chunk_index);
      if (sortedParts.length !== session.total_chunks) {
        res.status(400).json({
          success: false,
          message: `Expected ${session.total_chunks} chunks, got ${sortedParts.length}`,
        });
        return;
      }

      const totalBytes = sortedParts.reduce((acc, p) => acc + p.size_bytes, 0);
      const compositeSha = computeCompositeSha256(sortedParts);

      const rf = Math.max(1, sortedParts[0]?.node_ids.length || 1);
      const obj = {
        id: session.id,
        bucket_id: session.bucket_id,
        owner_id: session.owner_id,
        key: session.key,
        content_type: session.content_type,
        size_bytes: totalBytes,
        sha256: compositeSha,
        chunk_count: sortedParts.length,
        replication_factor: rf,
        is_public: session.is_public,
        created_at: new Date().toISOString(),
      };

      const chunkMetas = sortedParts.map((p) => ({ ...p, object_id: session.id }));
      await store.createObject(obj, chunkMetas);
      await store.deleteUploadSession(session.id);

      await logAction(
        req.user.id,
        req.user.email,
        'OBJECT_UPLOAD',
        obj.id,
        `Uploaded '${obj.key}' (${totalBytes} bytes, ${sortedParts.length} chunks, RF=${rf})`
      );
      clusterEvents.emit('object:uploaded', obj);

      res.status(201).json({
        success: true,
        message: 'Chunked object uploaded and replicated',
        data: obj,
      });
    },
  };
}
