# Phase 3: React Cloud Console, Usage Dashboard & Node Health UI

**Milestone:** M3: Web Console | **Issues:** `#041 – #060` | **Cost:** `$0` (100% Free OSS) | **Status:** Implemented

---

## Visual Architecture & Technical Blueprint

```mermaid
flowchart TD
    Auth["Login / Register View"] -->|JWT in localStorage| Shell["VaultMesh Console Shell"]
    Shell -->|Tab 1| Drive["Object Drive & Buckets"]
    Shell -->|Tab 2| Usage["Storage Usage & Quota Dashboard"]
    Shell -->|Tab 3| Cluster["Live Node Health Monitor"]
    Shell -->|Tab 4 (role=admin)| Admin["Admin Console (Nodes, Quotas, Audit)"]
    Drive -->|ShieldCheck| VerifyModal["Chunk & Replica SHA-256 Modal"]
```

```mermaid
sequenceDiagram
    autonumber
    participant User as Browser User
    participant UI as React App (App.tsx)
    participant API as Express Control Plane
    User->>UI: Select File & Click Upload
    UI->>API: POST /api/buckets/:id/objects (FormData + Bearer JWT)
    API-->>UI: 201 Created { id, chunk_count, replication_factor, sha256 }
    UI->>API: GET /api/buckets/:id/objects & GET /api/dashboard/usage
    API-->>UI: Updated Object List & Quota Metrics
    UI-->>User: Render Toast "Uploaded & replicated"
```

---

### Issue 41: Scaffold Vite + React 18 + TypeScript + Tailwind CSS v4
- **Labels:** `phase:3-frontend`, `area:ui`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Modern cloud consoles require fast HMR builds, strict type safety, and utility-first dark mode styling.
- **Technical Specs:** Configure `frontend/package.json`, `vite.config.ts` with `@tailwindcss/vite`, `tsconfig.json`, and `src/vite-env.d.ts`.
- **Acceptance Criteria:**
  - [x] `tsc -b && vite build` succeeds cleanly.

### Issue 42: Design Dark Slate Cloud Console Theme (`index.html` & `index.css`)
- **Labels:** `phase:3-frontend`, `area:ui`, `priority:P2` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Infrastructure dashboards should be high-contrast and scannable during demos and operations.
- **Technical Specs:** Style root `<body>` with `bg-slate-950 text-slate-100 antialiased` and Tailwind v4 `@import "tailwindcss";`.
- **Acceptance Criteria:**
  - [x] Consistent slate/indigo/emerald/rose semantic palette across all views.

### Issue 43: Implement Typed REST API Client (`src/api.ts`)
- **Labels:** `phase:3-frontend`, `area:ui`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Untyped `fetch` calls lead to brittle UI components and silent contract drift.
- **Technical Specs:** Define interfaces (`UserProfile`, `Bucket`, `ObjectMeta`, `StorageNodeInfo`, `UsageDashboard`, `ChunkVerificationResult`, `AuditLog`) and centralized `request<T>()` helper.
- **Acceptance Criteria:**
  - [x] Automatically injects `Authorization: Bearer <token>` and handles `FormData` without overriding multipart boundaries.

### Issue 44: Implement IEC Byte Formatter Utility (`formatBytes`)
- **Labels:** `phase:3-frontend`, `area:ui`, `priority:P2` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Raw byte integers (`1073741824`) are unreadable in dashboards.
- **Technical Specs:** Convert bytes into `B`, `KiB`, `MiB`, `GiB`, `TiB` with 2-decimal precision for values `>= 1 KiB`.
- **Acceptance Criteria:**
  - [x] `0` renders as `0 B` and `1073741824` renders as `1.00 GiB`.

### Issue 45: Build Sign In & Registration Screen with Mode Switcher
- **Labels:** `phase:3-frontend`, `area:auth`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users need a single entry screen to either sign in or create a new tenant account.
- **Technical Specs:** Implement `authMode` toggle (`login` | `register`), conditional `Full Name` input, form error banner, and JWT persistence in `localStorage` (`vm_token`).
- **Acceptance Criteria:**
  - [x] Successful login/register transitions immediately to the authenticated console.

### Issue 46: Add One-Click Demo User & Demo Admin Credential Buttons
- **Labels:** `phase:3-frontend`, `area:ux`, `priority:P1` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Evaluators testing RBAC shouldn't have to memorize seeded credentials.
- **Technical Specs:** Add `Demo User` (`user@vaultmesh.io` / `User@123`) and `Demo Admin` (`admin@vaultmesh.io` / `Admin@123`) quick-fill buttons on the login card.
- **Acceptance Criteria:**
  - [x] Clicking either button populates email, password, and switches to Sign In mode.

### Issue 47: Implement Session Hydration & Auto-Logout on Expired JWT
- **Labels:** `phase:3-frontend`, `area:auth`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Reloading the browser should preserve the user's session if the JWT is still valid, and recover cleanly if expired.
- **Technical Specs:** Call `api.getMe(token)` in `useEffect` on mount; clear `localStorage` and reset state on `401`.
- **Acceptance Criteria:**
  - [x] Page refresh keeps the user signed in.

### Issue 48: Build Top Navigation Bar & Role-Gated Tab Switching
- **Labels:** `phase:3-frontend`, `area:ui`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users switch between Object Drive, Storage Usage, Node Health, and Admin Console without full page reloads.
- **Technical Specs:** Render role badge (`USER`/`ADMIN`), tab buttons with Lucide icons, active user email, and Sign Out button; conditionally show `Admin Console` only when `user.role === 'admin'`.
- **Acceptance Criteria:**
  - [x] Non-admin users never see the Admin Console tab.

### Issue 49: Build Buckets Sidebar (Create, Select & Cascade Delete)
- **Labels:** `phase:3-frontend`, `area:storage`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users organize objects into named buckets similar to S3.
- **Technical Specs:** Render bucket list with active highlight, inline `new-bucket` creation form, and delete icon with event propagation guard.
- **Acceptance Criteria:**
  - [x] Selecting a bucket fetches and renders its objects.

### Issue 50: Build Multipart File Upload Control with Public ACL Option
- **Labels:** `phase:3-frontend`, `area:storage`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users need instant feedback while files are chunked and replicated across gRPC nodes.
- **Technical Specs:** Styled `<label>` file picker with `uploading` state (`Chunking & Replicating...`), `Public ACL` checkbox, and automatic refresh of objects and usage metrics.
- **Acceptance Criteria:**
  - [x] Input value resets after upload so the same file can be re-uploaded if desired.

### Issue 51: Build Object Explorer Table with Chunk & SHA-256 Metadata
- **Labels:** `phase:3-frontend`, `area:storage`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users need visibility into how their files are distributed and hashed.
- **Technical Specs:** Display `Object Key`, `Size` (`formatBytes`), `Chunks / RF`, truncated monospace `SHA-256`, interactive `ACL` pill, and action buttons; show empty state when bucket has 0 objects.
- **Acceptance Criteria:**
  - [x] Displays exact chunk count and replication factor per object.

### Issue 52: Implement Authenticated Blob File Download in Browser
- **Labels:** `phase:3-frontend`, `area:storage`, `priority:P0` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Standard `<a href>` links cannot send `Authorization: Bearer` headers for private objects.
- **Technical Specs:** Fetch `/api/objects/:id/download` with `Authorization` header, convert response to `Blob`, create temporary `URL.createObjectURL`, trigger `<a download>`, and revoke URL.
- **Acceptance Criteria:**
  - [x] Private files download with original filename without exposing JWT in query strings.

### Issue 53: Implement Interactive ACL Toggle Pill in Object Table
- **Labels:** `phase:3-frontend`, `area:security`, `priority:P1` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users should be able to publish or unpublish an object with one click.
- **Technical Specs:** Toggle `is_public` via `api.toggleVisibility` with `Globe` (Public) and `Lock` (Private) icons.
- **Acceptance Criteria:**
  - [x] Immediately reflects updated ACL state in UI.

### Issue 54: Build Integrity Verification Modal (Per-Chunk Replica Matrix)
- **Labels:** `phase:3-frontend`, `area:integrity`, `priority:P1` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users should be able to visually inspect SHA-256 verification results across every chunk and storage node.
- **Technical Specs:** Open modal on `ShieldCheck` click, call `api.verifyObject`, and render per-chunk cards showing `healthy_replicas / total_replicas` and green/red node badges.
- **Acceptance Criteria:**
  - [x] Clearly highlights any missing or corrupted replica node.

### Issue 55: Build Storage Usage KPI Cards & Quota Utilization Bar
- **Labels:** `phase:3-frontend`, `area:analytics`, `priority:P1` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Tenants need at-a-glance visibility into storage consumption vs quota.
- **Technical Specs:** Render 4 KPI cards (`Used Storage`, `Total Objects`, `Total Chunks`, `Total Replicas`) and an animated progress bar capped at `100%`.
- **Acceptance Criteria:**
  - [x] Updates automatically after uploads and deletions.

### Issue 56: Build Per-Bucket Storage Breakdown Table
- **Labels:** `phase:3-frontend`, `area:analytics`, `priority:P2` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Users with multiple buckets need to know which bucket consumes the most quota.
- **Technical Specs:** Render `usage.buckets` table with `Bucket`, `Objects`, and formatted `Used Bytes`.
- **Acceptance Criteria:**
  - [x] Matches sum of object sizes per bucket.

### Issue 57: Build Live Storage Node Health Monitor Grid
- **Labels:** `phase:3-frontend`, `area:observability`, `priority:P1` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Operators need real-time visibility into each gRPC storage node's status, latency, and disk usage.
- **Technical Specs:** Render 3-column card grid displaying `node_id`, `HEALTHY`/`OFFLINE` badge, `grpc_addr`, `chunk_count`, `latency_ms`, `used_bytes`, and `capacity_bytes`, plus Admin `Run Heartbeat Sweep` button.
- **Acceptance Criteria:**
  - [x] Clicking `Run Heartbeat Sweep` updates node cards live.

### Issue 58: Build Admin Node Registration Form
- **Labels:** `phase:3-frontend`, `area:admin`, `priority:P1` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Admins need a UI to attach new gRPC storage nodes dynamically.
- **Technical Specs:** Form accepting `node_id` (e.g. `node-4`) and `grpc_addr` (e.g. `127.0.0.1:50054`) calling `api.registerNode`.
- **Acceptance Criteria:**
  - [x] Newly registered node appears immediately in Node Health Monitor.

### Issue 59: Build Admin Users & Quota Management Table
- **Labels:** `phase:3-frontend`, `area:admin`, `priority:P1` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Admins need to inspect tenant storage consumption and grant additional quota.
- **Technical Specs:** Display all users (`email`, `role`, `used_bytes`, `quota_bytes`) with a `+1 GiB Quota` action button calling `api.updateUserQuota`.
- **Acceptance Criteria:**
  - [x] Refreshes user table and displays confirmation toast on quota increase.

### Issue 60: Build Admin Audit Log Stream & Toast Notification System
- **Labels:** `phase:3-frontend`, `area:admin`, `priority:P2` | **Milestone:** M3 | **Cost:** `$0`
- **Context & Problem:** Admins need a chronological audit feed and all users need non-blocking action feedback.
- **Technical Specs:** Scrollable audit log list (`action`, `actor_email`, `details`, timestamp) + fixed bottom-right toast (`3.5s` auto-dismiss) + dismissible error alert banner.
- **Acceptance Criteria:**
  - [x] Audit log shows registrations, logins, uploads, deletions, and quota updates.
