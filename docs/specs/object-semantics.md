# Phase 5 Object Semantics Specification

Implemented endpoints in `DOSS` Express Control Plane:

- **Metadata Probe:** `HEAD /api/objects/:objectId` & `HEAD /api/public/objects/:objectId` (zero gRPC traffic).
- **Conditional Caching:** `ETag: "<sha256>"` & `If-None-Match` returning `304 Not Modified`.
- **Byte-Range Downloads:** `Range: bytes=start-end` returning `206 Partial Content` (`416` on invalid ranges).
- **Presigned URLs:** `POST /api/objects/:objectId/presign`, `POST /api/buckets/:bucketId/presign-upload`, `GET /api/presigned/:objectId`, `PUT /api/presigned/upload`.
- **Custom Metadata:** `PATCH /api/objects/:objectId/metadata` echoed as `X-DOSS-Meta-*`.
- **Prefix & Cursor Pagination:** `GET /api/buckets/:bucketId/objects?prefix=&limit=&cursor=`.
