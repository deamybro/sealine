import { formatEther, getAddress, type Address } from "viem";

const IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const ADMIN_SLOT = "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103";
const OWNER_SELECTOR = "0x8da5cb5b";
const ADMIN_SELECTOR = "0xf851a440";

export type RadarRating = "Low" | "Medium" | "High" | "Critical";

export interface RadarController {
  address: Address;
  source: "owner()" | "admin()" | "ERC-1967 admin";
  kind: "EOA" | "Contract";
  transactionCount: number;
  publicKeyExposed: boolean;
}

export interface RadarFinding {
  address: Address;
  kind: "EOA" | "Delegated EOA" | "Contract";
  balanceWei: bigint;
  balanceEth: string;
  transactionCount: number;
  publicKeyExposed: boolean;
  delegationTarget?: Address;
  implementation?: Address;
  controllers: RadarController[];
  score: number;
  rating: RadarRating;
  headline: string;
  evidence: string[];
  scannedAt: string;
}

interface RpcResponse<T> {
  result?: T;
  error?: { code: number; message: string };
}

let requestId = 0;

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const response = await fetch("/eth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++requestId, method, params }),
  });
  if (!response.ok) throw new Error(`Ethereum RPC returned HTTP ${response.status}.`);
  const body = await response.json() as RpcResponse<T>;
  if (body.error) throw new Error(`Ethereum RPC: ${body.error.message}`);
  if (body.result === undefined) throw new Error(`Ethereum RPC returned no result for ${method}.`);
  return body.result;
}

function fromHex(value: string): bigint {
  return BigInt(value);
}

function addressFromWord(word: string | undefined): Address | undefined {
  if (!word || word === "0x" || /^0x0+$/.test(word)) return undefined;
  const value = `0x${word.slice(-40)}`;
  if (/^0x0{40}$/.test(value)) return undefined;
  try {
    return getAddress(value);
  } catch {
    return undefined;
  }
}

async function callAddress(address: Address, selector: string): Promise<Address | undefined> {
  try {
    const word = await rpc<string>("eth_call", [{ to: address, data: selector }, "latest"]);
    return addressFromWord(word);
  } catch {
    return undefined;
  }
}

async function inspectController(address: Address, source: RadarController["source"]): Promise<RadarController> {
  const [code, nonceHex] = await Promise.all([
    rpc<string>("eth_getCode", [address, "latest"]),
    rpc<string>("eth_getTransactionCount", [address, "latest"]),
  ]);
  const kind = code === "0x" || code === "0x0" ? "EOA" : "Contract";
  const transactionCount = Number(fromHex(nonceHex));
  return {
    address,
    source,
    kind,
    transactionCount,
    publicKeyExposed: kind === "EOA" && transactionCount > 0,
  };
}

export function scoreRadarFinding(input: {
  kind: RadarFinding["kind"];
  balanceWei: bigint;
  publicKeyExposed: boolean;
  implementation?: Address;
  controllers: RadarController[];
}): Pick<RadarFinding, "score" | "rating" | "headline" | "evidence"> {
  let score = 0;
  const evidence: string[] = [];

  if (input.kind !== "Contract" && input.publicKeyExposed) {
    score += 60;
    evidence.push("At least one outgoing transaction exists, so the ECDSA public key is recoverable from its signature.");
  } else if (input.kind !== "Contract") {
    evidence.push("No outgoing transaction was found; the account public key is not yet exposed by a transaction signature.");
  }

  if (input.kind === "Delegated EOA") {
    evidence.push("EIP-7702 delegation code is present; this remains an EOA that can originate signed transactions.");
  }

  if (input.balanceWei > 0n) {
    score += input.kind === "Contract" ? 20 : 25;
    evidence.push("The address currently holds ETH, creating direct value at risk.");
  }

  if (input.implementation) {
    score += 15;
    evidence.push("The ERC-1967 implementation slot is populated, indicating upgradeable proxy authority.");
  }

  const exposedControllers = input.controllers.filter((controller) => controller.publicKeyExposed);
  if (exposedControllers.length > 0) {
    score += 55;
    evidence.push(`${exposedControllers.length} ECDSA controller${exposedControllers.length === 1 ? " is" : "s are"} exposed by prior outgoing transactions.`);
  } else if (input.controllers.length > 0) {
    score += 10;
    evidence.push("Administrative control was detected, but no controller EOA public-key exposure was confirmed.");
  }

  score = Math.min(100, score);
  const rating: RadarRating = score >= 80 ? "Critical" : score >= 55 ? "High" : score >= 25 ? "Medium" : "Low";
  const headline = rating === "Critical"
    ? "Immediate migration recommended"
    : rating === "High"
      ? "Material quantum exposure detected"
      : rating === "Medium"
        ? "Authority or value needs review"
        : "No immediate exposure confirmed";
  return { score, rating, headline, evidence };
}

export async function scanEthereumAddress(value: string): Promise<RadarFinding> {
  let address: Address;
  try {
    address = getAddress(value.trim());
  } catch {
    throw new Error("Enter a valid 20-byte Ethereum address beginning with 0x.");
  }

  const [balanceHex, nonceHex, code] = await Promise.all([
    rpc<string>("eth_getBalance", [address, "latest"]),
    rpc<string>("eth_getTransactionCount", [address, "latest"]),
    rpc<string>("eth_getCode", [address, "latest"]),
  ]);
  const balanceWei = fromHex(balanceHex);
  const transactionCount = Number(fromHex(nonceHex));
  const isDelegatedEoa = /^0xef0100[0-9a-f]{40}$/i.test(code);
  const kind: RadarFinding["kind"] = isDelegatedEoa ? "Delegated EOA" : code === "0x" || code === "0x0" ? "EOA" : "Contract";
  const publicKeyExposed = kind !== "Contract" && transactionCount > 0;
  const delegationTarget = isDelegatedEoa ? addressFromWord(code) : undefined;

  let implementation: Address | undefined;
  let controllerCandidates: Array<{ address: Address; source: RadarController["source"] }> = [];
  if (kind === "Contract") {
    const [implementationWord, adminWord, owner, callableAdmin] = await Promise.all([
      rpc<string>("eth_getStorageAt", [address, IMPLEMENTATION_SLOT, "latest"]),
      rpc<string>("eth_getStorageAt", [address, ADMIN_SLOT, "latest"]),
      callAddress(address, OWNER_SELECTOR),
      callAddress(address, ADMIN_SELECTOR),
    ]);
    implementation = addressFromWord(implementationWord);
    const slotAdmin = addressFromWord(adminWord);
    if (slotAdmin) controllerCandidates.push({ address: slotAdmin, source: "ERC-1967 admin" });
    if (owner) controllerCandidates.push({ address: owner, source: "owner()" });
    if (callableAdmin) controllerCandidates.push({ address: callableAdmin, source: "admin()" });
  }

  controllerCandidates = controllerCandidates.filter((candidate, index, list) =>
    list.findIndex((other) => other.address.toLowerCase() === candidate.address.toLowerCase()) === index,
  );
  const controllers = await Promise.all(controllerCandidates.map((candidate) => inspectController(candidate.address, candidate.source)));
  const scored = scoreRadarFinding({ kind, balanceWei, publicKeyExposed, implementation, controllers });

  return {
    address,
    kind,
    balanceWei,
    balanceEth: Number(formatEther(balanceWei)).toLocaleString(undefined, { maximumFractionDigits: 6 }),
    transactionCount,
    publicKeyExposed,
    delegationTarget,
    implementation,
    controllers,
    ...scored,
    scannedAt: new Date().toISOString(),
  };
}
