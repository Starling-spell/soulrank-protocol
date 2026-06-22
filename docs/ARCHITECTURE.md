# SoulRank Protocol Architecture

SoulRank is a Web3 reputation prototype that mints one locked dynamic SBT per wallet and refreshes its reputation through wallet evidence, weighted scoring, and GenLayer consensus review.

## Runtime Flow

1. A wallet connects or enters an address.
2. The indexer normalizes wallet evidence across age, balances, NFTs, activity, DeFi, DAO, social proof, Gitcoin-style proof, and anti-abuse signals.
3. The scoring model creates a 0-1000 weighted score.
4. The GenLayer validator reviews ambiguous judgment calls, including Sybil risk and NFT spam.
5. Metadata is generated with score attributes and a tier-specific dynamic SVG passport.
6. The SBT metadata URI is updated by a trusted updater or GenLayer bridge.

## Prototype Components

- `app/api/score/[address]`: latest score, history, and GenLayer decision.
- `app/api/tier/[address]`: compact tier and score response for dApp gates.
- `app/api/sybil-risk/[address]`: current Sybil-risk classification, confidence, and flags.
- `app/api/refresh/[address]`: re-indexes evidence, runs review, and mints in demo mode.
- `app/api/metadata/[wallet]`: ERC-721 metadata with dynamic image.
- `app/api/leaderboard`: top wallets by total score and category scores.
- `app/api/verify/[address]`: dApp-friendly verification response.
- `contracts/solidity/SoulRankSBT.sol`: ERC-721-compatible, ERC-5192-style locked SBT.
- `contracts/solidity/ScoreRegistry.sol`: latest score and historical score store.
- `contracts/genlayer/soulrank_validator.py`: GenLayer intelligent contract sketch.

## Scoring Weights

| Category | Weight |
| --- | ---: |
| Wallet age | 15% |
| Transaction activity | 15% |
| NFT holdings | 20% |
| NFT holding age | 10% |
| Balance/assets | 10% |
| DeFi usage | 10% |
| DAO/governance | 7% |
| Social/identity | 5% |
| Gitcoin-style proofs | 5% |
| Sybil resistance | 3% |

Balances use logarithmic scaling so wealth alone cannot dominate. Spam NFTs, circular transfers, suspicious funding clusters, and sudden activity spikes reduce the score and can increase Sybil risk.

## Production Adapters

The current indexer uses deterministic demo evidence so the app runs without API keys. Replace `collectWalletEvidence` in `lib/indexer.ts` with chain adapters for Ethereum, Base, Arbitrum, Optimism, Polygon, Zora, Snapshot, ENS, Gitcoin-style proof APIs, and NFT marketplace data.
