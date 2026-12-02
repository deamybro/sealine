# Two-minute demo script

## Preparation

- Run `npm run dev -- --host 127.0.0.1`.
- Open `http://127.0.0.1:5173/` with QoreX installed.
- Use Diana testnet and a funded QoreX account.
- Connect QoreX and initialise the demo organisation in Settings.
- Do not refresh after initialising; the officer key is intentionally memory-only.

## 0:00–0:25 — Find

Open **Radar** and scan:

`0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045`

Narration: “Radar reads public Ethereum state without connecting a wallet. This account is an EIP-7702 delegated EOA. Its outgoing signatures expose its ECDSA public key, and it still holds ETH.”

Point to the score, evidence, outgoing transaction count, and delegation target. Live balances and counts may change.

## 0:25–0:55 — Tell

Click **Report privately**. Show that Radar populated the address, value/authority, evidence, and recommendation.

Narration: “The finding becomes a structured report. Sealine encrypts it in this browser to the officer's ML-KEM-1024 + X25519 recipient key. The relay never receives plaintext.”

Click **Seal report privately** and approve the QoreX prompt.

## 0:55–1:20 — Prove

Show the receipt code, report hash, Diana transaction hash, and fresh anonymous reporter signer.

Narration: “The reporter gets a hybrid-signed receipt, while QoreChain records the report hash and time. That proves the commitment existed without publishing the vulnerability.”

## 1:20–1:45 — Respond

Open **Inbox**, select the report, and click **Decrypt in this browser**. Point to “Receipt signature valid,” then click **Acknowledge and anchor** and approve QoreX.

Narration: “Only the officer key opens the envelope. The owner verifies the reporter receipt and anchors an acknowledgement.”

## 1:45–2:00 — Accountability

Open **Timeline**.

Narration: “The timeline makes response accountability visible: submitted, acknowledged, and feedback due. Missed seven-day acknowledgements are flagged.”

Close with: **“Sealine finds who is exposed to Q-Day, tells them privately, and proves it happened.”**

## Honesty line for judges

“This hackathon build uses a local ciphertext store and ephemeral officer key. It demonstrates the cryptography and live testnet proof path; production requires authenticated delivery, durable encrypted key custody, and an audited backend.”
