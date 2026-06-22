# { "Depends": "py-genlayer:latest" }

import hashlib
import json
from dataclasses import dataclass

from genlayer import *


VALIDATOR_PROMPT = """
You are an on-chain wallet reputation validator for SoulRank Protocol.
Your task is to evaluate a wallet profile and produce a fair, Sybil-resistant reputation score.
Reward long-term, diverse, organic wallet behavior, meaningful NFT holding duration,
DAO participation, DeFi activity, Gitcoin-style contributions, and credible identity proofs.
Penalize spam NFTs, short-term farming, circular transfers, suspicious funding clusters,
artificial activity, sudden rented balances, and manipulated reputation patterns.
Do not over-reward wealth alone. Use capped or logarithmic balance impact.
If evidence is insufficient, lower confidence instead of inventing data.
Return valid JSON only with approved, final_score, tier, sybil_risk, confidence, badges,
flags, reasoning_summary, and metadata_update_allowed.
"""


@allow_storage
@dataclass
class SoulRankDecision:
    wallet: str
    evidence_hash: str
    result_json: str
    decision_hash: str
    approved: bool
    final_score: u32
    tier: str
    sybil_risk: str
    confidence_ppm: u32
    metadata_update_allowed: bool
    updated_at: u64


class SoulRankValidator(gl.Contract):
    owner: Address
    latest_decision_by_wallet: TreeMap[str, SoulRankDecision]
    decisions: DynArray[SoulRankDecision]

    def __init__(self):
        self.owner = gl.message.sender_address

    @gl.public.write
    def request_wallet_score(self, wallet: str, evidence_json: str) -> str:
        evidence = self._parse_evidence(evidence_json)
        if evidence.get("wallet", "").lower() != wallet.lower():
            raise Exception("wallet mismatch")

        result = self._deterministic_result(wallet, evidence)
        result_json = self._canonical_json(result)
        evidence_hash = self._sha256(evidence_json)
        decision_hash = self._sha256(result_json)

        decision = SoulRankDecision(
            wallet=wallet,
            evidence_hash=evidence_hash,
            result_json=result_json,
            decision_hash=decision_hash,
            approved=bool(result["approved"]),
            final_score=u32(int(result["final_score"])),
            tier=str(result["tier"]),
            sybil_risk=str(result["sybil_risk"]),
            confidence_ppm=u32(int(float(result["confidence"]) * 1_000_000)),
            metadata_update_allowed=bool(result["metadata_update_allowed"]),
            updated_at=u64(gl.block.timestamp),
        )
        self.latest_decision_by_wallet[wallet.lower()] = decision
        self.decisions.append(decision)
        return result_json

    @gl.public.view
    def validate_score_result(self, leader_result_json: str, validator_result_json: str) -> bool:
        leader = self._parse_evidence(leader_result_json)
        validator = self._parse_evidence(validator_result_json)

        leader_score = int(leader.get("final_score", -1))
        validator_score = int(validator.get("final_score", -1000))
        if abs(leader_score - validator_score) > 30:
            return False

        if str(leader.get("sybil_risk", "")) != str(validator.get("sybil_risk", "")):
            return False

        if abs(float(leader.get("confidence", 0)) - float(validator.get("confidence", 0))) > 0.15:
            return False

        if self._tier_distance(str(leader.get("tier", "")), str(validator.get("tier", ""))) > 1:
            return False

        leader_flags = set(leader.get("flags", []))
        validator_flags = set(validator.get("flags", []))
        if "HIGH_SYBIL_RISK" in validator_flags and "HIGH_SYBIL_RISK" not in leader_flags:
            return False

        return True

    @gl.public.view
    def get_latest_decision(self, wallet: str) -> str:
        decision = self.latest_decision_by_wallet[wallet.lower()]
        return decision.result_json

    def _deterministic_result(self, wallet: str, evidence: dict) -> dict:
        age = min(100, int(evidence.get("wallet_age_days", 0)) / 10)
        tx = min(100, self._log10(float(evidence.get("total_transactions", 0)) + 1) * 30)
        nft = min(100, float(evidence.get("verified_nft_collection_count", 0)) * 12 + float(evidence.get("nft_count", 0)) * 0.9)
        nft -= min(40, float(evidence.get("spam_nft_count", 0)) * 4)
        balance = min(100, self._log10(float(evidence.get("total_usd_balance", 0)) + 1) * 20)
        defi = min(100, float(evidence.get("defi_protocol_count", 0)) * 18)
        dao = min(100, float(evidence.get("dao_votes", 0)) * 10)
        proofs = min(100, float(evidence.get("gitcoin_passport_score", 0)))

        sybil = 100
        flags = []
        if bool(evidence.get("suspicious_funding_cluster", False)):
            sybil -= 44
            flags.append("SUSPICIOUS_CLUSTER")
        if int(evidence.get("spam_nft_count", 0)) >= 10:
            sybil -= 24
            flags.append("SPAM_NFT_HEAVY")
        if int(evidence.get("circular_transfer_count", 0)) >= 5:
            sybil -= 20
            flags.append("CIRCULAR_TRANSFER_PATTERN")

        score = int(
            age * 1.5
            + tx * 1.5
            + nft * 2.0
            + balance
            + defi
            + dao * 0.7
            + proofs * 0.5
            + max(0, sybil) * 0.3
        )
        score = max(0, min(1000, score))
        risk = "Low"
        if sybil < 45:
            risk = "High"
            flags.append("HIGH_SYBIL_RISK")
            score = max(0, score - 45)
        elif sybil < 72:
            risk = "Medium"

        confidence = max(0.25, min(0.96, 0.52 + min(0.24, int(evidence.get("active_months", 0)) / 90) - len(flags) * 0.04))
        approved = risk != "High" or confidence > 0.58

        return {
            "approved": approved,
            "wallet": wallet,
            "final_score": score,
            "tier": self._tier(score),
            "sybil_risk": risk,
            "confidence": round(confidence, 2),
            "badges": self._badges(evidence, risk, score),
            "flags": flags,
            "reasoning_summary": "Wallet evidence was reviewed for organic activity, NFT quality, capped asset strength, and Sybil-risk patterns.",
            "metadata_update_allowed": approved and confidence >= 0.35,
        }

    def _badges(self, evidence: dict, risk: str, score: int) -> list[str]:
        badges = []
        if int(evidence.get("wallet_age_days", 0)) > 900:
            badges.append("Long-Term Holder")
        if int(evidence.get("nft_count", 0)) > 20:
            badges.append("NFT Collector")
        if int(evidence.get("dao_votes", 0)) > 3:
            badges.append("DAO Voter")
        if int(evidence.get("defi_protocol_count", 0)) > 4:
            badges.append("DeFi Native")
        if bool(evidence.get("ens_owned", False)):
            badges.append("ENS Holder")
        if risk == "Low":
            badges.append("Low Sybil Risk")
        if score >= 700:
            badges.append("High Confidence Identity")
        if len(badges) == 0:
            badges.append("Emerging Wallet")
        return badges[:7]

    def _tier(self, score: int) -> str:
        if score >= 850:
            return "Diamond"
        if score >= 700:
            return "Platinum"
        if score >= 500:
            return "Gold"
        if score >= 300:
            return "Silver"
        if score >= 150:
            return "Bronze"
        return "Unknown"

    def _tier_distance(self, a: str, b: str) -> int:
        tiers = ["Unknown", "Bronze", "Silver", "Gold", "Platinum", "Diamond"]
        if a not in tiers or b not in tiers:
            return 99
        return abs(tiers.index(a) - tiers.index(b))

    def _parse_evidence(self, raw: str) -> dict:
        try:
            return json.loads(raw)
        except Exception:
            raise Exception("invalid json")

    def _canonical_json(self, value: dict) -> str:
        return json.dumps(value, sort_keys=True, separators=(",", ":"))

    def _sha256(self, value: str) -> str:
        return "0x" + hashlib.sha256(value.encode()).hexdigest()

    def _log10(self, value: float) -> float:
        if value <= 1:
            return 0
        return len(str(int(value))) - 1
