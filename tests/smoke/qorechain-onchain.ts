import { StargateClient } from "@cosmjs/stargate";
import {
  buildRegisterKemKeyMessage,
  deriveSealKeys,
  open,
  recipientOf,
  seal,
} from "@qorechain/qoreseal";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";
import {
  EthNativeSigner,
  buildRegisterPqcKeyMsg,
  deriveUnifiedAccount,
  fetchPqcStatus,
  msg,
  signProofOfPossession,
} from "@qorechain/sdk";
import { hexToBytes } from "viem";

const chainId = "qorechain-diana";
const rest = "https://api-testnet.qore.host";
const rpc = "https://rpc-testnet.qore.host";
const mnemonic = process.env.QORE_TEST_MNEMONIC;

if (!mnemonic) {
  throw new Error(
    "QORE_TEST_MNEMONIC is missing. Use a throwaway funded Diana testnet wallet only; never use a mainnet or real-funds mnemonic.",
  );
}

const account = await deriveUnifiedAccount(mnemonic);
const transport = await StargateClient.connect(rpc);

try {
  let chainAccount = await transport.getAccount(account.cosmos);
  if (!chainAccount) {
    throw new Error(
      `The test account ${account.cosmos} is not funded. Fund it from https://dashboard.qorechain.io/faucet and retry.`,
    );
  }

  const fee = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };
  const pqStatus = await fetchPqcStatus({ rest, address: account.cosmos });

  if (!pqStatus.registered) {
    const proofOfPossession = signProofOfPossession({
      chainId,
      account: account.cosmos,
      keypair: account.pqc,
    });
    const registration = buildRegisterPqcKeyMsg(account.cosmos, {
      pqcKeypair: account.pqc,
      ecdsaPubkey: hexToBytes(account.publicKey as `0x${string}`),
      proofOfPossession,
    });
    const bootstrapSigner = new EthNativeSigner(account, { rest, signMode: "classical" });
    const result = await bootstrapSigner.signAndBroadcast(transport, {
      chainId,
      accountNumber: chainAccount.accountNumber,
      sequence: chainAccount.sequence,
      fee,
      messages: [registration],
    });
    if (result.code !== 0) throw new Error(`PQC registration failed: ${result.rawLog ?? result.code}`);
    chainAccount = (await transport.getAccount(account.cosmos))!;
  }

  const hybridSigner = new EthNativeSigner(account, { rest });
  const hybridResult = await hybridSigner.signAndBroadcast(transport, {
    chainId,
    accountNumber: chainAccount.accountNumber,
    sequence: chainAccount.sequence,
    fee,
    messages: [
      msg.bank.send({
        fromAddress: account.cosmos,
        toAddress: account.cosmos,
        amount: [{ denom: "uqor", amount: "1" }],
      }),
    ],
  });
  if (hybridResult.code !== 0) {
    throw new Error(`Hybrid transaction failed: ${hybridResult.rawLog ?? hybridResult.code}`);
  }

  chainAccount = (await transport.getAccount(account.cosmos))!;
  const sealKeys = deriveSealKeys({ mnemonic });
  const kemMessage = buildRegisterKemKeyMessage({
    sender: account.cosmos,
    mlkemPublicKey: sealKeys.mlkemPublicKey,
  });
  const kemResult = await hybridSigner.signAndBroadcast(transport, {
    chainId,
    accountNumber: chainAccount.accountNumber,
    sequence: chainAccount.sequence,
    fee,
    messages: [kemMessage],
  });
  if (kemResult.code !== 0) throw new Error(`KEM registration failed: ${kemResult.rawLog ?? kemResult.code}`);

  const registeredKey = await fetchMlkemPublicKey({ rest, address: account.cosmos });
  if (!registeredKey || Buffer.compare(Buffer.from(registeredKey), Buffer.from(sealKeys.mlkemPublicKey)) !== 0) {
    throw new Error("The KEM registry did not return the key that was registered.");
  }

  const purpose = "sealine:registry-smoke-test";
  const plaintext = new TextEncoder().encode("registered-key round trip");
  const envelope = seal({
    chainId,
    purpose,
    recipients: [recipientOf(sealKeys)],
    plaintext,
  });
  const decrypted = open({ chainId, purpose, envelope, keys: sealKeys });
  if (Buffer.compare(Buffer.from(decrypted), Buffer.from(plaintext)) !== 0) {
    throw new Error("Registered-key encryption round trip failed.");
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        account: account.cosmos,
        hybridTransactionHash: hybridResult.transactionHash,
        kemRegistrationTransactionHash: kemResult.transactionHash,
        registeredKemKeyBytes: registeredKey.length,
      },
      null,
      2,
    ),
  );
} finally {
  transport.disconnect();
}
