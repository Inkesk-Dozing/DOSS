# VaultMesh — Distributed Object Storage System

**VaultMesh** is an industry-oriented, full-stack distributed object storage platform (inspired by Amazon S3 and Google Drive) built with **Node.js**, **Express (MVC)**, **MongoDB + Mongoose ODM**, **Socket.IO + EventEmitter**, **gRPC**, **React**, and **Docker** — 100% free and open-source.

---

## A. Problem Statement

Modern teams and applications generate large volumes of unstructured files (documents, backups, media assets, build artifacts) that cannot safely reside on a single server disk. Single-node storage introduces critical risks:

- **Single Point of Failure (SPOF):** If a single disk or host crashes, data is permanently lost or unavailable.
- **No Integrity Guarantees:** Silent bit-rot or network corruption can corrupt files without detection.
- **Lack of Multi-Tenant Access Control & Quota Governance:** Organizations need role-based access control (RBAC), per-user storage quotas, public/private object ACLs, and audit trails.

**Target Users & Real-World Use Case:**

- **Developers & Engineering Teams** storing application assets, backups, and shared artifacts with programmatic HTTP APIs and verifiable SHA-256 integrity.
- **End Users** managing personal cloud buckets/drives with private or shareable public links.
- **Infrastructure Administrators** monitoring storage node health, latency, disk utilization, and user storage quotas across a distributed cluster.

**Why VaultMesh is Needed:**
VaultMesh solves single-node fragility by splitting uploaded files into fixed-size chunks, computing cryptographic SHA-256 checksums for every chunk and whole object, replicating chunks across multiple independent gRPC storage nodes, and continuously monitoring node health via background heartbeats.

---

## B. Solution & Technology Stack

### Proposed Solution

VaultMesh separates the **Control Plane** (Express REST API for authentication, bucket/object metadata, chunking, replication orchestration, quota enforcement, and health monitoring) from the **Data Plane** (stateless gRPC storage nodes persisting content-addressed chunks on disk).

```
┌─────────────────┐  HTTP/REST + Socket.IO  ┌──────────────────────────────────┐
│  React Web UI   │ ◄─────────────────────► │  Control Plane (Express MVC)     │
└─────────────────┘                         │  - Controllers, Routes, Middleware│
                                            │  - Auth (bcrypt + Access/Refresh)│
                                            │  - EventEmitter -> Socket.IO     │
                                            │  - Chunker & SHA-256 Engine      │
                                            └───────┬──────────────────┬───────┘
                                                    │                  │
                                     Mongoose ODM   │                  │ gRPC (@grpc/grpc-js)
                                                    ▼                  ▼
                                            ┌──────────────┐  ┌───────────────────────────┐
                                            │   MongoDB    │  │  gRPC Storage Nodes (1..N)│
                                            │(Aggregations │  │  - PutChunk / GetChunk    │
                                            │  & Indexes)  │  │  - VerifyChunk / Heartbeat│
                                            └──────────────┘  └───────────────────────────┘
```

### Core Features Implemented

1. **File Uploads & Downloads:** Multipart upload (`multer`) and streaming reassembly downloads with `X-VaultMesh-SHA256` verification headers.
2. **File Chunking & Storage:** Deterministic splitting of payloads into configurable chunks (`CHUNK_SIZE_BYTES`, default 256 KiB) persisted atomically on storage nodes.
3. **Replication Across Storage Nodes:** Rotated placement across healthy gRPC nodes with configurable replication factor (`REPLICATION_FACTOR`, default `2`) and automatic replica failover on download.
4. **Checksums & File Integrity:** End-to-end SHA-256 verification on upload, storage, download, and on-demand per-chunk replica verification (`POST /api/objects/:objectId/verify`).
5. **User Authentication & Access Control:** `bcryptjs` password hashing, JWT bearer tokens, `user` vs. `admin` RBAC, bucket ownership checks, and per-object Public/Private ACL toggles.
6. **Storage Usage Dashboard:** Real-time quota utilization bar, object/chunk/replica counts, and per-bucket storage breakdown.
7. **Node Health Monitoring:** Background gRPC `Heartbeat` monitor polling every 15 seconds for status (`HEALTHY`, `DEGRADED`, `OFFLINE`), latency, chunk count, and disk capacity.

### Technology Stack & Course Concept Alignment

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Backend Runtime & CLI** | Node.js 22 (Pure ESM JavaScript) + Core Modules (`fs`, `crypto`, `events`, `http`) + `process` CLI | Async runtime, SHA-256 hashing, `EventEmitter`, and `src/cli.js` (`process.argv`, `process.env`, `process.exit`) |
| **REST API & MVC** | Express + Multer + CORS | MVC architecture (`models/`, `controllers/`, `routes/`, `middleware/`), middleware chaining, and error handling |
| **Database & ODM** | MongoDB 7 + Mongoose ODM | Schema validation, relationships, compound indexes, and Aggregation Pipelines (`$lookup`, `$group`, `$match`) |
| **Authentication** | `bcryptjs` + `jsonwebtoken` | Password hashing, Access Tokens (`1h`), Refresh Tokens (`7d` + revocation), and RBAC (`user` / `admin`) |
| **Real-Time Events** | `EventEmitter` + `Socket.IO` | Live WebSocket broadcasts for node health sweeps, uploads, deletions, and audit logs |
| **Inter-Node RPC** | gRPC (`@grpc/grpc-js` + Protobuf) | Low-latency binary chunk transfer and health heartbeats (`proto/storage.proto`) |
| **Frontend** | React 18 (JSX) + Vite + Tailwind CSS + `socket.io-client` | Interactive cloud storage console, usage dashboard, and live cluster monitor |
| **Containerization** | Docker + Docker Compose | Multi-container orchestration for MongoDB, 3 Storage Nodes, Control Plane, and Web UI |

---

## C. How to Run the Application

### 1. Prerequisites

- **Option A (Recommended — Docker):** Docker & Docker Compose v2+
- **Option B (Local Native Dev):**
  - Node.js (`v20+`) and `npm`
  - PostgreSQL 16 (optional for local dev — VaultMesh also supports `STORE_MODE=memory` for zero-DB local testing)

### 2. Clone the Repository

```bash
git clone <your-repo-url> vaultmesh
cd vaultmesh
```

### 3. Environment Variable Configuration

Copy the example environment file and adjust if needed:

```bash
cp .env.example .env
```

Key variables in `.env`:

- `STORE_MODE`: `mongodb` (production/Docker) or `memory` (standalone local dev)
- `MONGODB_URI`: `mongodb://localhost:27017/vaultmesh`
- `JWT_SECRET`: Secret key for signing JWT tokens
- `CHUNK_SIZE_BYTES`: `262144` (256 KiB)
- `REPLICATION_FACTOR`: `2`
- `STORAGE_NODES`: `node-1=127.0.0.1:50051,node-2=127.0.0.1:50052,node-3=127.0.0.1:50053`

### 4. Option A — Run Entire Stack with Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL (running `backend/migrations/001_init.sql` automatically on startup), 3 gRPC storage nodes, the Express control plane, and the React web console.

### 5. Option B — Run Locally Without Docker

**Terminal 1 (Install Backend Dependencies):**

```bash
cd backend
npm install
```

**Terminals 1–3 (Start 3 gRPC Storage Nodes):**

```bash
# Terminal 1
NODE_ID=node-1 NODE_GRPC_ADDR=127.0.0.1:50051 NODE_DATA_DIR=./data/node-1 npm run dev:node
# Terminal 2
NODE_ID=node-2 NODE_GRPC_ADDR=127.0.0.1:50052 NODE_DATA_DIR=./data/node-2 npm run dev:node
# Terminal 3
NODE_ID=node-3 NODE_GRPC_ADDR=127.0.0.1:50053 NODE_DATA_DIR=./data/node-3 npm run dev:node
```

*(On Windows PowerShell, set env vars with `$env:NODE_ID="node-1"; ...` before `npm run dev:node`.)*

**Terminal 4 (Start Express Control Plane):**

```bash
cd backend
# Uses STORE_MODE=postgres if DATABASE_URL is running, or STORE_MODE=memory for quick local testing
STORE_MODE=memory npm run dev:control
```

**Terminal 5 (Start React Frontend):**

```bash
cd frontend
npm install
npm run dev
```

### 6. Application Access URLs & Seeded Accounts

- **Web Console (Frontend):** `http://localhost:3000`
- **Control Plane REST API:** `http://localhost:8080/api/health`
- **gRPC Storage Nodes:** `127.0.0.1:50051`, `127.0.0.1:50052`, `127.0.0.1:50053`
- **Default Seeded Accounts:**
  - **User:** `user@vaultmesh.io` / `User@123`
  - **Admin:** `admin@vaultmesh.io` / `Admin@123`

---

## D. Actors / User Roles

| Actor | Description | Responsibilities & Permissions |
| --- | --- | --- |
| **Public / Unauthenticated** | Anonymous visitor or external client | Register a new account, sign in, check API health, and download objects explicitly marked `is_public = true`. |
| **User** | Standard cloud storage tenant | Create/delete personal buckets, upload files (chunked & replicated), download owned objects, verify object chunk integrity, toggle public/private ACL on owned objects, and view personal storage usage dashboard and cluster node status. |
| **Admin** | Infrastructure & cluster administrator | All User permissions plus: register new gRPC storage nodes, trigger on-demand cluster-wide heartbeat sweeps, list all registered users, update user storage quotas, and inspect cluster-wide audit logs. |

---

## E. Actor-Wise API Documentation

### 1. Actor: Public (Unauthenticated)

| Method | Endpoint | Purpose | Auth Required |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Check control plane service health | None |
| `POST` | `/api/auth/register` | Register a new user account (creates default `personal` bucket) | None |
| `POST` | `/api/auth/login` | Authenticate and obtain Access + Refresh JWT tokens | None |
| `POST` | `/api/auth/refresh` | Exchange a valid Refresh Token for a new Access Token | None |
| `GET` | `/api/public/objects/:objectId` | Download an object whose ACL is set to public | None |

**Example API Request:** `POST /api/auth/register`

```json
{
  "email": "alice@vaultmesh.io",
  "full_name": "Alice Sharma",
  "password": "StrongPassword123"
}
```

**Expected Response (`201 Created`):**

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "8e12b7c4-9c1d-4d62-a791-3e21c07f1234",
      "email": "alice@vaultmesh.io",
      "full_name": "Alice Sharma",
      "role": "user",
      "quota_bytes": 1073741824
    }
  }
}
```

---

### 2. Actor: User (Authenticated — `Bearer <JWT>`)

| Method | Endpoint | Purpose | Auth Required |
| --- | --- | --- | --- |
| `GET` | `/api/users/me` | Retrieve authenticated user profile and used storage | `User` or `Admin` |
| `POST` | `/api/auth/logout` | Revoke refresh token and end session | `User` or `Admin` |
| `GET` | `/api/dashboard/usage` | View quota utilization, object/chunk/replica counts, and per-bucket stats | `User` or `Admin` |
| `GET` | `/api/buckets` | List buckets owned by the authenticated user | `User` or `Admin` |
| `POST` | `/api/buckets` | Create a new storage bucket | `User` or `Admin` |
| `DELETE` | `/api/buckets/:bucketId` | Delete a bucket and purge all its chunks across nodes | `Owner` or `Admin` |
| `GET` | `/api/buckets/:bucketId/objects` | List all objects inside a bucket | `Owner` or `Admin` |
| `POST` | `/api/buckets/:bucketId/objects` | Upload a file (`multipart/form-data`), chunk, hash, and replicate | `Owner` or `Admin` |
| `GET` | `/api/objects/:objectId/download` | Reassemble chunks from healthy replicas and download object | `Owner`, `Admin`, or Public |
| `POST` | `/api/objects/:objectId/verify` | Verify SHA-256 checksums of every chunk across all replica nodes | `Owner` or `Admin` |
| `PATCH` | `/api/objects/:objectId/visibility` | Update object ACL (`is_public: true/false`) | `Owner` or `Admin` |
| `DELETE` | `/api/objects/:objectId` | Delete object metadata and purge chunks from storage nodes | `Owner` or `Admin` |

**Example API Request:** `POST /api/buckets`

```json
{
  "name": "capstone-assets",
  "visibility": "private"
}
```

**Expected Response (`201 Created`):**

```json
{
  "success": true,
  "message": "Bucket created",
  "data": {
    "id": "4d32c910-1b2a-4b4e-9a8d-771f3b221011",
    "owner_id": "8e12b7c4-9c1d-4d62-a791-3e21c07f1234",
    "name": "capstone-assets",
    "visibility": "private",
    "created_at": "2026-11-29T16:00:00.000Z"
  }
}
```

**Example API Request:** `POST /api/buckets/{bucketId}/objects` (`multipart/form-data` with field `file=@report.pdf` and `is_public=false`)

**Expected Response (`201 Created`):**

```json
{
  "success": true,
  "message": "Object uploaded and replicated",
  "data": {
    "id": "9a71e200-5c11-48f3-8912-1b9c8d004422",
    "bucket_id": "4d32c910-1b2a-4b4e-9a8d-771f3b221011",
    "owner_id": "8e12b7c4-9c1d-4d62-a791-3e21c07f1234",
    "key": "report.pdf",
    "content_type": "application/pdf",
    "size_bytes": 524288,
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "chunk_count": 2,
    "replication_factor": 2,
    "is_public": false,
    "created_at": "2026-11-29T16:02:10.000Z"
  }
}
```

---

### 3. Actor: Admin (Authenticated — `Bearer <JWT>` with `role: "admin"`)

| Method | Endpoint | Purpose | Auth Required |
| --- | --- | --- | --- |
| `GET` | `/api/admin/nodes` | List all storage nodes and their latest health metrics | `User` or `Admin` |
| `POST` | `/api/admin/nodes` | Register a new gRPC storage node in the cluster | `Admin` |
| `POST` | `/api/admin/nodes/health-check` | Trigger an immediate gRPC heartbeat sweep across all nodes | `Admin` |
| `GET` | `/api/admin/users` | List all registered users with current storage usage and quotas | `Admin` |
| `PATCH` | `/api/admin/users/:userId/quota` | Update a user's storage quota in bytes | `Admin` |
| `GET` | `/api/admin/audit-logs` | Retrieve recent cluster-wide audit trail entries | `Admin` |

**Example API Request:** `PATCH /api/admin/users/{userId}/quota`

```json
{
  "quota_bytes": 5368709120
}
```

**Expected Response (`200 OK`):**

```json
{
  "success": true,
  "message": "User quota updated"
}
```

---

## F. Folder Structure

```
DOSS/
├── proto/
│   └── storage.proto               # gRPC StorageNode service contract
├── backend/
│   ├── Dockerfile                  # Multi-stage build for Express control-plane & gRPC storage-node
│   ├── package.json
│   ├── tsconfig.json
│   ├── migrations/
│   │   └── 001_init.sql            # PostgreSQL relational schema
│   └── src/
│       ├── types.ts                # Shared TypeScript interfaces
│       ├── server.ts               # Express control-plane entrypoint + heartbeat loop
│       ├── app.ts                  # Express REST routes & RBAC handlers
│       ├── storageNode.ts          # gRPC StorageNode server (disk persistence + SHA-256 + heartbeat)
│       ├── middleware/auth.ts      # JWT authentication & Admin guard
│       ├── services/
│       │   ├── chunker.ts          # File chunking, SHA-256, and replica placement
│       │   ├── nodePool.ts         # gRPC client pool & heartbeat sweeper
│       │   └── protoLoader.ts      # Dynamic Protobuf loader
│       ├── store/index.ts          # PostgreSQL (pg) & In-Memory metadata stores
│       └── vaultmesh.test.ts       # Vitest + Supertest E2E tests
├── frontend/
│   ├── Dockerfile                  # Multi-stage Vite + Nginx production container
│   ├── nginx.conf                  # SPA routing configuration
│   ├── package.json
│   └── src/
│       ├── api.ts                  # Typed REST client
│       └── App.tsx                 # Cloud Drive, Usage Dashboard, Node Health & Admin Console
├── docker-compose.yml              # Full stack: Postgres + 3 Storage Nodes + Control Plane + Web
├── .env.example
├── docs/
│   └── issues/                     # 200-issue roadmap (10 phases: Express Capstone + Rust Ideal-State Migration)
└── README.md
```

---

## G. Engineering Roadmap & Ideal-State Migration (100% Free OSS)

VaultMesh is built to run **100% free of cost** using open-source software (zero paid SaaS or cloud dependencies). See [docs/issues/README.md](./docs/issues/README.md) for the full **10-phase, 200-issue industry-standard roadmap** covering:

- **Phases 1–4 (Implemented — `#001–#080`):** Initial Capstone stack (Node.js, Express, gRPC, PostgreSQL, React, Docker).
- **Phases 5–10 (Planned — `#081–#200`):** Advanced object semantics, zero-downtime migration to **Rust + Tokio + Tonic + Axum + SQLx**, Reed-Solomon Erasure Coding, self-healing scrubber, AES-256-GCM encryption, and self-hosted Prometheus/Grafana observability.
