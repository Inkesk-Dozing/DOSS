# Phase 1: Core Foundation — Express MVC, MongoDB/Mongoose, Socket.IO & gRPC Nodes

**Milestone:** M1: Core Foundation | **Issues:** `#001 – #020` | **Cost:** `$0` (100% Free OSS) | **Status:** Implemented

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart TD
    Client["Client / React UI"] -->|HTTP/REST + Socket.IO| Express["Express MVC (routes/ -> controllers/)"]
    Express -->|Mongoose ODM| MG["MongoDB 7 (MongoMetadataStore)"]
    Express -->|Fallback Dev Mode| MEM["InMemoryMetadataStore"]
    Express -->|EventEmitter| IO["Socket.IO Real-Time Broadcast"]
    Express -->|gRPC / Protobuf| Pool["NodePool (@grpc/grpc-js)"]
    Pool -->|PutChunk / Heartbeat| N1["gRPC Storage Node 1 (:50051)"]
    Pool -->|PutChunk / Heartbeat| N2["gRPC Storage Node 2 (:50052)"]
    Pool -->|PutChunk / Heartbeat| N3["gRPC Storage Node 3 (:50053)"]
```

```mermaid
sequenceDiagram
    autonumber
    participant U as User / Client
    participant API as Express Control Plane
    participant Auth as Auth Middleware
    participant DB as PostgreSQL / Store
    U->>API: POST /api/auth/register (email, full_name, password)
    API->>Auth: hashPassword(password) via bcryptjs (cost=10)
    API->>DB: INSERT INTO users + default 'personal' bucket
    DB-->>API: User Record Created
    API->>Auth: createJwt(sub, email, role, 24h)
    API-->>U: 201 Created { token, user }
```

---

### Issue 1: Initialize Monorepo Layout & `.env.example` Configuration
- **Labels:** `phase:1-foundation`, `area:infra`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** A distributed storage platform requires clean separation between Protobuf contracts, Control Plane, Storage Nodes, and Web UI.
- **Technical Specs:** Create `proto/`, `backend/`, `frontend/`, `docs/issues/`, and `.env.example` documenting `STORE_MODE`, `DATABASE_URL`, `JWT_SECRET`, `CHUNK_SIZE_BYTES`, `REPLICATION_FACTOR`, and `STORAGE_NODES`.
- **Acceptance Criteria:**
  - [x] `.env.example` covers all Control Plane, Storage Node, and Frontend variables.
  - [x] Zero secrets committed to source control.

### Issue 2: Configure TypeScript Backend (`NodeNext` ESM) & Scripts
- **Labels:** `phase:1-foundation`, `area:backend`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Strict TypeScript catches payload shape mismatches between Express handlers, gRPC stubs, and SQL rows before runtime.
- **Technical Specs:** Configure `backend/tsconfig.json` (`target: ES2022`, `module: NodeNext`, `strict: true`) and `package.json` scripts (`dev:control`, `dev:node`, `build`, `start:control`, `start:node`, `test`).
- **Acceptance Criteria:**
  - [x] `npm run build` compiles `src/` to `dist/` with 0 errors.

### Issue 3: Author `proto/storage.proto` gRPC Service Contract
- **Labels:** `phase:1-foundation`, `area:grpc`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Control Plane and Storage Nodes need a strongly typed, language-agnostic binary RPC contract so nodes can later be upgraded to Rust without changing the Control Plane protocol.
- **Technical Specs:** Define `vaultmesh.storage.v1.StorageNode` with `PutChunk`, `GetChunk`, `DeleteChunk`, `VerifyChunk`, and `Heartbeat` RPCs and request/response messages in `proto/storage.proto`.
- **Acceptance Criteria:**
  - [x] Dynamic loader (`src/services/protoLoader.ts`) resolves `storage.proto` from both `src/` and `dist/`.

### Issue 4: Design Mongoose ODM Schemas, Validation & Indexes (`mongooseModels.ts`)
- **Labels:** `phase:1-foundation`, `area:database`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Object metadata, chunk-to-node placement mappings, user quotas, refresh tokens, and audit trails require structured schemas and fast indexed queries.
- **Technical Specs:** Create `backend/src/models/mongooseModels.ts` with `UserModel`, `BucketModel`, `ObjectModel` (embedded `chunks` subdocuments), `StorageNodeModel`, and `AuditLogModel`, complete with schema validation and compound indexes (`{ owner_id: 1, name: 1 }`, `{ bucket_id: 1, created_at: -1 }`).
- **Acceptance Criteria:**
  - [x] Mongoose enforces enum roles, min lengths, and unique indexes automatically.

### Issue 5: Implement `MongoMetadataStore` & Aggregation Pipelines
- **Labels:** `phase:1-foundation`, `area:database`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** The Control Plane needs clean database integration with MongoDB plus aggregation pipelines for usage analytics.
- **Technical Specs:** Implement `MongoMetadataStore.connect(MONGODB_URI)` in `src/store/index.ts` using Mongoose CRUD and `$lookup` / `$group` / `$match` aggregation pipelines.
- **Acceptance Criteria:**
  - [x] Connects cleanly to local MongoDB or MongoDB Atlas via `MONGODB_URI`.

### Issue 6: Define `MetadataStore` Abstraction & `InMemoryMetadataStore`
- **Labels:** `phase:1-foundation`, `area:database`, `priority:P1` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Developers and automated Vitest suites should be able to run the full backend without installing PostgreSQL locally.
- **Technical Specs:** Define TypeScript `MetadataStore` interface in `src/store/index.ts` and implement `InMemoryMetadataStore` with Map-backed parity for all user, bucket, object, chunk, node, and audit methods.
- **Acceptance Criteria:**
  - [x] `STORE_MODE=memory` passes all E2E tests without a database.

### Issue 7: Implement `LocalStorageNodeHandler` Disk Persistence
- **Labels:** `phase:1-foundation`, `area:data-plane`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Storage nodes must persist raw byte chunks reliably on local or mounted Docker volumes.
- **Technical Specs:** Write chunks to `<dataDir>/<chunkId>.chunk` using write-to-`.tmp` followed by atomic `fs.rename`, and enforce strict `^[a-zA-Z0-9_-]+$` `chunk_id` validation to block path traversal.
- **Acceptance Criteria:**
  - [x] Corrupted or invalid `chunk_id` requests fail safely without touching disk.

### Issue 8: Enforce Arrival Checksum Validation in `PutChunk`
- **Labels:** `phase:1-foundation`, `area:integrity`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Network glitches or buggy clients must never persist corrupted chunk bytes silently.
- **Technical Specs:** In `LocalStorageNodeHandler.putChunk`, compute `sha256Hex(data)` and compare against `req.sha256`; return `{ success: false, error: 'Checksum mismatch on chunk arrival' }` if mismatched.
- **Acceptance Criteria:**
  - [x] Mismatched digests are rejected before creating `.chunk` files.

### Issue 9: Implement `GetChunk`, `DeleteChunk`, and `VerifyChunk` RPCs
- **Labels:** `phase:1-foundation`, `area:data-plane`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** The Control Plane needs to fetch, purge, and audit individual chunk replicas over gRPC.
- **Technical Specs:** Handle `ENOENT` gracefully (`found: false` on `GetChunk`, idempotent `success: true` on `DeleteChunk`, `exists: false` on `VerifyChunk`), and recompute disk SHA-256 on `VerifyChunk`.
- **Acceptance Criteria:**
  - [x] Deleting a non-existent chunk is idempotent.

### Issue 10: Implement Storage Node `Heartbeat` Telemetry RPC
- **Labels:** `phase:1-foundation`, `area:observability`, `priority:P1` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** The Control Plane must know real-time disk usage, chunk counts, and node uptime before scheduling writes.
- **Technical Specs:** Scan `.chunk` files in `dataDir` in `heartbeat()` to return `node_id`, `status: 'HEALTHY'`, `chunk_count`, `used_bytes`, `capacity_bytes`, and `uptime_seconds`.
- **Acceptance Criteria:**
  - [x] `Heartbeat` responds in `< 50ms` for local directories.

### Issue 11: Build Standalone gRPC Storage Node Server Entrypoint
- **Labels:** `phase:1-foundation`, `area:data-plane`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Each storage node runs as an independent process/container listening on its own port and data directory.
- **Technical Specs:** In `src/storageNode.ts`, bind `grpc.Server` to `NODE_GRPC_ADDR` using `createInsecure()` (internal cluster network) and read `NODE_ID`, `NODE_DATA_DIR`, and `NODE_CAPACITY_BYTES`.
- **Acceptance Criteria:**
  - [x] 3 independent nodes (`50051`, `50052`, `50053`) run concurrently without port or directory collisions.

### Issue 12: Implement `NodePool` gRPC Client & Deadline Timeouts
- **Labels:** `phase:1-foundation`, `area:grpc`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Dead or hung storage nodes must not stall Control Plane HTTP requests indefinitely.
- **Technical Specs:** Implement `NodePool` in `src/services/nodePool.ts` wrapping unary gRPC calls with explicit deadlines (`3s` for Heartbeat, `8s` for Chunk I/O) and normalizing `http://` prefixes if present.
- **Acceptance Criteria:**
  - [x] Offline nodes transition to `OFFLINE` within 3 seconds instead of hanging.

### Issue 13: Implement Password Hashing & Access/Refresh JWT (`middleware/auth.ts`)
- **Labels:** `phase:1-foundation`, `area:auth`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Passwords must never be stored in plaintext, and sessions require short-lived Access Tokens paired with revocable Refresh Tokens.
- **Technical Specs:** Use `bcryptjs` (salt rounds `10`) for password hashing, `createAccessToken` (`1h`), `createRefreshToken` (`7d`), `POST /api/auth/refresh`, and `POST /api/auth/logout`.
- **Acceptance Criteria:**
  - [x] Expired or tampered tokens return `401 Unauthorized`; revoked refresh tokens are rejected.

### Issue 14: Implement `POST /api/auth/register` & Default Bucket Provisioning
- **Labels:** `phase:1-foundation`, `area:auth`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** New users should immediately have a usable drive/bucket upon signing up.
- **Technical Specs:** Validate email & password (`>= 6` chars), reject duplicate emails with `409 Conflict`, assign `role: 'user'` and `1 GiB` default quota, and auto-create a `personal` bucket.
- **Acceptance Criteria:**
  - [x] Returns `201 Created` with JWT and sanitized user profile.

### Issue 15: Implement `POST /api/auth/login` & Audit Logging
- **Labels:** `phase:1-foundation`, `area:auth`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Users and admins need to exchange credentials for a session token with login auditing.
- **Technical Specs:** Perform case-insensitive email lookup, verify password hash, issue JWT, and append `USER_LOGIN` event to `audit_logs`.
- **Acceptance Criteria:**
  - [x] Invalid credentials return uniform `401 Invalid email or password` (no user enumeration).

### Issue 16: Implement `authenticate` & `requireAdmin` RBAC Middleware
- **Labels:** `phase:1-foundation`, `area:security`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Cluster administration routes must be strictly isolated from standard tenant users.
- **Technical Specs:** Parse `Authorization: Bearer <token>` into `req.user`, and enforce `req.user.role === 'admin'` in `requireAdmin` returning `403 Forbidden` otherwise.
- **Acceptance Criteria:**
  - [x] Verified via automated Supertest RBAC test.

### Issue 17: Seed Default Demo User & Admin Accounts on Startup
- **Labels:** `phase:1-foundation`, `area:ops`, `priority:P1` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Evaluators and developers need working User and Admin accounts immediately on first boot.
- **Technical Specs:** Idempotently seed `admin@vaultmesh.io` (`Admin@123`, `10 GiB` quota) and `user@vaultmesh.io` (`User@123`, `1 GiB` quota) with `default-drive` buckets in `src/server.ts`.
- **Acceptance Criteria:**
  - [x] Re-running startup does not duplicate seeded accounts or fail.

### Issue 18: Implement `GET /api/users/me` Profile & Usage Summary
- **Labels:** `phase:1-foundation`, `area:api`, `priority:P1` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** The frontend needs current user identity, role, and live `used_bytes` vs `quota_bytes` on page load.
- **Technical Specs:** Query `findUserById` + `getUsageDashboard` and return `UserPublic` without `password_hash`.
- **Acceptance Criteria:**
  - [x] `password_hash` is never serialized in any API response.

### Issue 19: Implement `GET /api/health` & CORS Configuration
- **Labels:** `phase:1-foundation`, `area:api`, `priority:P0` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Docker healthchecks and the Vite frontend on `:3000` require a liveness endpoint and CORS headers.
- **Technical Specs:** Enable `cors()` on Express and expose `GET /api/health` returning `{ success: true, service, status: 'ok' }`.
- **Acceptance Criteria:**
  - [x] Preflight `OPTIONS` requests succeed from `http://localhost:3000`.

### Issue 20: Implement `EventEmitter` + `Socket.IO` Monitor & Process CLI (`cli.ts`)
- **Labels:** `phase:1-foundation`, `area:observability`, `priority:P1` | **Milestone:** M1 | **Cost:** `$0`
- **Context & Problem:** Node failures and cluster events should stream to connected browsers in real time, and admins need a `process`-based CLI tool.
- **Technical Specs:** Emit `node:health`, `object:uploaded`, `object:deleted`, and `audit:new` on `clusterEvents` (`EventEmitter`), bridge to `Socket.IO` in `server.ts`, and expose `src/cli.ts` (`health`, `nodes`, `env`).
- **Acceptance Criteria:**
  - [x] Stopping a storage node broadcasts `OFFLINE` via Socket.IO within 15 seconds; `npm run cli -- env` reports process diagnostics.
