# CSP_POLICY

SECURITY_HEADER_POLICY_DEFINED = TRUE
ARTIFACT_HEADER_CONFIGURATION_PRESENT = TRUE
DOCUMENTED_ARTIFACT_POLICY_MATCHES_PUBLIC_HEADERS = TRUE
LIVE_EDGE_HEADER_ENFORCEMENT_VERIFIED = FALSE
CSP_UNSAFE_EVAL = FALSE

The repository currently ships `public/_headers` with the following policy for static hosts that support that convention:

```text
Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' https://challenges.cloudflare.com 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://challenges.cloudflare.com https://o4512003775004672.ingest.de.sentry.io https://raw.githubusercontent.com; frame-src https://challenges.cloudflare.com; font-src 'self' data:; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests
Permissions-Policy: geolocation=(), microphone=(), camera=()
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```

`style-src 'unsafe-inline'` remains required because the application uses React inline `style={{...}}` properties. It does **not** permit inline scripts. The script policy permits the application origin and Cloudflare Challenges. The `wasm-unsafe-eval` directive supports WebAssembly compilation for local document processing. JavaScript string evaluation remains disabled. Workers are restricted to the application origin.

The connection policy includes Cloudflare Challenges, the configured monitoring endpoint and raw GitHub content. A permitted connection does not establish data transfer authority, consent or processing residency.

## Evidence boundary

The existence and successful packaging of `_headers` establishes that the security-header configuration is present in the deployment artifact. It does not prove that a live CDN/edge is honoring those headers.

A live deployment may only be marked header-verified after capturing the actual HTTP response headers from the exact deployed URL/build and comparing them with the intended policy. HSTS effectiveness also depends on HTTPS edge behavior and therefore cannot be self-certified by this repository.

The previous statement `SECURITY_HEADERS_DEPLOYED = FALSE (no live edge exists yet)` was historical and is no longer used as a current fact. The current distinction is **artifact configured** versus **live-edge enforcement independently verified**.
