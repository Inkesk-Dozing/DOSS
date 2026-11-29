# Phase 10: Chaos Engineering, Scale Testing, Backup & OSS Hardening

**Milestone:** M10: Chaos & Hardening | **Issues:** `#181 – #200` | **Cost:** `$0` (100% Free OSS) | **Status:** Planned

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart TD
    K6["k6 Open-Source Load Generator (100 VUs)"] -->|Concurrent Uploads/Downloads| CP["VaultMesh Control Plane"]
    Chaos["Chaos Script (docker kill storage-node-2)"] -->|Inject Failure Mid-Load| SN2["Storage Node 2"]
    CP -->|Failover & Read-Repair| SN1["Storage Node 1"]
    CP -->|Failover & Read-Repair| SN3["Storage Node 3"]
    CP -->|/metrics| Prom["Prometheus + Grafana"]
    K6 -->|Assert 0% Data Loss & p99 < 250ms| Report["Load & Chaos Report"]
```

```mermaid
sequenceDiagram
    autonumber
    participant Ops as Backup Cron (Free OSS)
    participant PG as PostgreSQL 16
    participant Local as Local / Offsite Backup Dir
    Ops->>PG: pg_dump --format=custom --compress=9
    PG-->>Local: vaultmesh_YYYYMMDD.dump + SHA-256
    Ops->>PG: Verify Restore in Ephemeral Test Container
    PG-->>Ops: Row Count & Integrity Verified
```

---

### Issue 181: Write `k6` Open-Source Load Test for Concurrent Uploads (100 VUs)

- **Labels:** `phase:10-hardening`, `area:testing`, `priority:P0` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Validate cluster stability under realistic multi-tenant concurrency using free `k6`.
- **Technical Specs:** Script `tests/load/upload_download.js` simulating 100 virtual users registering, creating buckets, uploading `256 KiB – 2 MiB` files, and downloading.
- **Acceptance Criteria:**
  - `http_req_failed < 0.1%` and `p95 < 500ms` locally.

### Issue 182: Implement Chaos Fault-Injection Script (Random Node Kill Under Load)

- **Labels:** `phase:10-hardening`, `area:reliability`, `priority:P0` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Prove high availability empirically rather than theoretically.
- **Technical Specs:** Run `docker kill storage-node-2` mid-`k6` run, sustain traffic for 60s, then restart `storage-node-2`.
- **Acceptance Criteria:**
  - 0% failed downloads for replicated/erasure-coded objects during outage.

### Issue 183: Test Disk-Full (`ENOSPC`) Fault Injection on Single Storage Node

- **Labels:** `phase:10-hardening`, `area:reliability`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Verify Control Plane routes around a full node cleanly.
- **Technical Specs:** Configure `node-1` with small `NODE_CAPACITY_BYTES=1048576`, fill it, and assert subsequent uploads succeed on `node-2` and `node-3`.
- **Acceptance Criteria:**
  - Zero `500` errors returned to clients.

### Issue 184: Test Network Latency & Packet-Loss Resilience

- **Labels:** `phase:10-hardening`, `area:reliability`, `priority:P2` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Verify gRPC timeouts and hedged reads handle slow links cleanly.
- **Technical Specs:** Use `tc netem` (Linux) or Toxiproxy (free OSS) to inject `500ms` latency on `node-1` and verify failover/hedging.
- **Acceptance Criteria:**
  - Requests complete within deadline without hanging.

### Issue 185: Implement Automated `pg_dump` Backup & Checksum Script

- **Labels:** `phase:10-hardening`, `area:ops`, `priority:P0` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Losing Postgres metadata renders raw chunks on storage nodes unmapped.
- **Technical Specs:** Create `scripts/backup-db.sh` running `pg_dump -Fc`, generating `.sha256` manifest, and rotating last 14 backups locally.
- **Acceptance Criteria:**
  - Produces verifiable compressed backup file.

### Issue 186: Implement Automated Backup Restore Verification Test

- **Labels:** `phase:10-hardening`, `area:ops`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Untested backups are not backups.
- **Technical Specs:** Create `scripts/verify-restore.sh` restoring latest `.dump` into an ephemeral `postgres:16-alpine` container and asserting table row counts.
- **Acceptance Criteria:**
  - Restored DB passes integrity queries cleanly.

### Issue 187: Add `vaultmesh-cli` Developer & Admin CLI Tool

- **Labels:** `phase:10-hardening`, `area:tooling`, `priority:P2` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Power users and CI pipelines prefer CLI commands (`vaultmesh cp`, `vaultmesh ls`, `vaultmesh verify`) over `curl`.
- **Technical Specs:** Build lightweight CLI wrapper over the VaultMesh REST API supporting `~/.vaultmeshrc` credentials.
- **Acceptance Criteria:**
  - `vaultmesh cp ./file.bin vm://my-bucket/file.bin` uploads and verifies SHA-256.

### Issue 188: Add Frontend E2E Browser Tests with Playwright (Open-Source)

- **Labels:** `phase:10-hardening`, `area:testing`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Verify real browser interactions (login, bucket creation, file upload, integrity modal, admin quota) end-to-end.
- **Technical Specs:** Add Playwright test suite in `frontend/e2e/` running headless Chromium against local stack.
- **Acceptance Criteria:**
  - All UI flows pass automatically in headless browser.

### Issue 189: Add Accessibility (`a11y`) & Keyboard Navigation Audit on React Console

- **Labels:** `phase:10-hardening`, `area:ui`, `priority:P2` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Ensure modals, tables, and forms are keyboard-accessible and screen-reader friendly.
- **Technical Specs:** Add `aria-label` attributes, Escape-to-close on Integrity Modal, and focus traps.
- **Acceptance Criteria:**
  - Zero critical Axe accessibility violations.

### Issue 190: Configure Local/Free GitHub Actions CI Workflow (Build + Unit + Lint)

- **Labels:** `phase:10-hardening`, `area:ci`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0` (Public repo free tier / local `act`)
- **Context & Problem:** Catch regressions on every PR automatically.
- **Technical Specs:** Run `backend` (`npm test && npm run build` / `cargo test`), `frontend` (`npm run build`), and `docker compose config` validation.
- **Acceptance Criteria:**
  - Workflow completes in `< 3 minutes` on free runner.

### Issue 191: Run Automated Dependency & License Audit (`npm audit` / `cargo-deny`)

- **Labels:** `phase:10-hardening`, `area:security`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Ensure zero high/critical CVEs and 100% permissive OSS licenses (no GPL contamination or paid SDKs).
- **Technical Specs:** Configure `cargo-deny` / `license-checker` checking every dependency against `MIT OR Apache-2.0 OR BSD-3-Clause OR ISC`.
- **Acceptance Criteria:**
  - 0 denied licenses and 0 unpatched critical vulnerabilities.

### Issue 192: Generate Software Bill of Materials (SBOM — CycloneDX Free OSS)

- **Labels:** `phase:10-hardening`, `area:security`, `priority:P2` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Industry-standard release artifact for supply-chain transparency.
- **Technical Specs:** Generate `sbom.json` for backend and frontend using free CycloneDX CLI.
- **Acceptance Criteria:**
  - Valid CycloneDX 1.5 JSON generated.

### Issue 193: Add Docker Image Vulnerability Scan with Trivy (Free OSS)

- **Labels:** `phase:10-hardening`, `area:security`, `priority:P2` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Base OS packages in containers can carry CVEs.
- **Technical Specs:** Scan built images with `aquasecurity/trivy` (`--severity HIGH,CRITICAL`).
- **Acceptance Criteria:**
  - Zero critical OS vulnerabilities in runtime containers.

### Issue 194: Write Operator Runbook — Node Failure & Recovery (`docs/runbooks/node-recovery.md`)

- **Labels:** `phase:10-hardening`, `area:docs`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** On-call operators need step-by-step commands during an outage.
- **Technical Specs:** Document symptoms, heartbeat checks, node replacement, self-healing verification, and chunk evacuation commands.
- **Acceptance Criteria:**
  - Tested against simulated node outage.

### Issue 195: Write Operator Runbook — Database Recovery & Metadata Reconciliation

- **Labels:** `phase:10-hardening`, `area:docs`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Document exact restore procedure for PostgreSQL metadata corruption.
- **Technical Specs:** Step-by-step `pg_restore` + anti-entropy scrubber reconciliation commands.
- **Acceptance Criteria:**
  - Verified during Issue 186 restore drill.

### Issue 196: Write Developer Onboarding & Contribution Guide (`CONTRIBUTING.md`)

- **Labels:** `phase:10-hardening`, `area:docs`, `priority:P2` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Standardize branch naming, conventional commits, PR checklist, and test commands for collaborators.
- **Technical Specs:** Create `CONTRIBUTING.md` covering local setup, coding standards, and test execution.
- **Acceptance Criteria:**
  - Clear for new contributors.

### Issue 197: Create Architecture Decision Records (`docs/adr/001..004.md`)

- **Labels:** `phase:10-hardening`, `area:docs`, `priority:P2` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Capture *why* key choices were made (gRPC over HTTP between nodes, Express v1 -> Rust migration path, MongoDB + In-Memory dual store, Reed-Solomon 4+2).
- **Technical Specs:** Write 4 concise ADRs in standard Nygard format.
- **Acceptance Criteria:**
  - Covers all major architectural trade-offs.

### Issue 198: Implement Automated One-Command Local Cluster Smoke Script (`scripts/smoke.sh`)

- **Labels:** `phase:10-hardening`, `area:tooling`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Fast sanity check after any code change.
- **Technical Specs:** Script starts 3 storage nodes + control plane, uploads a test file, verifies chunks, downloads, and tears down cleanly.
- **Acceptance Criteria:**
  - Exits `0` on healthy build.

### Issue 199: Finalize Performance & Cost Report (`docs/benchmarks/final-report.md`)

- **Labels:** `phase:10-hardening`, `area:docs`, `priority:P1` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Summarize Express vs Rust latency, throughput, RAM savings, EC storage savings, and total `$0` OSS cost.
- **Technical Specs:** Compile benchmark charts and resource tables.
- **Acceptance Criteria:**
  - Ready for final technical presentation.

### Issue 200: Tag `v2.0.0-ideal-oss` Production Release

- **Labels:** `phase:10-hardening`, `area:release`, `priority:P0` | **Milestone:** M10 | **Cost:** `$0`
- **Context & Problem:** Formal release milestone marking completion of the ideal Rust + Erasure-Coded + OSS-Observed distributed storage platform.
- **Technical Specs:** Verify all 10 phases, run full test + chaos + SBOM + Docker Compose verification, generate `CHANGELOG.md`, and tag `v2.0.0-ideal-oss`.
- **Acceptance Criteria:**
  - All 200 issues verified and closed.
