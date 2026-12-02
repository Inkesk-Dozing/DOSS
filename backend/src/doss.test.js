import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as grpc from '@grpc/grpc-js';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { computeCompositeSha256, selectNodesForChunk, sha256Hex, splitIntoChunks } from './services/chunker.js';
import { sanitizeObjectKey } from './services/keySanitizer.js';
import { NodePool } from './services/nodePool.js';
import { createGrpcStorageServer, LocalStorageNodeHandler } from './storageNode.js';
import { InMemoryMetadataStore } from './store/index.js';

describe('Chunker & Replication Placement', () => {
  it('splits payload into chunks and preserves SHA-256 on reassembly', () => {
    const payload = Buffer.alloc(5000, 42);
    const fullSha = sha256Hex(payload);
    const chunks = splitIntoChunks(payload, 2048);

    expect(chunks).toHaveLength(3);
    expect(chunks[0].data.length).toBe(2048);
    expect(chunks[1].data.length).toBe(2048);
    expect(chunks[2].data.length).toBe(904);

    const reassembled = Buffer.concat(chunks.map((c) => c.data));
    expect(sha256Hex(reassembled)).toBe(fullSha);
  });

  it('rotates replica placement across healthy nodes', () => {
    const nodes = ['node-1', 'node-2', 'node-3'];
    expect(selectNodesForChunk(nodes, 0, 2)).toEqual(['node-1', 'node-2']);
    expect(selectNodesForChunk(nodes, 1, 2)).toEqual(['node-2', 'node-3']);
    expect(selectNodesForChunk(nodes, 2, 2)).toEqual(['node-3', 'node-1']);
  });

  it('sanitizes traversal segments and control chars from object keys', () => {
    expect(sanitizeObjectKey('../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeObjectKey('logs\\2026/./app.log\x00')).toBe('logs/2026/app.log');
  });

  it('computes deterministic composite SHA-256 from ordered chunk digests', () => {
    const d1 = computeCompositeSha256([{ sha256: 'aaa' }, { sha256: 'bbb' }]);
    const d2 = computeCompositeSha256([{ sha256: 'aaa' }, { sha256: 'bbb' }]);
    expect(d1).toBe(d2);
    expect(d1).toHaveLength(64);
  });
});

describe('gRPC StorageNode + Express Control Plane E2E', () => {
  let tmpDir1;
  let tmpDir2;
  let server1;
  let server2;
  let port1;
  let port2;
  let app;

  beforeAll(async () => {
    tmpDir1 = await fs.mkdtemp(path.join(os.tmpdir(), 'vm-node1-'));
    tmpDir2 = await fs.mkdtemp(path.join(os.tmpdir(), 'vm-node2-'));

    const h1 = new LocalStorageNodeHandler('node-1', tmpDir1, 1024 * 1024 * 100);
    const h2 = new LocalStorageNodeHandler('node-2', tmpDir2, 1024 * 1024 * 100);
    server1 = createGrpcStorageServer(h1);
    server2 = createGrpcStorageServer(h2);

    port1 = await new Promise((resolve, reject) => {
      server1.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) =>
        err ? reject(err) : resolve(p)
      );
    });
    port2 = await new Promise((resolve, reject) => {
      server2.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) =>
        err ? reject(err) : resolve(p)
      );
    });

    const pool = new NodePool([
      { node_id: 'node-1', grpc_addr: `127.0.0.1:${port1}` },
      { node_id: 'node-2', grpc_addr: `127.0.0.1:${port2}` },
    ]);

    app = createApp({
      store: new InMemoryMetadataStore(),
      nodePool: pool,
      jwtSecret: 'test-secret',
      chunkSizeBytes: 2048,
      replicationFactor: 2,
    });
  });

  afterAll(async () => {
    server1.forceShutdown();
    server2.forceShutdown();
    await fs.rm(tmpDir1, { recursive: true, force: true });
    await fs.rm(tmpDir2, { recursive: true, force: true });
  });

  it('registers user, enforces RBAC, uploads/replicates/verifies/downloads file', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'alice@DOSS.io',
      full_name: 'Alice',
      password: 'password123',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.data.token;
    const refreshToken = reg.body.data.refresh_token;
    expect(refreshToken).toBeTruthy();

    const refRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refresh_token: refreshToken });
    expect(refRes.status).toBe(200);
    expect(refRes.body.data.token).toBeTruthy();

    const adminRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${token}`);
    expect(adminRes.status).toBe(403);

    const treeForbiddenRes = await request(app)
      .get('/api/admin/storage-tree')
      .set('Authorization', `Bearer ${token}`);
    expect(treeForbiddenRes.status).toBe(403);

    const bucketRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'test-bucket', visibility: 'private' });
    expect(bucketRes.status).toBe(201);
    const bucketId = bucketRes.body.data.id;

    const fileBytes = Buffer.alloc(5000, 77);
    const upRes = await request(app)
      .post(`/api/buckets/${bucketId}/objects`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', fileBytes, 'sample.bin');
    expect(upRes.status).toBe(201);
    expect(upRes.body.data.chunk_count).toBe(3);
    expect(upRes.body.data.replication_factor).toBe(2);
    const objectId = upRes.body.data.id;

    const verRes = await request(app)
      .post(`/api/objects/${objectId}/verify`)
      .set('Authorization', `Bearer ${token}`);
    expect(verRes.status).toBe(200);
    expect(verRes.body.data).toHaveLength(3);
    expect(verRes.body.data[0].healthy_replicas).toBe(2);

    const dlRes = await request(app)
      .get(`/api/objects/${objectId}/download`)
      .set('Authorization', `Bearer ${token}`);
    expect(dlRes.status).toBe(200);
    expect(Buffer.compare(dlRes.body, fileBytes)).toBe(0);

    const privPublicRes = await request(app).get(`/api/public/objects/${objectId}`);
    expect(privPublicRes.status).toBe(403);

    const toggleRes = await request(app)
      .patch(`/api/objects/${objectId}/visibility`)
      .set('Authorization', `Bearer ${token}`)
      .send({ is_public: true });
    expect(toggleRes.status).toBe(200);

    const pubDlRes = await request(app).get(`/api/public/objects/${objectId}`);
    expect(pubDlRes.status).toBe(200);
    expect(Buffer.compare(pubDlRes.body, fileBytes)).toBe(0);

    const usageRes = await request(app)
      .get('/api/dashboard/usage')
      .set('Authorization', `Bearer ${token}`);
    expect(usageRes.status).toBe(200);
    expect(usageRes.body.data.total_objects).toBe(1);
    expect(usageRes.body.data.total_chunks).toBe(3);
    expect(usageRes.body.data.total_replicas).toBe(6);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .send({ refresh_token: refreshToken });
    expect(logoutRes.status).toBe(200);

    const revokedRefreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refresh_token: refreshToken });
    expect(revokedRefreshRes.status).toBe(401);

    const delObjRes = await request(app)
      .delete(`/api/objects/${objectId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delObjRes.status).toBe(200);

    const delBucketRes = await request(app)
      .delete(`/api/buckets/${bucketId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delBucketRes.status).toBe(200);
  });

  it('supports chunked upload (init -> chunk parts -> complete -> download)', async () => {
    const loginRes = await request(app).post('/api/auth/register').send({
      email: 'bob@doss.io',
      full_name: 'Bob',
      password: 'password123',
    });
    const token = loginRes.body.data.token;

    const bucketRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'video-bucket', visibility: 'private' });
    const bucketId = bucketRes.body.data.id;

    const part0 = Buffer.alloc(1500, 11);
    const part1 = Buffer.alloc(1200, 22);
    const full = Buffer.concat([part0, part1]);

    const initRes = await request(app)
      .post(`/api/buckets/${bucketId}/uploads/init`)
      .set('Authorization', `Bearer ${token}`)
      .send({ key: 'demo.mp4', content_type: 'video/mp4', size_bytes: full.length, total_chunks: 2 });
    expect(initRes.status).toBe(201);
    const uploadId = initRes.body.data.upload_id;

    const p0Res = await request(app)
      .post(`/api/uploads/${uploadId}/chunk/0`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/octet-stream')
      .send(part0);
    expect(p0Res.status).toBe(200);

    const p1Res = await request(app)
      .post(`/api/uploads/${uploadId}/chunk/1`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/octet-stream')
      .send(part1);
    expect(p1Res.status).toBe(200);

    const compRes = await request(app)
      .post(`/api/uploads/${uploadId}/complete`)
      .set('Authorization', `Bearer ${token}`);
    expect(compRes.status).toBe(201);
    expect(compRes.body.data.chunk_count).toBe(2);

    const dlRes = await request(app)
      .get(`/api/objects/${compRes.body.data.id}/download`)
      .set('Authorization', `Bearer ${token}`);
    expect(dlRes.status).toBe(200);
    expect(Buffer.compare(dlRes.body, full)).toBe(0);
  });

  it('supports HEAD metadata probe on private and public objects', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'headprobe@doss.io',
      full_name: 'Head Probe',
      password: 'password123',
    });
    const token = reg.body.data.token;

    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'head-bucket', visibility: 'private' });
    const bucketId = bRes.body.data.id;

    const payload = Buffer.from('hello metadata probe');
    const upRes = await request(app)
      .post(`/api/buckets/${bucketId}/objects`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', payload, 'probe.txt');
    expect(upRes.status).toBe(201);
    const objId = upRes.body.data.id;

    const headPrivate = await request(app)
      .head(`/api/objects/${objId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(headPrivate.status).toBe(200);
    expect(headPrivate.headers['content-length']).toBe(String(payload.length));
    expect(headPrivate.headers['etag']).toBe(`"${upRes.body.data.sha256}"`);
    expect(headPrivate.headers['x-doss-sha256']).toBe(upRes.body.data.sha256);
    expect(headPrivate.headers['accept-ranges']).toBe('bytes');

    const headPubDenied = await request(app).head(`/api/public/objects/${objId}`);
    expect(headPubDenied.status).toBe(403);

    await request(app)
      .patch(`/api/objects/${objId}/visibility`)
      .set('Authorization', `Bearer ${token}`)
      .send({ is_public: true });

    const headPubOk = await request(app).head(`/api/public/objects/${objId}`);
    expect(headPubOk.status).toBe(200);
    expect(headPubOk.headers['content-length']).toBe(String(payload.length));
  });

  it('supports ETag and If-None-Match 304 conditional caching on downloads', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'etag@doss.io',
      full_name: 'ETag User',
      password: 'password123',
    });
    const token = reg.body.data.token;

    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'etag-bucket', visibility: 'public' });
    const bucketId = bRes.body.data.id;

    const payload = Buffer.from('cacheable object bytes');
    const upRes = await request(app)
      .post(`/api/buckets/${bucketId}/objects`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', payload, 'cache.txt');
    const objId = upRes.body.data.id;
    const expectedEtag = `"${upRes.body.data.sha256}"`;

    const first = await request(app)
      .get(`/api/objects/${objId}/download`)
      .set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(200);
    expect(first.headers['etag']).toBe(expectedEtag);

    const cachedPriv = await request(app)
      .get(`/api/objects/${objId}/download`)
      .set('Authorization', `Bearer ${token}`)
      .set('If-None-Match', expectedEtag);
    expect(cachedPriv.status).toBe(304);

    const cachedPub = await request(app)
      .get(`/api/public/objects/${objId}`)
      .set('If-None-Match', upRes.body.data.sha256);
    expect(cachedPub.status).toBe(304);
  });

  it('supports HTTP Range 206 partial content and 416 invalid range on multi-chunk downloads', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'range@doss.io',
      full_name: 'Range User',
      password: 'password123',
    });
    const token = reg.body.data.token;

    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'range-bucket', visibility: 'private' });
    const bucketId = bRes.body.data.id;

    const payload = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
    const upRes = await request(app)
      .post(`/api/buckets/${bucketId}/objects`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', payload, 'range.bin');
    expect(upRes.status).toBe(201);
    const objId = upRes.body.data.id;

    // Cross-chunk range (chunkSizeBytes = 2048 -> spans chunk 0 and chunk 1)
    const r1 = await request(app)
      .get(`/api/objects/${objId}/download`)
      .set('Authorization', `Bearer ${token}`)
      .set('Range', 'bytes=2000-2100');
    expect(r1.status).toBe(206);
    expect(r1.headers['content-range']).toBe('bytes 2000-2100/5000');
    expect(r1.headers['content-length']).toBe('101');
    expect(Buffer.compare(r1.body, payload.subarray(2000, 2101))).toBe(0);

    // Suffix range
    const r2 = await request(app)
      .get(`/api/objects/${objId}/download`)
      .set('Authorization', `Bearer ${token}`)
      .set('Range', 'bytes=-100');
    expect(r2.status).toBe(206);
    expect(r2.headers['content-range']).toBe('bytes 4900-4999/5000');
    expect(Buffer.compare(r2.body, payload.subarray(4900))).toBe(0);

    // Out-of-bounds range
    const r3 = await request(app)
      .get(`/api/objects/${objId}/download`)
      .set('Authorization', `Bearer ${token}`)
      .set('Range', 'bytes=9999-10000');
    expect(r3.status).toBe(416);
    expect(r3.headers['content-range']).toBe('bytes */5000');
  });

  it('supports HMAC-SHA256 presigned download URLs and rejects tampered/expired signatures', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'presign@doss.io',
      full_name: 'Presign User',
      password: 'password123',
    });
    const token = reg.body.data.token;

    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'presign-bucket', visibility: 'private' });
    const bucketId = bRes.body.data.id;

    const payload = Buffer.from('secret presigned payload');
    const upRes = await request(app)
      .post(`/api/buckets/${bucketId}/objects`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', payload, 'secret.txt');
    const objId = upRes.body.data.id;

    const signRes = await request(app)
      .post(`/api/objects/${objId}/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ expires_in: 120 });
    expect(signRes.status).toBe(201);
    const signedUrl = signRes.body.data.url;

    // Works without JWT
    const dlRes = await request(app).get(signedUrl);
    expect(dlRes.status).toBe(200);
    expect(dlRes.text).toBe(payload.toString());

    // Tampered signature rejected
    const tampered = await request(app).get(`${signedUrl}0`);
    expect(tampered.status).toBe(403);

    // Expired timestamp rejected
    const expired = await request(app).get(`/api/presigned/${objId}?expires=1000&sig=deadbeef`);
    expect(expired.status).toBe(403);
  });

  it('supports bucket prefix search and cursor pagination on object listing', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'prefix@doss.io',
      full_name: 'Prefix User',
      password: 'password123',
    });
    const token = reg.body.data.token;

    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'prefix-bucket', visibility: 'private' });
    const bucketId = bRes.body.data.id;

    for (const name of ['logs-a.txt', 'logs-b.txt', 'images-c.png']) {
      const up = await request(app)
        .post(`/api/buckets/${bucketId}/objects`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', Buffer.from(`data:${name}`), name);
      expect(up.status).toBe(201);
    }

    const prefixRes = await request(app)
      .get(`/api/buckets/${bucketId}/objects?prefix=logs-`)
      .set('Authorization', `Bearer ${token}`);
    expect(prefixRes.status).toBe(200);
    expect(prefixRes.body.data).toHaveLength(2);
    expect(prefixRes.body.data.every((o) => o.key.startsWith('logs-'))).toBe(true);

    const page1 = await request(app)
      .get(`/api/buckets/${bucketId}/objects?limit=2`)
      .set('Authorization', `Bearer ${token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.next_cursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/api/buckets/${bucketId}/objects?limit=2&cursor=${page1.body.next_cursor}`)
      .set('Authorization', `Bearer ${token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.next_cursor).toBeNull();
  });
  it('supports HMAC-SHA256 presigned upload URLs and enforces max_bytes & expiry', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'presignup@doss.io',
      full_name: 'Presign Upload',
      password: 'password123',
    });
    const token = reg.body.data.token;
    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'presignup-bucket', visibility: 'private' });
    const bucketId = bRes.body.data.id;

    const signRes = await request(app)
      .post(`/api/buckets/${bucketId}/presign-upload`)
      .set('Authorization', `Bearer ${token}`)
      .send({ key: 'direct.txt', max_bytes: 50, expires_in: 120 });
    expect(signRes.status).toBe(201);

    const okPut = await request(app)
      .put(signRes.body.data.url)
      .set('Content-Type', 'text/plain')
      .send(Buffer.from('hello presigned upload'));
    expect(okPut.status).toBe(201);
    expect(okPut.body.data.key).toBe('direct.txt');

    const tooBig = await request(app)
      .put(signRes.body.data.url)
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.alloc(100, 1));
    expect(tooBig.status).toBe(413);

    const badSig = await request(app)
      .put(`${signRes.body.data.url}0`)
      .send(Buffer.from('bad'));
    expect(badSig.status).toBe(403);
  });
  it('supports S3-compatible REST adapter (/s3/:bucket/:key)', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 's3user@doss.io',
      full_name: 'S3 User',
      password: 'password123',
    });
    const token = reg.body.data.token;
    await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 's3-bucket', visibility: 'private' });

    const putRes = await request(app)
      .put('/s3/s3-bucket/docs/hello.txt')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'text/plain')
      .send(Buffer.from('hello s3'));
    expect(putRes.status).toBe(200);
    expect(putRes.headers['etag']).toBeTruthy();

    const headRes = await request(app)
      .head('/s3/s3-bucket/docs/hello.txt')
      .set('Authorization', `Bearer ${token}`);
    expect(headRes.status).toBe(200);
    expect(headRes.headers['content-length']).toBe('8');

    const listRes = await request(app)
      .get('/s3/s3-bucket?prefix=docs/')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.text).toContain('<Key>docs/hello.txt</Key>');

    const getRes = await request(app)
      .get('/s3/s3-bucket/docs/hello.txt')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.text).toBe('hello s3');

    const delRes = await request(app)
      .delete('/s3/s3-bucket/docs/hello.txt')
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(204);
  });
  it('supports chunked upload session status and abort cleanup', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'abort@doss.io',
      full_name: 'Abort User',
      password: 'password123',
    });
    const token = reg.body.data.token;
    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'abort-bucket', visibility: 'private' });
    const bucketId = bRes.body.data.id;

    const initRes = await request(app)
      .post(`/api/buckets/${bucketId}/uploads/init`)
      .set('Authorization', `Bearer ${token}`)
      .send({ key: 'aborted.bin', size_bytes: 2048, total_chunks: 2 });
    const uploadId = initRes.body.data.upload_id;

    await request(app)
      .post(`/api/uploads/${uploadId}/chunk/0`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.alloc(1024, 5));

    const statusRes = await request(app)
      .get(`/api/uploads/${uploadId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.uploaded_chunks).toEqual([0]);

    const abortRes = await request(app)
      .delete(`/api/uploads/${uploadId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(abortRes.status).toBe(200);

    const missingRes = await request(app)
      .get(`/api/uploads/${uploadId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(missingRes.status).toBe(404);
  });
  it('exposes /api/metrics, security headers, X-Request-Id, verbose health, copy, and metadata', async () => {
    const healthRes = await request(app).get('/api/health?verbose=1');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['x-request-id']).toBeTruthy();
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(typeof healthRes.body.uptime_seconds).toBe('number');

    const metricsRes = await request(app).get('/api/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.text).toContain('doss_http_requests_total');

    const reg = await request(app).post('/api/auth/register').send({
      email: 'meta@doss.io',
      full_name: 'Meta User',
      password: 'password123',
    });
    const token = reg.body.data.token;
    const bRes = await request(app)
      .post('/api/buckets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'meta-bucket', visibility: 'private' });
    const bucketId = bRes.body.data.id;

    const patchBucket = await request(app)
      .patch(`/api/buckets/${bucketId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ visibility: 'public' });
    expect(patchBucket.status).toBe(200);
    expect(patchBucket.body.data.visibility).toBe('public');

    const up = await request(app)
      .post(`/api/buckets/${bucketId}/objects`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('meta-bytes'), 'meta.txt');
    const objId = up.body.data.id;

    const metaPatch = await request(app)
      .patch(`/api/objects/${objId}/metadata`)
      .set('Authorization', `Bearer ${token}`)
      .send({ metadata: { env: 'prod' } });
    expect(metaPatch.status).toBe(200);

    const headRes = await request(app)
      .head(`/api/objects/${objId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(headRes.headers['x-doss-meta-env']).toBe('prod');

    const copyRes = await request(app)
      .post(`/api/objects/${objId}/copy`)
      .set('Authorization', `Bearer ${token}`)
      .send({ target_key: 'meta-copy.txt' });
    expect(copyRes.status).toBe(201);
    expect(copyRes.body.data.key).toBe('meta-copy.txt');
  });
});
