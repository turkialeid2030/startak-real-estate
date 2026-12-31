# Local signed custody review

The server-side factory in `src/market/custody-review.js` is a read-only
Fetch handler. It is deliberately unmounted. No external service, deployment,
evidence acceptance or production authorization is implied. The test alone
opens a temporary loopback listener. Run it with
`node --test tests/runtime/custody-review.test.js tests/historical/retirement.test.js`.

The host owns the HTTPS origin, source revision, environment, trusted clock,
entitlement check, policy store, receipt provider, signer directories and
record loader. The authenticator must resolve an authenticated principal and
one permitted scope from a trusted source. The URL has no selectors. The
loader must enforce the same scope on every read. Never take the root policy,
revocation state, witness identity or principal from a submitted record.

| Local contract | Remaining independent evidence |
| --- | --- |
| LEG-035 checks a signed P0-G custody review tied to a checkpoint and a window of at most one day | All eight independent readiness gates and accountable reviewers |
| LEG-037 accepts only GET at /v1/custody/review and returns a minimal no-store result | Deployed identity provider, tenant isolation and the write and recovery operations |
| LEG-040 verifies two or three distinct endorsements from three pinned roots over one current issuer | Managed roots, durable monotonic epochs, independent rotation and revocation |
| LEG-043 binds the existing signed challenge response to a configured witness identity and separate roles | Authenticated outbound transport, service lifecycle and restart continuity |

The policy provider must supply an atomic current snapshot for the duration
of review. It must enforce monotonic epochs outside the handler. Root and
reviewer keys must be valid through the declared approval window. A successful
response means only that the local checks matched. The response always keeps
HOLD_NOT_AUTHORIZED, independentEvidenceAccepted=false and productionAuthorized=false.
No compatibility with retired staging APIs is asserted.
