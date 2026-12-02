# Node Failover & Incident Recovery Runbook

1. **Check Cluster Health:** `GET /api/health?verbose=1` and `GET /api/admin/stats`.
2. **Sweep Node Heartbeats:** `POST /api/admin/nodes/health-check` (admin JWT required).
3. **Verify Object Integrity:** `POST /api/objects/:objectId/verify` checks per-chunk SHA-256 across all replicas.
4. **Abort Stale Uploads:** `DELETE /api/uploads/:uploadId` cleans up orphan chunks from incomplete sessions.
