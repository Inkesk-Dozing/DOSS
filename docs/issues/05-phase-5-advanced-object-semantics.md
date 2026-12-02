# Phase 5: Advanced Object Semantics & S3-Compatible Features

**Milestone:** M5: Object Semantics | **Issues:** `#081 – #100` | **Cost:** `$0` (100% Free OSS) | **Status:** In Progress (Core Semantics Implemented)

---

## Visual Architecture & Technical Blueprint

```mermaid
sequenceDiagram
    autonumber
    participant Client as Upload Client
    participant CP as Control Plane
    participant DB as PostgreSQL (multipart_uploads)
    participant Nodes as gRPC Storage Nodes
    Client->>CP: POST /api/buckets/:id/multipart/initiate
    CP->>DB: Create upload_id (status=IN_PROGRESS)
    CP-->>Client: { upload_id, part_size }
    loop For Each Part 1..N (Resumable)
        Client->>CP: PUT /api/multipart/:upload_id/parts/:partNumber
        CP->>Nodes: gRPC PutChunk + Replicate
        CP->>DB: Record part_etag (SHA-256)
        CP-->>Client: { part_number, etag }
    end
    Client->>CP: POST /api/multipart/:upload_id/complete
    CP->>DB: Commit ObjectMeta & Mark COMPLETED
    CP-->>Client: 201 Created ObjectMeta
```

```mermaid
flowchart LR
    Req["GET /api/objects/:id/download (Range: bytes=262144-524287)"] --> Map["Map Byte Range to Chunk Indices"]
    Map --> Fetch["Fetch Only Required Chunk(s) via gRPC"]
    Fetch --> Slice["Slice Exact Byte Offsets"]
    Slice --> R206["206 Partial Content + Content-Range"]
```

---

### Issue 81: Design `multipart_uploads` & `multipart_parts` SQL Migration (`002_multipart.sql`)
- **Labels:** `phase:5-semantics`, `area:database`, `priority:P0` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Large files (`> 500 MiB`) cannot safely buffer in `multer.memoryStorage()` RAM.
- **Technical Specs:** Add `multipart_uploads (id, bucket_id, owner_id, key, status, expires_at)` and `multipart_parts (upload_id, part_number, chunk_id, size_bytes, sha256)` tables.
- **Acceptance Criteria:**
  - Migration runs idempotently on startup.

### Issue 82: Implement `POST /api/buckets/:id/multipart/initiate`
- **Labels:** `phase:5-semantics`, `area:api`, `priority:P0` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Clients need an `upload_id` session to stream large files in resumable parts.
- **Technical Specs:** Validate bucket ownership, generate `upload_id`, set 24h TTL, and return `{ upload_id, chunk_size_bytes }`.
- **Acceptance Criteria:**
  - Returns `201 Created` with active session metadata.

### Issue 83: Implement `PUT /api/multipart/:uploadId/parts/:partNumber`
- **Labels:** `phase:5-semantics`, `area:storage`, `priority:P0` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Individual parts must be hashed, replicated, and persisted idempotently so failed parts can be retried.
- **Technical Specs:** Stream raw body, compute SHA-256 ETag, replicate to healthy gRPC nodes, and upsert `multipart_parts`.
- **Acceptance Criteria:**
  - Re-uploading the same `partNumber` overwrites cleanly without duplicating chunks.

### Issue 84: Implement `POST /api/multipart/:uploadId/complete`
- **Labels:** `phase:5-semantics`, `area:api`, `priority:P0` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Finalizing a multipart upload must assemble metadata atomically in order of `part_number`.
- **Technical Specs:** Verify contiguous parts `1..N`, compute composite manifest SHA-256, insert `ObjectMeta`, and mark upload `COMPLETED`.
- **Acceptance Criteria:**
  - Missing part numbers return `400 Bad Request`.

### Issue 85: Implement `DELETE /api/multipart/:uploadId` Abort & Cleanup
- **Labels:** `phase:5-semantics`, `area:storage`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Aborted or expired multipart uploads leak orphan chunks on storage nodes.
- **Technical Specs:** Delete all uploaded part chunks from gRPC nodes and remove `multipart_uploads` row.
- **Acceptance Criteria:**
  - Zero orphan chunks remain after abort.

### Issue 86: Implement HTTP Range Requests (`206 Partial Content`) on Downloads
- **Labels:** `phase:5-semantics`, `area:streaming`, `priority:P0` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Video seeking, PDF streaming, and `curl -C -` resume require byte-range downloads without fetching the entire file.
- **Technical Specs:** Parse `Range: bytes=start-end`, compute intersecting chunk indices `floor(start / chunk_size)..floor(end / chunk_size)`, fetch only those chunks via gRPC, and return `206 Partial Content` with `Content-Range` & `Accept-Ranges: bytes`.
- **Acceptance Criteria:**
  - Invalid ranges return `416 Range Not Satisfiable`.

### Issue 87: Add `ETag` & `If-None-Match` (`304 Not Modified`) Conditional Caching
- **Labels:** `phase:5-semantics`, `area:performance`, `priority:P2` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Repeated downloads of unchanged objects waste bandwidth.
- **Technical Specs:** Emit `ETag: "<sha256>"` header and short-circuit with `304 Not Modified` when `If-None-Match` matches.
- **Acceptance Criteria:**
  - Zero gRPC `GetChunk` calls made on `304` cache hit.

### Issue 88: Design Object Versioning Schema (`003_versioning.sql`)
- **Labels:** `phase:5-semantics`, `area:database`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Overwriting an object key destroys prior versions unless version history is tracked.
- **Technical Specs:** Add `version_id`, `is_latest`, and `deleted_at` (delete marker) to `objects` and bucket-level `versioning_enabled` flag.
- **Acceptance Criteria:**
  - Uploading the same `key` twice in a versioned bucket preserves `v1` and marks `v2` as `is_latest = true`.

### Issue 89: Implement Versioned Object Listing & Version-Specific Download
- **Labels:** `phase:5-semantics`, `area:api`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Users need to list and restore previous versions of an overwritten file.
- **Technical Specs:** Add `GET /api/buckets/:id/objects/:key/versions` and `?versionId=` query param on download/delete.
- **Acceptance Criteria:**
  - Deleting without `versionId` inserts a delete marker; deleting with `versionId` permanently purges that version.

### Issue 90: Implement Soft-Delete Trash & Retention Policy (`30-Day TTL`)
- **Labels:** `phase:5-semantics`, `area:storage`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Accidental deletions in Drive/S3 apps are common; a Trash/Recycle Bin prevents permanent loss.
- **Technical Specs:** Add `PATCH /api/objects/:id/restore` and background sweeper purging expired soft-deleted objects.
- **Acceptance Criteria:**
  - Restored objects return to active bucket listing immediately.

### Issue 91: Implement HMAC-SHA256 Presigned Download URLs
- **Labels:** `phase:5-semantics`, `area:security`, `priority:P0` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Users need temporary, revocable share links for private objects without making them permanently public.
- **Technical Specs:** `POST /api/objects/:id/presign` generates `?expires=<unix>&sig=<hmac_sha256>`; `GET /api/presigned/:objectId` validates HMAC in constant time (`crypto.timingSafeEqual`).
- **Acceptance Criteria:**
  - Expired or tampered signatures return `403 Forbidden`.

### Issue 92: Implement HMAC-SHA256 Presigned Upload URLs
- **Labels:** `phase:5-semantics`, `area:security`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** External scripts/browsers need direct time-limited upload links for a specific bucket and key.
- **Technical Specs:** Sign `(bucket_id, key, max_bytes, expires)` and accept `PUT /api/presigned/upload` without JWT.
- **Acceptance Criteria:**
  - Enforces `max_bytes` and bucket quota.

### Issue 93: Add Custom Key-Value Object Metadata Tags (`x-amz-meta-*`)
- **Labels:** `phase:5-semantics`, `area:api`, `priority:P2` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Applications attach domain tags (e.g., `project=DOSS`, `env=prod`) to stored objects.
- **Technical Specs:** Add `metadata JSONB DEFAULT '{}'` column to `objects` and `PATCH /api/objects/:id/metadata` endpoint.
- **Acceptance Criteria:**
  - Metadata headers echo back on `HEAD` and `GET` responses.

### Issue 94: Implement `HEAD /api/objects/:objectId` Metadata Probe
- **Labels:** `phase:5-semantics`, `area:api`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Clients often need `Content-Length`, `ETag`, and `Content-Type` without downloading the payload.
- **Technical Specs:** Return `200 OK` with empty body and full metadata headers.
- **Acceptance Criteria:**
  - Zero storage-node gRPC traffic on `HEAD` requests.

### Issue 95: Implement Bucket Prefix Search & Pagination (`?prefix=&cursor=&limit=`)
- **Labels:** `phase:5-semantics`, `area:api`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Buckets with 10,000+ objects cannot return all rows in one unpaginated JSON array.
- **Technical Specs:** Add keyset pagination (`cursor`, `limit <= 200`) and folder-style `prefix` filtering (`key LIKE $prefix || '%'`).
- **Acceptance Criteria:**
  - Returns `next_cursor` when more objects exist.

### Issue 96: Build S3-Compatible REST Adapter (`/s3/:bucket/:key`)
- **Labels:** `phase:5-semantics`, `area:compatibility`, `priority:P2` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Supporting standard S3 path-style endpoints lets tools like `curl` and AWS SDKs (pointed at `endpoint: http://localhost:8080/s3`) interoperate with DOSS.
- **Technical Specs:** Map `PUT /s3/:bucket/:key`, `GET /s3/:bucket/:key`, `HEAD /s3/:bucket/:key`, `DELETE /s3/:bucket/:key`, and XML `ListObjectsV2` responses.
- **Acceptance Criteria:**
  - Standard S3 CLI/SDK upload & download works against local DOSS.

### Issue 97: Add Orphan Chunk Garbage Collector Job
- **Labels:** `phase:5-semantics`, `area:reliability`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Crashes mid-upload can leave unreferenced chunks in `chunks` or `.chunk` files on disk.
- **Technical Specs:** Periodic job scanning expired `multipart_uploads` and unreferenced chunks older than `1h`, deleting them from gRPC nodes.
- **Acceptance Criteria:**
  - Never deletes chunks belonging to active or in-progress uploads within TTL.

### Issue 98: Add Bucket Sharing & Per-User ACL Grants (`viewer` / `editor`)
- **Labels:** `phase:5-semantics`, `area:security`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Teams need to collaborate on shared buckets without sharing account passwords.
- **Technical Specs:** Add `bucket_grants (bucket_id, user_id, permission)` table and `POST /api/buckets/:id/share` endpoint.
- **Acceptance Criteria:**
  - `viewer` can list/download; `editor` can upload/delete; only `owner` can delete bucket.

### Issue 99: Add Frontend UI for Presigned Links, Search & Version History
- **Labels:** `phase:5-semantics`, `area:ui`, `priority:P1` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Users need UI controls for the new object semantics.
- **Technical Specs:** Add search bar, "Copy Presigned Link (1h)" button, Trash tab, and Version History drawer in `App.tsx`.
- **Acceptance Criteria:**
  - Copied presigned link downloads private file in an incognito browser tab.

### Issue 100: Add Vitest Integration Suite for Multipart, Range Reads & Presigned URLs
- **Labels:** `phase:5-semantics`, `area:testing`, `priority:P0` | **Milestone:** M5 | **Cost:** `$0`
- **Context & Problem:** Complex byte-range and HMAC logic requires automated regression coverage.
- **Technical Specs:** Test 3-part upload + abort cleanup, `Range: bytes=100-599` `206` verification, and expired presigned URL `403`.
- **Acceptance Criteria:**
  - 100% pass rate in `npm test`.
