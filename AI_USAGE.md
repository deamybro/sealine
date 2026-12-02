# AI usage disclosure

Sealine was developed with assistance from OpenAI Codex acting as an engineering collaborator.

## AI-assisted work

- Converted the product brief into a staged implementation plan and smoke gates.
- Scaffolded and integrated the React/TypeScript application.
- Implemented QoreSeal report encryption, QoreSign receipt signing, QoreX anchoring, Radar scanning, scoring, tests, and documentation.
- Diagnosed SDK and wallet-integration errors during live testnet verification.
- Identified and corrected an EIP-7702 delegated-EOA classification bug discovered during the live demo.
- Generated automated regression tests and reviewed build/type-check output.

## Human involvement

- The human operator created and funded the QoreX testnet wallet.
- The human approved every QoreChain transaction in QoreX.
- The human exercised the complete UI flow and supplied screenshots of observed results.
- Product direction, prize strategy, and final submission decisions remain human-controlled.

## Verification

AI-generated code was not accepted only on description. It was checked through:

- TypeScript strict type checking.
- Vitest regression tests.
- Production builds.
- Live Ethereum public-RPC scans.
- Live QoreChain Diana transactions and RPC receipt checks.
- Browser-level encryption, decryption, receipt verification, and acknowledgement flows.

## Runtime use

Sealine does not call an AI model at runtime. Radar scores deterministic on-chain signals. No wallet seed phrase, private key, report plaintext, or receipt secret was intentionally provided to an AI service.

## Known limitations

AI assistance does not constitute a security or cryptographic audit. All limitations in `README.md` and `THREAT_MODEL.md` remain applicable.
