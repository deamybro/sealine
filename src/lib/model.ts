import type { MessageSignature } from "@qorechain/qoresign";

export interface ReportPayload {
  targetAddress: string;
  exposure: string;
  summary: string;
  recommendation: string;
  createdAt: string;
}

export interface ReporterReceipt {
  signer: string;
  pqPublicKey: string;
  signature: MessageSignature;
}

export interface EncryptedCase {
  id: string;
  organisationAddress: string;
  targetAddress: string;
  envelope: string;
  reportHash: string;
  receiptCodeHash: string;
  receipt: ReporterReceipt;
  submittedAt: string;
  acknowledgementDueAt: string;
  feedbackDueAt: string;
  submissionTxHash?: string;
  acknowledgedAt?: string;
  acknowledgementTxHash?: string;
}

export interface OrganisationPublicState {
  address: string;
  name: string;
  epoch: number;
  officerCount: number;
}
