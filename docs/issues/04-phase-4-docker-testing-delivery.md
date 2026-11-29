# Phase 4: Dockerization, Automated Testing & Release Engineering

**Milestone:** M4: Containerization & Delivery | **Issues:** `#061 – #080` | **Cost:** `$0` (100% Free OSS) | **Status:** Implemented

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart TB
    subgraph DockerCompose["Docker Compose Network (vaultmesh-net)"]
        Web["web (Nginx :3000 -> :80)"] -->|REST API| CP["control-plane (Express :8080)"]
        CP -->|Mongoose| PG["mongo:7 (:27017)"]
        CP -->|gRPC| SN1["storage-node-1 (:50051)"]
        CP -->|gRPC| SN2["storage-node-2 (:50052->:50051)"]
        CP -->|gRPC| SN3["storage-node-3 (:50053->:50051)"]
    end
    PGVol[("pgdata volume")] --- PG
    N1Vol[("node1_data")] --- SN1
    N2Vol[("node2_data")] --- SN2
    N3Vol[("node3_data")] --- SN3
```

```mermaid
sequenceDiagram
    autonumber
    participant VT as Vitest Runner
    participant S1 as gRPC Node 1 (:ephemeral)
    participant S2 as gRPC Node 2 (:ephemeral)
    participant ST as Supertest + Express App
    VT->>S1: Bind Insecure gRPC Server
    VT->>S2: Bind Insecure gRPC Server
    VT->>ST: POST /api/auth/register -> 201 + JWT
    VT->>ST: GET /api/admin/users (User JWT) -> 403 Forbidden
    VT->>ST: POST /api/buckets -> 201 + bucketId
    VT->>ST: POST /api/buckets/:id/objects (5000B) -> 201 (3 chunks, RF=2)
    VT->>ST: POST /api/objects/:id/verify -> 200 (2/2 healthy replicas)
    VT->>ST: GET /api/objects/:id/download -> 200 (byte-identical Buffer)
```

---

### Issue 61: Create Multi-Stage `backend/Dockerfile` (`control-plane` & `storage-node`)
- **Labels:** `phase:4-delivery`, `area:docker`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Sharing one multi-stage Dockerfile for both Control Plane and Storage Node avoids build duplication and keeps production images lean.
- **Technical Specs:** Build `tsc` in `builder` stage on `node:22-alpine`, then emit `control-plane` and `storage-node` runtime targets with `npm ci --omit=dev`.
- **Acceptance Criteria:**
  - [x] Both targets include `proto/storage.proto` and compiled `dist/`.

### Issue 62: Create Multi-Stage `frontend/Dockerfile` & Nginx SPA Config
- **Labels:** `phase:4-delivery`, `area:docker`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Vite dev server should not be used in production containers; static assets should be served by Nginx.
- **Technical Specs:** Compile `npm run build` with `VITE_API_BASE_URL` build arg, copy `dist/` to `nginx:1.27-alpine`, and configure `try_files $uri $uri/ /index.html;` in `frontend/nginx.conf`.
- **Acceptance Criteria:**
  - [x] Client-side reloads never return Nginx 404.

### Issue 63: Author `docker-compose.yml` for Full 6-Container Stack
- **Labels:** `phase:4-delivery`, `area:docker`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Evaluators and developers need a single command to spin up PostgreSQL, 3 gRPC storage nodes, Control Plane, and Web UI.
- **Technical Specs:** Wire `mongodb` (`mongosh` ping healthcheck), `storage-node-1..3` with named volumes, `control-plane` with `depends_on: service_healthy`, and `web`.
- **Acceptance Criteria:**
  - [x] Persistent Docker volumes preserve DB rows and `.chunk` files across restarts.

### Issue 64: Configure Vitest + Supertest Test Harness (`vaultmesh.test.ts`)
- **Labels:** `phase:4-delivery`, `area:testing`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Automated regression tests must run fast without requiring external Docker/Postgres daemons.
- **Technical Specs:** Configure `vitest run` in `backend/package.json` with Supertest against `createApp()` and `InMemoryMetadataStore`.
- **Acceptance Criteria:**
  - [x] `npm test` completes in `< 3s`.

### Issue 65: Write Chunker Byte-Accuracy & Edge-Case Unit Tests
- **Labels:** `phase:4-delivery`, `area:testing`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Off-by-one slicing bugs in chunkers silently corrupt files.
- **Technical Specs:** Test splitting `5000` bytes into `2048`-byte chunks (`[2048, 2048, 904]`) and verify reassembled `Buffer.concat` SHA-256 matches original.
- **Acceptance Criteria:**
  - [x] Passes deterministically in Vitest.

### Issue 66: Write Replica Placement Rotation Unit Tests
- **Labels:** `phase:4-delivery`, `area:testing`, `priority:P1` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Ensure chunk placement distributes evenly across nodes.
- **Technical Specs:** Assert `selectNodesForChunk(['node-1','node-2','node-3'], i, 2)` produces `['node-1','node-2']`, `['node-2','node-3']`, `['node-3','node-1']`.
- **Acceptance Criteria:**
  - [x] Zero duplicate node IDs per chunk.

### Issue 67: Write Full E2E gRPC + Express Integration Test
- **Labels:** `phase:4-delivery`, `area:testing`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Unit tests alone don't verify Protobuf serialization, multipart parsing, or JWT middleware integration.
- **Technical Specs:** Bind 2 real `grpc.Server` instances on ephemeral ports (`127.0.0.1:0`), register user, test `403` RBAC on `/api/admin/users`, create bucket, upload 5000B file, verify 3 chunks (`RF=2`), and download byte-identical file.
- **Acceptance Criteria:**
  - [x] All 3 Vitest suites pass with 0 warnings/unhandled rejections.

### Issue 68: Verify Frontend TypeScript & Vite Production Bundle
- **Labels:** `phase:4-delivery`, `area:testing`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Catch JSX/TS errors before Docker or evaluation.
- **Technical Specs:** Run `npm run build` (`tsc -b && vite build`) in `frontend/` and verify `dist/index.html` and asset bundles emit cleanly.
- **Acceptance Criteria:**
  - [x] Exits with code `0`.

### Issue 69: Author Architecture Problem Statement & Real-World Use Cases
- **Labels:** `phase:4-delivery`, `area:docs`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Production documentation requires a clear problem statement defining target users and operational failure modes.
- **Technical Specs:** Document SPOF risks, bit-rot, multi-tenant quota governance, target users (Developers, End Users, Infra Admins), and architectural rationale in `README.md`.
- **Acceptance Criteria:**
  - [x] Included in root `README.md` Section A.

### Issue 70: Author Solution Architecture & Technology Stack Reference
- **Labels:** `phase:4-delivery`, `area:docs`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Engineers need an architectural diagram, feature breakdown, and technology justification.
- **Technical Specs:** Include system architecture diagram, 7 core features, and technology stack reference table in `README.md`.
- **Acceptance Criteria:**
  - [x] Accurately reflects Node.js + Express (MVC) + MongoDB/Mongoose + Socket.IO + gRPC + React + Docker.

### Issue 71: Author Local & Docker Quickstart Runbook
- **Labels:** `phase:4-delivery`, `area:docs`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Any developer must be able to clone and run the platform locally or via containers without manual assistance.
- **Technical Specs:** Document prerequisites, clone steps, `.env` setup, Docker Compose one-liner, 5-terminal local native run instructions (including Windows PowerShell syntax), URLs, and seeded credentials.
- **Acceptance Criteria:**
  - [x] Tested commands match actual `package.json` scripts.

### Issue 72: Author Role-Based Access Control (RBAC) & Actor Matrix
- **Labels:** `phase:4-delivery`, `area:docs`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Security documentation requires explicit identification of all system actors, responsibilities, and permissions.
- **Technical Specs:** Document **Public / Unauthenticated**, **User**, and **Admin** roles in `README.md` Section D.
- **Acceptance Criteria:**
  - [x] Maps 1-to-1 with backend middleware guards.

### Issue 73: Author Actor-Wise REST API Reference
- **Labels:** `phase:4-delivery`, `area:docs`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Every endpoint must be documented by actor with HTTP method, purpose, auth requirement, example request, and expected JSON response.
- **Technical Specs:** Document all Public (4), User (11), and Admin (6) endpoints with tables and realistic JSON request/response payloads in `README.md` Section E.
- **Acceptance Criteria:**
  - [x] Zero undocumented endpoints.

### Issue 74: Document Repository Folder Structure (`README.md` Section F)
- **Labels:** `phase:4-delivery`, `area:docs`, `priority:P1` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Maintainable repositories require an explicit directory map for onboarding engineers.
- **Technical Specs:** Document annotated directory tree of `proto/`, `backend/`, `frontend/`, `docs/issues/`, and root files.
- **Acceptance Criteria:**
  - [x] Tree matches actual files on disk.

### Issue 75: Add Zero-Cost Open-Source Stack Verification
- **Labels:** `phase:4-delivery`, `area:docs`, `priority:P1` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Platform must remain 100% free of cost for self-hosters and open-source contributors.
- **Technical Specs:** Audit all npm packages and Docker base images (`node:22-alpine`, `mongo:7`, `nginx:1.27-alpine`) to confirm zero paid licenses or SaaS keys.
- **Acceptance Criteria:**
  - [x] 100% MIT/Apache-2.0/SSPL/BSD open-source stack.

### Issue 76: Add `.gitignore` & Secret Hygiene Rules
- **Labels:** `phase:4-delivery`, `area:security`, `priority:P1` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** `node_modules/`, `dist/`, `.env`, and `data/` chunk directories must never be committed to Git.
- **Technical Specs:** Ensure root/project `.gitignore` excludes `node_modules`, `dist`, `.env`, `data/`, and `*.chunk`.
- **Acceptance Criteria:**
  - [x] `git status` stays clean after running builds and local nodes.

### Issue 77: Add Graceful Shutdown Handlers (`SIGINT`/`SIGTERM`)
- **Labels:** `phase:4-delivery`, `area:reliability`, `priority:P2` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Docker container restarts should flush in-flight HTTP/gRPC requests and close Postgres pools cleanly.
- **Technical Specs:** Handle `SIGINT` and `SIGTERM` in `server.ts` and `storageNode.ts` to drain HTTP/gRPC servers and call `pool.end()`.
- **Acceptance Criteria:**
  - [x] Containers exit cleanly with code `0` on `docker compose down`.

### Issue 78: Add Standardized JSON Error Handler Middleware in Express
- **Labels:** `phase:4-delivery`, `area:api`, `priority:P2` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Uncaught async rejections or Multer errors should return `{ success: false, message }` JSON rather than HTML stack traces.
- **Technical Specs:** Add Express 4-arg error middleware `(err, req, res, next)` returning consistent JSON envelopes.
- **Acceptance Criteria:**
  - [x] Oversized/malformed uploads return clean JSON error responses.

### Issue 79: Add Healthcheck Probes for Docker Services
- **Labels:** `phase:4-delivery`, `area:docker`, `priority:P2` | **Milestone:** M4 | **Cost:** `$0`
- **Context & Problem:** Orchestrators need reliable liveness/readiness probes for `control-plane` and `web`.
- **Technical Specs:** Configure `HEALTHCHECK` in `docker-compose.yml` hitting `http://localhost:8080/api/health`.
- **Acceptance Criteria:**
  - [x] `docker compose ps` reports `(healthy)` status.

### Issue 80: Full-Stack Vercel Serverless Deployment (`vercel.json` & `api/index.js`)
- **Labels:** `phase:4-delivery`, `area:docker`, `priority:P0` | **Milestone:** M4 | **Cost:** `$0` (Vercel Hobby Free Tier + MongoDB Atlas M0)
- **Context & Problem:** Operators and reviewers need a one-click cloud deployment hosting both the React frontend and Express REST API on a single Vercel origin without managing separate VMs.
- **Technical Specs:** Add `InProcessNodePool` (`backend/src/services/inProcessNodePool.js`) simulating 3 virtual storage nodes in `/tmp/doss-nodes`, export Express `app` via `api/index.js`, configure `vercel.json` rewrites (`/api/*` -> `/api/index.js`, `/*` -> `/index.html`), and default `frontend/src/api.js` to same-origin `/api` in production.
- **Acceptance Criteria:**
  - [x] Single `vercel --prod` deploy serves both the React Console and Express API + MongoDB Atlas (`MONGODB_URI`).
