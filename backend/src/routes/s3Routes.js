import express, { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { authenticate } from '../middleware/auth.js';
import { selectNodesForChunk, sha256Hex, splitIntoChunks } from '../services/chunker.js';

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildS3Router(deps) {
  const router = Router();
  const auth = authenticate(deps.jwtSecret);
  const { store, nodePool } = deps;

  async function findBucketByName(bucketName, userId) {
    const buckets = await store.listBucketsForUser(userId);
    return buckets.find((b) => b.name.toLowerCase() === String(bucketName).toLowerCase()) || null;
  }

  router.get('/:bucket', auth, async (req, res) => {
    const bucket = await findBucketByName(req.params.bucket, req.user.id);
    if (!bucket) return res.status(404).send('<Error><Code>NoSuchBucket</Code></Error>');
    const prefix = String(req.query.prefix || '');
    const all = await store.listObjectsInBucket(bucket.id);
    const items = prefix ? all.filter((o) => o.key.startsWith(prefix)) : all;
    const contents = items
      .map(
        (o) =>
          `<Contents><Key>${escapeXml(o.key)}</Key><LastModified>${escapeXml(o.created_at)}</LastModified><ETag>"${o.sha256}"</ETag><Size>${o.size_bytes}</Size></Contents>`
      )
      .join('');
    res.setHeader('Content-Type', 'application/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>${escapeXml(bucket.name)}</Name><Prefix>${escapeXml(prefix)}</Prefix><KeyCount>${items.length}</KeyCount>${contents}</ListBucketResult>`);
  });

  router.head('/:bucket/:key(*)', auth, async (req, res) => {
    const bucket = await findBucketByName(req.params.bucket, req.user.id);
    if (!bucket) return res.status(404).end();
    const all = await store.listObjectsInBucket(bucket.id);
    const obj = all.find((o) => o.key === req.params.key);
    if (!obj) return res.status(404).end();
    res.setHeader('Content-Type', obj.content_type || 'application/octet-stream');
    res.setHeader('Content-Length', String(obj.size_bytes));
    res.setHeader('ETag', `"${obj.sha256}"`);
    res.status(200).end();
  });

  router.put('/:bucket/:key(*)', auth, express.raw({ type: '*/*', limit: '20mb' }), async (req, res) => {
    const bucket = await findBucketByName(req.params.bucket, req.user.id);
    if (!bucket) return res.status(404).send('<Error><Code>NoSuchBucket</Code></Error>');
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || []);
    let nodes = await store.listNodes();
    if (nodes.length === 0) nodes = await nodePool.sweepHeartbeats(store);
    const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY').map((n) => n.node_id);
    if (healthyNodes.length === 0) return res.status(503).send('<Error><Code>ServiceUnavailable</Code></Error>');

    const objectId = uuidv4();
    const fileSha256 = sha256Hex(data);
    const rawChunks = splitIntoChunks(data, deps.chunkSizeBytes);
    const rf = Math.max(1, Math.min(deps.replicationFactor, healthyNodes.length));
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
      if (storedNodes.length === 0) return res.status(502).end();
      chunkMetas.push({ id: chunkId, chunk_index: chunk.index, size_bytes: chunk.data.length, sha256: chunk.sha256, node_ids: storedNodes });
    }
    const obj = {
      id: objectId,
      bucket_id: bucket.id,
      owner_id: bucket.owner_id,
      key: req.params.key,
      content_type: String(req.headers['content-type'] || 'application/octet-stream'),
      size_bytes: data.length,
      sha256: fileSha256,
      chunk_count: chunkMetas.length,
      replication_factor: rf,
      is_public: bucket.visibility === 'public',
      created_at: new Date().toISOString(),
    };
    await store.createObject(obj, chunkMetas.map((c) => ({ ...c, object_id: objectId })));
    res.setHeader('ETag', `"${fileSha256}"`);
    res.status(200).end();
  });

  router.get('/:bucket/:key(*)', auth, async (req, res) => {
    const bucket = await findBucketByName(req.params.bucket, req.user.id);
    if (!bucket) return res.status(404).send('<Error><Code>NoSuchBucket</Code></Error>');
    const all = await store.listObjectsInBucket(bucket.id);
    const obj = all.find((o) => o.key === req.params.key);
    if (!obj) return res.status(404).send('<Error><Code>NoSuchKey</Code></Error>');
    const chunks = await store.getChunksForObject(obj.id);
    const parts = [];
    for (const c of chunks) {
      let buf = null;
      for (const nid of c.node_ids) {
        try {
          const got = await nodePool.getChunk(nid, c.id);
          if (got.sha256 === c.sha256) {
            buf = got.data;
            break;
          }
        } catch {}
      }
      if (!buf) return res.status(502).end();
      parts.push(buf);
    }
    res.setHeader('Content-Type', obj.content_type || 'application/octet-stream');
    res.setHeader('ETag', `"${obj.sha256}"`);
    res.send(Buffer.concat(parts));
  });

  router.delete('/:bucket/:key(*)', auth, async (req, res) => {
    const bucket = await findBucketByName(req.params.bucket, req.user.id);
    if (!bucket) return res.status(404).end();
    const all = await store.listObjectsInBucket(bucket.id);
    const obj = all.find((o) => o.key === req.params.key);
    if (!obj) return res.status(404).end();
    const chunks = await store.getChunksForObject(obj.id);
    for (const c of chunks) {
      for (const nid of c.node_ids) await nodePool.deleteChunk(nid, c.id).catch(() => {});
    }
    await store.deleteObject(obj.id);
    res.status(204).end();
  });

  return router;
}
