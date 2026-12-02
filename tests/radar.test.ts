import { describe, expect, it } from "vitest";

import { scoreRadarFinding, type RadarController } from "../src/lib/radar/ethereum.js";

describe("Radar scoring", () => {
  it("rates a funded EOA with transaction exposure as critical", () => {
    const result = scoreRadarFinding({
      kind: "EOA",
      balanceWei: 1n,
      publicKeyExposed: true,
      controllers: [],
    });

    expect(result.score).toBe(85);
    expect(result.rating).toBe("Critical");
    expect(result.evidence).toHaveLength(2);
  });

  it("rates an upgradeable contract with an exposed controller as critical", () => {
    const controller: RadarController = {
      address: "0x1111111111111111111111111111111111111111",
      source: "ERC-1967 admin",
      kind: "EOA",
      transactionCount: 2,
      publicKeyExposed: true,
    };
    const result = scoreRadarFinding({
      kind: "Contract",
      balanceWei: 1n,
      publicKeyExposed: false,
      implementation: "0x2222222222222222222222222222222222222222",
      controllers: [controller],
    });

    expect(result.score).toBe(90);
    expect(result.rating).toBe("Critical");
  });

  it("does not claim exposure for a fresh empty EOA", () => {
    const result = scoreRadarFinding({
      kind: "EOA",
      balanceWei: 0n,
      publicKeyExposed: false,
      controllers: [],
    });

    expect(result.score).toBe(0);
    expect(result.rating).toBe("Low");
  });

  it("treats an EIP-7702 delegated account as an exposed EOA", () => {
    const result = scoreRadarFinding({
      kind: "Delegated EOA",
      balanceWei: 1n,
      publicKeyExposed: true,
      controllers: [],
    });

    expect(result.score).toBe(85);
    expect(result.rating).toBe("Critical");
    expect(result.evidence.some((item) => item.includes("EIP-7702"))).toBe(true);
  });
});
