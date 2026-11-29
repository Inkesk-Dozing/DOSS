# Phase 9: Free OSS Observability, Deduplication & Zero-Trust Security

**Milestone:** M9: OSS Observability | **Issues:** `#161 – #180` | **Cost:** `$0` (100% Free OSS) | **Status:** Planned

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart LR
    CP["Control Plane (/metrics)"] -->|Scrape 15s| Prom["Prometheus (OSS Container)"]
    SN["Storage Nodes (/metrics)"] -->|Scrape 15s| Prom
    Prom --> Graf["Grafana (OSS Self-Hosted :3001)"]
    Client["Upload Payload"] --> Dedup{"SHA-256 Chunk Exists?"}
    Dedup -->|Yes| Ref["Increment RefCount (0 Bytes Written)"]
    Dedup -->|No| Enc["AES-256-GCM Encrypt (DEK)"] --> Store["gRPC PutChunk"]
```

```mermaid
sequenceDiagram
    autonumber
    participant U as User Upload
    participant CP as Control Plane
    participant KMS as Local Envelope Key Manager (Free OSS)
    participant DB as PostgreSQL (chunk_refs)
    participant SN as Storage Node
    U->>CP: Upload File
    CP->>CP: Compute Plaintext Chunk SHA-256
    CP->>KMS: Wrap Per-Object DEK with Master KEK
    CP->>CP: Encrypt Chunk with AES-256-GCM (Nonce + Tag)
    CP->>SN: gRPC PutChunk (Ciphertext Only)
    CP->>DB: Store Encrypted DEK + Nonce + AuthTag
```

---

### Issue 161: Expose Prometheus `/metrics` on Control Plane
- **Labels:** `phase:9-oss-observability`, `area:observability`, `priority:P0` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Production clusters need time-series metrics without paying for Datadog/New Relic.
- **Technical Specs:** Instrument `http_requests_total`, `http_request_duration_seconds` histogram, `object_uploads_bytes_total`, and `grpc_rpc_duration_seconds` via free `prometheus` crate.
- **Acceptance Criteria:**
  - `GET /metrics` serves valid Prometheus exposition text.

### Issue 162: Expose Prometheus `/metrics` HTTP Endpoint on Storage Nodes
- **Labels:** `phase:9-oss-observability`, `area:observability`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Track per-node disk IOPS, chunk counts, and verification failures independently.
- **Technical Specs:** Serve lightweight Axum/Hyper `/metrics` on port `9100` inside `vaultmesh-node`.
- **Acceptance Criteria:**
  - Prometheus scrapes all 3+ storage nodes cleanly.

### Issue 163: Add Self-Hosted Prometheus & Grafana to `docker-compose.yml`
- **Labels:** `phase:9-oss-observability`, `area:docker`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Provide out-of-the-box dashboards for zero cost.
- **Technical Specs:** Add `prom/prometheus` and `grafana/grafana` containers under `--profile monitoring` with `prometheus.yml` scrape config.
- **Acceptance Criteria:**
  - Grafana loads on `http://localhost:3001` with Prometheus datasource pre-wired.

### Issue 164: Create Provisioned Grafana Cluster Dashboard JSON
- **Labels:** `phase:9-oss-observability`, `area:observability`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Operators shouldn't build charts manually after booting Docker Compose.
- **Technical Specs:** Provision JSON dashboard showing Cluster Health, Upload/Download Throughput (MB/s), p99 API Latency, and Node Disk Utilization.
- **Acceptance Criteria:**
  - Panels populate immediately during load tests.

### Issue 165: Implement Structured JSON Logging & Correlation `X-Request-Id`
- **Labels:** `phase:9-oss-observability`, `area:observability`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Tracing a failed upload across HTTP Control Plane and gRPC Storage Nodes requires a shared request ID.
- **Technical Specs:** Generate UUID `X-Request-Id` middleware, propagate via gRPC metadata headers, and emit JSON logs.
- **Acceptance Criteria:**
  - Every HTTP and gRPC log line for an upload shares the same `request_id`.

### Issue 166: Implement Sliding-Window Rate Limiting Middleware
- **Labels:** `phase:9-oss-observability`, `area:security`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Protect auth and upload endpoints from brute-force and abuse.
- **Technical Specs:** Add free in-memory/tower token-bucket rate limiter (`10 req/min` on `/api/auth/*`, `120 req/min` on data routes) returning `429 Too Many Requests` + `Retry-After`.
- **Acceptance Criteria:**
  - Brute-force login attempts are throttled cleanly.

### Issue 167: Implement Content-Defined Chunk Deduplication with Reference Counting
- **Labels:** `phase:9-oss-observability`, `area:storage`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Uploading duplicate files or shared libraries wastes disk across all replicas.
- **Technical Specs:** Track `chunk_blobs (sha256 PK, size_bytes, ref_count)` in Postgres; skip `PutChunk` if `sha256` already exists and increment `ref_count`.
- **Acceptance Criteria:**
  - Deleting one object decrements `ref_count` and only deletes physical `.chunk` when `ref_count == 0`.

### Issue 168: Implement Envelope Encryption-at-Rest (AES-256-GCM)
- **Labels:** `phase:9-oss-observability`, `area:security`, `priority:P0` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Raw `.chunk` files on storage node disks should be unreadable if a disk is stolen.
- **Technical Specs:** Generate per-object 256-bit DEK, encrypt chunks with `aes-gcm` (random 96-bit nonce), and wrap DEK with `VAULTMESH_MASTER_KEY` (KEK).
- **Acceptance Criteria:**
  - Inspecting `.chunk` files on disk reveals high-entropy ciphertext only.

### Issue 169: Implement Master KEK Key Rotation Command (`rotate-kek`)
- **Labels:** `phase:9-oss-observability`, `area:security`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Security policies require periodic rotation of master encryption keys without re-encrypting terabytes of chunks.
- **Technical Specs:** Re-wrap stored object DEKs from `KEK_v1` to `KEK_v2` in a single Postgres transaction.
- **Acceptance Criteria:**
  - Zero storage-node I/O required during master key rotation.

### Issue 170: Implement JWT Refresh Tokens & Token Revocation List
- **Labels:** `phase:9-oss-observability`, `area:auth`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** 24h access tokens cannot be revoked on logout or compromise.
- **Technical Specs:** Issue `15m` access JWT + `7d` refresh token stored hashed in `refresh_tokens` table, plus `POST /api/auth/logout` revocation.
- **Acceptance Criteria:**
  - Revoked refresh tokens cannot mint new access tokens.

### Issue 171: Add Strict Security Headers & Upload Content-Type Sniffing Guard
- **Labels:** `phase:9-oss-observability`, `area:security`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Serving user-uploaded HTML/SVG inline can trigger Stored XSS on the API origin.
- **Technical Specs:** Set `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, and force `Content-Disposition: attachment` on downloads.
- **Acceptance Criteria:**
  - Uploaded `<script>` HTML files never execute in browser on download.

### Issue 172: Implement Mutual TLS (mTLS) Option Between Control Plane & Storage Nodes
- **Labels:** `phase:9-oss-observability`, `area:security`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Insecure gRPC is fine on isolated local Docker networks, but multi-host deployments need encrypted transport.
- **Technical Specs:** Support `GRPC_TLS_CA`, `GRPC_TLS_CERT`, `GRPC_TLS_KEY` using free self-signed/Let's Encrypt certs in Tonic.
- **Acceptance Criteria:**
  - Unauthenticated gRPC clients are rejected when mTLS is enabled.

### Issue 173: Add PostgreSQL Connection Pool & Query Latency Metrics
- **Labels:** `phase:9-oss-observability`, `area:observability`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Exhausted Postgres connections cause cascading 500 errors.
- **Technical Specs:** Export `pg_pool_connections_active`, `pg_pool_connections_idle`, and slow-query warnings (`> 100ms`).
- **Acceptance Criteria:**
  - Visible in Grafana Postgres panel.

### Issue 174: Add Alerting Rules (`prometheus-alerts.yml`) for Node Down & Disk > 85%
- **Labels:** `phase:9-oss-observability`, `area:observability`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Proactive alerts before cluster runs out of space or redundancy.
- **Technical Specs:** Define free Prometheus alert rules (`VaultMeshNodeOffline`, `VaultMeshDiskHigh`, `VaultMesh5xxSpike`) routed to open-source Alertmanager/webhook.
- **Acceptance Criteria:**
  - Triggers alert within 30s of simulated node failure.

### Issue 175: Implement Admin Deduplication Savings & Encryption Status Panel
- **Labels:** `phase:9-oss-observability`, `area:ui`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Surface storage efficiency and security posture in the React UI.
- **Technical Specs:** Display `Logical Bytes vs Physical Bytes (Dedup Ratio)` and `AES-256-GCM Encrypted` badge per object.
- **Acceptance Criteria:**
  - Accurately reflects space saved by deduplication.

### Issue 176: Add Audit Log Export (`CSV` / `JSONL`) for Admins
- **Labels:** `phase:9-oss-observability`, `area:admin`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Compliance reviews require downloadable audit trails.
- **Technical Specs:** Add `GET /api/admin/audit-logs/export?format=csv|jsonl`.
- **Acceptance Criteria:**
  - Streams filtered audit logs cleanly.

### Issue 177: Implement Automatic Audit Log Retention Pruning (`90 Days`)
- **Labels:** `phase:9-oss-observability`, `area:database`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Unbounded `audit_logs` table growth degrades Postgres query speed.
- **Technical Specs:** Scheduled daily cleanup deleting `audit_logs` older than `AUDIT_RETENTION_DAYS`.
- **Acceptance Criteria:**
  - Keeps database footprint bounded.

### Issue 178: Write Encryption & Deduplication Integration Tests
- **Labels:** `phase:9-oss-observability`, `area:testing`, `priority:P0` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Verify ciphertext on disk differs from plaintext and ref-counting never leaks or over-deletes chunks.
- **Technical Specs:** Upload identical file under 2 users, delete User 1's copy, verify User 2's download still succeeds and disk bytes are ciphertext.
- **Acceptance Criteria:**
  - 100% pass rate.

### Issue 179: Write Rate-Limiter & XSS Header Security Tests
- **Labels:** `phase:9-oss-observability`, `area:testing`, `priority:P1` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Prevent security regressions.
- **Technical Specs:** Assert `429` after burst on `/api/auth/login` and presence of `nosniff` + `CSP` headers on downloads.
- **Acceptance Criteria:**
  - Passes in automated test suite.

### Issue 180: Document Security Threat Model & Self-Hosted Monitoring Guide
- **Labels:** `phase:9-oss-observability`, `area:docs`, `priority:P2` | **Milestone:** M9 | **Cost:** `$0`
- **Context & Problem:** Clear security documentation for audits and viva defense.
- **Technical Specs:** Document threat model, key wrapping, mTLS setup, and Grafana login instructions in `docs/security.md`.
- **Acceptance Criteria:**
  - Covers every security control implemented.
