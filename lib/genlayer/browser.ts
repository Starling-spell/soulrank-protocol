"use client";

// Client-side GenLayer flow: prompts the user's injected wallet (MetaMask) to
// sign and send the `score_wallet` transaction to the GenLayer consensus
// contract, tracks consensus, then reads the committed score back.
//
// Activates when NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS is set and a wallet is
// connected. Uses the low-level consensus-contract `addTransaction` encoding
// (the proven browser path) so the wallet reliably shows a tx prompt.

import { abi, createClient } from "genlayer-js";
import { studionet, testnetBradbury } from "genlayer-js/chains";
import { encodeFunctionData, type Address, type Hex } from "viem";

const { calldata, transactions } = abi;

export type GenLayerChainName = "studionet" | "bradbury";

interface ChainCfg {
  sdk: typeof studionet | typeof testnetBradbury;
  isStudio: boolean;
  chainIdHex: string;
  rpcUrl: string;
  explorer: string;
  consensus: Address;
  gas: number;
  addParams: Record<string, unknown>;
}

function chainConfig(name: GenLayerChainName): ChainCfg {
  if (name === "bradbury") {
    return {
      sdk: testnetBradbury,
      isStudio: false,
      chainIdHex: "0x107D", // 4221
      rpcUrl: "https://rpc-bradbury.genlayer.com",
      explorer: "https://explorer-bradbury.genlayer.com",
      consensus: "0x0112Bf6e83497965A5fdD6Dad1E447a6E004271D",
      gas: 5_000_000,
      addParams: {
        chainId: "0x107D",
        chainName: "GenLayer Bradbury Testnet",
        nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
        rpcUrls: ["https://rpc-bradbury.genlayer.com"],
        blockExplorerUrls: ["https://explorer-bradbury.genlayer.com"]
      }
    };
  }
  return {
    sdk: studionet,
    isStudio: true,
    chainIdHex: "0xF22F", // 61999
    rpcUrl: "https://studio.genlayer.com/api",
    explorer: "https://explorer-studio.genlayer.com",
    consensus: "0xb7278A61aa25c888815aFC32Ad3cC52fF24fE575",
    gas: 1_500_000,
    addParams: {
      chainId: "0xF22F",
      chainName: "GenLayer Studionet",
      nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
      rpcUrls: ["https://studio.genlayer.com/api"],
      blockExplorerUrls: ["https://explorer-studio.genlayer.com"]
    }
  };
}

export function getBrowserGenLayerConfig() {
  const contractAddress = (process.env.NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS ?? "").trim();
  const chainName = ((process.env.NEXT_PUBLIC_GENLAYER_CHAIN ?? "studionet").trim() as GenLayerChainName);
  return {
    enabled: /^0x[0-9a-fA-F]{40}$/.test(contractAddress),
    contractAddress: contractAddress as Address,
    chainName,
    cfg: chainConfig(chainName === "bradbury" ? "bradbury" : "studionet")
  };
}

// Consensus addTransaction ABIs (StudioNet: 5 params nonpayable, Bradbury: 6 payable)
const ABI_STUDIO = [
  {
    inputs: [
      { name: "_sender", type: "address" },
      { name: "_recipient", type: "address" },
      { name: "_numOfInitialValidators", type: "uint256" },
      { name: "_maxRotations", type: "uint256" },
      { name: "_txData", type: "bytes" }
    ],
    name: "addTransaction",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  }
] as const;

const ABI_BRADBURY = [
  {
    inputs: [
      { name: "_sender", type: "address" },
      { name: "_recipient", type: "address" },
      { name: "_numOfInitialValidators", type: "uint256" },
      { name: "_maxRotations", type: "uint256" },
      { name: "_calldata", type: "bytes" },
      { name: "_validUntil", type: "uint256" }
    ],
    name: "addTransaction",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  }
] as const;

function encodeAddTx(cfg: ChainCfg, sender: Address, recipient: Address, data: Hex): Hex {
  if (cfg.isStudio) {
    return encodeFunctionData({
      abi: ABI_STUDIO,
      functionName: "addTransaction",
      args: [sender, recipient, BigInt(5), BigInt(3), data]
    });
  }
  return encodeFunctionData({
    abi: ABI_BRADBURY,
    functionName: "addTransaction",
    args: [sender, recipient, BigInt(5), BigInt(3), data, BigInt(0)]
  });
}

function provider() {
  const p = (window as unknown as { ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> } }).ethereum;
  if (!p) throw new Error("No injected wallet found. Install/connect MetaMask to sign the GenLayer transaction.");
  return p;
}

async function ensureChain(cfg: ChainCfg) {
  const p = provider();
  try {
    await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: cfg.chainIdHex }] });
  } catch (e) {
    if ((e as { code?: number })?.code === 4902) {
      await p.request({ method: "wallet_addEthereumChain", params: [cfg.addParams] });
    } else {
      throw e;
    }
  }
}

async function getGenLayerTxId(cfg: ChainCfg, l1Hash: string): Promise<string | null> {
  if (cfg.isStudio) return l1Hash; // on StudioNet, L1 hash == GL txId
  const consensus = cfg.consensus.toLowerCase();
  for (let i = 0; i < 30; i++) {
    try {
      const resp = await fetch(cfg.rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", method: "eth_getTransactionReceipt", params: [l1Hash], id: 1 })
      });
      const data = await resp.json();
      const receipt = data?.result;
      if (receipt) {
        const log = receipt.logs?.find((l: { address: string }) => l.address.toLowerCase() === consensus);
        return log?.topics?.[1] ?? null;
      }
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return null;
}

export interface ConsensusUpdate {
  stage: "wallet" | "submitting" | "consensus" | "reading" | "done" | "error";
  message: string;
  txHash?: string;
}

/**
 * Prompts the wallet to sign `score_wallet(wallet, evidenceJson)`, waits for
 * GenLayer consensus, then reads the committed decision JSON. `onStatus` drives
 * the UI through the wallet-prompt → consensus → read stages.
 */
export async function scoreWalletViaWallet(
  wallet: string,
  evidenceJson: string,
  onStatus?: (u: ConsensusUpdate) => void
): Promise<{ txHash: string; decision: Record<string, unknown>; chainName: GenLayerChainName }> {
  const { enabled, contractAddress, chainName, cfg } = getBrowserGenLayerConfig();
  if (!enabled) throw new Error("NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS is not set — deploy the contract first.");

  onStatus?.({ stage: "wallet", message: "Confirm the GenLayer transaction in your wallet…" });
  await ensureChain(cfg);
  const p = provider();
  const accounts = (await p.request({ method: "eth_requestAccounts" })) as Address[];
  const sender = accounts[0];
  if (!sender) throw new Error("No wallet account available.");

  const calldataObj = calldata.makeCalldataObject("score_wallet", [wallet, evidenceJson], undefined);
  const encoded = calldata.encode(calldataObj);
  const serialized = transactions.serialize([encoded, false]) as Hex;
  const txData = encodeAddTx(cfg, sender, contractAddress, serialized);

  const txHash = (await p.request({
    method: "eth_sendTransaction",
    params: [{ from: sender, to: cfg.consensus, data: txData, gas: "0x" + cfg.gas.toString(16) }]
  })) as string;

  onStatus?.({ stage: "submitting", message: "Transaction submitted. Locating it on GenLayer…", txHash });
  const glTxId = await getGenLayerTxId(cfg, txHash);
  if (!glTxId) throw new Error("Could not find the GenLayer transaction id from the receipt.");

  onStatus?.({ stage: "consensus", message: "Validators reaching consensus on the score…", txHash });
  const readClient = createClient({ chain: cfg.sdk });
  type WaitArgs = Parameters<typeof readClient.waitForTransactionReceipt>[0];
  await readClient.waitForTransactionReceipt({
    hash: glTxId as unknown as WaitArgs["hash"],
    status: "ACCEPTED" as unknown as WaitArgs["status"],
    interval: 5000,
    retries: 200
  });

  onStatus?.({ stage: "reading", message: "Consensus reached. Reading committed score…", txHash });
  const raw = await readClient.readContract({ address: contractAddress, functionName: "get_score", args: [wallet] });
  const decision = (typeof raw === "string" ? JSON.parse(raw) : (raw as Record<string, unknown>)) ?? {};

  onStatus?.({ stage: "done", message: "Score committed on-chain.", txHash });
  return { txHash, decision: decision as Record<string, unknown>, chainName };
}

export function explorerTxUrl(txHash: string): string {
  const { cfg } = getBrowserGenLayerConfig();
  return `${cfg.explorer}/tx/${txHash}`;
}

/** Turns raw SDK/viem errors into actionable, user-facing guidance. */
export function describeGenLayerError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const { contractAddress, chainName } = getBrowserGenLayerConfig();
  if (/not found|not deployed|Requested resource|could not be found/i.test(msg)) {
    return `No SoulRankAIScorer contract found at ${contractAddress} on ${chainName}. ` +
      "Deploy it with `npm run deploy:genlayer`, then set NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS to the printed address and restart.";
  }
  if (/user rejected|denied|4001/i.test(msg)) return "Transaction rejected in your wallet.";
  if (/insufficient funds|gas/i.test(msg)) return "Wallet has insufficient GEN for gas on this GenLayer network.";
  if (/No injected wallet/i.test(msg)) return msg;
  if (/invalid parameters|execution failed/i.test(msg)) {
    return "The GenLayer contract execution failed. Redeploy the hardened SoulRankAIScorer (no response_format / no datetime) and point NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS at the new address.";
  }
  return msg;
}
