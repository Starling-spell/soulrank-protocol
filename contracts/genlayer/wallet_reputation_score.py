# { "Depends": "py-genlayer:latest" }
#
# WalletReputationScore — a GenLayer Intelligent Contract
# -------------------------------------------------------
# Calculates a dynamic, 0-100 "Wallet Reputation Score" by feeding indexer-supplied
# wallet evidence to an LLM that acts as a Web3 Risk Analyst. The LLM call runs inside
# a GenLayer non-deterministic block; validators independently re-run the analysis and
# the contract only commits a result the validator set agrees on (within tolerance).
#
# Data flow:
#   user/oracle ── evidence_json ──▶ score_wallet() ──▶ leader runs LLM analysis
#                                                  └──▶ validators re-run + compare
#                                                  └──▶ consensus result stored on-chain
#
# This file follows the patterns used by the other GenLayer contracts in this repo
# (soulrank_validator.py, BountyJudge.py, agent_escrow.py).

import hashlib
import json
from dataclasses import dataclass

from genlayer import *


# ---------------------------------------------------------------------------
# Scoring rubric — embedded in the system prompt so every validator scores the
# wallet against an identical, versioned standard. Bumping RUBRIC_VERSION lets
# you track which standard produced a given on-chain score.
# ---------------------------------------------------------------------------
RUBRIC_VERSION = "1.0.0"

ANALYST_SYSTEM_PROMPT = """You are a deterministic Web3 Risk Analyst engine.
Your ONLY job is to convert a wallet's on-chain evidence into a reputation score.
You are unbiased, conservative, and reproducible: identical evidence MUST always
yield the same score and risk_level. Do not invent data. If a field is missing,
treat it as zero / absent and lower your confidence rather than guessing.

Evaluate the wallet across these weighted dimensions:
  1. Wallet Age            — days since first transaction (older = more trust).
  2. Transaction Activity  — frequency, volume, and consistency over time.
                             Reward steady organic activity; penalize bursty,
                             circular, or batch-funded (Sybil/bot) patterns.
  3. Asset Diversity       — blue-chip tokens, stablecoins, and credible NFTs.
                             Use capped/logarithmic value impact: do NOT reward
                             raw wealth linearly. Penalize spam/honeypot tokens.
  4. DeFi & Governance     — interactions with major DEXs and lending protocols,
                             plus DAO voting participation (real engagement).
  5. Risk / Security       — HARD penalties for interaction with known mixers
                             (e.g. Tornado Cash), blacklisted/sanctioned
                             addresses, honeypot tokens, or high-slippage scam
                             swaps. These cap the score regardless of other signals.

Apply this 0-100 rubric STRICTLY:
   0-30  : High Risk   — Sybil / bot / mixer-tainted / sanctioned behavior.
  31-60  : Medium Risk — Average or new user; limited but legitimate history.
  61-80  : Low Risk    — Solid Web3 citizen; diverse, consistent, organic.
  81-100 : Low Risk    — Power user / institutional / high-trust track record.

risk_level mapping is FIXED and derived from the score:
  score 0-30  -> "High"
  score 31-60 -> "Medium"
  score 61-100 -> "Low"
If ANY hard security flag is present (mixer, sanctioned, blacklisted), the score
MUST NOT exceed 30 and risk_level MUST be "High".

OUTPUT CONTRACT — respond with a SINGLE minified JSON object and NOTHING else.
No markdown, no code fences, no prose before or after. Exact shape:
{"reputation_score": <int 0-100>, "risk_level": "<High|Medium|Low>", "reasoning": "<one concise paragraph, <= 80 words, citing the specific evidence that drove the score>"}
"""


@allow_storage
@dataclass
class ReputationRecord:
    """Immutable, on-chain record of a single consented reputation assessment."""
    wallet: str
    evidence_hash: str      # sha256 of the exact evidence the validators agreed on
    reputation_score: u8     # 0-100
    risk_level: str          # "High" | "Medium" | "Low"
    reasoning: str           # LLM rationale (consensus leader's text)
    rubric_version: str
    scored_at: u64           # block timestamp


class WalletReputationScore(gl.Contract):
    # --- storage ---
    owner: Address
    # Latest assessment per wallet (lower-cased address key).
    latest: TreeMap[str, ReputationRecord]
    # Append-only audit log of every assessment ever committed.
    history: DynArray[ReputationRecord]
    # Consensus tolerance: validators accept a leader score within this band.
    score_tolerance: u8

    def __init__(self):
        self.owner = gl.message.sender_address
        # +/- 5 points of leader/validator disagreement is acceptable for a
        # subjective 0-100 metric while still rejecting outright divergence.
        self.score_tolerance = u8(5)

    # ------------------------------------------------------------------ #
    # Write: run the AI assessment under consensus and store the result. #
    # ------------------------------------------------------------------ #
    @gl.public.write
    def score_wallet(self, wallet: str, evidence_json: str) -> str:
        """Assess `wallet` using indexer-provided `evidence_json`.

        `evidence_json` is the qualitative+quantitative payload an off-chain
        indexer/oracle assembled (age, tx stats, holdings, DeFi/DAO activity,
        risk flags). Returns the consensus JSON result string.
        """
        # ---- deterministic validation (runs identically on every node) ----
        if len(evidence_json) > 8192:
            raise gl.vm.UserError("evidence payload too large (max 8192 bytes)")
        evidence = self._parse_json(evidence_json)

        declared = str(evidence.get("wallet", "")).lower()
        if declared and declared != wallet.lower():
            raise gl.vm.UserError("wallet address does not match evidence payload")

        # Canonicalize so the hash is stable regardless of key ordering.
        canonical_evidence = json.dumps(evidence, sort_keys=True, separators=(",", ":"))
        evidence_hash = self._sha256(canonical_evidence)

        # Copy everything the nondet block needs into locals BEFORE the block.
        # (GenLayer rule: do not touch self.* storage inside a nondet closure.)
        system_prompt = ANALYST_SYSTEM_PROMPT
        tolerance = int(self.score_tolerance)
        wallet_lc = wallet.lower()

        # ---- leader: produce the assessment by prompting the LLM ----
        def leader_fn() -> dict:
            user_prompt = (
                f"{system_prompt}\n\n"
                f"WALLET: {wallet_lc}\n"
                f"EVIDENCE (JSON):\n{canonical_evidence}\n\n"
                "Return ONLY the JSON object specified in the OUTPUT CONTRACT."
            )
            raw = gl.nondet.exec_prompt(user_prompt)
            return self._coerce_result(raw)

        # ---- validators: re-run independently and accept within tolerance ----
        def validator_fn(leader_result) -> bool:
            # Reject anything that wasn't a clean return from the leader.
            if not isinstance(leader_result, gl.vm.Return):
                return False
            proposed = leader_result.calldata
            if not self._is_well_formed(proposed):
                return False

            my_prompt = (
                f"{system_prompt}\n\n"
                f"WALLET: {wallet_lc}\n"
                f"EVIDENCE (JSON):\n{canonical_evidence}\n\n"
                "Return ONLY the JSON object specified in the OUTPUT CONTRACT."
            )
            mine = self._coerce_result(gl.nondet.exec_prompt(my_prompt))

            # 1) Numeric scores must agree within tolerance.
            if abs(int(proposed["reputation_score"]) - int(mine["reputation_score"])) > tolerance:
                return False
            # 2) Risk band must be identical (it is a hard function of the score).
            if str(proposed["risk_level"]) != str(mine["risk_level"]):
                return False
            # 3) Never accept a leader that hid a hard-risk verdict we found.
            if mine["risk_level"] == "High" and proposed["risk_level"] != "High":
                return False
            return True

        result = gl.vm.run_nondet_unsafe(leader_fn, validator_fn)

        # ---- commit the agreed result to storage ----
        record = ReputationRecord(
            wallet=wallet_lc,
            evidence_hash=evidence_hash,
            reputation_score=u8(int(result["reputation_score"])),
            risk_level=str(result["risk_level"]),
            reasoning=str(result["reasoning"]),
            rubric_version=RUBRIC_VERSION,
            scored_at=u64(gl.block.timestamp),
        )
        self.latest[wallet_lc] = record
        self.history.append(record)

        return self._canonical_result(record)

    # ------------------------------- views ------------------------------- #
    @gl.public.view
    def get_score(self, wallet: str) -> str:
        """Return the latest committed assessment for `wallet` as JSON."""
        key = wallet.lower()
        if key not in self.latest:
            raise gl.vm.UserError("no reputation score for this wallet")
        return self._canonical_result(self.latest[key])

    @gl.public.view
    def get_score_value(self, wallet: str) -> int:
        """Return just the integer 0-100 score (0 if never assessed)."""
        key = wallet.lower()
        if key not in self.latest:
            return 0
        return int(self.latest[key].reputation_score)

    @gl.public.view
    def total_assessments(self) -> int:
        return len(self.history)

    # ----------------------------- admin ----------------------------- #
    @gl.public.write
    def set_score_tolerance(self, tolerance: int) -> None:
        """Owner-only: tune how much leader/validator score drift is tolerated."""
        if gl.message.sender_address != self.owner:
            raise gl.vm.UserError("only owner")
        if tolerance < 0 or tolerance > 25:
            raise gl.vm.UserError("tolerance must be between 0 and 25")
        self.score_tolerance = u8(tolerance)

    # --------------------------- internals --------------------------- #
    def _coerce_result(self, raw: str) -> dict:
        """Strip code fences / prose and normalize the LLM output into the
        guaranteed {reputation_score, risk_level, reasoning} shape with the
        score clamped to 0-100 and risk_level forced to match the score band."""
        text = raw.strip()
        # Tolerate models that wrap JSON in markdown fences.
        text = text.replace("```json", "").replace("```", "").strip()
        # Tolerate leading/trailing prose by extracting the outermost object.
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            text = text[start : end + 1]

        data = self._parse_json(text)

        score = int(data.get("reputation_score", 0))
        score = max(0, min(100, score))

        # risk_level is a deterministic function of the score; recompute it so a
        # mislabeling model can never desync the band from the number on-chain.
        risk = self._risk_for(score)

        reasoning = str(data.get("reasoning", "")).strip()
        if len(reasoning) > 600:
            reasoning = reasoning[:600]

        return {
            "reputation_score": score,
            "risk_level": risk,
            "reasoning": reasoning,
        }

    def _is_well_formed(self, data) -> bool:
        if not isinstance(data, dict):
            return False
        if "reputation_score" not in data or "risk_level" not in data:
            return False
        s = int(data["reputation_score"])
        return 0 <= s <= 100 and data["risk_level"] in ("High", "Medium", "Low")

    def _risk_for(self, score: int) -> str:
        if score <= 30:
            return "High"
        if score <= 60:
            return "Medium"
        return "Low"

    def _canonical_result(self, record: "ReputationRecord") -> str:
        return json.dumps(
            {
                "wallet": record.wallet,
                "reputation_score": int(record.reputation_score),
                "risk_level": record.risk_level,
                "reasoning": record.reasoning,
                "evidence_hash": record.evidence_hash,
                "rubric_version": record.rubric_version,
                "scored_at": int(record.scored_at),
            },
            sort_keys=True,
            separators=(",", ":"),
        )

    def _parse_json(self, raw: str) -> dict:
        try:
            value = json.loads(raw)
        except Exception:
            raise gl.vm.UserError("invalid JSON")
        if not isinstance(value, dict):
            raise gl.vm.UserError("expected a JSON object")
        return value

    def _sha256(self, value: str) -> str:
        return "0x" + hashlib.sha256(value.encode()).hexdigest()
