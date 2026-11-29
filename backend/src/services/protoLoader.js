import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveProtoPath() {
  const candidates = [
    path.resolve(__dirname, '../../../proto/storage.proto'),
    path.resolve(process.cwd(), '../proto/storage.proto'),
    path.resolve(process.cwd(), 'proto/storage.proto'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`Could not locate storage.proto in: ${candidates.join(', ')}`);
}

export function loadStorageProto() {
  const protoPath = resolveProtoPath();
  const packageDefinition = protoLoader.loadSync(protoPath, {
    keepCase: true,
    longs: Number,
    enums: String,
    defaults: true,
    oneofs: true,
  });
  const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
  return protoDescriptor.vaultmesh.storage.v1;
}
