# Phase 8: Ideal State — Consistent Hashing, Reed-Solomon Erasure Coding & Self-Healing

**Milestone:** M8: Erasure & Self-Heal | **Issues:** `#141 – #160` | **Cost:** `$0` (100% Free OSS) | **Status:** Planned

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart TD
    Obj["Uploaded Chunk (1 MiB)"] --> RS["Reed-Solomon Encoder (k=4, m=2)"]
    RS --> D0["Data Shard 0"]
    RS --> D1["Data Shard 1"]
    RS --> D2["Data Shard 2"]
    RS --> D3["Data Shard 3"]
    RS --> P0["Parity Shard 4"]
    RS --> P1["Parity Shard 5"]
    D0 & D1 & D2 & D3 & P0 & P1 --> Ring["Consistent Hash Ring (150 vnodes/node)"]
    Ring --> Cluster["6 Storage Nodes (Tolerates Any 2 Node Failures at 1.5x Overhead)"]
```

```mermaid
sequenceDiagram
    autonumber
    participant Scrubber as Self-Healing Scrubber (Tokio)
    participant DB as PostgreSQL
    participant N1 as Node 1 (Corrupted/Dead)
    participant N2 as Node 2 (Healthy)
    participant N4 as Node 4 (New Target)
    Scrubber->>DB: Query Chunks with Missing/Stale Verification
    Scrubber->>N1: gRPC VerifyChunk(chunk_id)
    N1-->>Scrubber: { valid: false } or UNREACHABLE
    Scrubber->>N2: gRPC GetChunk(chunk_id) (Healthy Replica)
    N2-->>Scrubber: Valid Chunk Bytes
    Scrubber->>N4: gRPC PutChunk(chunk_id, bytes, sha256)
    Scrubber->>DB: Update chunk_locations (Remove N1, Add N4)
```

---

### Issue 141: Implement Virtual-Node Consistent Hashing Ring
- **Labels:** `phase:8-erasure-self-heal`, `area:replication`, `priority:P0` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Simple modulo placement (`chunkIndex % N`) reshuffles nearly 100% of placements whenever a node is added or removed.
- **Technical Specs:** Implement a `BTreeMap<u64, String>` consistent hash ring with `150` virtual nodes per physical `node_id` using FNV-1a/Blake3 hashing.
- **Acceptance Criteria:**
  - Adding a 4th node moves `~25%` of placements instead of `75%+`.

### Issue 142: Add Capacity-Weighted Virtual Node Placement
- **Labels:** `phase:8-erasure-self-heal`, `area:replication`, `priority:P2` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Heterogeneous nodes (e.g. 100 GiB vs 500 GiB) shouldn't receive equal shard counts.
- **Technical Specs:** Scale virtual node count proportionally to `capacity_bytes - used_bytes`.
- **Acceptance Criteria:**
  - Larger nodes store proportionally more chunks without exceeding 85% disk usage.

### Issue 143: Integrate `reed-solomon-erasure` (`k=4, m=2`) Crate
- **Labels:** `phase:8-erasure-self-heal`, `area:storage`, `priority:P0` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** 3-way replication costs `3.0x` disk space; Reed-Solomon `(4+2)` achieves 2-node fault tolerance at only `1.5x` disk overhead.
- **Technical Specs:** Pad chunk to multiple of `4`, encode into `4` data shards + `2` parity shards, and store shard index + `ec_k`/`ec_m` in `chunks` metadata.
- **Acceptance Criteria:**
  - Storage overhead drops from `200%` (`RF=3`) to `50%` (`k=4, m=2`).

### Issue 144: Implement Degraded-Mode Reed-Solomon Reconstruction on Read
- **Labels:** `phase:8-erasure-self-heal`, `area:reliability`, `priority:P0` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** When 1 or 2 shard nodes are offline, reads must reconstruct missing shards transparently from parity.
- **Technical Specs:** Fetch any `4` of `6` shards concurrently, run `ReedSolomon::reconstruct()`, verify whole-chunk SHA-256, and stream bytes to client.
- **Acceptance Criteria:**
  - Download succeeds with any 2 storage nodes killed.

### Issue 145: Support Per-Bucket Storage Policy (`replication` vs `erasure_coded`)
- **Labels:** `phase:8-erasure-self-heal`, `area:api`, `priority:P1` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Small hot objects favor low-latency replication (`RF=2`), while large archival files favor erasure coding (`k=4, m=2`).
- **Technical Specs:** Add `redundancy_mode` column to `buckets` (`'replication' | 'erasure_4_2'`) and fall back to replication if `< 6` healthy nodes exist.
- **Acceptance Criteria:**
  - Gracefully falls back on small 3-node dev clusters.

### Issue 146: Implement Background Bit-Rot Scrubber (`scrubber.rs`)
- **Labels:** `phase:8-erasure-self-heal`, `area:integrity`, `priority:P0` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Silent disk corruption on rarely read files goes undetected without proactive scrubbing.
- **Technical Specs:** Spawn rate-limited Tokio background task verifying `verified_at` oldest-first batches via `VerifyChunk` every 60 seconds.
- **Acceptance Criteria:**
  - Corrupted chunk on disk is flagged within 1 scrub cycle.

### Issue 147: Implement Automated Self-Healing Re-Replication
- **Labels:** `phase:8-erasure-self-heal`, `area:reliability`, `priority:P0` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** When a node dies permanently or a chunk corrupts, redundancy drops until repaired.
- **Technical Specs:** Detect under-replicated chunks (`healthy_replicas < target_rf`) or missing EC shards, reconstruct/fetch from healthy peers, and `PutChunk` to a new healthy node.
- **Acceptance Criteria:**
  - Killing 1 node automatically restores `RF=2` across remaining healthy nodes.

### Issue 148: Implement Graceful Node Decommissioning & Chunk Evacuation
- **Labels:** `phase:8-erasure-self-heal`, `area:ops`, `priority:P1` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Operators need to retire hardware without losing redundancy.
- **Technical Specs:** Add `POST /api/admin/nodes/:nodeId/drain` that marks node `DRAINING`, migrates all its chunks/shards to healthy peers, and marks it `RETIRED`.
- **Acceptance Criteria:**
  - Node can be safely deleted once `chunk_count == 0`.

### Issue 149: Implement Cluster Rebalancer for Newly Added Nodes
- **Labels:** `phase:8-erasure-self-heal`, `area:ops`, `priority:P2` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Adding a new empty node doesn't relieve existing full nodes unless data is rebalanced.
- **Technical Specs:** Background throttled rebalancer moves chunks whose consistent-hash ring owner shifted to the new node, then cleans old replicas.
- **Acceptance Criteria:**
  - Disk utilization converges evenly across all nodes.

### Issue 150: Add Anti-Entropy Merkle Tree Sync Between Control Plane & Nodes
- **Labels:** `phase:8-erasure-self-heal`, `area:integrity`, `priority:P2` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Metadata in Postgres and physical `.chunk` files on disk can drift after hard crashes.
- **Technical Specs:** Add `ListChunks` gRPC stream on `StorageNode` to reconcile orphan on-disk chunks vs `chunk_locations`.
- **Acceptance Criteria:**
  - Orphan disk files older than grace period are reclaimed automatically.

### Issue 151: Implement Quorum Write Policy (`W >= 2`) for Critical Buckets
- **Labels:** `phase:8-erasure-self-heal`, `area:reliability`, `priority:P1` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Accepting a write when only 1 of 3 replicas succeeded risks data loss if that node fails immediately.
- **Technical Specs:** Add configurable `MIN_WRITE_QUORUM` (default `1` in dev, `2` in prod) failing upload if fewer replicas confirm `PutChunk`.
- **Acceptance Criteria:**
  - Rolls back partial chunks if quorum is not met.

### Issue 152: Implement Read-Repair on Stale/Corrupt Replica Detection
- **Labels:** `phase:8-erasure-self-heal`, `area:reliability`, `priority:P1` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** If a download discovers Replica A is corrupt and fails over to Replica B, Replica A should be healed immediately.
- **Technical Specs:** Enqueue async repair task in `reassemble_object` whenever a replica fails SHA-256 verification.
- **Acceptance Criteria:**
  - Next read from Replica A succeeds cleanly.

### Issue 153: Add Storage Node Heartbeat Hysteresis (`HEALTHY` -> `DEGRADED` -> `OFFLINE`)
- **Labels:** `phase:8-erasure-self-heal`, `area:observability`, `priority:P1` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** A single transient 3s network blip shouldn't immediately trigger massive re-replication storms.
- **Technical Specs:** Require `3` consecutive missed heartbeats (`45s`) before marking `OFFLINE` and `5m` grace before triggering self-healing evacuation.
- **Acceptance Criteria:**
  - Transient 10-second restarts cause zero unnecessary chunk migrations.

### Issue 154: Add Erasure Coding & Self-Healing Telemetry to React UI
- **Labels:** `phase:8-erasure-self-heal`, `area:ui`, `priority:P1` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Admins need visibility into active self-healing jobs and bucket redundancy modes.
- **Technical Specs:** Display `EC 4+2` vs `RF=2` badges, repair queue depth, and "Drain Node" button in Admin Console.
- **Acceptance Criteria:**
  - Operators can monitor healing progress live in browser.

### Issue 155: Add `6-Node` Erasure Coding Profile to `docker-compose.yml`
- **Labels:** `phase:8-erasure-self-heal`, `area:docker`, `priority:P2` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** `k=4, m=2` requires 6 storage nodes to test full fault tolerance locally.
- **Technical Specs:** Add Docker Compose `--profile erasure` spinning up `storage-node-4..6`.
- **Acceptance Criteria:**
  - `docker compose --profile erasure up` starts 6-node cluster cleanly.

### Issue 156: Write Reed-Solomon Shard Loss & Reconstruction Unit Tests
- **Labels:** `phase:8-erasure-self-heal`, `area:testing`, `priority:P0` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Verify mathematical correctness across arbitrary byte sizes.
- **Technical Specs:** Test reconstructing payloads with 1 and 2 missing data/parity shards across edge sizes (`0B`, `1B`, `1023B`, `1MiB`).
- **Acceptance Criteria:**
  - 100% byte-for-byte match after reconstruction.

### Issue 157: Write Self-Healing Node-Failure Integration Test
- **Labels:** `phase:8-erasure-self-heal`, `area:testing`, `priority:P0` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Verify scrubber + repair loop end-to-end.
- **Technical Specs:** Upload with `RF=2` on 3 nodes, shut down Node 1, trigger scrubber, verify chunk is replicated to Node 3.
- **Acceptance Criteria:**
  - `healthy_replicas` returns to `2` automatically.

### Issue 158: Add Read-Hedged Requests for Tail Latency Reduction
- **Labels:** `phase:8-erasure-self-heal`, `area:performance`, `priority:P2` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Slow/noisy-neighbor nodes spike p99 read latency.
- **Technical Specs:** If primary replica doesn't respond within `50ms`, hedge `GetChunk` to secondary replica and take fastest valid response.
- **Acceptance Criteria:**
  - Reduces p99 download latency under simulated slow-disk conditions.

### Issue 159: Implement Chunk Compression (`zstd`) Before Encryption/Storage
- **Labels:** `phase:8-erasure-self-heal`, `area:performance`, `priority:P2` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Text, JSON, and log files compress 3–5x, saving free local disk space.
- **Technical Specs:** Compress chunks with `zstd` (level 3) when compressed size `< 90%` of original; store `compression: 'zstd' | 'none'` flag.
- **Acceptance Criteria:**
  - Transparent decompression on download; skips incompressible media (PNG/ZIP).

### Issue 160: Document Storage Architecture & Fault-Tolerance Math (`docs/architecture/erasure-coding.md`)
- **Labels:** `phase:8-erasure-self-heal`, `area:docs`, `priority:P2` | **Milestone:** M8 | **Cost:** `$0`
- **Context & Problem:** Explain durability math, quorum trade-offs, and recovery workflows for team & evaluators.
- **Technical Specs:** Include Mermaid diagrams and durability calculations.
- **Acceptance Criteria:**
  - Clear reference for all contributors.
