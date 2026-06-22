import type { ScoreBreakdownItem, ScoreResult, Tier } from "./types";
import { shortAddress } from "./types";

const TIER_STYLE: Record<Tier, { left: string; right: string; accent: string; text: string; label: string }> = {
  Unknown: { left: "#22302b", right: "#0d1512", accent: "#91a99c", text: "#edf7f1", label: "Emerging Signal" },
  Bronze: { left: "#563b2c", right: "#17110e", accent: "#d8925d", text: "#fff4e8", label: "Bronze Identity" },
  Silver: { left: "#4e6261", right: "#151d1c", accent: "#c3d3cf", text: "#f6fbfa", label: "Silver Signal" },
  Gold: { left: "#6f541c", right: "#17120a", accent: "#ffc457", text: "#fff8dd", label: "Gold Passport" },
  Platinum: { left: "#225a5b", right: "#201648", accent: "#7bf7d5", text: "#ecfffb", label: "Platinum Hologram" },
  Diamond: { left: "#182b4d", right: "#371848", accent: "#a8fbff", text: "#f0fdff", label: "Diamond Soul" }
};

function escapeXml(input: string) {
  return input.replace(/[<>&"']/g, (char) => {
    const entities: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      '"': "&quot;",
      "'": "&apos;"
    };
    return entities[char];
  });
}

function ringDash(score: number) {
  return `${Math.round((score / 1000) * 534)} 534`;
}

export function renderSoulRankSvg(result: ScoreResult) {
  const style = TIER_STYLE[result.tier];
  const badge = result.badges[0] ?? "Wallet Signal";
  const updated = new Date(result.lastUpdated).toISOString().slice(0, 10);
  const riskColor = result.sybilRisk === "Low" ? "#58d6a9" : result.sybilRisk === "Medium" ? "#ffc457" : "#ff7b67";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
  <defs>
    <linearGradient id="card" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0%" stop-color="${style.left}"/>
      <stop offset="55%" stop-color="${style.right}"/>
      <stop offset="100%" stop-color="#050907"/>
    </linearGradient>
    <linearGradient id="ring" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0%" stop-color="${style.accent}"/>
      <stop offset="50%" stop-color="#ff7b67"/>
      <stop offset="100%" stop-color="#8f7cf8"/>
    </linearGradient>
    <pattern id="grid" width="52" height="52" patternUnits="userSpaceOnUse">
      <path d="M 52 0 L 0 0 0 52" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
    </pattern>
    <filter id="glow"><feGaussianBlur stdDeviation="7" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="1200" height="1200" rx="68" fill="url(#card)"/>
  <rect width="1200" height="1200" rx="68" fill="url(#grid)" opacity="0.56"/>
  <rect x="72" y="72" width="1056" height="1056" rx="42" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="2"/>
  <text x="96" y="138" fill="${style.text}" font-family="Inter,Arial,sans-serif" font-size="42" font-weight="800">SoulRank Protocol</text>
  <text x="96" y="188" fill="${style.accent}" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="700" letter-spacing="3">${escapeXml(style.label.toUpperCase())}</text>
  <circle cx="600" cy="500" r="236" fill="rgba(0,0,0,0.22)" stroke="rgba(255,255,255,0.13)" stroke-width="2"/>
  <circle cx="600" cy="500" r="170" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="36"/>
  <circle cx="600" cy="500" r="170" fill="none" stroke="url(#ring)" stroke-width="36" stroke-linecap="round" stroke-dasharray="${ringDash(result.score)}" transform="rotate(-90 600 500)" filter="url(#glow)"/>
  <text x="600" y="480" text-anchor="middle" fill="${style.text}" font-family="Inter,Arial,sans-serif" font-size="118" font-weight="900">${result.score}</text>
  <text x="600" y="545" text-anchor="middle" fill="${style.accent}" font-family="Inter,Arial,sans-serif" font-size="44" font-weight="800">${escapeXml(result.tier)}</text>
  <text x="600" y="602" text-anchor="middle" fill="rgba(255,255,255,0.72)" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="700">${escapeXml(shortAddress(result.wallet))}</text>
  <rect x="118" y="790" width="964" height="152" rx="28" fill="rgba(0,0,0,0.24)" stroke="rgba(255,255,255,0.14)"/>
  <text x="156" y="850" fill="${style.text}" font-family="Inter,Arial,sans-serif" font-size="34" font-weight="800">${escapeXml(badge)}</text>
  <text x="156" y="902" fill="rgba(255,255,255,0.7)" font-family="Inter,Arial,sans-serif" font-size="24">Age ${result.walletAgeDays} days - Updated ${updated}</text>
  <circle cx="978" cy="862" r="22" fill="${riskColor}"/>
  <text x="942" y="914" fill="${riskColor}" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="800">${result.sybilRisk} Risk</text>
  <text x="96" y="1068" fill="rgba(255,255,255,0.66)" font-family="Inter,Arial,sans-serif" font-size="22">Evidence ${escapeXml(result.evidenceHash.slice(0, 35))}...</text>
  <text x="1104" y="1068" text-anchor="end" fill="rgba(255,255,255,0.66)" font-family="Inter,Arial,sans-serif" font-size="22">Soulbound / ERC-5192 locked</text>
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
    description: "A non-transferable dynamic reputation passport generated from wallet evidence and GenLayer consensus review.",
    image,
    external_url: "https://soulrank.local",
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
