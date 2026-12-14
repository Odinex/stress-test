# Zero-PII Architecture

## Data Flow Diagram

```mermaid
flowchart LR
    A[Student Browser] -->|HTTPS| B[Nginx Edge Proxy :80]
    B -->|"IP consumed in volatile RAM for rate limiting<br/>X-Forwarded-For stripped"| C[Hono API :3000]
    C -->|bounded JSON only| D[(PostgreSQL)]
    B -.->|"access_log off on /join<br/>path-only logs elsewhere"| E[Edge Logs]
    C -.->|no IP, no cookies, no query strings| F[API Logs]
```

## Technical Controls

- **Zero-CSAM:** no file/image upload endpoints (415 on multipart), no free-text fields (zod `.strict()`)
- **Zero-PII:** no student accounts, no cookies, no device fingerprints, no raw IPs stored
- **Abuse prevention:** edge rate limiting consumes client IPs in memory only — never logged or forwarded
- **Hosting boundary:** EU/Bulgarian VPS only; zero US sub-processors; no Cloudflare, no Google Analytics
- **K-anonymity:** dashboard aggregates suppressed when cohort k < 5

## Retention

Row-level anonymous vectors and SGAIC hashes are purged automatically 24 months after `created_at`.
Only aggregate statistics persist beyond that.
