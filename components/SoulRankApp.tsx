"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BadgeCheck,
  BookOpen,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  Gauge,
  Hexagon,
  History,
  KeyRound,
  Layers3,
  Loader2,
  Network,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet,
  Zap
} from "lucide-react";
import { SoulRankWordmark } from "@/components/Logo";
import { buildMetadata } from "@/lib/metadata";
import { getBrowserGenLayerConfig, scoreWalletViaWallet, explorerTxUrl, describeGenLayerError, type ConsensusUpdate } from "@/lib/genlayer/browser";
import type { LeaderboardRow, ScoreResult, VerificationResult } from "@/lib/types";
import { isAddressLike, shortAddress } from "@/lib/types";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

const DEMO_ADDRESS = "0x7B3a82d9F4e5c2f8E83b0a90809C3c482eCd7a17";

const tabs = [
  { id: "home", label: "Overview", icon: Sparkles },
  { id: "dashboard", label: "Dashboard", icon: Gauge },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "developer", label: "Developer", icon: Code2 }
] as const;

type TabId = (typeof tabs)[number]["id"];

interface ScoreApiResponse {
  score: ScoreResult;
  history: Array<Pick<ScoreResult, "score" | "tier" | "sybilRisk" | "confidence" | "evidenceHash" | "genLayerTxHash" | "lastUpdated">>;
}

interface PreviewApiResponse {
  wallet: string;
  walletAgeDays: number;
  breakdown: ScoreResult["breakdown"];
  evidenceHash: string;
  lastIndexedAt: string;
  error?: string;
}

async function readJson<T>(response: Response, label: string): Promise<T> {
  const text = await response.text();
  if (!response.ok) {
    let message = `${label} failed (${response.status})`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) message = parsed.error;
    } catch {
      if (text.trim()) message = text.trim().slice(0, 240);
    }
    throw new Error(message);
  }
  if (!text.trim()) throw new Error(`${label} returned an empty response.`);
  return JSON.parse(text) as T;
}

const EXPLORERS: Record<string, string> = {
  studionet: "https://explorer-studio.genlayer.com",
  bradbury: "https://explorer-bradbury.genlayer.com"
};

function riskTone(risk: ScoreResult["sybilRisk"]) {
  if (risk === "Low") return { text: "text-[#34d399]", chip: "border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]", dot: "bg-[#34d399]" };
  if (risk === "Medium") return { text: "text-[#fbbf24]", chip: "border-[#fbbf24]/30 bg-[#fbbf24]/10 text-[#fcd34d]", dot: "bg-[#fbbf24]" };
  return { text: "text-[#fb7185]", chip: "border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]", dot: "bg-[#fb7185]" };
}

function tierGradient(tier: ScoreResult["tier"]) {
  switch (tier) {
    case "Diamond": return "from-[#a5f3fc] to-[#e0f2fe]";
    case "Platinum": return "from-[#67e8f9] to-[#c4b5fd]";
    case "Gold": return "from-[#fbbf24] to-[#f0abfc]";
    case "Silver": return "from-[#cbd5e1] to-[#94a3b8]";
    case "Bronze": return "from-[#fb923c] to-[#f59e0b]";
    default: return "from-[#94a3b8] to-[#64748b]";
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export default function SoulRankApp() {
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [addressInput, setAddressInput] = useState(DEMO_ADDRESS);
  const [address, setAddress] = useState(DEMO_ADDRESS);
  const [score, setScore] = useState<ScoreResult | null>(null);
  const [history, setHistory] = useState<ScoreApiResponse["history"]>([]);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [consensus, setConsensus] = useState<ConsensusUpdate | null>(null);
  const [baseMint, setBaseMint] = useState<{ enabled: boolean; chainName?: string }>({ enabled: false });
  const [baseTx, setBaseTx] = useState<{ txHash: string; explorerUrl: string } | null>(null);
  const [baseBusy, setBaseBusy] = useState(false);

  // GenLayer on-chain mode is available when a public contract address is set.
  const glEnabled = useMemo(() => getBrowserGenLayerConfig().enabled, []);

  const metadataImage = useMemo(() => {
    if (!score) return "";
    return buildMetadata(score).image;
  }, [score]);

  // Asks the connected wallet to sign the GenLayer `score_wallet` transaction,
  // tracks consensus, then merges the committed on-chain decision into the view.
  async function estimateOnGenLayer(target = addressInput) {
    const wallet = target.trim();
    if (!isAddressLike(wallet)) {
      setError("Enter a valid 0x wallet address.");
      return;
    }
    setLoading(true);
    setError("");
    setConsensus({ stage: "wallet", message: "Preparing GenLayer transaction…" });
    try {
      const evidenceRes = await fetch(`/api/evidence/${wallet}`);
      if (!evidenceRes.ok) throw new Error("Could not load wallet evidence.");
      const { evidenceJson } = await readJson<{ evidenceJson: string }>(evidenceRes, "Wallet evidence");

      const { txHash, decision, chainName } = await scoreWalletViaWallet(wallet, evidenceJson, setConsensus);

      // Pull display-only breakdown data. This endpoint never submits another
      // transaction with a shared server signer.
      const previewRes = await fetch(`/api/preview/${wallet}`);
      const preview = await readJson<PreviewApiResponse>(previewRes, "Wallet preview");
      const lastUpdated = new Date().toISOString();

      const merged: ScoreResult = {
        wallet,
        score: Number(decision.final_score),
        tier: decision.tier as ScoreResult["tier"],
        sybilRisk: decision.sybil_risk as ScoreResult["sybilRisk"],
        confidence: Number(decision.confidence),
        walletAgeDays: preview.walletAgeDays,
        breakdown: preview.breakdown,
        badges: (decision.badges as string[]) ?? [],
        flags: (decision.flags as string[]) ?? [],
        evidenceHash: preview.evidenceHash,
        metadataUri: `/api/metadata/${wallet}`,
        genLayerTxHash: txHash,
        reasoningSummary: String(decision.reasoning_summary ?? ""),
        lastUpdated,
        minted: false,
        tokenId: BigInt(wallet.toLowerCase()).toString(),
        decision: {
          approved: Boolean(decision.approved),
          wallet: String(decision.wallet ?? wallet),
          final_score: Number(decision.final_score),
          tier: decision.tier as ScoreResult["tier"],
          sybil_risk: decision.sybil_risk as ScoreResult["sybilRisk"],
          confidence: Number(decision.confidence),
          reasoning_summary: String(decision.reasoning_summary ?? ""),
          badges: Array.isArray(decision.badges) ? decision.badges.map(String) : [],
          flags: Array.isArray(decision.flags) ? decision.flags.map(String) : [],
          metadata_update_allowed: Boolean(decision.metadata_update_allowed),
          decision_hash: String(decision.decision_hash ?? ""),
          tx_hash: txHash,
          network: chainName,
          mode: "onchain"
        }
      };

      setAddress(wallet);
      setAddressInput(wallet);
      setScore(merged);
      setHistory([]);
      setVerification({
        wallet,
        valid: false,
        minted: false,
        tier: merged.tier,
        score: merged.score,
        sybilRisk: merged.sybilRisk,
        tokenId: merged.tokenId,
        metadataUri: merged.metadataUri,
        evidenceHash: merged.evidenceHash,
        lastUpdated
      });
      setActiveTab("dashboard");
    } catch (e) {
      const friendly = describeGenLayerError(e);
      setError(friendly);
      setConsensus((prev) => (prev ? { ...prev, stage: "error", message: friendly } : null));
    } finally {
      setLoading(false);
      setTimeout(() => setConsensus(null), 5000);
    }
  }

  // Analyze: prompt a real GenLayer tx when on-chain mode is configured,
  // otherwise fall back to the server (simulation-labeled) read.
  function analyze(target?: string) {
    if (glEnabled) return estimateOnGenLayer(target);
    return loadWallet(target);
  }

  async function loadLeaderboard() {
    setLeaderboardLoading(true);
    try {
      const response = await fetch("/api/leaderboard");
      const payload = (await response.json()) as { rows: LeaderboardRow[] };
      setLeaderboard(payload.rows);
    } finally {
      setLeaderboardLoading(false);
    }
  }

  async function loadWallet(nextAddress = addressInput) {
    const trimmed = nextAddress.trim();
    if (!isAddressLike(trimmed)) {
      setError("Enter a valid 0x wallet address.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const [scoreResponse, verifyResponse] = await Promise.all([
        fetch(`/api/score/${trimmed}`),
        fetch(`/api/verify/${trimmed}`)
      ]);
      if (!scoreResponse.ok || !verifyResponse.ok) {
        throw new Error("Unable to load wallet profile.");
      }
      const scorePayload = (await scoreResponse.json()) as ScoreApiResponse;
      const verifyPayload = (await verifyResponse.json()) as VerificationResult;
      setAddress(trimmed);
      setAddressInput(trimmed);
      setScore(scorePayload.score);
      setHistory(scorePayload.history);
      setVerification(verifyPayload);
      setActiveTab("dashboard");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load wallet profile.");
    } finally {
      setLoading(false);
    }
  }

  async function connectWallet() {
    setLoading(true);
    setError("");
    try {
      if (!window.ethereum) {
        await loadWallet(DEMO_ADDRESS);
        setConnected(true);
        setError("No injected wallet found, so the demo wallet is loaded.");
        return;
      }
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
      const connectedAddress = accounts[0];
      if (!connectedAddress || !isAddressLike(connectedAddress)) {
        throw new Error("Wallet did not return a valid account.");
      }
      setConnected(true);
      setAddress(connectedAddress);
      setAddressInput(connectedAddress);

      // A connection only establishes wallet ownership. In on-chain mode the
      // user explicitly starts and signs scoring with the Analyze button.
      if (!glEnabled) {
        await loadWallet(connectedAddress);
      } else {
        setError("");
        setActiveTab("home");
      }
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : "Wallet connection was not completed.");
    } finally {
      setLoading(false);
    }
  }

  async function mintOrRefresh(mint = true) {
    if (!score) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/refresh/${score.wallet}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mint })
      });
      if (!response.ok) {
        throw new Error("Refresh failed.");
      }
      const payload = (await response.json()) as ScoreApiResponse;
      setScore(payload.score);
      setHistory(payload.history);
      const verifyResponse = await fetch(`/api/verify/${score.wallet}`);
      setVerification((await verifyResponse.json()) as VerificationResult);
      await loadLeaderboard();
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Refresh failed.");
    } finally {
      setLoading(false);
    }
  }

  async function mintOnBase() {
    if (!score) return;
    setBaseBusy(true);
    setError("");
    setBaseTx(null);
    try {
      const res = await fetch(`/api/mint/base/${score.wallet}`, { method: "POST" });
      const data = (await res.json()) as { txHash?: string; explorerUrl?: string; error?: string };
      if (!res.ok || !data.txHash) throw new Error(data.error ?? "Base mint failed.");
      setBaseTx({ txHash: data.txHash, explorerUrl: data.explorerUrl ?? "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Base mint failed.");
    } finally {
      setBaseBusy(false);
    }
  }

  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
  }

  useEffect(() => {
    // In on-chain mode, do not trigger server-funded scoring just by loading
    // the page. The user explicitly starts and signs the estimate.
    if (!glEnabled) {
      void loadWallet(DEMO_ADDRESS);
      void loadLeaderboard();
    }
    fetch(`/api/mint/base/${DEMO_ADDRESS}`)
      .then((r) => r.json())
      .then((d: { enabled: boolean; chainName?: string }) => setBaseMint({ enabled: d.enabled, chainName: d.chainName }))
      .catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen">
      {/* ---------- Sticky navbar ---------- */}
      <header className="sticky top-0 z-30 border-b border-white/5 bg-[#05060f]/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="SoulRank home"><SoulRankWordmark /></Link>

          <nav className="no-scrollbar hidden items-center gap-1 rounded-full border border-white/8 bg-white/[0.03] p-1 md:flex" aria-label="Primary">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex h-9 items-center gap-2 rounded-full px-4 text-sm font-bold transition ${
                    active ? "bg-white/10 text-white shadow-inner" : "text-[#97a0c6] hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link href="/docs" className="hidden h-9 items-center gap-2 rounded-full px-4 text-sm font-bold text-[#97a0c6] transition hover:text-white md:flex">
              <BookOpen className="h-4 w-4" /> Docs
            </Link>
            <NetworkChip mode={score?.decision.mode} network={score?.decision.network} />
            <button type="button" onClick={connectWallet} disabled={loading} className="btn btn-primary">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
              <span className="hidden sm:inline">{connected ? shortAddress(address) : "Connect Wallet"}</span>
              <span className="sm:hidden">{connected ? "Wallet" : "Connect"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* mobile tab bar */}
        <nav className="no-scrollbar flex gap-2 overflow-x-auto md:hidden">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-bold transition ${
                  active ? "border-white/15 bg-white/10 text-white" : "border-white/8 bg-white/[0.03] text-[#97a0c6]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* ---------- Hero / command bar ---------- */}
        <section className="glass glass-glow fade-up overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="chip mb-4">
                <Cpu className="h-3.5 w-3.5 text-[#22d3ee]" />
                GenLayer AI consensus · every score is an on-chain tx
              </span>
              <h1 className="text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl">
                A <span className="gradient-text">living reputation</span> passport for every wallet.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-7 text-[#97a0c6]">
                Indexed wallet evidence is scored by an AI Risk Analyst running inside a GenLayer Intelligent
                Contract — validated by consensus, minted as a dynamic soulbound NFT.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 focus-within:border-[#8b5cf6]/50">
                  <Wallet className="h-4 w-4 shrink-0 text-[#97a0c6]" />
                  <input
                    value={addressInput}
                    onChange={(event) => setAddressInput(event.target.value)}
                    onKeyDown={(event) => event.key === "Enter" && analyze()}
                    className="h-full min-w-0 flex-1 bg-transparent font-mono text-sm text-white outline-none placeholder:text-[#5e6890]"
                    placeholder="0x wallet address…"
                    aria-label="Wallet address"
                  />
                </div>
                <button type="button" onClick={() => analyze()} disabled={loading} className="btn btn-primary h-12 px-6">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                  {glEnabled ? "Analyze on GenLayer" : "Analyze Wallet"}
                </button>
              </div>

              <ConsensusBanner consensus={consensus} />
              {glEnabled ? (
                <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#67e8f9]">
                  <Cpu className="h-3.5 w-3.5" /> On-chain mode: Analyze sends a GenLayer transaction your wallet must sign.
                </p>
              ) : null}

              {error ? (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#fb7185]/25 bg-[#fb7185]/10 px-3.5 py-2.5 text-sm font-medium text-[#fda4af]">
                  {error}
                </div>
              ) : null}
            </div>

            <div className="shrink-0">
              <ScoreGauge score={score} />
            </div>
          </div>
        </section>

        {/* ---------- KPI row ---------- */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat icon={Gauge} label="Reputation" value={score ? String(score.score) : "—"} sub="/ 1000" tone="iris" />
          <Stat icon={BadgeCheck} label="Tier" value={score?.tier ?? "—"} sub={score?.minted ? "Minted SBT" : "Preview"} tone="cyan" />
          <Stat icon={ShieldCheck} label="Sybil Risk" value={score?.sybilRisk ?? "—"} sub={score ? "AI verdict" : ""} tone="risk" risk={score?.sybilRisk} />
          <Stat icon={Activity} label="Confidence" value={score ? `${Math.round(score.confidence * 100)}%` : "—"} sub="consensus" tone="pink" />
        </section>

        {activeTab === "home" && (
          <section className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
            <PassportPanel score={score} image={metadataImage} verification={verification} />
            <div className="grid gap-5">
              <ActionPanel
                score={score}
                loading={loading}
                onChain={glEnabled}
                onMint={() => (glEnabled ? estimateOnGenLayer(score?.wallet) : mintOrRefresh(true))}
                onRefresh={() => (glEnabled ? estimateOnGenLayer(score?.wallet) : mintOrRefresh(score?.minted ?? false))}
                onCopy={copy}
                onMintBase={mintOnBase}
                baseEnabled={baseMint.enabled}
                baseChain={baseMint.chainName}
                baseBusy={baseBusy}
                baseTx={baseTx}
              />
              <SignalPanel score={score} />
            </div>
          </section>
        )}

        {activeTab === "dashboard" && (
          <section className="grid gap-5 xl:grid-cols-[0.82fr_1.18fr]">
            <div className="grid gap-5">
              <PassportPanel score={score} image={metadataImage} verification={verification} />
              <ActionPanel
                score={score}
                loading={loading}
                onChain={glEnabled}
                onMint={() => (glEnabled ? estimateOnGenLayer(score?.wallet) : mintOrRefresh(true))}
                onRefresh={() => (glEnabled ? estimateOnGenLayer(score?.wallet) : mintOrRefresh(score?.minted ?? false))}
                onCopy={copy}
                onMintBase={mintOnBase}
                baseEnabled={baseMint.enabled}
                baseChain={baseMint.chainName}
                baseBusy={baseBusy}
                baseTx={baseTx}
              />
            </div>
            <div className="grid gap-5">
              <BreakdownPanel score={score} />
              <EvidencePanel score={score} history={history} onCopy={copy} />
            </div>
          </section>
        )}

        {activeTab === "leaderboard" && <LeaderboardPanel rows={leaderboard} loading={leaderboardLoading} onRefresh={loadLeaderboard} />}

        {activeTab === "developer" && <DeveloperPanel address={address} />}

        <footer className="mt-2 flex flex-col items-center justify-between gap-2 border-t border-white/5 pt-5 text-xs text-[#5e6890] sm:flex-row">
          <p>SoulRank Protocol · dynamic soulbound reputation</p>
          <p className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" />
            Powered by GenLayer Intelligent Contracts
          </p>
        </footer>
      </main>
    </div>
  );
}

/* ---------------------------------------------------------------- */

function ConsensusBanner({ consensus }: { consensus: ConsensusUpdate | null }) {
  if (!consensus) return null;
  const error = consensus.stage === "error";
  const done = consensus.stage === "done";
  const steps = ["wallet", "submitting", "consensus", "reading", "done"];
  const idx = Math.max(0, steps.indexOf(consensus.stage));
  return (
    <div
      className={`mt-4 rounded-2xl border p-3.5 ${
        error ? "border-[#fb7185]/30 bg-[#fb7185]/10" : "border-[#8b5cf6]/30 bg-[#8b5cf6]/10"
      }`}
    >
      <div className="flex items-center gap-2.5">
        {error ? (
          <span className="text-sm">⚠️</span>
        ) : done ? (
          <BadgeCheck className="h-4 w-4 text-[#34d399]" />
        ) : (
          <Loader2 className="h-4 w-4 animate-spin text-[#a78bfa]" />
        )}
        <p className={`text-sm font-bold ${error ? "text-[#fda4af]" : done ? "text-[#6ee7b7]" : "text-white"}`}>{consensus.message}</p>
      </div>
      {!error ? (
        <div className="mt-2.5 flex gap-1.5">
          {steps.slice(0, 4).map((s, i) => (
            <span key={s} className={`h-1 flex-1 rounded-full ${i <= idx ? "bg-gradient-to-r from-[#8b5cf6] to-[#22d3ee]" : "bg-white/10"}`} />
          ))}
        </div>
      ) : null}
      {consensus.txHash ? (
        <a href={explorerTxUrl(consensus.txHash)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-mono text-xs text-[#67e8f9] hover:underline">
          {consensus.txHash.slice(0, 12)}…{consensus.txHash.slice(-8)} <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}
    </div>
  );
}

function NetworkChip({ mode, network }: { mode?: string; network?: string }) {
  const onchain = mode === "onchain";
  return (
    <span
      className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold sm:inline-flex ${
        onchain ? "border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]" : "border-white/10 bg-white/[0.04] text-[#97a0c6]"
      }`}
      title={onchain ? `On-chain via GenLayer ${network}` : "Local simulation (deploy the contract for live txns)"}
    >
      <span className={`relative h-1.5 w-1.5 rounded-full ${onchain ? "dot-pulse bg-[#34d399]" : "bg-[#97a0c6]"}`} />
      {onchain ? (network ?? "on-chain").replace(/^\w/, (c) => c.toUpperCase()) : "Simulation"}
    </span>
  );
}

function ScoreGauge({ score }: { score: ScoreResult | null }) {
  const value = score?.score ?? 0;
  const pct = Math.max(0, Math.min(1, value / 1000));
  const r = 86;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);

  return (
    <div className="relative mx-auto flex h-56 w-56 items-center justify-center">
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="55%" stopColor="#6d8bff" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" />
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke="url(#gaugeGrad)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#97a0c6]">Score</span>
        <span className="bg-gradient-to-br from-white to-[#c4b5fd] bg-clip-text text-5xl font-black tabular-nums text-transparent">
          {score ? value : "—"}
        </span>
        {score ? (
          <span className={`mt-1 bg-gradient-to-r bg-clip-text text-sm font-black text-transparent ${tierGradient(score.tier)}`}>
            {score.tier}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  tone,
  risk
}: {
  icon: typeof Gauge;
  label: string;
  value: string;
  sub?: string;
  tone: "iris" | "cyan" | "pink" | "risk";
  risk?: ScoreResult["sybilRisk"];
}) {
  const tones: Record<string, string> = {
    iris: "text-[#a78bfa]",
    cyan: "text-[#22d3ee]",
    pink: "text-[#e879f9]",
    risk: risk ? riskTone(risk).text : "text-white"
  };
  const iconBg: Record<string, string> = {
    iris: "bg-[#8b5cf6]/12 text-[#a78bfa]",
    cyan: "bg-[#22d3ee]/12 text-[#22d3ee]",
    pink: "bg-[#e879f9]/12 text-[#e879f9]",
    risk: "bg-white/8 text-[#97a0c6]"
  };
  return (
    <div className="glass glass-hover rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#97a0c6]">{label}</p>
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconBg[tone]}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className={`truncate text-3xl font-black tabular-nums ${tones[tone]}`}>{value}</span>
        {sub ? <span className="text-xs font-semibold text-[#5e6890]">{sub}</span> : null}
      </p>
    </div>
  );
}

function PanelHead({ eyebrow, title, accent, right }: { eyebrow: string; title: string; accent: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className={`eyebrow ${accent}`}>{eyebrow}</p>
        <h2 className="mt-1.5 text-xl font-black tracking-tight text-white">{title}</h2>
      </div>
      {right}
    </div>
  );
}

function PassportPanel({ score, image, verification }: { score: ScoreResult | null; image: string; verification: VerificationResult | null }) {
  return (
    <section className="glass glass-hover rounded-3xl p-5 sm:p-6">
      <PanelHead
        eyebrow="Soulbound Passport"
        title="Dynamic NFT identity"
        accent="text-[#22d3ee]"
        right={
          <span className={`rounded-full border px-3 py-1 text-xs font-black ${verification?.minted ? "border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]" : "border-white/10 bg-white/[0.04] text-[#97a0c6]"}`}>
            {verification?.minted ? "● Minted" : "○ Preview"}
          </span>
        }
      />
      <div className="group relative mt-5 aspect-square overflow-hidden rounded-2xl border border-white/10 bg-black/40">
        {image ? (
          <img src={image} alt="SoulRank dynamic NFT preview" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="h-full w-full animate-pulse bg-white/5" />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
      </div>
      {score ? (
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <MiniMetric label="Wallet" value={shortAddress(score.wallet)} />
          <MiniMetric label="Token ID" value={`${score.tokenId.slice(0, 8)}…`} />
          <MiniMetric label="Metadata" value={score.metadataUri.startsWith("ipfs://") ? "IPFS" : "API"} />
        </div>
      ) : null}
    </section>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5e6890]">{label}</p>
      <p className="mt-1 truncate font-mono text-sm font-bold text-white">{value}</p>
    </div>
  );
}

function ActionPanel({
  score,
  loading,
  onChain,
  onMint,
  onRefresh,
  onCopy,
  onMintBase,
  baseEnabled,
  baseChain,
  baseBusy,
  baseTx
}: {
  score: ScoreResult | null;
  loading: boolean;
  onChain: boolean;
  onMint: () => void;
  onRefresh: () => void;
  onCopy: (value: string) => void;
  onMintBase: () => void;
  baseEnabled: boolean;
  baseChain?: string;
  baseBusy: boolean;
  baseTx: { txHash: string; explorerUrl: string } | null;
}) {
  const onchain = score?.decision.mode === "onchain";
  const actionLabel = onChain ? "New GenLayer Estimate" : score?.minted ? "Refresh Score" : "Mint Passport";
  const explorer = score?.decision.network ? EXPLORERS[score.decision.network] : undefined;
  const txHash = score?.decision.tx_hash ?? score?.genLayerTxHash;
  return (
    <section className="glass glass-hover rounded-3xl p-5 sm:p-6">
      <PanelHead
        eyebrow="GenLayer Flow"
        title={score?.minted ? "Consensus-backed update" : "Mint SoulRank SBT"}
        accent="text-[#a78bfa]"
        right={
          <button type="button" onClick={score?.minted && !onChain ? onRefresh : onMint} disabled={!score || loading} className="btn btn-primary">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : onChain ? <Cpu className="h-4 w-4" /> : score?.minted ? <RefreshCw className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
            {actionLabel}
          </button>
        }
      />

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <FlowStep icon={Wallet} step="01" title="Wallet evidence" body="Age, assets, NFTs, DeFi, governance, and anti-Sybil signals." />
        <FlowStep icon={Cpu} step="02" title="AI consensus" body="LLM Risk Analyst scores it; validators agree on-chain." />
        <FlowStep icon={BadgeCheck} step="03" title="Dynamic SBT" body="The locked token points to fresh tier-specific metadata." />
      </div>

      {score ? (
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-white/8 bg-black/25 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm">
            <Network className="h-4 w-4 text-[#22d3ee]" />
            <span className="font-bold text-white">{onchain ? "On-chain transaction" : "Simulation (no tx)"}</span>
            <span className="font-mono text-xs text-[#97a0c6]">{txHash ? `${txHash.slice(0, 10)}…${txHash.slice(-6)}` : ""}</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => txHash && onCopy(txHash)} className="btn btn-ghost h-8 px-3 text-xs">
              <Copy className="h-3.5 w-3.5" /> Copy tx
            </button>
            {onchain && explorer && txHash ? (
              <a href={`${explorer}/tx/${txHash}`} target="_blank" rel="noreferrer" className="btn btn-ghost h-8 px-3 text-xs">
                Explorer <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {score ? (
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-[#22d3ee]/20 bg-[#22d3ee]/[0.05] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm">
            <Hexagon className="h-4 w-4 text-[#22d3ee]" />
            <span className="font-bold text-white">Soulbound mint on Base{baseChain ? ` (${baseChain})` : ""}</span>
            {!baseEnabled ? <span className="text-xs text-[#5e6890]">not configured</span> : null}
          </div>
          {baseTx ? (
            <a href={baseTx.explorerUrl} target="_blank" rel="noreferrer" className="btn btn-ghost h-9 px-4 text-xs">
              Minted on Base <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <button
              type="button"
              onClick={onMintBase}
              disabled={baseBusy}
              className="btn btn-primary h-9 px-4 text-xs"
              title={baseEnabled ? "Mint your soulbound passport on Base" : "Set BASE_PASSPORT_ADDRESS + BASE_PRIVATE_KEY in .env.local to enable"}
            >
              {baseBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Hexagon className="h-3.5 w-3.5" />}
              Mint on Base
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}

function FlowStep({ icon: Icon, step, title, body }: { icon: typeof Wallet; step: string; title: string; body: string }) {
  return (
    <div className="group rounded-2xl border border-white/8 bg-white/[0.02] p-4 transition hover:border-white/15 hover:bg-white/[0.04]">
      <div className="flex items-center justify-between">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8b5cf6]/20 to-[#22d3ee]/20 text-[#a78bfa]">
          <Icon className="h-4 w-4" />
        </span>
        <span className="font-mono text-xs font-black text-[#5e6890]">{step}</span>
      </div>
      <h3 className="mt-3 font-black text-white">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-[#97a0c6]">{body}</p>
    </div>
  );
}

function SignalPanel({ score }: { score: ScoreResult | null }) {
  const tone = score ? riskTone(score.sybilRisk) : null;
  return (
    <section className="glass glass-hover rounded-3xl p-5 sm:p-6">
      <PanelHead
        eyebrow="Reputation Signals"
        title="Earned badges"
        accent="text-[#e879f9]"
        right={tone ? <span className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black ${tone.chip}`}><span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />{score?.sybilRisk} Risk</span> : null}
      />
      <div className="mt-5 flex flex-wrap gap-2">
        {(score?.badges ?? ["Long-Term Holder", "NFT Collector", "DAO Voter", "Low Sybil Risk"]).map((badge) => (
          <span key={badge} className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-bold text-white transition hover:border-[#8b5cf6]/40 hover:bg-[#8b5cf6]/10">
            {badge}
          </span>
        ))}
      </div>
    </section>
  );
}

function BreakdownPanel({ score }: { score: ScoreResult | null }) {
  return (
    <section className="glass glass-hover rounded-3xl p-5 sm:p-6">
      <PanelHead
        eyebrow="Scoring Model"
        title="Weighted breakdown"
        accent="text-[#22d3ee]"
        right={score ? <span className={`bg-gradient-to-r bg-clip-text text-2xl font-black text-transparent ${tierGradient(score.tier)}`}>{score.tier}</span> : null}
      />
      <div className="mt-5 grid gap-3.5">
        {(score?.breakdown ?? []).map((item) => {
          const pct = Math.min(100, (item.points / item.maxPoints) * 100);
          return (
            <div key={item.key}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="font-bold text-white">{item.label}</p>
                <p className="font-mono text-xs font-black text-[#97a0c6]">
                  <span className="text-[#a78bfa]">{item.points}</span>/{item.maxPoints}
                </p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8b5cf6] via-[#6d8bff] to-[#22d3ee]"
                  style={{ width: `${pct}%`, transition: "width 0.8s cubic-bezier(0.22,1,0.36,1)" }}
                />
              </div>
            </div>
          );
        })}
        {!score ? <p className="text-sm text-[#97a0c6]">Analyze a wallet to see its weighted reputation breakdown.</p> : null}
      </div>
    </section>
  );
}

function EvidencePanel({ score, history, onCopy }: { score: ScoreResult | null; history: ScoreApiResponse["history"]; onCopy: (value: string) => void }) {
  if (!score) return null;
  return (
    <section className="glass glass-hover rounded-3xl p-5 sm:p-6">
      <PanelHead
        eyebrow="Consensus Trail"
        title="Evidence & provenance"
        accent="text-[#a78bfa]"
        right={<span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-bold text-[#97a0c6]">Updated {formatDate(score.lastUpdated)}</span>}
      />

      <p className="mt-4 rounded-2xl border border-white/8 bg-black/25 p-4 text-sm leading-7 text-[#c4cbe8]">{score.reasoningSummary}</p>

      <div className="mt-4 grid gap-2.5 md:grid-cols-2">
        <HashRow label="Evidence Hash" value={score.evidenceHash} onCopy={onCopy} />
        <HashRow label="GenLayer Tx" value={score.genLayerTxHash} onCopy={onCopy} />
        <HashRow label="Metadata URI" value={score.metadataUri} onCopy={onCopy} />
        <HashRow label="Decision Hash" value={score.decision.decision_hash} onCopy={onCopy} />
      </div>

      {score.flags.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {score.flags.map((flag) => (
            <span key={flag} className="rounded-full border border-[#fb7185]/30 bg-[#fb7185]/10 px-3 py-1.5 text-xs font-bold text-[#fda4af]">
              ⚠ {flag.replaceAll("_", " ")}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-5">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-[#97a0c6]">
          <History className="h-4 w-4" />
          Score history
        </div>
        <div className="mt-3 grid gap-2">
          {history.slice(0, 4).map((item) => (
            <div key={`${item.genLayerTxHash}-${item.lastUpdated}`} className="grid grid-cols-[64px_1fr_80px] items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5 text-sm">
              <span className="font-mono font-black text-[#a78bfa]">{item.score}</span>
              <span className="truncate font-mono text-xs text-[#5e6890]">{item.evidenceHash}</span>
              <span className={`text-right text-xs font-black ${riskTone(item.sybilRisk).text}`}>{item.tier}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HashRow({ label, value, onCopy }: { label: string; value: string; onCopy: (value: string) => void }) {
  return (
    <div className="rounded-xl border border-white/8 bg-black/25 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5e6890]">{label}</p>
        <button
          type="button"
          title={`Copy ${label}`}
          onClick={() => onCopy(value)}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/8 bg-white/[0.04] text-[#97a0c6] transition hover:text-white"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="mt-1.5 truncate font-mono text-xs font-bold text-white">{value}</p>
    </div>
  );
}

function LeaderboardPanel({ rows, loading, onRefresh }: { rows: LeaderboardRow[]; loading: boolean; onRefresh: () => void }) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <PanelHead
        eyebrow="Leaderboard"
        title="Top reputation profiles"
        accent="text-[#22d3ee]"
        right={
          <button type="button" onClick={onRefresh} disabled={loading} className="btn btn-ghost">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Refresh
          </button>
        }
      />
      <div className="mt-5 overflow-hidden rounded-2xl border border-white/8">
        <div className="no-scrollbar overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[64px_1.4fr_100px_120px_1fr_80px_80px_80px] bg-white/[0.04] px-4 py-3 text-[10px] font-black uppercase tracking-[0.14em] text-[#5e6890]">
              <span>Rank</span>
              <span>Wallet</span>
              <span>Score</span>
              <span>Tier</span>
              <span>Top Badge</span>
              <span>NFT</span>
              <span>DAO</span>
              <span>DeFi</span>
            </div>
            {rows.map((row) => (
              <div key={row.wallet} className="grid grid-cols-[64px_1.4fr_100px_120px_1fr_80px_80px_80px] items-center border-t border-white/6 px-4 py-3 text-sm transition hover:bg-white/[0.03]">
                <span className={`font-mono font-black ${row.rank <= 3 ? "text-[#fbbf24]" : "text-[#5e6890]"}`}>#{row.rank}</span>
                <span className="font-mono font-bold text-white">{shortAddress(row.wallet)}</span>
                <span className="font-mono font-black text-[#a78bfa]">{row.score}</span>
                <span className={`bg-gradient-to-r bg-clip-text font-black text-transparent ${tierGradient(row.tier)}`}>{row.tier}</span>
                <span className="truncate text-[#c4cbe8]">{row.topBadge}</span>
                <span className="font-mono text-[#97a0c6]">{row.nftScore}</span>
                <span className="font-mono text-[#97a0c6]">{row.daoScore}</span>
                <span className="font-mono text-[#97a0c6]">{row.defiScore}</span>
              </div>
            ))}
            {rows.length === 0 ? <div className="px-4 py-8 text-center text-sm text-[#97a0c6]">Loading leaderboard…</div> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function DeveloperPanel({ address }: { address: string }) {
  const endpoints: Array<[string, string]> = [
    [`GET /api/score/${address}`, "Latest score, breakdown, GenLayer decision, and update history."],
    [`GET /api/tier/${address}`, "Compact wallet tier response for access rules and community gates."],
    [`GET /api/sybil-risk/${address}`, "Sybil-risk classification, confidence, flags, and evidence hash."],
    [`POST /api/refresh/${address}`, "Runs indexing, on-chain consensus review, metadata refresh, optional mint."],
    [`GET /api/metadata/${address}`, "ERC-721 metadata with dynamic SVG image and attributes."],
    [`GET /api/verify/${address}`, "dApp-friendly validity check for score, tier, Sybil risk, and SBT state."]
  ];

  return (
    <section className="grid gap-5 lg:grid-cols-[0.88fr_1.12fr]">
      <div className="glass glass-hover rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8b5cf6]/20 to-[#22d3ee]/20 text-[#a78bfa]">
            <Code2 className="h-5 w-5" />
          </div>
          <PanelHead eyebrow="Developer API" title="Read reputation anywhere" accent="text-[#a78bfa]" />
        </div>
        <div className="mt-5 grid gap-2.5">
          {endpoints.map(([endpoint, body]) => (
            <div key={endpoint} className="rounded-xl border border-white/8 bg-black/25 p-3.5 transition hover:border-white/15">
              <p className="break-words font-mono text-sm font-black text-[#67e8f9]">{endpoint}</p>
              <p className="mt-1.5 text-sm leading-6 text-[#97a0c6]">{body}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="glass glass-hover rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-[#22d3ee]">
          <Layers3 className="h-4 w-4" />
          SDK surface
        </div>
        <pre className="mt-4 overflow-x-auto rounded-2xl border border-white/10 bg-black/40 p-4 font-mono text-[13px] leading-7 text-[#e8ecf8]">
{`import {
  getWalletScore,
  getWalletTier,
  getSybilRisk,
  verifySoulRank
} from "@soulrank/sdk";

const [{ score }, tier, risk, verification] =
  await Promise.all([
    getWalletScore("${shortAddress(address)}"),
    getWalletTier("${shortAddress(address)}"),
    getSybilRisk("${shortAddress(address)}"),
    verifySoulRank("${shortAddress(address)}")
  ]);

if (verification.valid && risk.sybilRisk !== "High") {
  grantAccess(tier.tier, score.score);
}`}
        </pre>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <FlowStep icon={ShieldCheck} step="↳" title="Airdrops" body="Filter fresh wallets, cluster risk, and inflated balances before allocation." />
          <FlowStep icon={Gauge} step="↳" title="Lending" body="Blend SoulRank tiers with collateral and market-risk models." />
        </div>
      </div>
    </section>
  );
}
