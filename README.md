# DOSS — Distributed Object Storage System

**DOSS** is a distributed object storage platform built with **Node.js (ESM)**, **Express (MVC)**, **MongoDB + Mongoose**, **Socket.IO**, **gRPC**, **React**, and **Docker**.

---

## A. Problem Statement

Storing unstructured files on a single server disk creates a single point of failure (SPOF), exposes payloads to silent bit-rot corruption, and lacks multi-tenant quota enforcement or access control.

DOSS addresses this for **application developers**, **cloud tenants**, and **infrastructure administrators** by splitting files into content-hashed chunks, replicating them across independent gRPC storage nodes, enforcing RBAC and storage quotas, and continuously monitoring cluster health.

---

## B. Solution & Technology Stack

```
+-------------------+  HTTP/REST + Socket.IO  +----------------------------------+
|   React Console   | <---------------------> |   Control Plane (Express MVC)    |
+-------------------+                         |   - JWT Access & Refresh Auth    |
                                              |   - Chunker & SHA-256 Engine     |
                                              |   - EventEmitter -> Socket.IO    |
                                              +--------+-----------------+-------+
                                                       |                 |
                                          Mongoose ODM |                 | gRPC (@grpc/grpc-js)
                                                       v                 v
                                              +--------------+  +------------------------+
                                              |   MongoDB 7  |  | gRPC Storage Nodes 1..3|
                                              | (Aggregations|  | PutChunk / GetChunk    |
                                              |  & Indexes)  |  | VerifyChunk / Heartbeat|
                                              +--------------+  +------------------------+
```

| Layer | Technology | Role |
|---|---|---|
| **Runtime & CLI** | Node.js 22 (ESM), `node:crypto`, `node:events`, `process` | Async runtime, SHA-256 digests, `EventEmitter`, CLI (`src/cli.js`) |
| **Control Plane** | Express, Multer 2, CORS | MVC (`models/`, `controllers/`, `routes/`, `middleware/`), error handling |
| **Database** | MongoDB 7 + Mongoose ODM | Schema validation, compound indexes, Aggregation Pipelines |
| **Auth & RBAC** | `bcryptjs`, `jsonwebtoken` | Access tokens (`1h`), revocable Refresh tokens (`7d`), `user`/`admin` RBAC |
| **Real-Time** | `EventEmitter` + `Socket.IO` | Live node health and audit log broadcasts |
| **Data Plane** | gRPC (`@grpc/grpc-js`, `proto/storage.proto`) | Binary chunk replication and heartbeat telemetry |
| **Frontend** | React 18 (JSX), Vite, Tailwind CSS, `socket.io-client` | Object drive, usage dashboard, node health monitor, admin console |
| **Deployment** | Docker Compose / Vercel (`vercel.json`, `api/index.js`) | 6-service container stack or single-origin Vercel serverless deploy |

---

## C. How to Run the Application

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

### Access URLs & Seeded Accounts
- **Web Console:** `http://localhost:3000`
- **API Health:** `http://localhost:8080/api/health`
- **Tenant User:** `user@doss.io` / `User@123`
- **Cluster Admin:** `admin@doss.io` / `Admin@123`

---

## D. Actors / User Roles

| Actor | Responsibilities & Permissions |
|---|---|
| **Public** | Register account, authenticate, check `/api/health`, download objects marked `is_public = true`. |
| **User** | Create/delete owned buckets, upload/download objects, verify chunk SHA-256 integrity, toggle object ACLs, view usage dashboard and node status. |
| **Admin** | All User permissions plus registering storage nodes, triggering heartbeat sweeps, managing user quotas, and viewing cluster audit logs. |

---

## E. Actor-Wise API Documentation

### 1. Actor: Public

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/api/health` | Service liveness check | None |
| `POST` | `/api/auth/register` | Register tenant & issue tokens | None |
| `POST` | `/api/auth/login` | Login & issue access + refresh tokens | None |
| `POST` | `/api/auth/refresh` | Exchange refresh token for access token | None |
| `GET` | `/api/public/objects/:objectId` | Download public object | None |

**Example Request:** `POST /api/auth/register`
```json
{
  "email": "alice@doss.io",
  "full_name": "Alice Sharma",
  "password": "StrongPassword123"
}
```
**Example Response (`201 Created`):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "token": "<jwt_access_token>",
    "refresh_token": "<jwt_refresh_token>",
    "user": { "id": "...", "email": "alice@doss.io", "role": "user", "quota_bytes": 1073741824 }
  }
}
```

### 2. Actor: User (`Authorization: Bearer <JWT>`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/api/auth/logout` | Revoke refresh token | User / Admin |
| `GET` | `/api/users/me` | Retrieve profile and used storage | User / Admin |
| `GET` | `/api/dashboard/usage` | Usage metrics & per-bucket breakdown | User / Admin |
| `GET` | `/api/buckets` | List owned buckets | User / Admin |
| `POST` | `/api/buckets` | Create a bucket | User / Admin |
| `DELETE` | `/api/buckets/:bucketId` | Delete bucket and purge chunks | Owner / Admin |
| `GET` | `/api/buckets/:bucketId/objects` | List objects in bucket | Owner / Admin |
| `POST` | `/api/buckets/:bucketId/objects` | Multipart upload, chunk & replicate | Owner / Admin |
| `GET` | `/api/objects/:objectId/download` | Reassemble & download object | Owner / Admin / Public |
| `POST` | `/api/objects/:objectId/verify` | Verify SHA-256 across all replicas | Owner / Admin |
| `PATCH` | `/api/objects/:objectId/visibility` | Toggle `is_public` ACL | Owner / Admin |
| `DELETE` | `/api/objects/:objectId` | Delete object & purge node chunks | Owner / Admin |

**Example Request:** `POST /api/buckets`
```json
{ "name": "project-assets", "visibility": "private" }
```
**Example Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Bucket created",
  "data": { "id": "...", "name": "project-assets", "visibility": "private" }
}
```

### 3. Actor: Admin (`role: "admin"`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/api/admin/nodes` | List storage nodes & health metrics | User / Admin |
| `POST` | `/api/admin/nodes` | Register a new gRPC storage node | Admin |
| `POST` | `/api/admin/nodes/health-check` | Trigger immediate heartbeat sweep | Admin |
| `GET` | `/api/admin/users` | List all users & storage consumption | Admin |
| `PATCH` | `/api/admin/users/:userId/quota` | Update user quota (`quota_bytes`) | Admin |
| `GET` | `/api/admin/audit-logs` | View cluster-wide audit trail | Admin |

**Example Request:** `PATCH /api/admin/users/{userId}/quota`
```json
{ "quota_bytes": 5368709120 }
```
**Example Response (`200 OK`):**
```json
{ "success": true, "message": "User quota updated" }
```

---

## Project Structure

```
DOSS/
├── api/index.js                # Vercel serverless entrypoint
├── proto/storage.proto         # gRPC StorageNode contract
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── controllers/        # MVC request handlers
│       ├── events/             # EventEmitter bus
│       ├── middleware/         # JWT, RBAC, error handler
│       ├── models/             # Mongoose schemas & indexes
│       ├── routes/             # Express API router
│       ├── services/           # Chunker, gRPC & in-process node pools
│       ├── store/              # MongoDB & in-memory stores
│       ├── cli.js              # Process CLI
│       ├── server.js           # Express + Socket.IO server
│       └── storageNode.js      # gRPC StorageNode server
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── src/                    # React 18 JSX console
├── docs/issues/                # Engineering roadmap
├── docker-compose.yml
├── vercel.json
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```
