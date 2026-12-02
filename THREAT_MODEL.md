# Sealine threat model

## Scope

This document covers the browser demo, its Ethereum read path, QoreSeal report envelope, QoreSign reporter receipt, QoreX-authorised proof transactions, local ciphertext storage, and owner acknowledgement flow.

## Security goals

1. Report plaintext is visible only to an intended officer key.
2. The public chain reveals no report plaintext.
3. A reporter can prove the report hash existed by a given Diana block.
4. An owner can detect modification of the signed report hash.
5. A chain observer cannot trivially link the fresh reporter signing identity to a pre-existing account.
6. Radar does not request signing access and performs read-only Ethereum calls.

## Assets

- Report plaintext and technical evidence.
- Officer ML-KEM/X25519 private key material.
- Anonymous reporter signing mnemonic and private keys.
- Receipt code.
- Encrypted report envelope.
- Report and acknowledgement hashes.
- QoreX operator account and testnet funds.

## Trust boundaries

| Boundary | Trusted for | Not trusted for |
| --- | --- | --- |
| Browser runtime | Correct execution of loaded application code | Protection from malicious extensions, XSS, or a compromised device |
| QoreSeal / QoreSign libraries | Implementing their documented cryptographic constructions | Independent audit guarantees |
| Ethereum RPC | Returning public chain state | Confidentiality, availability, or freedom from selective/misleading responses |
| Local storage | Demo ciphertext availability | Confidentiality, integrity, durability, or multi-device delivery |
| QoreX | User-approved Diana signing | Report plaintext access; the app never provides it |
| QoreChain Diana | Ordering and retaining hash-anchor transactions | Hiding public transaction metadata |

## Threats and mitigations

### Plaintext disclosure

- **Threat:** plaintext is sent to a server, chain, log, or persistent browser store.
- **Mitigation:** encryption occurs before persistence; only the envelope and public metadata are stored. Anchors contain hashes, not plaintext.
- **Residual risk:** malicious application code, browser extensions, developer tools, screenshots, clipboard use, or a compromised device can read plaintext while it is displayed.

### Ciphertext or metadata tampering

- **Threat:** local storage is modified or replaced.
- **Mitigation:** QoreSeal authenticates the envelope; QoreSign verifies the report hash; the Diana anchor provides an external commitment.
- **Residual risk:** the current UI does not automatically retrieve the on-chain transaction and compare its memo during inbox opening.

### Officer-key loss or theft

- **Threat:** refresh destroys the ephemeral key, or malware steals it from memory.
- **Mitigation:** secret material is never persisted in this demo; group epoch primitives are exercised.
- **Residual risk:** there is no encrypted recovery, hardware-backed storage, threshold custody, or durable officer registry in the product UI.

### Reporter identification

- **Threat:** the report is linked to a known wallet.
- **Mitigation:** each receipt uses a fresh QoreSign keypair and no reporter account login.
- **Residual risk:** network metadata, browser fingerprinting, report content, timing, and use of the shared QoreX operator relay can enable correlation. The demo is pseudonymous, not anonymity-network protected.

### False or misleading Radar results

- **Threat:** RPC manipulation, incomplete standards coverage, or classification bugs understate risk.
- **Mitigation:** results show evidence and limitations; EIP-7702 delegation and ERC-1967 standard slots have explicit handling; deterministic regression tests cover scoring.
- **Residual risk:** Radar does not index token holdings, transaction histories beyond account nonce, multisig membership, role events, diamond/custom proxies, or arbitrary access-control code. Multiple RPC providers and archival/indexer corroboration are required for production.

### QoreX relay abuse

- **Threat:** an unexpected transaction is requested or the relay identity is mistaken for the reporter.
- **Mitigation:** the user approves each anchor; the transaction is a minimal self-transfer with a `sealine:{kind}:{hash}` memo. Reporter identity is the fresh receipt signer, not the relay.
- **Residual risk:** users must inspect wallet prompts. A production relayer should enforce memo, fee, amount, and rate policies.

### Replay and substitution

- **Threat:** a valid receipt is copied to another case or an acknowledgement is replayed.
- **Mitigation:** the reporter signature binds the report hash; acknowledgements hash the report hash and acknowledgement timestamp.
- **Residual risk:** there is no server-side uniqueness registry or smart-contract state machine enforcing one acknowledgement per case.

### Denial of service

- **Threat:** RPC, QoreX, local storage, or Diana is unavailable.
- **Mitigation:** failures are surfaced and no plaintext is discarded until the active browser session ends.
- **Residual risk:** the demo has no retry queue, redundant RPC selection, remote ciphertext backup, or offline export.

## Cryptographic claims

- Reports use the QoreSeal envelope API configured by the library for ML-KEM-1024 + X25519 recipients.
- Receipts use QoreSign hybrid classical/PQ signing with secp256k1 and ML-DSA-derived key material.
- Diana anchors prove that a hash commitment was included in a transaction at a block height. They do not prove the truth of the report.
- Quantum resistance is limited by the implementation, endpoint security, key custody, and the continued security of the selected algorithms. This repository has not received an independent cryptographic audit.

## Production requirements

- Audited dependency versions and locked supply chain.
- Authenticated ciphertext blob service with content addressing and retention policy.
- On-chain officer key registration, rotation, and revocation enforcement.
- Encrypted officer-key backup or threshold/hardware-backed custody.
- Capability-based receipt recovery and an encrypted anonymous reply channel.
- Independent RPC/indexer corroboration and token/role indexing.
- CSP, dependency integrity controls, XSS review, telemetry minimisation, and external security audit.
