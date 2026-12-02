# Sealine

**Find who is exposed to Q-Day, tell them privately, and prove you did.**

Sealine is a quantum-exposure disclosure workflow built for QoreChain. Radar reads Ethereum state to identify exposed ECDSA accounts and common administrative control paths. A researcher can turn a finding into a browser-encrypted report, receive a hybrid-signed anonymous receipt, and anchor the report hash on QoreChain Diana. The owner decrypts locally, verifies the receipt, and anchors an acknowledgement.

Unlike a standalone exposure scanner or a standalone encrypted inbox, Sealine joins discovery and responsible disclosure into one accountable case lifecycle: **scan → seal → prove → acknowledge → track the deadline**.

![Sealine featured image](./assets/sealine-featured.png)

## What works

- **Radar:** scans an Ethereum address through a public JSON-RPC endpoint.
  - Live ETH balance and outgoing transaction count.
  - EOA, EIP-7702 delegated EOA, or contract classification.
  - ECDSA public-key exposure from prior outgoing transactions.
  - ERC-1967 implementation/admin slots and common `owner()` / `admin()` controls.
  - Explainable 0–100 risk score and plain-language rating.
- **Seal:** encrypts the report in the browser with QoreSeal's ML-KEM-1024 + X25519 envelope construction.
- **Proof:** signs the report hash with a fresh anonymous QoreSign secp256k1 + ML-DSA key and anchors the hash with a QoreX-authorised Diana transaction.
- **Inbox:** decrypts only with the in-memory officer key and verifies the reporter receipt.
- **Acknowledgement:** anchors an acknowledgement hash on Diana.
- **Timeline:** shows submission, seven-day acknowledgement, and ninety-day feedback milestones.

## Architecture

```text
Ethereum public RPC
        │ read-only
        ▼
      Radar ── finding ──► Report form
                              │
                browser-only QoreSeal encryption
                              │
             ciphertext ─────┴───── report hash
                 │                       │
        local demo store          QoreX approval
                                         │
                                         ▼
                               QoreChain Diana anchor

Owner inbox ── local decrypt ── receipt verification ── acknowledgement anchor
```

Plaintext is never placed in local storage or sent to QoreChain. The demo stores the encrypted envelope and public metadata in the current browser's local storage. QoreChain receives only hash commitments inside transaction memos.

## QoreChain integration

| Component | Use in Sealine |
| --- | --- |
| QoreSeal | ML-KEM-1024 + X25519 recipient envelopes and group epochs |
| QoreSign | Fresh hybrid reporter receipt signatures |
| QoreX | Wallet connection and approval of Diana proof transactions |
| QoreChain SDK | Diana signing and PQC registry smoke tests |
| Diana testnet | Immutable report and acknowledgement anchors |

The QoreSeal registry path was tested independently on Diana. The current product UI uses an ephemeral in-memory officer recipient key; production registration and encrypted key recovery remain future work.

## Run locally

Requirements: Node.js 20+ and the QoreX browser extension configured for Diana testnet.

```sh
npm install
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/`.

The Vite development server proxies:

- `/eth` → `https://ethereum-rpc.publicnode.com`
- `/rpc` → `https://rpc-testnet.qore.host`
- `/lcd` → `QORE_REST_PROXY_TARGET` or `http://localhost:1317`

Production hosting must provide equivalent same-origin proxies or replace them with CORS-enabled endpoints.

## Test and build

```sh
npm test
npm run typecheck
npm run build
```

The suite covers QoreSeal round trips, anonymous receipt verification, tamper rejection, group epoch creation, Radar scoring, and EIP-7702 delegated-EOA regression behaviour.

Standalone smoke tests:

```sh
npm run smoke:ethereum
npm run smoke:qoreseal
# Requires a funded Diana mnemonic in the expected environment variable:
npm run smoke:qorechain
```

## Demonstrated Diana proofs

These are testnet transactions created during the live end-to-end verification:

| Proof | Transaction hash | Height |
| --- | --- | ---: |
| Initial encrypted report | `80D915D3FA5BBCE791733E3B88BB7DF74139FFBA319815460D01554E34FD04CA` | 11157846 |
| Radar-generated report | `321AF5457A69A057B1C2059D9AC16654EF3669DD4ABF011DA0BB5DB98F8BC889` | 11159088 |

Both returned chain result code `0`.

## Radar score

Radar is intentionally explainable rather than predictive:

- Used EOA or delegated EOA: +60
- ETH balance present: +25 for EOAs, +20 for contracts
- ERC-1967 implementation detected: +15
- Exposed EOA controller: +55
- Administrative control without confirmed controller exposure: +10

The score is capped at 100. Ratings are Low (0–24), Medium (25–54), High (55–79), and Critical (80–100).

## Demo boundaries

This hackathon build is not a production disclosure service:

- The officer secret key exists only in memory and is lost on refresh.
- Ciphertext is stored only in local storage, not delivered to a real organisation.
- The QoreX account is a testnet operator relay; it is not given report plaintext.
- Radar covers native ETH and standard control signals, not token balances or arbitrary custom access-control logic.
- `receiptCode` is generated and hashed but is not yet a recovery/authentication capability.
- Anonymous encrypted reply threads and durable group membership management are not implemented.
- No security audit has been performed.

See [THREAT_MODEL.md](./THREAT_MODEL.md), [DEMO.md](./DEMO.md), and [AI_USAGE.md](./AI_USAGE.md).

## Project layout

```text
src/
  lib/chain/       QoreX connection and Diana anchoring
  lib/crypto/      QoreSeal encryption and QoreSign receipts
  lib/radar/       Ethereum exposure scanner and scoring
  lib/storage/     Ciphertext-only local demo store
tests/
  smoke/           Network and cryptography smoke gates
  *.test.ts        Deterministic regression tests
```
