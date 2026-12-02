# Security Hardening Specification

- **HTTP Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- **Auth Rate Limiting:** Sliding-window rate limiter on `/api/auth/login` and `/api/auth/register` (`429 Too Many Requests`).
- **Presigned URL Security:** Constant-time `crypto.timingSafeEqual` HMAC-SHA256 verification with strict TTL and `max_bytes` enforcement.
- **Object Key Sanitization:** `sanitizeObjectKey` strips control characters and path traversal (`..`, `.`) segments.
