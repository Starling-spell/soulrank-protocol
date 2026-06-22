"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Code2,
  Copy,
  Gauge,
  Gem,
  History,
  KeyRound,
  Layers3,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet
} from "lucide-react";
import { buildMetadata } from "@/lib/metadata";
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
  { id: "home", label: "Home", icon: Sparkles },
  { id: "dashboard", label: "Dashboard", icon: Gauge },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "developer", label: "Developer", icon: Code2 }
] as const;

type TabId = (typeof tabs)[number]["id"];

interface ScoreApiResponse {
  score: ScoreResult;
  history: Array<Pick<ScoreResult, "score" | "tier" | "sybilRisk" | "confidence" | "evidenceHash" | "genLayerTxHash" | "lastUpdated">>;
}

function riskClass(risk: ScoreResult["sybilRisk"]) {
  if (risk === "Low") return "text-[#58d6a9] bg-[#58d6a9]/10 border-[#58d6a9]/25";
  if (risk === "Medium") return "text-[#ffc457] bg-[#ffc457]/10 border-[#ffc457]/25";
  return "text-[#ff7b67] bg-[#ff7b67]/10 border-[#ff7b67]/25";
}

function tierClass(tier: ScoreResult["tier"]) {
  if (tier === "Diamond") return "text-[#a8fbff]";
  if (tier === "Platinum") return "text-[#7bf7d5]";
  if (tier === "Gold") return "text-[#ffc457]";
  if (tier === "Silver") return "text-[#c3d3cf]";
  if (tier === "Bronze") return "text-[#d8925d]";
  return "text-[#91a99c]";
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

  const metadataImage = useMemo(() => {
    if (!score) return "";
    return buildMetadata(score).image;
  }, [score]);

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
        setError("No injected wallet found, so the demo wallet is loaded.");
        return;
      }
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
      await loadWallet(accounts[0]);
    } catch {
      setError("Wallet connection was not completed.");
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

  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
  }

  useEffect(() => {
    void loadWallet(DEMO_ADDRESS);
    void loadLeaderboard();
  }, []);

  return (
    <main className="sr-grid min-h-screen px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-7xl flex-col gap-4">
        <header className="sr-panel flex flex-col gap-3 rounded-lg px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#58d6a9]/30 bg-[#58d6a9]/12">
              <Gem className="h-5 w-5 text-[#58d6a9]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#58d6a9]">SoulRank Protocol</p>
              <h1 className="truncate text-xl font-black text-[#edf7f1] sm:text-2xl">Dynamic wallet reputation passport</h1>
            </div>
          </div>

          <nav className="no-scrollbar flex gap-2 overflow-x-auto" aria-label="Primary">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  title={tab.label}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex h-10 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-bold transition ${
                    activeTab === tab.id
                      ? "border-[#58d6a9]/45 bg-[#58d6a9]/14 text-[#edf7f1]"
                      : "border-white/10 bg-white/[0.04] text-[#91a99c] hover:text-[#edf7f1]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </header>

        <section className="grid gap-4 lg:grid-cols-[1.04fr_0.96fr]">
          <div className="sr-panel rounded-lg p-4 sm:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div className="max-w-2xl">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#ffc457]">Gitcoin Passport + Zerion DNA + GenLayer consensus</p>
                <h2 className="mt-2 text-3xl font-black leading-tight text-[#edf7f1] sm:text-5xl">
                  A living score, badge, and SBT identity for every wallet.
                </h2>
              </div>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                <input
                  value={addressInput}
                  onChange={(event) => setAddressInput(event.target.value)}
                  className="h-11 min-w-0 rounded-lg border border-white/10 bg-black/24 px-3 font-mono text-sm text-[#edf7f1] placeholder:text-[#91a99c]"
                  placeholder="0x wallet"
                  aria-label="Wallet address"
                />
                <button
                  type="button"
                  onClick={() => loadWallet()}
                  disabled={loading}
                  className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#ffc457]/35 bg-[#ffc457]/14 px-4 text-sm font-black text-[#fff4d8] disabled:opacity-55"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gauge className="h-4 w-4" />}
                  Analyze
                </button>
                <button
                  type="button"
                  onClick={connectWallet}
                  disabled={loading}
                  className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#58d6a9]/35 bg-[#58d6a9]/14 px-4 text-sm font-black text-[#dffcf2] disabled:opacity-55"
                >
                  <Wallet className="h-4 w-4" />
                  Connect
                </button>
              </div>
            </div>

            {error ? (
              <div className="mt-4 rounded-lg border border-[#ff7b67]/30 bg-[#ff7b67]/10 px-3 py-2 text-sm font-semibold text-[#ffb1a4]">
                {error}
              </div>
            ) : null}
          </div>

          <div className="sr-panel grid rounded-lg p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Score" value={score ? String(score.score) : "..."} tone="mint" />
              <Stat label="Tier" value={score?.tier ?? "..."} tone="gold" />
              <Stat label="Risk" value={score?.sybilRisk ?? "..."} tone="coral" />
              <Stat label="Confidence" value={score ? `${Math.round(score.confidence * 100)}%` : "..."} tone="violet" />
            </div>
          </div>
        </section>

        {activeTab === "home" && (
          <section className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <PassportPanel score={score} image={metadataImage} verification={verification} />
            <div className="grid gap-4">
              <ActionPanel score={score} loading={loading} onMint={() => mintOrRefresh(true)} onRefresh={() => mintOrRefresh(score?.minted ?? false)} />
              <SignalPanel score={score} />
            </div>
          </section>
        )}

        {activeTab === "dashboard" && (
          <section className="grid gap-4 xl:grid-cols-[0.82fr_1.18fr]">
            <div className="grid gap-4">
              <PassportPanel score={score} image={metadataImage} verification={verification} />
              <ActionPanel score={score} loading={loading} onMint={() => mintOrRefresh(true)} onRefresh={() => mintOrRefresh(score?.minted ?? false)} />
            </div>
            <div className="grid gap-4">
              <BreakdownPanel score={score} />
              <EvidencePanel score={score} history={history} onCopy={copy} />
            </div>
          </section>
        )}

        {activeTab === "leaderboard" && (
          <LeaderboardPanel rows={leaderboard} loading={leaderboardLoading} onRefresh={loadLeaderboard} />
        )}

        {activeTab === "developer" && <DeveloperPanel address={address} />}
      </div>
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "mint" | "gold" | "coral" | "violet" }) {
  const tones = {
    mint: "text-[#58d6a9]",
    gold: "text-[#ffc457]",
    coral: "text-[#ff7b67]",
    violet: "text-[#b8aafc]"
  };
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 p-3">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#91a99c]">{label}</p>
      <p className={`mt-2 truncate text-2xl font-black ${tones[tone]}`}>{value}</p>
    </div>
  );
}

function PassportPanel({ score, image, verification }: { score: ScoreResult | null; image: string; verification: VerificationResult | null }) {
  return (
    <section className="sr-panel rounded-lg p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#58d6a9]">Soulbound Passport</p>
          <h2 className="mt-1 text-2xl font-black">Dynamic NFT identity</h2>
        </div>
        <span className={`rounded-lg border px-3 py-1 text-sm font-black ${verification?.minted ? "border-[#58d6a9]/30 bg-[#58d6a9]/10 text-[#58d6a9]" : "border-white/10 bg-white/[0.04] text-[#91a99c]"}`}>
          {verification?.minted ? "Minted" : "Preview"}
        </span>
      </div>
      <div className="mt-4 aspect-square overflow-hidden rounded-lg border border-white/10 bg-black/30">
        {image ? <img src={image} alt="SoulRank dynamic NFT preview" className="h-full w-full object-cover" /> : <div className="h-full w-full animate-pulse bg-white/5" />}
      </div>
      {score ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <MiniMetric label="Wallet" value={shortAddress(score.wallet)} />
          <MiniMetric label="Token ID" value={score.tokenId.slice(0, 10)} />
          <MiniMetric label="Metadata" value={score.metadataUri.startsWith("ipfs://") ? "IPFS" : "API"} />
        </div>
      ) : null}
    </section>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#91a99c]">{label}</p>
      <p className="mt-1 truncate font-mono text-sm font-bold text-[#edf7f1]">{value}</p>
    </div>
  );
}

function ActionPanel({ score, loading, onMint, onRefresh }: { score: ScoreResult | null; loading: boolean; onMint: () => void; onRefresh: () => void }) {
  return (
    <section className="sr-panel rounded-lg p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#ffc457]">Refresh Flow</p>
          <h2 className="mt-1 text-2xl font-black">{score?.minted ? "Consensus-backed update" : "Mint SoulRank SBT"}</h2>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={score?.minted ? onRefresh : onMint}
            disabled={!score || loading}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-[#58d6a9]/35 bg-[#58d6a9]/14 px-4 text-sm font-black text-[#dffcf2] disabled:opacity-55"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : score?.minted ? <RefreshCw className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
            {score?.minted ? "Refresh Score" : "Mint Passport"}
          </button>
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <FlowStep icon={Wallet} title="Wallet evidence" body="Age, assets, NFTs, DeFi, governance, identity, and anti-abuse signals." />
        <FlowStep icon={ShieldCheck} title="GenLayer review" body="Consensus result approves, adjusts, or flags the score for metadata update." />
        <FlowStep icon={BadgeCheck} title="Dynamic SBT" body="The locked token points to updated metadata and a tier-specific visual." />
      </div>
    </section>
  );
}

function FlowStep({ icon: Icon, title, body }: { icon: typeof Wallet; title: string; body: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/18 p-3">
      <Icon className="h-5 w-5 text-[#58d6a9]" />
      <h3 className="mt-3 font-black text-[#edf7f1]">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-[#91a99c]">{body}</p>
    </div>
  );
}

function SignalPanel({ score }: { score: ScoreResult | null }) {
  return (
    <section className="sr-panel rounded-lg p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#8f7cf8]">Badges</p>
          <h2 className="mt-1 text-2xl font-black">Wallet signals</h2>
        </div>
        {score ? <span className={`rounded-lg border px-3 py-1 text-sm font-black ${riskClass(score.sybilRisk)}`}>{score.sybilRisk} Risk</span> : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {(score?.badges ?? ["Long-Term Holder", "NFT Collector", "DAO Voter", "Low Sybil Risk"]).map((badge) => (
          <span key={badge} className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm font-bold text-[#edf7f1]">
            {badge}
          </span>
        ))}
      </div>
    </section>
  );
}

function BreakdownPanel({ score }: { score: ScoreResult | null }) {
  return (
    <section className="sr-panel rounded-lg p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#58d6a9]">Scoring Model</p>
          <h2 className="mt-1 text-2xl font-black">Weighted reputation breakdown</h2>
        </div>
        {score ? <span className={`text-3xl font-black ${tierClass(score.tier)}`}>{score.tier}</span> : null}
      </div>
      <div className="mt-5 grid gap-3">
        {(score?.breakdown ?? []).map((item) => (
          <div key={item.key} className="rounded-lg border border-white/10 bg-black/18 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="font-bold text-[#edf7f1]">{item.label}</p>
              <p className="font-mono text-sm font-black text-[#ffc457]">
                {item.points}/{item.maxPoints}
              </p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#58d6a9] via-[#ffc457] to-[#ff7b67]" style={{ width: `${Math.min(100, (item.points / item.maxPoints) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function EvidencePanel({ score, history, onCopy }: { score: ScoreResult | null; history: ScoreApiResponse["history"]; onCopy: (value: string) => void }) {
  if (!score) return null;
  return (
    <section className="sr-panel rounded-lg p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#ffc457]">Evidence</p>
          <h2 className="mt-1 text-2xl font-black">Consensus trail</h2>
        </div>
        <span className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1 text-sm font-black text-[#91a99c]">
          Updated {formatDate(score.lastUpdated)}
        </span>
      </div>

      <p className="mt-4 text-sm leading-6 text-[#c6d8cf]">{score.reasoningSummary}</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <HashRow label="Evidence Hash" value={score.evidenceHash} onCopy={onCopy} />
        <HashRow label="GenLayer Tx" value={score.genLayerTxHash} onCopy={onCopy} />
        <HashRow label="Metadata URI" value={score.metadataUri} onCopy={onCopy} />
        <HashRow label="Decision Hash" value={score.decision.decision_hash} onCopy={onCopy} />
      </div>

      {score.flags.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {score.flags.map((flag) => (
            <span key={flag} className="rounded-lg border border-[#ff7b67]/30 bg-[#ff7b67]/10 px-3 py-2 text-sm font-bold text-[#ffb1a4]">
              {flag.replaceAll("_", " ")}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-5">
        <div className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.16em] text-[#91a99c]">
          <History className="h-4 w-4" />
          Score History
        </div>
        <div className="mt-3 grid gap-2">
          {history.slice(0, 4).map((item) => (
            <div key={`${item.genLayerTxHash}-${item.lastUpdated}`} className="grid grid-cols-[80px_1fr_90px] items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm">
              <span className="font-mono font-black text-[#edf7f1]">{item.score}</span>
              <span className="truncate text-[#91a99c]">{item.evidenceHash}</span>
              <span className="text-right font-bold text-[#ffc457]">{item.tier}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HashRow({ label, value, onCopy }: { label: string; value: string; onCopy: (value: string) => void }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/18 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#91a99c]">{label}</p>
        <button
          type="button"
          title={`Copy ${label}`}
          onClick={() => onCopy(value)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-[#edf7f1]"
        >
          <Copy className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 truncate font-mono text-sm font-bold text-[#edf7f1]">{value}</p>
    </div>
  );
}

function LeaderboardPanel({ rows, loading, onRefresh }: { rows: LeaderboardRow[]; loading: boolean; onRefresh: () => void }) {
  return (
    <section className="sr-panel rounded-lg p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#58d6a9]">Leaderboard</p>
          <h2 className="mt-1 text-2xl font-black">Top reputation profiles</h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="flex h-11 items-center justify-center gap-2 rounded-lg border border-[#58d6a9]/35 bg-[#58d6a9]/14 px-4 text-sm font-black text-[#dffcf2] disabled:opacity-55"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Refresh
        </button>
      </div>
      <div className="mt-5 overflow-hidden rounded-lg border border-white/10">
        <div className="grid min-w-[760px] grid-cols-[70px_1.4fr_100px_120px_1fr_90px_90px_90px] bg-white/[0.06] px-4 py-3 text-xs font-black uppercase tracking-[0.14em] text-[#91a99c]">
          <span>Rank</span>
          <span>Wallet</span>
          <span>Score</span>
          <span>Tier</span>
          <span>Top Badge</span>
          <span>NFT</span>
          <span>DAO</span>
          <span>DeFi</span>
        </div>
        <div className="no-scrollbar overflow-x-auto">
          <div className="min-w-[760px]">
            {rows.map((row) => (
              <div key={row.wallet} className="grid grid-cols-[70px_1.4fr_100px_120px_1fr_90px_90px_90px] items-center border-t border-white/10 px-4 py-3 text-sm">
                <span className="font-mono font-black text-[#ffc457]">#{row.rank}</span>
                <span className="font-mono font-bold text-[#edf7f1]">{shortAddress(row.wallet)}</span>
                <span className="font-mono font-black text-[#58d6a9]">{row.score}</span>
                <span className={`font-black ${tierClass(row.tier)}`}>{row.tier}</span>
                <span className="truncate text-[#c6d8cf]">{row.topBadge}</span>
                <span className="font-mono text-[#91a99c]">{row.nftScore}</span>
                <span className="font-mono text-[#91a99c]">{row.daoScore}</span>
                <span className="font-mono text-[#91a99c]">{row.defiScore}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function DeveloperPanel({ address }: { address: string }) {
  const endpoints = [
    [`GET /api/score/${address}`, "Latest score, breakdown, GenLayer decision, and update history."],
    [`GET /api/tier/${address}`, "Compact wallet tier response for access rules and community gates."],
    [`GET /api/sybil-risk/${address}`, "Sybil-risk classification, confidence, flags, and evidence hash."],
    [`POST /api/refresh/${address}`, "Runs wallet indexing, consensus review, metadata refresh, and optional mint."],
    [`GET /api/metadata/${address}`, "ERC-721 metadata with dynamic SVG image and attributes."],
    [`GET /api/verify/${address}`, "dApp-friendly validity check for score, tier, Sybil risk, and SBT state."]
  ];

  return (
    <section className="grid gap-4 lg:grid-cols-[0.88fr_1.12fr]">
      <div className="sr-panel rounded-lg p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#8f7cf8]/30 bg-[#8f7cf8]/14">
            <Code2 className="h-5 w-5 text-[#b8aafc]" />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#b8aafc]">Developer API</p>
            <h2 className="mt-1 text-2xl font-black">Read reputation anywhere</h2>
          </div>
        </div>
        <div className="mt-5 grid gap-3">
          {endpoints.map(([endpoint, body]) => (
            <div key={endpoint} className="rounded-lg border border-white/10 bg-black/18 p-3">
              <p className="break-words font-mono text-sm font-black text-[#58d6a9]">{endpoint}</p>
              <p className="mt-2 text-sm leading-6 text-[#91a99c]">{body}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="sr-panel rounded-lg p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.16em] text-[#ffc457]">
          <Layers3 className="h-4 w-4" />
          SDK Surface
        </div>
        <pre className="mt-4 overflow-x-auto rounded-lg border border-white/10 bg-black/30 p-4 text-sm leading-7 text-[#edf7f1]">
{`import {
  getWalletScore,
  getWalletTier,
  getSybilRisk,
  verifySoulRank
} from "@soulrank/sdk";

const [{ score }, tier, risk, verification] = await Promise.all([
  getWalletScore("${address}"),
  getWalletTier("${address}"),
  getSybilRisk("${address}"),
  verifySoulRank("${address}")
]);

if (verification.valid && risk.sybilRisk !== "High") {
  grantAccess(tier.tier, score.score);
}`}
        </pre>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <FlowStep icon={ShieldCheck} title="Airdrops" body="Filter new wallets, cluster risk, and inflated balances before allocation." />
          <FlowStep icon={Gauge} title="Lending" body="Blend SoulRank tiers with collateral and market risk models." />
        </div>
      </div>
    </section>
  );
}
