import type { ScoreBreakdownItem, ScoreResult, Tier } from "./types";
import { shortAddress } from "./types";

/**
 * SoulRank dynamic avatar.
 *
 * A deterministic generative artwork derived from the wallet address (so every
 * wallet gets a unique, stable "soul sigil") and modulated by the live score,
 * tier, and Sybil risk. Rendered as standalone SVG so it can be the on-chain
 * tokenURI image for the Base soulbound mint.
 */

interface TierTheme {
  a: string; // primary accent
  b: string; // secondary accent
  glow: string;
  label: string;
}

const TIER_THEME: Record<Tier, TierTheme> = {
  Diamond: { a: "#a5f3fc", b: "#818cf8", glow: "#67e8f9", label: "Diamond Soul" },
  Platinum: { a: "#67e8f9", b: "#a78bfa", glow: "#22d3ee", label: "Platinum Aura" },
  Gold: { a: "#fbbf24", b: "#e879f9", glow: "#fbbf24", label: "Gold Passport" },
  Silver: { a: "#cbd5e1", b: "#94a3b8", glow: "#cbd5e1", label: "Silver Signal" },
  Bronze: { a: "#fb923c", b: "#f59e0b", glow: "#fb923c", label: "Bronze Identity" },
  Unknown: { a: "#94a3b8", b: "#8b5cf6", glow: "#8b5cf6", label: "Emerging Signal" }
};

function escapeXml(input: string) {
  return input.replace(/[<>&"']/g, (char) => {
    const map: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" };
    return map[char];
  });
}

/** Deterministic 32-bit seed from a wallet address. */
function seedFromWallet(wallet: string): number {
  let h = 2166136261;
  const s = wallet.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 PRNG — small, fast, deterministic. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg - 90) * (Math.PI / 180);
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)] as const;
}

function n(x: number) {
  return Math.round(x * 100) / 100;
}

export function renderSoulRankSvg(result: ScoreResult): string {
  const S = 1200;
  const cx = S / 2;
  const cy = 540;
  const theme = TIER_THEME[result.tier];
  const seed = seedFromWallet(result.wallet);
  const rand = rng(seed);

  const baseHue = Math.floor(rand() * 360);
  const hue2 = (baseHue + 60 + Math.floor(rand() * 120)) % 360;
  const tone1 = `hsl(${baseHue} 70% 62%)`;
  const tone2 = `hsl(${hue2} 75% 60%)`;

  const riskColor = result.sybilRisk === "Low" ? "#34d399" : result.sybilRisk === "Medium" ? "#fbbf24" : "#fb7185";
  const updated = new Date(result.lastUpdated).toISOString().slice(0, 10);
  const badge = result.badges[0] ?? "Wallet Signal";

  // --- generative "soul sigil": a ring of nodes connected into a polygon ---
  const nodeCount = 6 + Math.floor(rand() * 7); // 6..12
  const ringR = 150;
  const nodes = Array.from({ length: nodeCount }, (_, i) => {
    const jitter = (rand() - 0.5) * 26;
    const rr = ringR + (rand() - 0.5) * 40;
    const [x, y] = polar(cx, cy, rr, (360 / nodeCount) * i + jitter);
    return { x, y, r: 5 + rand() * 12 };
  });
  const sigilPath = nodes.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)},${n(p.y)}`).join(" ") + " Z";
  const sigilNodes = nodes
    .map((p) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.r)}" fill="url(#node)" filter="url(#soft)"/>`)
    .join("");

  // inner connecting chords for extra detail
  const chords = nodes
    .map((p, i) => {
      const q = nodes[(i + Math.floor(nodeCount / 2)) % nodeCount];
      return `<line x1="${n(p.x)}" y1="${n(p.y)}" x2="${n(q.x)}" y2="${n(q.y)}" stroke="rgba(255,255,255,0.10)" stroke-width="1.5"/>`;
    })
    .join("");

  // --- scattered particles seeded by the wallet ---
  const particles = Array.from({ length: 46 }, () => {
    const ang = rand() * 360;
    const rr = 230 + rand() * 300;
    const [x, y] = polar(cx, cy, rr, ang);
    const r = rand() * 2.6 + 0.6;
    const o = 0.15 + rand() * 0.5;
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#ffffff" opacity="${n(o)}"/>`;
  }).join("");

  // --- score progress arc (0..1000) ---
  const arcR = 210;
  const pct = Math.max(0, Math.min(1, result.score / 1000));
  const circ = 2 * Math.PI * arcR;
  const dash = `${n(circ * pct)} ${n(circ)}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" font-family="Inter,Segoe UI,Arial,sans-serif">
  <defs>
    <radialGradient id="bg" cx="50%" cy="38%" r="80%">
      <stop offset="0%" stop-color="hsl(${baseHue} 40% 14%)"/>
      <stop offset="46%" stop-color="#0a0b18"/>
      <stop offset="100%" stop-color="#05060f"/>
    </radialGradient>
    <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${theme.a}"/>
      <stop offset="100%" stop-color="${theme.b}"/>
    </linearGradient>
    <linearGradient id="soul" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${tone1}"/>
      <stop offset="100%" stop-color="${tone2}"/>
    </linearGradient>
    <radialGradient id="node" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="60%" stop-color="${theme.a}"/>
      <stop offset="100%" stop-color="${theme.b}"/>
    </radialGradient>
    <radialGradient id="core" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.95)"/>
      <stop offset="35%" stop-color="${theme.a}"/>
      <stop offset="100%" stop-color="rgba(8,10,24,0)"/>
    </radialGradient>
    <pattern id="hex" width="60" height="52" patternUnits="userSpaceOnUse" patternTransform="scale(1)">
      <path d="M30 0 L60 17 L60 35 L30 52 L0 35 L0 17 Z" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
    </pattern>
    <filter id="soft"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="10" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <rect width="${S}" height="${S}" fill="url(#bg)"/>
  <rect width="${S}" height="${S}" fill="url(#hex)" opacity="0.6"/>
  <rect x="40" y="40" width="${S - 80}" height="${S - 80}" rx="56" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="2"/>

  <!-- particles -->
  <g>${particles}</g>

  <!-- aura rings -->
  <circle cx="${cx}" cy="${cy}" r="270" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
  <circle cx="${cx}" cy="${cy}" r="${arcR}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="14"/>
  <circle cx="${cx}" cy="${cy}" r="${arcR}" fill="none" stroke="url(#brand)" stroke-width="14" stroke-linecap="round"
    stroke-dasharray="${dash}" transform="rotate(-90 ${cx} ${cy})" filter="url(#glow)"/>

  <!-- generative soul sigil -->
  <g opacity="0.95">
    ${chords}
    <path d="${sigilPath}" fill="rgba(255,255,255,0.03)" stroke="url(#brand)" stroke-width="2.5" stroke-linejoin="round"/>
    ${sigilNodes}
  </g>

  <!-- glowing core -->
  <circle cx="${cx}" cy="${cy}" r="120" fill="url(#core)" filter="url(#glow)"/>

  <!-- score readout -->
  <text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="#ffffff" font-size="132" font-weight="900" letter-spacing="-2">${result.score}</text>
  <text x="${cx}" y="${cy + 54}" text-anchor="middle" fill="${theme.a}" font-size="40" font-weight="800" letter-spacing="2">${escapeXml(result.tier.toUpperCase())}</text>

  <!-- header -->
  <g>
    <rect x="72" y="74" width="50" height="50" rx="14" fill="url(#brand)"/>
    <path d="M82 99 q15 -22 30 0 q-15 22 -30 0 Z" fill="#05060f"/>
    <circle cx="97" cy="99" r="6.5" fill="#ffffff"/>
    <text x="138" y="98" fill="#ffffff" font-size="30" font-weight="900">SoulRank</text>
    <text x="138" y="124" fill="rgba(255,255,255,0.55)" font-size="17" font-weight="700" letter-spacing="3">${escapeXml(theme.label.toUpperCase())}</text>
  </g>

  <!-- footer card -->
  <g>
    <rect x="72" y="980" width="${S - 144}" height="150" rx="28" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.10)"/>
    <text x="104" y="1036" fill="#ffffff" font-size="30" font-weight="800">${escapeXml(badge)}</text>
    <text x="104" y="1078" fill="rgba(255,255,255,0.55)" font-size="20">${escapeXml(shortAddress(result.wallet))} &#183; age ${result.walletAgeDays}d &#183; ${updated}</text>
    <circle cx="${S - 220}" cy="1040" r="9" fill="${riskColor}"/>
    <text x="${S - 200}" y="1048" fill="${riskColor}" font-size="22" font-weight="800">${result.sybilRisk} Risk</text>
    <text x="${S - 104}" y="1092" text-anchor="end" fill="rgba(255,255,255,0.4)" font-size="16" font-weight="700">SOULBOUND &#183; ERC-5192</text>
  </g>
</svg>`;
}

export function buildMetadata(result: ScoreResult) {
  const image = `data:image/svg+xml;utf8,${encodeURIComponent(renderSoulRankSvg(result))}`;
  const attributes = [
    { trait_type: "Score", value: result.score, max_value: 1000 },
    { trait_type: "Tier", value: result.tier },
    { trait_type: "Sybil Risk", value: result.sybilRisk },
    { trait_type: "Confidence", value: result.confidence },
    { trait_type: "Wallet Age Days", value: result.walletAgeDays },
    ...result.breakdown.map((item: ScoreBreakdownItem) => ({
      trait_type: item.label,
      value: item.points,
      max_value: item.maxPoints
    })),
    ...result.badges.map((badge) => ({ trait_type: "Badge", value: badge }))
  ];

  return {
    name: `SoulRank Passport ${shortAddress(result.wallet)}`,
    description:
      "A non-transferable dynamic reputation passport. The avatar is generated deterministically from the wallet and modulated by a GenLayer AI consensus score. Mintable as a soulbound (ERC-5192) NFT on Base.",
    image,
    external_url: "https://soulrank.app",
    attributes,
    soulbound: true,
    wallet: result.wallet,
    score: result.score,
    tier: result.tier,
    sybil_risk: result.sybilRisk,
    confidence: result.confidence,
    badges: result.badges,
    evidence_hash: result.evidenceHash,
    last_updated: result.lastUpdated
  };
}
