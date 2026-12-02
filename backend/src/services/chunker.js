import crypto from 'node:crypto';

export function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function splitIntoChunks(data, chunkSize) {
  const effectiveSize = Math.max(chunkSize, 1024);
  if (data.length === 0) {
    return [
      {
        index: 0,
        data: Buffer.alloc(0),
        sha256: sha256Hex(Buffer.alloc(0)),
      },
    ];
  }

  const chunks = [];
  let index = 0;
  for (let offset = 0; offset < data.length; offset += effectiveSize) {
    const slice = data.subarray(offset, offset + effectiveSize);
    chunks.push({
      index,
      data: slice,
      sha256: sha256Hex(slice),
    });
    index++;
  }
  return chunks;
}

export function selectNodesForChunk(healthyNodeIds, chunkIndex, replicationFactor) {
  if (healthyNodeIds.length === 0 || replicationFactor <= 0) {
    return [];
  }
  const count = Math.min(replicationFactor, healthyNodeIds.length);
  const start = chunkIndex % healthyNodeIds.length;
  const selected = [];
  for (let offset = 0; offset < count; offset++) {
    selected.push(healthyNodeIds[(start + offset) % healthyNodeIds.length]);
  }
  return selected;
}

export function computeCompositeSha256(parts) {
  const hasher = crypto.createHash('sha256');
  for (const p of parts) {
    hasher.update(p.sha256);
  }
  return hasher.digest('hex');
}
