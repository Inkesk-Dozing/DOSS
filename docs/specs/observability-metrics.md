# Observability & Request Tracing

- **Correlation IDs:** Every request receives an `X-Request-Id` header (echoed or generated via `crypto.randomUUID()`).
- **Prometheus Metrics:** `GET /api/metrics` exposes `doss_http_requests_total`, `doss_storage_nodes_total`, and `doss_storage_nodes_healthy`.
- **Verbose Health Probe:** `GET /api/health?verbose=1` includes `uptime_seconds`, `nodes_total`, and `nodes_healthy`.
