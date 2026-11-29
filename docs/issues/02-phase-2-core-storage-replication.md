# Phase 2: Core Storage Engine, Chunking, Replication & Integrity

**Milestone:** M2: Storage & Replication | **Issues:** `#021 – #040` | **Cost:** `$0` (100% Free OSS) | **Status:** Implemented

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart LR
    Upload["Multipart Upload"] --> Quota{"Quota Check"}
    Quota -->|Exceeded| E413["413 Payload Too Large"]
    Quota -->|OK| Chunk["Split into CHUNK_SIZE_BYTES"]
    Chunk --> Hash["Compute SHA-256 (Chunk + File)"]
    Hash --> Select["selectNodesForChunk (Rotated Placement)"]
    Select --> N1["gRPC PutChunk -> Node A"]
    Select --> N2["gRPC PutChunk -> Node B"]
    N1 --> Meta["Persist Object + Chunk Locations"]
    N2 --> Meta
```

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant CP as Express Control Plane
    participant DB as MetadataStore
    participant N1 as Storage Node 1 (Offline)
    participant N2 as Storage Node 2 (Healthy)
    C->>CP: GET /api/objects/:id/download
    CP->>DB: Fetch ObjectMeta + Ordered Chunks
    CP->>N1: gRPC GetChunk(chunk_0)
    N1--xCP: Connection Refused / Timeout
    CP->>N2: Failover gRPC GetChunk(chunk_0)
    N2-->>CP: Chunk Bytes + SHA-256
    CP->>CP: Verify Chunk & Whole-File SHA-256
    CP-->>C: 200 OK + File Stream + X-VaultMesh-SHA256
```

---

### Issue 21: Implement `POST /api/buckets` with Naming & Visibility Validation
- **Labels:** `phase:2-storage`, `area:api`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Buckets act as isolated namespaces for objects and need DNS-safe names.
- **Technical Specs:** Enforce lowercase `^[a-z0-9-]+$` (`>= 3` chars), uniqueness per owner (`409 Conflict`), and `private` / `public` visibility.
- **Acceptance Criteria:**
  - [x] Logs `BUCKET_CREATE` audit event on creation.

### Issue 22: Implement `GET /api/buckets` Tenant-Isolated Listing
- **Labels:** `phase:2-storage`, `area:api`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Users must only see their own buckets in the drive explorer.
- **Technical Specs:** Filter `listBucketsForUser(req.user.id)` sorted by `created_at DESC`.
- **Acceptance Criteria:**
  - [x] Tenant A cannot enumerate Tenant B's buckets.

### Issue 23: Implement `DELETE /api/buckets/:bucketId` with Cascading Node Purge
- **Labels:** `phase:2-storage`, `area:storage`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Deleting a bucket from SQL alone would leave orphaned `.chunk` files consuming disk on storage nodes.
- **Technical Specs:** Verify owner/admin permission, iterate all objects and chunks in the bucket, issue `nodePool.deleteChunk` to every replica node, then delete bucket metadata.
- **Acceptance Criteria:**
  - [x] Reclaims disk space on all storage nodes upon bucket deletion.

### Issue 24: Implement Deterministic File Chunking (`splitIntoChunks`)
- **Labels:** `phase:2-storage`, `area:chunker`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Large files must be split into uniform blocks so storage load distributes evenly across cluster nodes.
- **Technical Specs:** Split `Buffer` into `CHUNK_SIZE_BYTES` (default `262144` bytes / 256 KiB, minimum `1024`), handling 0-byte files as 1 empty chunk.
- **Acceptance Criteria:**
  - [x] Reassembling all chunks reproduces byte-identical payload.

### Issue 25: Implement Whole-File & Per-Chunk SHA-256 Digest Computation
- **Labels:** `phase:2-storage`, `area:integrity`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** End-to-end cryptographic integrity requires verifying both individual chunks and the complete reassembled object.
- **Technical Specs:** Compute `sha256Hex` via Node `crypto.createHash('sha256')` for the full file buffer and each `FileChunk`.
- **Acceptance Criteria:**
  - [x] Any 1-bit flip changes the SHA-256 digest and fails verification.

### Issue 26: Implement Rotated Multi-Node Replica Placement (`selectNodesForChunk`)
- **Labels:** `phase:2-storage`, `area:replication`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Writing every chunk to the same first two nodes creates hotspots and uneven disk usage.
- **Technical Specs:** Rotate starting node by `chunkIndex % healthyNodeIds.length` and select `min(replicationFactor, healthyNodeIds.length)` distinct nodes.
- **Acceptance Criteria:**
  - [x] Across 3 nodes with `RF=2`, chunks rotate `(1,2)`, `(2,3)`, `(3,1)`.

### Issue 27: Implement `POST /api/buckets/:bucketId/objects` Multipart Upload
- **Labels:** `phase:2-storage`, `area:api`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Browser and CLI clients upload binary files via `multipart/form-data`.
- **Technical Specs:** Use `multer.memoryStorage()` for `file` field, validate bucket ownership, enforce quota, refresh healthy nodes, chunk, replicate via gRPC, and persist `ObjectMeta` + `ChunkMeta`.
- **Acceptance Criteria:**
  - [x] Returns `201 Created` with `chunk_count`, `replication_factor`, and `sha256`.

### Issue 28: Enforce Per-User Storage Quotas Before Chunk Writes
- **Labels:** `phase:2-storage`, `area:security`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** A single tenant must not exhaust cluster disk space beyond their allocated quota.
- **Technical Specs:** Check `usage.used_bytes + totalSize > usage.quota_bytes` prior to chunking and return `413 Payload Too Large` if exceeded.
- **Acceptance Criteria:**
  - [x] Zero chunks are written to storage nodes when quota is exceeded.

### Issue 29: Handle Cluster Availability & Partial Replica Failures on Upload
- **Labels:** `phase:2-storage`, `area:reliability`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** If all nodes are offline, uploads must fail cleanly; if 1 of 3 nodes fails mid-upload, the remaining healthy replicas should still succeed.
- **Technical Specs:** Return `503 Service Unavailable` when `healthyNodes.length === 0`; record `storedNodes` actually succeeding per chunk and return `502 Bad Gateway` if `storedNodes.length === 0`.
- **Acceptance Criteria:**
  - [x] `chunk_locations` only records nodes that confirmed `PutChunk` success.

### Issue 30: Implement `GET /api/buckets/:bucketId/objects` Listing
- **Labels:** `phase:2-storage`, `area:api`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Users need to browse uploaded files and metadata within each bucket.
- **Technical Specs:** Verify bucket ownership or admin role and return objects ordered by `created_at DESC`.
- **Acceptance Criteria:**
  - [x] Unauthorized users receive `403 Forbidden`.

### Issue 31: Implement Replica-Failover Download & Reassembly (`reassembleObject`)
- **Labels:** `phase:2-storage`, `area:reliability`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Downloads must remain available even if one replica node goes offline or returns a corrupted chunk.
- **Technical Specs:** Iterate `chunk.node_ids` in order, fetch via `nodePool.getChunk`, verify `sha256Hex(res.data) === chunk.sha256`, fall back to next replica on error, and verify whole-file SHA-256 after `Buffer.concat`.
- **Acceptance Criteria:**
  - [x] Download succeeds transparently when 1 of 2 replica nodes is killed.

### Issue 32: Expose `X-VaultMesh-SHA256` & `Content-Disposition` Headers
- **Labels:** `phase:2-storage`, `area:api`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Clients downloading files need original filenames, MIME types, and verifiable checksum headers.
- **Technical Specs:** Set `Content-Type`, `Content-Disposition: attachment; filename="..."`, and `X-VaultMesh-SHA256` on both authenticated and public download endpoints.
- **Acceptance Criteria:**
  - [x] Browser downloads preserve original file name and extension.

### Issue 33: Implement `POST /api/objects/:objectId/verify` Deep Integrity Audit
- **Labels:** `phase:2-storage`, `area:integrity`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Users and admins need on-demand cryptographic proof that every chunk on every replica node is intact.
- **Technical Specs:** Probe every `(chunk_id, node_id)` pair via gRPC `VerifyChunk`, tally `healthy_replicas` vs `total_replicas`, and mark unreachable nodes as `UNREACHABLE`.
- **Acceptance Criteria:**
  - [x] Returns per-chunk and per-node verification matrix.

### Issue 34: Implement Public/Private ACL Toggle (`PATCH /api/objects/:objectId/visibility`)
- **Labels:** `phase:2-storage`, `area:security`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Users need fine-grained sharing control per object without exposing their entire bucket.
- **Technical Specs:** Allow object owner or admin to toggle `is_public` boolean in `MetadataStore`.
- **Acceptance Criteria:**
  - [x] Non-owners receive `403 Forbidden`.

### Issue 35: Implement Unauthenticated Public Object Download (`GET /api/public/objects/:objectId`)
- **Labels:** `phase:2-storage`, `area:api`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Shared public links must work in browsers without a JWT bearer header.
- **Technical Specs:** Check `obj.is_public`; return `403` for private objects, otherwise reassemble and stream bytes.
- **Acceptance Criteria:**
  - [x] Private objects cannot be downloaded via the public route.

### Issue 36: Implement `DELETE /api/objects/:objectId` with Multi-Node Chunk Cleanup
- **Labels:** `phase:2-storage`, `area:storage`, `priority:P0` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Deleting an object must reclaim disk space across all storage nodes and update user quota immediately.
- **Technical Specs:** Fetch all `ChunkMeta` for the object, issue `deleteChunk` to every replica node, delete object metadata (cascading `chunks` and `chunk_locations`), and log `OBJECT_DELETE`.
- **Acceptance Criteria:**
  - [x] User `used_bytes` decreases immediately after deletion.

### Issue 37: Implement `GET /api/dashboard/usage` Aggregation Query
- **Labels:** `phase:2-storage`, `area:analytics`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** The Storage Usage Dashboard needs real-time metrics across objects, chunks, replicas, and buckets.
- **Technical Specs:** Compute `used_bytes`, `quota_bytes`, `utilization_percent`, `total_objects`, `total_chunks`, `total_replicas`, and per-bucket `object_count` + `used_bytes` in both SQL and In-Memory stores.
- **Acceptance Criteria:**
  - [x] `utilization_percent` rounds cleanly to 2 decimal places.

### Issue 38: Implement Admin Node Registration (`POST /api/admin/nodes`)
- **Labels:** `phase:2-storage`, `area:admin`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Operators must be able to scale storage capacity horizontally by registering new nodes without restarting the Control Plane.
- **Technical Specs:** Protect with `requireAdmin`, register `(node_id, grpc_addr)` in `NodePool`, immediately run `sweepHeartbeats`, and log `NODE_REGISTER`.
- **Acceptance Criteria:**
  - [x] Newly registered healthy nodes immediately participate in subsequent chunk placements.

### Issue 39: Implement Admin Quota Management (`GET /api/admin/users`, `PATCH .../quota`)
- **Labels:** `phase:2-storage`, `area:admin`, `priority:P1` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Admins need visibility into tenant consumption and ability to adjust quotas.
- **Technical Specs:** List all users with `SUM(size_bytes)` joined from `objects`; validate minimum `1 MiB` (`1048576` bytes) on quota updates and log `QUOTA_UPDATE`.
- **Acceptance Criteria:**
  - [x] Rejects quotas below 1 MiB with `400 Bad Request`.

### Issue 40: Implement Cluster Audit Log Trail (`GET /api/admin/audit-logs`)
- **Labels:** `phase:2-storage`, `area:observability`, `priority:P2` | **Milestone:** M2 | **Cost:** `$0`
- **Context & Problem:** Security and compliance reviews require an immutable log of registrations, logins, uploads, deletions, node additions, and quota changes.
- **Technical Specs:** Append `AuditLog` entries on all mutations and expose the latest 100 entries ordered by `created_at DESC` to admins.
- **Acceptance Criteria:**
  - [x] In-memory store caps logs at 500 entries to prevent unbounded RAM growth.
