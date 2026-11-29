import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as grpc from '@grpc/grpc-js';
import { loadStorageProto } from './services/protoLoader.js';
import { sha256Hex } from './services/chunker.js';

export class LocalStorageNodeHandler {
  constructor(nodeId, dataDir, capacityBytes) {
    this.nodeId = nodeId;
    this.dataDir = dataDir;
    this.capacityBytes = capacityBytes;
    this.startedAt = Date.now();
  }

  chunkPath(chunkId) {
    if (!chunkId || !/^[a-zA-Z0-9_-]+$/.test(chunkId)) {
      throw new Error('Invalid chunk_id format');
    }
    return path.join(this.dataDir, `${chunkId}.chunk`);
  }

  async putChunk(req) {
    const filePath = this.chunkPath(req.chunk_id);
    const data = Buffer.isBuffer(req.data) ? req.data : Buffer.from(req.data || []);
    const actualSha = sha256Hex(data);

    if (req.sha256 && req.sha256 !== actualSha) {
      return {
        success: false,
        chunk_id: req.chunk_id,
        size_bytes: 0,
        sha256: actualSha,
        error: 'Checksum mismatch on chunk arrival',
      };
    }

    await fs.mkdir(this.dataDir, { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    await fs.writeFile(tmpPath, data);
    await fs.rename(tmpPath, filePath);

    return {
      success: true,
      chunk_id: req.chunk_id,
      size_bytes: data.length,
      sha256: actualSha,
      error: '',
    };
  }

  async getChunk(req) {
    const filePath = this.chunkPath(req.chunk_id);
    try {
      const data = await fs.readFile(filePath);
      return {
        found: true,
        data,
        sha256: sha256Hex(data),
        error: '',
      };
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return { found: false, data: Buffer.alloc(0), sha256: '', error: 'Chunk not found' };
      }
      throw err;
    }
  }

  async deleteChunk(req) {
    const filePath = this.chunkPath(req.chunk_id);
    try {
      await fs.unlink(filePath);
      return { success: true, error: '' };
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return { success: true, error: '' };
      }
      return { success: false, error: err?.message || 'Delete failed' };
    }
  }

  async verifyChunk(req) {
    const filePath = this.chunkPath(req.chunk_id);
    try {
      const data = await fs.readFile(filePath);
      const actual = sha256Hex(data);
      const valid = !req.expected_sha256 || actual === req.expected_sha256;
      return { exists: true, valid, actual_sha256: actual };
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return { exists: false, valid: false, actual_sha256: '' };
      }
      throw err;
    }
  }

  async heartbeat() {
    let chunkCount = 0;
    let usedBytes = 0;
    try {
      const entries = await fs.readdir(this.dataDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith('.chunk')) {
          const stat = await fs.stat(path.join(this.dataDir, entry.name));
          chunkCount++;
          usedBytes += stat.size;
        }
      }
    } catch {
      // Directory may not exist yet
    }

    return {
      node_id: this.nodeId,
      status: 'HEALTHY',
      chunk_count: chunkCount,
      used_bytes: usedBytes,
      capacity_bytes: this.capacityBytes,
      uptime_seconds: Math.floor((Date.now() - this.startedAt) / 1000),
    };
  }
}

export function createGrpcStorageServer(handler) {
  const pkg = loadStorageProto();
  const server = new grpc.Server();

  const wrap = (fn) => (call, callback) => {
    fn(call.request)
      .then((res) => callback(null, res))
      .catch((err) =>
        callback({ code: grpc.status.INTERNAL, message: err?.message || 'Internal error' })
      );
  };

  server.addService(pkg.StorageNode.service, {
    PutChunk: wrap((req) => handler.putChunk(req)),
    GetChunk: wrap((req) => handler.getChunk(req)),
    DeleteChunk: wrap((req) => handler.deleteChunk(req)),
    VerifyChunk: wrap((req) => handler.verifyChunk(req)),
    Heartbeat: wrap(() => handler.heartbeat()),
  });

  return server;
}

const isMain = process.argv[1] && process.argv[1].endsWith('storageNode.js');

if (isMain) {
  const nodeId = process.env.NODE_ID || 'node-1';
  const grpcAddr = process.env.NODE_GRPC_ADDR || '0.0.0.0:50051';
  const dataDir = process.env.NODE_DATA_DIR || `./data/${nodeId}`;
  const capacityBytes = Number(process.env.NODE_CAPACITY_BYTES || 10 * 1024 * 1024 * 1024);

  const handler = new LocalStorageNodeHandler(nodeId, dataDir, capacityBytes);
  const server = createGrpcStorageServer(handler);

  fs.mkdir(dataDir, { recursive: true }).then(() => {
    server.bindAsync(grpcAddr, grpc.ServerCredentials.createInsecure(), (err, port) => {
      if (err) {
        console.error('Failed to bind gRPC storage node:', err);
        process.exit(1);
      }
      console.log(`[VaultMesh StorageNode] ${nodeId} listening on ${grpcAddr} (port ${port})`);
    });
  });
}
