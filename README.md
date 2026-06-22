# SoulRank Protocol

SoulRank Protocol is a working prototype for a decentralized wallet reputation passport: a non-transferable dynamic SBT, weighted reputation scoring, GenLayer-style AI consensus validation, dynamic NFT metadata, wallet dashboard, leaderboard, and developer API.

## Features

- Next.js dashboard with wallet connect, demo wallet analysis, mint/refresh flow, badges, score breakdown, evidence trail, and leaderboard.
- Weighted 0-1000 scoring model across wallet age, transactions, NFTs, holding duration, balances, DeFi, DAO, social proof, Gitcoin-style proof, and Sybil resistance.
- Dynamic ERC-721 metadata and tier-specific SVG passport image.
- Demo IPFS metadata URI generation with optional Pinata support through `PINATA_JWT` and `PINATA_API_URL`.
- ERC-721-compatible soulbound SBT contract with transfers and approvals disabled.
- Score registry contract with latest score, history, evidence hash, GenLayer tx hash, timestamp, and validity checks.
- GenLayer intelligent contract sketch for wallet score review and validator equivalence.
- Developer API and SDK helpers for score, tier, Sybil risk, and verification checks.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Scripts

- `npm run dev`: start the Next.js development server.
- `npm run build`: build the app.
- `npm run typecheck`: run TypeScript checks.

## Project Layout

```text
app/api                  API routes for scores, metadata, verification, leaderboard
components/SoulRankApp.tsx
lib/indexer.ts           Wallet evidence collector with demo fallback
lib/scoring.ts           Weighted scoring and anti-abuse logic
lib/genlayer.ts          GenLayer review adapter
lib/metadata.ts          Dynamic NFT metadata and SVG renderer
lib/sdk.ts               dApp integration helpers
contracts/solidity       SoulRank SBT and ScoreRegistry
contracts/genlayer       GenLayer validator contract
docs                     Architecture and API notes
```

## Production Notes

The prototype uses deterministic demo wallet evidence so it can run without API keys. For production, connect `lib/indexer.ts` to chain RPC providers, NFT marketplace APIs, Snapshot, ENS, Gitcoin Passport-compatible attestations, Farcaster or Lens proof sources, and DeFi protocol indexers. The trusted updater should only accept GenLayer-approved score results before calling the SBT metadata update.
