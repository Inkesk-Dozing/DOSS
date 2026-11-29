# Security Policy

## Supported Versions
| Version | Supported |
|---|---|
| `1.x` (`main`) | Yes |

## Reporting a Vulnerability
Please do not open public GitHub issues for security vulnerabilities. Report suspected vulnerabilities privately to the repository maintainer with reproduction steps, affected endpoints, and impact assessment.

## Security Controls in DOSS
- Passwords hashed with `bcryptjs` (salt rounds: 10).
- Short-lived JWT Access Tokens (`1h`) paired with revocable Refresh Tokens (`7d`).
- Strict `^[a-zA-Z0-9_-]+$` sanitization on `chunk_id` to prevent path traversal.
- Role-based access control (`user` vs `admin`) enforced on all administrative routes.
