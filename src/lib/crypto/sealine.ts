import {
  EpochKeyManager,
  generateSealKeys,
  open,
  recipientOf,
  seal,
  type SealKeyPair,
} from "@qorechain/qoreseal";
import {
  addressFromPublicKey,
  deriveCanonicalPqKey,
  deriveClassicalKey,
  signMessage,
  verifyMessage,
} from "@qorechain/qoresign";
import { generateMnemonic } from "@qorechain/sdk";

import { base64ToBytes, bytesToBase64, randomHex, sha256Hex } from "../encoding.js";
import type { EncryptedCase, ReportPayload, ReporterReceipt } from "../model.js";

export const CHAIN_ID = "qorechain-diana";
export const REPORT_PURPOSE = "sealine:security-report:v1";

export interface OrganisationSession {
  walletAddress: string;
  officerKeys: SealKeyPair;
  epochManager: EpochKeyManager;
}

export function createOrganisationSession(walletAddress: string): OrganisationSession {
  const officerKeys = generateSealKeys();
  const epochManager = new EpochKeyManager({
    chainId: CHAIN_ID,
    purpose: `sealine:epoch:${walletAddress}`,
    members: { primary: recipientOf(officerKeys) },
  });
  return { walletAddress, officerKeys, epochManager };
}

export async function createEncryptedCase(
  organisation: OrganisationSession,
  payload: ReportPayload,
): Promise<{ record: EncryptedCase; receiptCode: string }> {
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const envelope = seal({
    chainId: CHAIN_ID,
    purpose: REPORT_PURPOSE,
    recipients: [recipientOf(organisation.officerKeys)],
    plaintext,
  });
  const reportHash = await sha256Hex(envelope);
  const receiptCode = `SL-${randomHex(12).toUpperCase()}`;
  const receiptCodeHash = await sha256Hex(receiptCode);
  const receipt = createReporterReceipt(reportHash);
  const submittedAt = new Date();
  const acknowledgementDueAt = new Date(submittedAt.getTime() + 7 * 86_400_000);
  const feedbackDueAt = new Date(submittedAt.getTime() + 90 * 86_400_000);

  return {
    receiptCode,
    record: {
      id: reportHash.slice(0, 16),
      organisationAddress: organisation.walletAddress,
      targetAddress: payload.targetAddress,
      envelope: bytesToBase64(envelope),
      reportHash,
      receiptCodeHash,
      receipt,
      submittedAt: submittedAt.toISOString(),
      acknowledgementDueAt: acknowledgementDueAt.toISOString(),
      feedbackDueAt: feedbackDueAt.toISOString(),
    },
  };
}

export function decryptCase(record: EncryptedCase, officerKeys: SealKeyPair): ReportPayload {
  const plaintext = open({
    chainId: CHAIN_ID,
    purpose: REPORT_PURPOSE,
    envelope: base64ToBytes(record.envelope),
    keys: officerKeys,
  });
  return JSON.parse(new TextDecoder().decode(plaintext)) as ReportPayload;
}

function createReporterReceipt(reportHash: string): ReporterReceipt {
  const mnemonic = generateMnemonic(256);
  const classical = deriveClassicalKey({ mnemonic });
  const signer = addressFromPublicKey(classical.publicKey, "secp256k1").bech32;
  const pq = deriveCanonicalPqKey({ mnemonic, address: signer });
  const signature = signMessage({
    chainId: CHAIN_ID,
    signer,
    data: reportHash,
    classicalKey: classical,
    pqKey: pq,
  });
  verifyMessage({
    chainId: CHAIN_ID,
    signer,
    data: reportHash,
    signature,
    pqPublicKey: pq.publicKey,
  });
  return { signer, pqPublicKey: bytesToBase64(pq.publicKey), signature };
}

export function verifyReporterReceipt(record: EncryptedCase): boolean {
  try {
    verifyMessage({
      chainId: CHAIN_ID,
      signer: record.receipt.signer,
      data: record.reportHash,
      signature: record.receipt.signature,
      pqPublicKey: base64ToBytes(record.receipt.pqPublicKey),
    });
    return true;
  } catch {
    return false;
  }
}
