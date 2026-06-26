import type { Metadata } from "next";
import Link from "next/link";
import { SoulRankWordmark, SoulRankMark } from "@/components/Logo";

export const metadata: Metadata = {
  title: "Docs — SoulRank Protocol",
  description: "How SoulRank turns wallet evidence into a GenLayer-consensus reputation score and a soulbound Base NFT."
};

const GENLAYER_ADDR = "0x390ad1b2a96E71c59D0CCda5A1138666F160311B";

const toc = [
  ["overview", "Overview"],
  ["how", "How it works"],
  ["scoring", "Scoring rubric"],
  ["contracts", "Contracts"],
  ["avatar", "Dynamic avatar"],
  ["api", "Developer API"],
  ["mint", "Mint on Base"]
] as const;

export default function DocsPage() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-[#05060f]/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/"><SoulRankWordmark /></Link>
          <div className="flex items-center gap-2">
            <a href="https://explorer-studio.genlayer.com" target="_blank" rel="noreferrer" className="btn btn-ghost hidden sm:inline-flex">
              Explorer
            </a>
            <Link href="/" className="btn btn-primary">Launch App</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {/* hero */}
        <section className="glass glass-glow fade-up rounded-3xl p-8 sm:p-10">
          <span className="chip mb-4">Documentation</span>
          <h1 className="text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl">
            A <span className="gradient-text">living reputation</span> standard for wallets.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#97a0c6]">
            SoulRank scores any wallet with an AI Risk Analyst running inside a GenLayer Intelligent Contract,
            reaches validator consensus on the result, and mints it as a dynamic soulbound NFT on Base.
          </p>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-[200px_1fr]">
          {/* TOC */}
          <nav className="top-20 hidden h-max lg:sticky lg:block">
            <p className="eyebrow mb-3 text-[#97a0c6]">On this page</p>
            <ul className="space-y-1.5 text-sm">
              {toc.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-[#97a0c6] transition hover:text-white">{label}</a>
                </li>
              ))}
            </ul>
          </nav>

          {/* content */}
          <div className="space-y-12">
            <Section id="overview" title="Overview">
              <p>
                SoulRank is a decentralized wallet-reputation passport. It combines three layers: an off-chain
                indexer that gathers wallet evidence, a GenLayer Intelligent Contract that scores it with an LLM
                under consensus, and a soulbound NFT on Base that carries the result.
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <Pillar title="Evidence" body="Wallet age, activity, assets, NFTs, DeFi, DAO votes, and anti-Sybil signals." />
                <Pillar title="AI consensus" body="An LLM Risk Analyst scores 0-1000; GenLayer validators agree on the output." />
                <Pillar title="Soulbound NFT" body="A dynamic ERC-5192 passport on Base, non-transferable, refreshable." />
              </div>
            </Section>

            <Section id="how" title="How it works">
              <p>Every estimate is a real on-chain transaction. The flow:</p>
              <ol className="mt-4 space-y-3">
                <Step n="1" title="Index">An indexer assembles the wallet&apos;s evidence into a canonical JSON payload.</Step>
                <Step n="2" title="Estimate (GenLayer tx)">
                  <code className="text-[#67e8f9]">score_wallet(wallet, evidence)</code> runs the LLM analyst; validators
                  re-run and reach consensus on the score.
                </Step>
                <Step n="3" title="Commit">The agreed score, tier, risk, and reasoning are written on-chain and read back.</Step>
                <Step n="4" title="Mint">A relay bridges the consensus result to Base, minting/refreshing the soulbound passport.</Step>
              </ol>
            </Section>

            <Section id="scoring" title="Scoring rubric">
              <p>The analyst maps evidence to a 0-1000 score. Hard security flags (mixers, sanctioned, blacklisted) cap the score and force High risk.</p>
              <div className="mt-5 overflow-hidden rounded-2xl border border-white/10">
                <table className="w-full text-sm">
                  <thead className="bg-white/[0.04] text-left text-[10px] uppercase tracking-[0.14em] text-[#5e6890]">
                    <tr><th className="px-4 py-3">Score</th><th className="px-4 py-3">Risk</th><th className="px-4 py-3">Meaning</th></tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    <Row a="0 – 300" b="High" bc="#fb7185" c="Sybil / bot / mixer-tainted" />
                    <Row a="301 – 600" b="Medium" bc="#fbbf24" c="Average or new user" />
                    <Row a="601 – 800" b="Low" bc="#34d399" c="Solid Web3 citizen" />
                    <Row a="801 – 1000" b="Low" bc="#34d399" c="Power user / institutional" />
                  </tbody>
                </table>
              </div>
              <p className="mt-5">Tiers: <Tier c="#fb923c">Bronze</Tier> <Tier c="#cbd5e1">Silver</Tier> <Tier c="#fbbf24">Gold</Tier> <Tier c="#67e8f9">Platinum</Tier> <Tier c="#a5f3fc">Diamond</Tier></p>
            </Section>

            <Section id="contracts" title="Contracts">
              <div className="grid gap-4 md:grid-cols-2">
                <Card title="SoulRankAIScorer" tag="GenLayer Studionet">
                  <p className="text-sm text-[#97a0c6]">The Intelligent Contract that estimates the score under consensus.</p>
                  <Code>{`score_wallet(wallet, evidence_json) -> str
get_score(wallet) -> str
get_attestation(wallet) -> str`}</Code>
                  <a href={`https://explorer-studio.genlayer.com/address/${GENLAYER_ADDR}`} target="_blank" rel="noreferrer" className="mt-1 block break-all font-mono text-xs text-[#67e8f9] hover:underline">{GENLAYER_ADDR}</a>
                </Card>
                <Card title="SoulRankPassport" tag="Base · ERC-5192">
                  <p className="text-sm text-[#97a0c6]">The soulbound NFT that carries the score. Transfers revert; the attestor refreshes it.</p>
                  <Code>{`attest(wallet, Attestation) -> tokenId
getPassport(wallet) -> Passport
meetsThreshold(wallet, minScore, maxRisk)`}</Code>
                </Card>
              </div>
            </Section>

            <Section id="avatar" title="Dynamic avatar">
              <p>
                Each passport renders a generative avatar derived deterministically from the wallet address (a unique
                &quot;soul sigil&quot;) and modulated by the live score, tier, and risk. It is the on-chain
                <code className="text-[#67e8f9]"> tokenURI</code> image, so the NFT art updates as the score does.
              </p>
            </Section>

            <Section id="api" title="Developer API">
              <p>Read reputation from any dApp:</p>
              <div className="mt-4 space-y-2.5">
                {[
                  ["GET /api/score/:address", "Latest score, breakdown, GenLayer decision, history."],
                  ["GET /api/tier/:address", "Compact tier for access gates."],
                  ["GET /api/sybil-risk/:address", "Risk class, confidence, flags."],
                  ["GET /api/metadata/:address", "ERC-721 metadata + dynamic avatar."],
                  ["GET /api/verify/:address", "Validity check for score + SBT state."]
                ].map(([ep, d]) => (
                  <div key={ep} className="rounded-xl border border-white/8 bg-black/25 p-3.5">
                    <p className="font-mono text-sm font-black text-[#67e8f9]">{ep}</p>
                    <p className="mt-1 text-sm text-[#97a0c6]">{d}</p>
                  </div>
                ))}
              </div>
            </Section>

            <Section id="mint" title="Mint on Base">
              <p>The passport is a soulbound NFT on Base (mainnet chain id 8453, or Base Sepolia 84532 for testing).</p>
              <ol className="mt-4 space-y-3">
                <Step n="1" title="Score">Run an Analyze on GenLayer so the wallet has a committed consensus score.</Step>
                <Step n="2" title="Deploy">Deploy <code className="text-[#67e8f9]">SoulRankPassport.sol</code> to Base; set the attestor.</Step>
                <Step n="3" title="Mint">Hit <code className="text-[#67e8f9]">Mint on Base</code> — the relay attests the score and mints the soulbound passport with your avatar.</Step>
              </ol>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/" className="btn btn-primary">Launch the app</Link>
                <a href="https://docs.genlayer.com" target="_blank" rel="noreferrer" className="btn btn-ghost">GenLayer docs</a>
              </div>
            </Section>

            <footer className="flex items-center gap-2 border-t border-white/5 pt-6 text-xs text-[#5e6890]">
              <SoulRankMark size={18} /> SoulRank Protocol — dynamic soulbound reputation.
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-2xl font-black tracking-tight text-white">{title}</h2>
      <div className="mt-3 space-y-3 leading-7 text-[#c4cbe8]">{children}</div>
    </section>
  );
}

function Pillar({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
      <h3 className="font-black text-white">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-[#97a0c6]">{body}</p>
    </div>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8b5cf6]/25 to-[#22d3ee]/25 font-mono text-sm font-black text-[#a78bfa]">{n}</span>
      <div className="pt-0.5"><span className="font-bold text-white">{title}.</span> <span className="text-[#97a0c6]">{children}</span></div>
    </li>
  );
}

function Row({ a, b, bc, c }: { a: string; b: string; bc: string; c: string }) {
  return (
    <tr className="text-[#c4cbe8]">
      <td className="px-4 py-3 font-mono">{a}</td>
      <td className="px-4 py-3 font-bold" style={{ color: bc }}>{b}</td>
      <td className="px-4 py-3 text-[#97a0c6]">{c}</td>
    </tr>
  );
}

function Tier({ c, children }: { c: string; children: React.ReactNode }) {
  return <span className="mr-1 inline-block rounded-full border border-white/10 px-2.5 py-0.5 text-xs font-black" style={{ color: c }}>{children}</span>;
}

function Card({ title, tag, children }: { title: string; tag: string; children: React.ReactNode }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-black text-white">{title}</h3>
        <span className="chip text-[10px]">{tag}</span>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-xl border border-white/10 bg-black/40 p-3.5 font-mono text-xs leading-6 text-[#e8ecf8]">{children}</pre>;
}
