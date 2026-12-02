# S3-Compatible Path-Style REST Adapter

Mounted at `/s3` with Bearer JWT authentication:

- `GET /s3/:bucket?prefix=` — XML `ListBucketResult` (`ListObjectsV2` compatible).
- `PUT /s3/:bucket/:key` — Upload object and return `ETag`.
- `HEAD /s3/:bucket/:key` — Return `Content-Length`, `Content-Type`, and `ETag`.
- `GET /s3/:bucket/:key` — Download object payload.
- `DELETE /s3/:bucket/:key` — Delete object and clean up chunks (`204 No Content`).
