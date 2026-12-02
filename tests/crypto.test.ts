import { describe, expect, it } from "vitest";

import {
  createEncryptedCase,
  createOrganisationSession,
  decryptCase,
  verifyReporterReceipt,
} from "../src/lib/crypto/sealine.js";
import type { ReportPayload } from "../src/lib/model.js";

const report: ReportPayload = {
  targetAddress: "0x1111111111111111111111111111111111111111",
  exposure: "Public key revealed by an outgoing transaction",
  summary: "A previously used ECDSA account remains funded.",
  recommendation: "Move funds to a post-quantum protected treasury.",
  createdAt: "2026-12-02T12:00:00.000Z",
};

describe("Sealine encrypted reports", () => {
  it("encrypts for an officer and decrypts back to the original report", async () => {
    const organisation = createOrganisationSession("qor1testorganisation");
    const { record, receiptCode } = await createEncryptedCase(organisation, report);

    expect(receiptCode).toMatch(/^SL-[0-9A-F]{24}$/);
    expect(record.envelope).not.toContain(report.summary);
    expect(decryptCase(record, organisation.officerKeys)).toEqual(report);
    expect(verifyReporterReceipt(record)).toBe(true);
  });

  it("rejects a receipt after the signed report hash is changed", async () => {
    const organisation = createOrganisationSession("qor1testorganisation");
    const { record } = await createEncryptedCase(organisation, report);

    expect(verifyReporterReceipt({ ...record, reportHash: "00".repeat(32) })).toBe(false);
  });

  it("starts an organisation at epoch one with one officer", () => {
    const organisation = createOrganisationSession("qor1testorganisation");

    expect(organisation.epochManager.epoch).toBe(1n);
    expect(organisation.epochManager.members()).toEqual(["primary"]);
  });
});
