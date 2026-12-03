# DOSS — Industry-Standard 200-Issue Engineering Roadmap

> **100% Free & Open-Source Guarantee:** Every phase, library, database, and observability tool in DOSS — from **Core Platform Delivery (Phases 1–4)** to the **High-Throughput Rust & Erasure-Coded Architecture (Phases 6–10)** — runs on **zero-cost open-source software** (MIT / Apache-2.0 / SSPL-MongoDB / BSD) with **no paid cloud SaaS or proprietary dependencies**.

---

## Architecture Evolution Overview

```mermaid
flowchart LR
    subgraph Initial["Phase 1-4: Core Distributed Platform (v1.0)"]
        UI1["React 18 + Socket.IO Client"] --> API1["Express MVC + Socket.IO"]
        API1 --> MG1["MongoDB 7 + Mongoose ODM"]
        API1 --> GN1["Node.js gRPC Storage Nodes"]
    end

    subgraph Migration["Phase 5-7: Semantics & Rust Migration (v1.5)"]
        UI2["React 18 (Zero Changes)"] --> API2["Rust + Axum + SQLx"]
        API2 --> PG2["PostgreSQL 16 (ACID Shards)"]
        API2 --> GN2["Rust + Tokio + Tonic Nodes"]
    end

    subgraph Ideal["Phase 8-10: Production Resilience & Scale (v2.0)"]
        API3["Rust Control Plane + S3 Adapter"] --> EC["Reed-Solomon (k=4, m=2)"]
        API3 --> CH["Consistent Hashing Ring"]
        SC["Self-Healing Scrubber"] --> GN3["Encrypted gRPC Nodes"]
        OBS["Prometheus + Grafana (OSS)"] --> API3
    end

    Initial --> Migration --> Ideal
```

---

## Master Phase & Milestone Matrix (200 Issues)

| Phase | Milestone | Focus Area | Primary Stack | Issues | Status |
| --- | --- | --- | --- | --- | --- |
| **Phase 1** | M1: Core Foundation | Express MVC, Protobuf Contract, MongoDB + Mongoose ODM, Access/Refresh JWT, `EventEmitter` + `Socket.IO`, CLI, gRPC Storage Nodes | Node.js 22, Express, Pure JS (ESM), Mongoose, Socket.IO, `@grpc/grpc-js` | `#001 – #020` (20) | Implemented |
| **Phase 2** | M2: Storage & Replication | Multipart Upload, Chunking, SHA-256, Replication, Failover, Quotas, ACLs, MongoDB Aggregation Pipelines | `multer`, `node:crypto`, Mongoose Aggregations, gRPC | `#021 – #040` (20) | Implemented |
| **Phase 3** | M3: Web Console | React Object Drive, Live `Socket.IO` Telemetry, Integrity Modal, Usage Dashboard, Node Health & Admin Console | React 18 (JSX), Vite, Tailwind v4, `socket.io-client` | `#041 – #060` (20) | Implemented |
| **Phase 4** | M4: Containerization & Delivery | Multi-Stage Dockerfiles, 6-Service Compose (`mongo:7`), Vitest/Supertest E2E, API & Architecture Docs | Docker, Nginx, Vitest, Supertest | `#061 – #080` (20) | Implemented |
| **Phase 5** | M5: Object Semantics | Resumable Multipart Uploads, HTTP Range (`206`), Versioning, Retention, Presigned URLs, S3 Adapter | Express, Mongoose, HMAC-SHA256 | `#081 – #100` (20) | Implemented |
| **Refinement** | M5b: Console & Docs Polish | Frontend Modularization, Mixed Dark/Light UI, Chunk Pipeline Visualizer, Visual Architecture Docs | React 18, Tailwind v4, Mermaid | `#249 – #252` (4) | Implemented |
| **Refinement** | M5b: Console & Docs Polish | Frontend Modularization, Mixed Dark/Light UI, Chunk Pipeline Visualizer, Visual Architecture Docs | React 18, Tailwind v4, Mermaid | `#249 – #256` (6) | Implemented |
| **Phase 6** | M6: Rust Data Plane | Cargo Workspace, `tonic-build`, Rust `LocalStorageNode`, Zero-Copy Streaming, Rolling Swap | Rust, Tokio, Tonic, Prost, `protoc-bin-vendored` | `#101 – #120` (20) | Planned |
| **Phase 7** | M7: Rust Control Plane | Axum Router, SQLx PostgreSQL Migration, Argon2id Auth, HTTP/2 Channel Pool, Parity Suite, Cutover | Rust, Axum, SQLx, Argon2, Tower-HTTP | `#121 – #140` (20) | Planned |
| **Phase 8** | M8: Erasure & Self-Heal | Consistent Hashing Ring, Reed-Solomon (`k=4,m=2`), Bit-Rot Scrubber, Node Drain/Rebalance | Rust, `reed-solomon-erasure`, Tokio | `#141 – #160` (20) | Planned |
| **Phase 9** | M9: OSS Observability | Prometheus `/metrics`, Self-Hosted Grafana, Rate Limiting, Chunk Dedup, AES-256-GCM | Prometheus, Grafana, `aes-gcm`, `tracing` | `#161 – #180` (20) | Planned |
| **Phase 10** | M10: Chaos & Hardening | `k6` Load Tests, Chaos Fault Injection, Backup/Restore Drills, SBOM Audit, Runbooks | `k6`, Docker, Open-Source CI | `#181 – #200` (20) | Planned |

---

## Phase Documents

1. [01-phase-1-foundation-express-grpc.md](./01-phase-1-foundation-express-grpc.md) (`#001 – #020`)
2. [02-phase-2-core-storage-replication.md](./02-phase-2-core-storage-replication.md) (`#021 – #040`)
3. [03-phase-3-frontend-console-observability.md](./03-phase-3-frontend-console-observability.md) (`#041 – #060`)
4. [04-phase-4-docker-testing-delivery.md](./04-phase-4-docker-testing-delivery.md) (`#061 – #080`)
5. [05-phase-5-advanced-object-semantics.md](./05-phase-5-advanced-object-semantics.md) (`#081 – #100`)
5b. [05b-phase-5-refinement.md](./05b-phase-5-refinement.md) (`#249 – #252`)
5b. [05b-phase-5-refinement.md](./05b-phase-5-refinement.md) (`#249 – #256`)
6. [06-phase-6-rust-migration-data-plane.md](./06-phase-6-rust-migration-data-plane.md) (`#101 – #120`)
7. [07-phase-7-rust-migration-control-plane.md](./07-phase-7-rust-migration-control-plane.md) (`#121 – #140`)
8. [08-phase-8-erasure-coding-self-healing.md](./08-phase-8-erasure-coding-self-healing.md) (`#141 – #160`)
9. [09-phase-9-oss-observability-security.md](./09-phase-9-oss-observability-security.md) (`#161 – #180`)
10. [10-phase-10-chaos-scale-ci-hardening.md](./10-phase-10-chaos-scale-ci-hardening.md) (`#181 – #200`)
