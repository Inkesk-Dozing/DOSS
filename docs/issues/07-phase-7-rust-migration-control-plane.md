# Phase 7: Migration Phase B — Rust Control Plane (Axum + SQLx)

**Milestone:** M7: Rust Control Plane | **Issues:** `#121 – #140` | **Cost:** `$0` (100% Free OSS) | **Status:** Planned

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart TD
    UI["React 18 Frontend (Zero Code Changes)"] -->|HTTP/REST| Proxy["Nginx / Reverse Proxy"]
    Proxy -->|Canary / Cutover| Axum["Rust Control Plane (Axum + SQLx)"]
    Axum -->|PgPool| PG["PostgreSQL 16 (Same Schema)"]
    Axum -->|Multiplexed HTTP/2| Tonic["Tonic Channel Pool"]
    Tonic --> SN1["Rust Storage Node 1"]
    Tonic --> SN2["Rust Storage Node 2"]
    Tonic --> SN3["Rust Storage Node 3"]
```

```mermaid
sequenceDiagram
    autonumber
    participant Test as Parity Test Suite
    participant Exp as Express (:8080)
    participant Axm as Rust Axum (:8081)
    Test->>Exp: Execute 18-Endpoint REST Suite
    Exp-->>Test: Capture Status Codes + JSON Schemas
    Test->>Axm: Execute Identical 18-Endpoint Suite
    Axm-->>Test: Capture Status Codes + JSON Schemas
    Test->>Test: Assert 100% Contract & Header Parity
```

---

### Issue 121: Scaffold `crates/control-plane` with Axum 0.7 & Tower-HTTP
- **Labels:** `phase:7-rust-control-plane`, `area:migration`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Migrating the Control Plane from Express to Rust/Axum completes the transition to a unified high-performance Rust backend.
- **Technical Specs:** Configure `axum` (`multipart`), `tower-http` (`cors`, `trace`), `serde`, `chrono`, and `uuid`.
- **Acceptance Criteria:**
  - `GET /api/health` responds in `< 1ms`.

### Issue 122: Port Domain Models & JSON Envelope (`ApiResponse<T>`)
- **Labels:** `phase:7-rust-control-plane`, `area:backend`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** React frontend expects exact snake_case field names and `{ success, message, data }` envelopes.
- **Technical Specs:** Define `User`, `UserPublic`, `Bucket`, `ObjectMeta`, `ChunkMeta`, `StorageNodeInfo`, `UsageDashboard`, `ChunkVerificationResult`, and `AuditLog` structs with `#[derive(Serialize, Deserialize)]`.
- **Acceptance Criteria:**
  - JSON serialization matches Express responses field-for-field.

### Issue 123: Implement `MetadataStore` Async Trait & `PgMetadataStore` via SQLx
- **Labels:** `phase:7-rust-control-plane`, `area:database`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Runtime-checked SQLx queries (`sqlx::query`) allow offline compilation without a live Postgres server.
- **Technical Specs:** Implement `PgMetadataStore::connect_and_migrate` using `sqlx::raw_sql(include_str!("../../../migrations/001_init.sql"))` and transactional `create_object`.
- **Acceptance Criteria:**
  - Compiles cleanly offline and passes against PostgreSQL 16.

### Issue 124: Port `InMemoryMetadataStore` in Rust (`tokio::sync::RwLock`)
- **Labels:** `phase:7-rust-control-plane`, `area:database`, `priority:P1` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Keep zero-dependency local dev & unit testing capability in Rust.
- **Technical Specs:** Implement `InMemoryMetadataStore` with `Arc<RwLock<MemoryInner>>`.
- **Acceptance Criteria:**
  - `STORE_MODE=memory` works identically to Express.

### Issue 125: Upgrade Password Hashing to Argon2id with `bcryptjs` Legacy Fallback
- **Labels:** `phase:7-rust-control-plane`, `area:auth`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Existing users registered under Express have `$2a$`/`$2b$` bcrypt hashes; new users should use Argon2id (`$argon2id$`).
- **Technical Specs:** Verify `$argon2` hashes with `argon2` crate and `$2` hashes with `bcrypt` crate, transparently re-hashing to Argon2id on next login.
- **Acceptance Criteria:**
  - Zero forced password resets during migration.

### Issue 126: Implement Axum `AuthUser` Extractor & `require_admin` Guard
- **Labels:** `phase:7-rust-control-plane`, `area:security`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Clean, type-safe authentication extraction in Axum handlers.
- **Technical Specs:** Implement `FromRequestParts<S>` for `AuthUser` validating `Bearer <JWT>` with `jsonwebtoken`.
- **Acceptance Criteria:**
  - Missing/invalid tokens return `401`; non-admin on admin routes returns `403`.

### Issue 127: Port Auth & Profile Routes (`/api/auth/register`, `login`, `/api/users/me`)
- **Labels:** `phase:7-rust-control-plane`, `area:api`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Core tenant onboarding and session endpoints.
- **Technical Specs:** Preserve auto-creation of `personal` bucket on register and default seeded accounts (`admin@vaultmesh.io`, `user@vaultmesh.io`).
- **Acceptance Criteria:**
  - Existing React login screen works without modification.

### Issue 128: Port Bucket CRUD & Cascading Chunk Deletion
- **Labels:** `phase:7-rust-control-plane`, `area:api`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Manage buckets and purge underlying chunks on delete.
- **Technical Specs:** Port `list_buckets`, `create_bucket`, and `delete_bucket`.
- **Acceptance Criteria:**
  - Enforces bucket naming rules and owner/admin ACLs.

### Issue 129: Build Persistent Multiplexed Tonic gRPC Channel Pool
- **Labels:** `phase:7-rust-control-plane`, `area:grpc`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Opening a new TCP/HTTP2 connection per chunk wastes latency.
- **Technical Specs:** Cache `tonic::transport::Channel` per `node_id` in `NodePool`, leveraging HTTP/2 multiplexing and automatic reconnects.
- **Acceptance Criteria:**
  - Reuses single HTTP/2 connection per storage node across concurrent uploads.

### Issue 130: Implement Concurrent Replica Fan-Out in `upload_object`
- **Labels:** `phase:7-rust-control-plane`, `area:performance`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Sequential `await` across `RF=2..3` replicas doubles upload latency.
- **Technical Specs:** Fan out `PutChunk` calls across target replica nodes concurrently using `futures::future::join_all`.
- **Acceptance Criteria:**
  - Multi-replica upload latency approaches single-node write latency.

### Issue 131: Port Download Reassembly & Public Object Routes
- **Labels:** `phase:7-rust-control-plane`, `area:api`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Serve authenticated and public downloads with replica failover and `X-VaultMesh-SHA256`.
- **Technical Specs:** Port `download_object`, `download_public_object`, and `reassemble_object`.
- **Acceptance Criteria:**
  - Fails over automatically if primary replica node is down.

### Issue 132: Port Integrity Verification & Visibility ACL Endpoints
- **Labels:** `phase:7-rust-control-plane`, `area:integrity`, `priority:P1` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Preserve on-demand deep chunk verification and public/private toggles.
- **Technical Specs:** Port `verify_object` and `update_object_visibility`.
- **Acceptance Criteria:**
  - React Integrity Modal renders identical JSON payload.

### Issue 133: Port Usage Dashboard & Admin Routes
- **Labels:** `phase:7-rust-control-plane`, `area:admin`, `priority:P1` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Preserve tenant analytics and cluster administration.
- **Technical Specs:** Port `get_usage_dashboard`, `list_nodes`, `register_node`, `trigger_health_check`, `admin_list_users`, `admin_update_quota`, and `admin_list_audit_logs`.
- **Acceptance Criteria:**
  - All Admin Console actions work identically in React UI.

### Issue 134: Port 15-Second Background Heartbeat Monitor to `tokio::spawn`
- **Labels:** `phase:7-rust-control-plane`, `area:observability`, `priority:P1` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Continuous health telemetry in the Rust Control Plane.
- **Technical Specs:** Spawn `tokio::time::interval(Duration::from_secs(15))` sweeping all nodes concurrently.
- **Acceptance Criteria:**
  - Concurrent sweeps finish in `< 10ms` for healthy nodes.

### Issue 135: Port Phase 5 Advanced Semantics (Multipart, Range, Versioning, Presign)
- **Labels:** `phase:7-rust-control-plane`, `area:api`, `priority:P1` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Ensure no Phase 5 features are lost during the Rust cutover.
- **Technical Specs:** Port multipart upload sessions, `206 Partial Content`, versioned objects, and HMAC presigned URLs (`hmac` + `subtle::ConstantTimeEq`).
- **Acceptance Criteria:**
  - Feature parity 100% maintained.

### Issue 136: Add `tower::limit::ConcurrencyLimitLayer` & Request Body Limits
- **Labels:** `phase:7-rust-control-plane`, `area:security`, `priority:P1` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Protect Control Plane from memory exhaustion under massive payloads.
- **Technical Specs:** Configure `DefaultBodyLimit` and per-route streaming limits in Axum.
- **Acceptance Criteria:**
  - Oversized non-multipart payloads rejected cleanly with `413`.

### Issue 137: Run 100% API Contract Parity Suite (Express vs Axum)
- **Labels:** `phase:7-rust-control-plane`, `area:testing`, `priority:P0` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Guarantee zero regressions before switching production traffic.
- **Technical Specs:** Execute Supertest/Vitest suite against Axum server on `:8080` and verify all status codes, headers, and JSON schemas match Express.
- **Acceptance Criteria:**
  - 100% test pass rate against Rust Control Plane.

### Issue 138: Update `docker-compose.yml` to Rust `control-plane` Image
- **Labels:** `phase:7-rust-control-plane`, `area:docker`, `priority:P1` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Package the full Rust Control Plane + Rust Storage Nodes stack.
- **Technical Specs:** Switch `control-plane` service in `docker-compose.yml` to the Rust multi-stage Dockerfile (`~35 MiB` image).
- **Acceptance Criteria:**
  - Full 6-container stack boots in `< 5s`.

### Issue 139: Benchmark Express vs Axum Control Plane Throughput
- **Labels:** `phase:7-rust-control-plane`, `area:benchmark`, `priority:P2` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Validate expected throughput and tail-latency improvements.
- **Technical Specs:** Run `oha` / `wrk` against `/api/buckets`, `/api/dashboard/usage`, and concurrent uploads; record results in `docs/benchmarks/control-plane.md`.
- **Acceptance Criteria:**
  - Documents RPS, p99 latency, and memory footprint comparison.

### Issue 140: Archive Legacy Node.js Control Plane Codebase
- **Labels:** `phase:7-rust-control-plane`, `area:cleanup`, `priority:P2` | **Milestone:** M7 | **Cost:** `$0`
- **Context & Problem:** Keep repository clean after verified Rust cutover.
- **Technical Specs:** Tag final Express release (`v1.0-express-release`) in Git before removing legacy Node.js `backend/` files.
- **Acceptance Criteria:**
  - Express v1.0 release remains permanently accessible via Git tag.
