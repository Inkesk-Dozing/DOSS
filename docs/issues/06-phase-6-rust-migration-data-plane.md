# Phase 6: Migration Phase A — Rust gRPC Data Plane (Tokio + Tonic)

**Milestone:** M6: Rust Data Plane | **Issues:** `#101 – #120` | **Cost:** `$0` (100% Free OSS) | **Status:** Planned

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart LR
    Express["Express Control Plane (Node.js)"] -->|gRPC HTTP/2| N1["Rust Storage Node 1 (Tokio + Tonic)"]
    Express -->|gRPC HTTP/2| N2["Rust Storage Node 2 (Tokio + Tonic)"]
    Express -->|gRPC HTTP/2| N3["Node.js Storage Node 3 (Rolling Swap)"]
    N1 -->|tokio::fs| D1[("/data/node-1/*.chunk")]
    N2 -->|tokio::fs| D2[("/data/node-2/*.chunk")]
```

```mermaid
sequenceDiagram
    autonumber
    participant Ops as Operator
    participant DC as Docker Compose
    participant CP as Control Plane
    participant RN as Rust Storage Node
    Ops->>DC: Stop Node.js storage-node-1 (keep node1_data volume)
    DC->>RN: Start Rust vaultmesh-node (mounted to node1_data)
    CP->>RN: gRPC Heartbeat()
    RN-->>CP: { status: "HEALTHY", chunk_count: existing, used_bytes: existing }
    CP->>RN: gRPC VerifyChunk(existing_chunk_id)
    RN-->>CP: { exists: true, valid: true }
```

---

### Issue 101: Initialize Rust Cargo Workspace (`backend-rust/Cargo.toml`)
- **Labels:** `phase:6-rust-data-plane`, `area:migration`, `priority:P0` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Upgrading the Data Plane to Rust eliminates V8 GC pauses and reduces container RAM by ~10x.
- **Technical Specs:** Configure Cargo workspace (`resolver = "2"`) with `crates/proto`, `crates/storage-node`, and `crates/control-plane`.
- **Acceptance Criteria:**
  - `cargo check --workspace` passes cleanly.

### Issue 102: Configure `vaultmesh-proto` with `tonic-build` & `protoc-bin-vendored`
- **Labels:** `phase:6-rust-data-plane`, `area:grpc`, `priority:P0` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Requiring developers to manually install `protoc` breaks Windows/CI builds.
- **Technical Specs:** Bundle `protoc-bin-vendored = "3"` in `build-dependencies` and compile `../../proto/storage.proto` in `build.rs`.
- **Acceptance Criteria:**
  - Builds cleanly on Windows & Linux without system `protoc`.

### Issue 103: Implement `LocalStorageNode` Struct & Path Sanitizer in Rust
- **Labels:** `phase:6-rust-data-plane`, `area:data-plane`, `priority:P0` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Must mirror Node.js storage node disk layout (`<chunk_id>.chunk`) for seamless volume reuse.
- **Technical Specs:** Enforce `is_ascii_alphanumeric() || '-' || '_'` in `sanitize_chunk_id`, returning `tonic::Status::invalid_argument` on invalid input.
- **Acceptance Criteria:**
  - Unit tests reject `../etc/passwd` and empty IDs.

### Issue 104: Port `PutChunk` with Atomic Write-Rename & `sha2::Sha256`
- **Labels:** `phase:6-rust-data-plane`, `area:data-plane`, `priority:P0` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Concurrent reads must never observe half-written `.chunk` files.
- **Technical Specs:** Verify `sha256` against `req.data`, write to `.tmp` via `tokio::fs::write`, then `tokio::fs::rename` to `.chunk`.
- **Acceptance Criteria:**
  - Returns `PutChunkResponse { success: false }` on checksum mismatch.

### Issue 105: Port `GetChunk`, `DeleteChunk`, and `VerifyChunk` RPCs
- **Labels:** `phase:6-rust-data-plane`, `area:data-plane`, `priority:P0` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Full wire parity with `proto/storage.proto` is required for mixed Node.js/Rust clusters.
- **Technical Specs:** Map `ErrorKind::NotFound` to `found: false` / `exists: false` / idempotent `success: true`.
- **Acceptance Criteria:**
  - Express Control Plane downloads and verifies chunks stored by Rust node.

### Issue 106: Port `Heartbeat` RPC with Async Directory Telemetry
- **Labels:** `phase:6-rust-data-plane`, `area:observability`, `priority:P1` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Control Plane relies on `Heartbeat` for latency and disk utilization metrics.
- **Technical Specs:** Traverse `data_dir` via `tokio::fs::read_dir`, sum file sizes, and track `started_at.elapsed().as_secs()`.
- **Acceptance Criteria:**
  - Responds in `< 2ms` for 10,000 chunks (or use atomic counter cache).

### Issue 107: Optimize Disk Usage Tracking with Atomic `used_bytes` / `chunk_count` Counters
- **Labels:** `phase:6-rust-data-plane`, `area:performance`, `priority:P2` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Scanning 100,000+ files on every 15s `Heartbeat` causes unnecessary filesystem `stat()` calls.
- **Technical Specs:** Initialize `AtomicU64` counters on startup scan and update atomically on `put_chunk` / `delete_chunk`.
- **Acceptance Criteria:**
  - `Heartbeat` executes in `O(1)` time regardless of chunk count.

### Issue 108: Add Client-Streaming `PutChunkStream` & Server-Streaming `GetChunkStream`
- **Labels:** `phase:6-rust-data-plane`, `area:streaming`, `priority:P1` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Unary gRPC messages buffer entire chunks in memory.
- **Technical Specs:** Stream `64 KiB` frames over `tonic::Streaming`, hashing incrementally with `Sha256::update`.
- **Acceptance Criteria:**
  - Memory remains `< 16 MiB` under concurrent `64 MiB` chunk transfers.

### Issue 109: Configure `tonic::transport::Server` Concurrency & Keepalive Limits
- **Labels:** `phase:6-rust-data-plane`, `area:networking`, `priority:P1` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Prevent OOM or socket exhaustion under burst traffic.
- **Technical Specs:** Set `concurrency_limit_per_connection`, `http2_keepalive_interval`, and `tcp_nodelay(true)`.
- **Acceptance Criteria:**
  - Sustained 500 concurrent gRPC requests without dropped connections.

### Issue 110: Add Graceful `SIGTERM`/`CTRL+C` Shutdown to `vaultmesh-node`
- **Labels:** `phase:6-rust-data-plane`, `area:reliability`, `priority:P1` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** In-flight `PutChunk` writes must complete before container exit.
- **Technical Specs:** Use `serve_with_shutdown(addr, shutdown_signal())`.
- **Acceptance Criteria:**
  - Zero corrupted `.tmp` files left behind on shutdown.

### Issue 111: Write `#[tokio::test]` Unit & Ephemeral-Server Suite for `vaultmesh-node`
- **Labels:** `phase:6-rust-data-plane`, `area:testing`, `priority:P0` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Verify Rust node behavior independently before cluster integration.
- **Technical Specs:** Test put/get/verify/delete roundtrips, checksum rejection, and invalid `chunk_id` errors with `tempfile::tempdir`.
- **Acceptance Criteria:**
  - `cargo test -p vaultmesh-node` passes 100%.

### Issue 112: Add Cross-Language Integration Test (Express Control Plane ↔ Rust Storage Node)
- **Labels:** `phase:6-rust-data-plane`, `area:testing`, `priority:P0` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Prove wire compatibility between Node.js `@grpc/grpc-js` client and Rust `tonic` server.
- **Technical Specs:** Run Express E2E upload/verify/download against a live `vaultmesh-node` binary.
- **Acceptance Criteria:**
  - 100% pass rate with zero Protobuf deserialization errors.

### Issue 113: Build Multi-Stage Rust `storage-node` Dockerfile (`~25 MiB` Image)
- **Labels:** `phase:6-rust-data-plane`, `area:docker`, `priority:P1` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Minimize container image footprint and cold-start time.
- **Technical Specs:** Compile `--release` binary on `rust:1.82-bookworm` and copy to `debian:bookworm-slim` (or `gcr.io/distroless/cc-debian12`).
- **Acceptance Criteria:**
  - Final image size `< 40 MiB`.

### Issue 114: Add `tracing` Structured Logging (`RUST_LOG`) to `vaultmesh-node`
- **Labels:** `phase:6-rust-data-plane`, `area:observability`, `priority:P2` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Operators need structured request/latency logs per chunk ID.
- **Technical Specs:** Configure `tracing-subscriber` with `EnvFilter` and JSON output option.
- **Acceptance Criteria:**
  - Logs `chunk_id`, `size_bytes`, and `duration_ms` at `debug` level.

### Issue 115: Implement Optional `fsync` Durability Mode (`NODE_FSYNC=true`)
- **Labels:** `phase:6-rust-data-plane`, `area:reliability`, `priority:P2` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Power-loss durability requires flushing OS page cache to physical disk.
- **Technical Specs:** Call `file.sync_all().await` before `rename` when `NODE_FSYNC=true`.
- **Acceptance Criteria:**
  - Configurable trade-off between raw throughput and crash durability.

### Issue 116: Implement Node Disk Capacity Enforcement (`ENOSPC` Guard)
- **Labels:** `phase:6-rust-data-plane`, `area:reliability`, `priority:P1` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Accepting chunks past `NODE_CAPACITY_BYTES` can crash the host OS.
- **Technical Specs:** Reject `PutChunk` with `Status::resource_exhausted` if `used_bytes + data.len() > capacity_bytes`.
- **Acceptance Criteria:**
  - Control Plane automatically fails over to another node on `RESOURCE_EXHAUSTED`.

### Issue 117: Implement Node Read-Only / Drain Mode via Env or RPC
- **Labels:** `phase:6-rust-data-plane`, `area:ops`, `priority:P2` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Operators need to drain a node before maintenance without dropping reads.
- **Technical Specs:** Report `status: "DRAINING"` in `Heartbeat` and reject new `PutChunk` writes while still serving `GetChunk`.
- **Acceptance Criteria:**
  - Scheduler excludes `DRAINING` nodes from new placements.

### Issue 118: Execute Rolling Zero-Downtime Swap of `storage-node-1..3`
- **Labels:** `phase:6-rust-data-plane`, `area:ops`, `priority:P1` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Swap nodes one by one in `docker-compose.yml` while cluster remains online.
- **Technical Specs:** Replace `node-1`, verify health + existing chunks, then `node-2`, then `node-3`.
- **Acceptance Criteria:**
  - Zero failed client requests during rolling upgrade.

### Issue 119: Benchmark Node.js vs Rust Storage Node with `ghz` (Open-Source)
- **Labels:** `phase:6-rust-data-plane`, `area:benchmark`, `priority:P2` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Quantify throughput, p99 latency, and memory savings of the Rust Data Plane.
- **Technical Specs:** Run `ghz` `PutChunk` & `GetChunk` benchmarks (`100` concurrency, `256 KiB` payloads) and save report to `docs/benchmarks/data-plane.md`.
- **Acceptance Criteria:**
  - Documents p50/p95/p99 latency and RSS RAM comparison.

### Issue 120: Decommission Node.js `storageNode.ts` Binary
- **Labels:** `phase:6-rust-data-plane`, `area:cleanup`, `priority:P2` | **Milestone:** M6 | **Cost:** `$0`
- **Context & Problem:** Remove redundant Data Plane implementation once Rust nodes are verified in production.
- **Technical Specs:** Remove `storage-node` target from Node.js Dockerfile while keeping Express Control Plane intact for Phase 7.
- **Acceptance Criteria:**
  - CI and Docker Compose build cleanly using Rust `vaultmesh-node`.
