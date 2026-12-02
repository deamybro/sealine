import {
  createPublicClient,
  getAddress,
  http,
  keccak256,
  recoverPublicKey,
  serializeTransaction,
} from "viem";
import { mainnet } from "viem/chains";

const rpcUrl = process.env.ETH_RPC_URL ?? "https://ethereum-rpc.publicnode.com";
const client = createPublicClient({ chain: mainnet, transport: http(rpcUrl) });

const block = await client.getBlock({ blockTag: "latest", includeTransactions: true });
const transaction = block.transactions.find((candidate) => candidate.to !== null);

if (!transaction || !transaction.r || !transaction.s) {
  throw new Error("Latest Ethereum block did not contain a recoverable signed transaction.");
}

const unsigned = serializeTransaction({
  ...transaction,
  data: transaction.input,
  r: undefined,
  s: undefined,
  v: undefined,
  yParity: undefined,
  sidecars: undefined,
});
const digest = keccak256(unsigned);
const yParity =
  transaction.yParity ??
  (transaction.v === 27n || transaction.v === 28n
    ? Number(transaction.v - 27n)
    : transaction.v === 0n || transaction.v === 1n
      ? Number(transaction.v)
      : Number((transaction.v! - 35n) % 2n));
const publicKey = await recoverPublicKey({
  hash: digest,
  signature: {
    r: transaction.r,
    s: transaction.s,
    yParity,
  },
});

const recoveredAddress = getAddress(`0x${keccak256(`0x${publicKey.slice(4)}`).slice(-40)}`);
const sender = getAddress(transaction.from);

if (recoveredAddress !== sender) {
  throw new Error(`Recovered ${recoveredAddress}, expected ${sender}.`);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      rpcUrl,
      blockNumber: block.number.toString(),
      transactionHash: transaction.hash,
      sender,
      recoveredAddress,
      publicKey,
    },
    null,
    2,
  ),
);
