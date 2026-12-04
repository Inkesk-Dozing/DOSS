# DOSS — Distributed Object Storage System

**DOSS** is a fault-tolerant, multi-tenant distributed object storage platform built with **Node.js (ESM)**, **Express (MVC)**, **MongoDB + Mongoose**, **Socket.IO**, **gRPC (`@grpc/grpc-js`)**, **React 18**, and **Docker**.

---

## A. Problem Statement

Traditional single-server file storage introduces four critical reliability and governance bottlenecks:

1. **Single Point of Failure (SPOF):** Storing complete files on a single local disk means hardware or process failure immediately causes data unavailability or loss.
2. **Silent Data Corruption (Bit-Rot):** Without content-addressed cryptographic hashing, silent disk corruption goes undetected until a file is read and fails.
3. **Lack of Multi-Tenant Isolation & Quotas:** Unmanaged uploads allow one tenant to exhaust cluster capacity and lack fine-grained Role-Based Access Control (RBAC) or object-level ACLs.
4. **Opaque Storage Operations:** Administrators have no real-time visibility into node heartbeats, replication health, or cluster audit events.

---

## B. Solution & Architecture

**DOSS** solves these challenges by decoupling the **Control Plane** (metadata, auth, chunking, orchestration) from the **Data Plane** (independent gRPC storage nodes):

- **Content-Addressed Chunking & Replication:** Uploaded files are split into deterministic chunks, hashed with **SHA-256**, and replicated across independent gRPC storage nodes (`node-1`, `node-2`, `node-3`).
- **End-to-End Integrity Verification:** Any object can be verified on demand (`POST /api/objects/:objectId/verify`) by re-checking SHA-256 checksums across every replica.
- **Multi-Tenant Security & Quotas:** Enforces `bcryptjs` password hashing, short-lived JWT access tokens + revocable refresh tokens, `user`/`admin` RBAC, public/private object ACLs, and per-tenant storage quotas.
- **Real-Time Telemetry:** Node heartbeats and cluster audit events flow through a native Node.js `EventEmitter` bus and broadcast live to the React Web Console via **Socket.IO**.
- **Object Semantics & S3 Compatibility:** Supports resumable chunked uploads, HTTP Range (`206 Partial Content`) streaming, presigned download URLs, prefix/cursor listing, and an S3-compatible REST adapter.

### 1. High-Level System Architecture

```mermaid
flowchart TB
    Client["React 18 Web Console\n(Object Drive, Pipeline Visualizer, Node Monitor)"]
    CLI["CLI / S3 Client\n(curl, Postman, S3 Adapter)"]

    subgraph ControlPlane["Control Plane — Express MVC + Socket.IO"]
        Auth["JWT & RBAC Middleware\n(Access + Refresh Tokens)"]
        Ctrl["Storage & Admin Controllers\n(Quotas, ACLs, Presigned URLs)"]
        Chunker["SHA-256 Chunker &\nReplication Engine"]
        Events["EventEmitter Bus -> Socket.IO\n(Live Health & Audit Stream)"]
    end

    Mongo[("MongoDB 7\nUsers, Buckets, Objects,\nChunk Metadata, Audit Logs")]

    subgraph DataPlane["Data Plane — gRPC Storage Nodes (@grpc/grpc-js)"]
        N1["gRPC Node 1\n:50051"]
        N2["gRPC Node 2\n:50052"]
        N3["gRPC Node 3\n:50053"]
    end

    Client <-->|"HTTP/REST + WebSockets"| Auth
    CLI -->|"HTTP/REST"| Auth
    Auth --> Ctrl
    Ctrl --> Chunker
    Ctrl <-->|"Mongoose ODM\n(Aggregations & Indexes)"| Mongo
    Ctrl --> Events
    Events -.->|"node:health / audit:new"| Client
    Chunker -->|"PutChunk / GetChunk /\nVerifyChunk / Heartbeat"| N1
    Chunker -->|"PutChunk / GetChunk /\nVerifyChunk / Heartbeat"| N2
    Chunker -->|"PutChunk / GetChunk /\nVerifyChunk / Heartbeat"| N3
```

### 2. File Chunking, Hashing & Replication Pipeline

```mermaid
flowchart LR
    File["Uploaded File\n(Multipart / Resumable)"] --> Split["Split into Fixed\nBinary Chunks"]
    Split --> Hash["Compute SHA-256\nDigest per Chunk"]
    Hash --> Meta["Persist Object & Chunk\nManifest in MongoDB"]
    Hash --> R1["gRPC PutChunk\n-> node-1"]
    Hash --> R2["gRPC PutChunk\n-> node-2"]
    Hash --> R3["gRPC PutChunk\n-> node-3"]
```

### 3. Upload, Verification & Failover Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Tenant
    participant API as Express Control Plane
    participant DB as MongoDB 7
    participant N1 as gRPC Node 1
    participant N2 as gRPC Node 2
    participant WS as Socket.IO Bus

    Tenant->>API: POST /api/buckets/:id/objects (JWT + File)
    API->>DB: Verify JWT, Bucket Ownership & Quota
    API->>API: Chunk payload & compute SHA-256 per chunk
    par Replicate Chunks
        API->>N1: gRPC PutChunk(chunk_id, bytes, sha256)
        N1-->>API: ACK (stored)
    and
        API->>N2: gRPC PutChunk(chunk_id, bytes, sha256)
        N2-->>API: ACK (stored)
    end
    API->>DB: Save Object + Chunk Replica Map
    API->>WS: Emit audit:new -> broadcast to Console
    API-->>Tenant: 201 Created (Object Manifest + SHA-256)

    Note over Tenant,N2: Integrity Verification & Failover Read
    Tenant->>API: POST /api/objects/:id/verify
    API->>N1: gRPC VerifyChunk(chunk_id)
    API->>N2: gRPC VerifyChunk(chunk_id)
    API-->>Tenant: Healthy replica report per chunk
```

### 4. Authentication & RBAC Flow

```mermaid
flowchart TD
    Req["Incoming API Request"] --> HasToken{"Bearer JWT\nPresent?"}
    HasToken -- No --> PublicCheck{"Public Object\nor /health?"}
    PublicCheck -- Yes --> AllowPublic["Serve Public Resource"]
    PublicCheck -- No --> Reject401["401 Unauthorized"]
    HasToken -- Yes --> VerifyJWT{"Valid HS256\nSignature?"}
    VerifyJWT -- No --> Reject401
    VerifyJWT -- Yes --> RoleCheck{"Route Requires\nAdmin Role?"}
    RoleCheck -- Yes --> IsAdmin{"user.role === 'admin'?"}
    IsAdmin -- No --> Reject403["403 Forbidden"]
    IsAdmin -- Yes --> Allow["Execute Controller"]
    RoleCheck -- No --> OwnerCheck{"Verify Resource\nOwnership / ACL"}
    OwnerCheck -- Pass --> Allow
    OwnerCheck -- Fail --> Reject403
```

---

## C. Technology Stack

| Layer | Technology | Role |
| --- | --- | --- |
| **Runtime & CLI** | Node.js 22 (ESM), `node:crypto`, `node:events` | Async runtime, SHA-256 digests, `EventEmitter`, CLI (`src/cli.js`) |
| **Control Plane** | Express, Multer 2, CORS | MVC (`models/`, `controllers/`, `routes/`, `middleware/`), error handling |
| **Database** | MongoDB 7 + Mongoose ODM | Schema validation, compound indexes, Aggregation Pipelines |
| **Auth & RBAC** | `bcryptjs`, `jsonwebtoken` | Access tokens (`1h`), revocable Refresh tokens (`7d`), `user`/`admin` RBAC |
| **Real-Time** | `EventEmitter` + `Socket.IO` | Live node health and audit log broadcasts |
| **Data Plane** | gRPC (`@grpc/grpc-js`, `proto/storage.proto`) | Binary chunk replication and heartbeat telemetry |
| **Frontend** | React 18 (JSX), Vite, Tailwind CSS v4, `socket.io-client` | Modular mixed dark/light console, chunk pipeline visualizer, admin explorer |
| **Testing & Deploy** | Vitest, Supertest, Docker Compose, Vercel | 15 E2E tests, 6-service container stack, single-origin serverless deploy |

---

## D. How to Run the Application

### Prerequisites

- **Docker** & **Docker Compose v2+** (recommended), or **Node.js 20+** and **MongoDB 7** (optional: `STORE_MODE=memory` runs without MongoDB).

### 1. Clone & Configure

```bash
git clone https://github.com/Inkesk-Dozing/DOSS.git
cd DOSS
cp .env.example .env
```

### 2. Run with Docker Compose

```bash
docker compose up --build
```

### 3. Run Locally (Without Docker)

```bash
# Install dependencies
cd backend && npm install
cd ../frontend && npm install

# Start 3 gRPC storage nodes (separate terminals in backend/)
NODE_ID=node-1 NODE_GRPC_ADDR=127.0.0.1:50051 NODE_DATA_DIR=./data/node-1 npm run dev:node
NODE_ID=node-2 NODE_GRPC_ADDR=127.0.0.1:50052 NODE_DATA_DIR=./data/node-2 npm run dev:node
NODE_ID=node-3 NODE_GRPC_ADDR=127.0.0.1:50053 NODE_DATA_DIR=./data/node-3 npm run dev:node

# Start Control Plane (in backend/)
STORE_MODE=memory npm run dev:control

# Start Frontend (in frontend/)
npm run dev
```

### 4. Run Automated E2E Tests

```bash
cd backend && npm test
```

### Access URLs & Seeded Accounts

- **Web Console:** `http://localhost:3000`
- **API Health:** `http://localhost:8080/api/health`
- **Tenant User:** `user@doss.io` / `User@123`
- **Cluster Admin:** `admin@doss.io` / `Admin@123`

---

## E. Actors & API Reference

| Actor | Responsibilities & Permissions |
| --- | --- |
| **Public** | Register account, authenticate, check `/api/health`, download objects marked `is_public = true` or via presigned URLs. |
| **User** | Create/delete owned buckets, upload/download objects (including HTTP Range `206`), verify chunk SHA-256 integrity, toggle object ACLs, view usage dashboard and node status. |
| **Admin** | All User permissions plus registering storage nodes, triggering heartbeat sweeps, managing user quotas, inspecting the tenant storage tree, and viewing cluster audit logs. |

### Public Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Service liveness check | None |
| `POST` | `/api/auth/register` | Register tenant & issue tokens | None |
| `POST` | `/api/auth/login` | Login & issue access + refresh tokens | None |
| `POST` | `/api/auth/refresh` | Exchange refresh token for access token | None |
| `GET` | `/api/public/objects/:objectId` | Download public object | None |

### User Endpoints (`Authorization: Bearer <JWT>`)

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `POST` | `/api/auth/logout` | Revoke refresh token | User / Admin |
| `GET` | `/api/users/me` | Retrieve profile and used storage | User / Admin |
| `GET` | `/api/dashboard/usage` | Usage metrics & per-bucket breakdown | User / Admin |
| `GET` | `/api/buckets` | List owned buckets | User / Admin |
| `POST` | `/api/buckets` | Create a bucket | User / Admin |
| `DELETE` | `/api/buckets/:bucketId` | Delete bucket and purge chunks | Owner / Admin |
| `GET` | `/api/buckets/:bucketId/objects` | List objects in bucket (supports `prefix`, `limit`, `cursor`) | Owner / Admin |
| `POST` | `/api/buckets/:bucketId/objects` | Multipart upload, chunk & replicate | Owner / Admin |
| `GET` | `/api/objects/:objectId/download` | Reassemble & download object (supports `Range`) | Owner / Admin / Public |
| `POST` | `/api/objects/:objectId/presign` | Generate HMAC-SHA256 presigned URL | Owner / Admin |
| `POST` | `/api/objects/:objectId/verify` | Verify SHA-256 across all replicas | Owner / Admin |
| `PATCH` | `/api/objects/:objectId/visibility` | Toggle `is_public` ACL | Owner / Admin |
| `DELETE` | `/api/objects/:objectId` | Delete object & purge node chunks | Owner / Admin |

### Admin Endpoints (`role: "admin"`)

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/admin/nodes` | List storage nodes & health metrics | User / Admin |
| `POST` | `/api/admin/nodes` | Register a new gRPC storage node | Admin |
| `POST` | `/api/admin/nodes/health-check` | Trigger immediate heartbeat sweep | Admin |
| `GET` | `/api/admin/users` | List all users & storage consumption | Admin |
| `PATCH` | `/api/admin/users/:userId/quota` | Update user quota (`quota_bytes`) | Admin |
| `GET` | `/api/admin/storage-tree` | Hierarchical tenant -> bucket -> object tree | Admin |
| `GET` | `/api/admin/audit-logs` | View cluster-wide audit trail | Admin |

---

## F. Project Structure

```text
DOSS/
├── api/index.js                        # Vercel serverless entrypoint
├── proto/storage.proto                 # gRPC StorageNode contract
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── controllers/                # MVC request handlers (auth, storage, admin)
│       ├── events/                     # EventEmitter bus
│       ├── middleware/                 # JWT, RBAC, rate-limit, error handler
│       ├── models/                     # Mongoose schemas & indexes
│       ├── routes/                     # Express API & S3-compatible routers
│       ├── services/                   # Chunker, gRPC & in-process node pools
│       ├── store/                      # MongoDB & in-memory stores
│       ├── cli.js                      # Process CLI
│       ├── server.js                   # Express + Socket.IO server
│       ├── storageNode.js              # gRPC StorageNode server
│       └── doss.test.js                # 15-test Vitest + Supertest E2E suite
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── src/
│       ├── components/                 # Modular UI (AuthScreen, ObjectDrive, ClusterMonitor, AdminConsole, etc.)
│       ├── api.js                      # Control Plane HTTP & chunked upload client
│       ├── App.jsx                     # Root state & Socket.IO orchestrator
│       └── index.css                   # Mixed dark/light theme & animations
├── docs/issues/                        # Engineering roadmap (Phases 1–10 + Refinement)
├── docker-compose.yml
├── vercel.json
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

---

## G. Demo Video & Screenshots

### Walkthrough Video

https://github.com/Inkesk-Dozing/DOSS/raw/main/DOSS-Presentation-Demo.mp4

> If the inline player doesn't load in your browser, [download / watch DOSS-Presentation-Demo.mp4](DOSS-Presentation-Demo.mp4).

### Console Screenshots

#### 1. Overview Dashboard & Live Replication Pipeline
![Overview Dashboard](docs/media/01-overview-dashboard.jpg)

#### 2. Object Drive — Bucket & Uploaded Object (`Public ACL`, SHA-256)
![Object Drive](docs/media/02-object-drive-upload.png)

#### 3. On-Demand SHA-256 Integrity Verification
![Integrity Verification](docs/media/03-integrity-verification.png)

#### 4. Tenant Storage Usage & Per-Bucket Breakdown
![Storage Usage](docs/media/04-storage-usage.png)

#### 5. Distributed Storage Node Health Monitor
![Node Health](docs/media/05-node-health.png)
