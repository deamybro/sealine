import { qorexSignAndBroadcast, getQorexNative, hasCapability, type QorexNativeProvider } from "@qorechain/qorex-types";
import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";

import { CHAIN_ID } from "../crypto/sealine.js";

export interface ConnectedWallet {
  address: string;
  provider: QorexNativeProvider;
}

export async function connectQoreX(): Promise<ConnectedWallet> {
  const provider = getQorexNative();
  if (!provider) throw new Error("QoreX was not detected. Unlock the extension and reload.");
  if (!hasCapability(provider, "signAndBroadcast")) throw new Error("QoreX does not expose hybrid signing.");
  await provider.enable(CHAIN_ID);
  const key = await provider.getKey(CHAIN_ID);
  return { address: key.bech32Address, provider };
}

export async function anchorHash(
  wallet: ConnectedWallet,
  kind: "report" | "ack",
  hash: string,
): Promise<{ txHash: string; shield: string }> {
  const value = MsgSend.encode({
    fromAddress: wallet.address,
    toAddress: wallet.address,
    amount: [{ denom: "uqor", amount: "1" }],
  }).finish();
  const result = await qorexSignAndBroadcast({
    chainId: CHAIN_ID,
    messages: [{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value }],
    memo: `sealine:${kind}:${hash}`,
    gasLimit: 800_000,
  }, { native: wallet.provider });
  if (result.code !== 0) throw new Error(`QoreChain returned code ${result.code}.`);
  if (result.shield === "downgraded" || result.shield === "classical") {
    throw new Error(`Anchor was not hybrid protected (${result.shield}).`);
  }
  return { txHash: result.txHash, shield: result.shield };
}
