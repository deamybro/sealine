import {
  envelopeToText,
  generateSealKeys,
  open,
  recipientOf,
  seal,
} from "@qorechain/qoreseal";

const chainId = "qorechain-diana";
const purpose = "sealine:smoke-test";
const plaintext = new TextEncoder().encode("Sealine QoreSeal smoke test");
const officer = generateSealKeys();

const envelope = seal({
  chainId,
  purpose,
  recipients: [recipientOf(officer)],
  plaintext,
});
const decrypted = open({ chainId, purpose, envelope, keys: officer });

if (new TextDecoder().decode(decrypted) !== new TextDecoder().decode(plaintext)) {
  throw new Error("QoreSeal decrypt did not reproduce the plaintext.");
}

console.log(
  JSON.stringify(
    {
      ok: true,
      algorithm: "ML-KEM-1024 + X25519 + AES-256-GCM",
      envelopePrefix: envelopeToText(envelope).slice(0, 9),
      envelopeBytes: envelope.length,
      plaintextBytes: plaintext.length,
    },
    null,
    2,
  ),
);
