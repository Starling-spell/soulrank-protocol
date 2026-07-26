# SoulRank Protocol

SoulRank Protocol is a decentralized wallet reputation passport: a non-transferable dynamic SBT, weighted reputation scoring, real GenLayer AI consensus validation, dynamic NFT metadata, wallet dashboard, leaderboard, and developer API.

## Features

- Next.js dashboard with wallet connect, demo wallet analysis, mint/refresh flow, badges, score breakdown, evidence trail, and leaderboard.
- Weighted 0-1000 scoring model across wallet age, transactions, NFTs, holding duration, balances, DeFi, DAO, social proof, Gitcoin-style proof, and Sybil resistance.
- Dynamic ERC-721 metadata and tier-specific SVG passport image.
- Demo IPFS metadata URI generation with optional Pinata support through `PINATA_JWT` and `PINATA_API_URL`.
- ERC-721-compatible soulbound SBT contract with transfers and approvals disabled.
- Score registry contract with latest score, history, evidence hash, GenLayer tx hash, timestamp, and validity checks.
- GenLayer intelligent contract for wallet score review under validator consensus.
- Bearer-protected server relay endpoints so public callers cannot spend shared signer funds.
- Production health endpoint at `/api/health`.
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

The included indexer currently produces deterministic demonstration evidence. Do not represent this evidence as independently verified production data. Before a mainnet launch, connect `lib/indexer.ts` to chain RPC providers and signed/traceable NFT, governance, identity, and DeFi sources.

Authoritative decisions never fall back to local scoring: configure `GENLAYER_PRIVATE_KEY` and `GENLAYER_CONTRACT_ADDRESS`. Server-funded refresh and Base mint routes are disabled unless `RELAYER_API_SECRET` is configured, and callers must send `Authorization: Bearer <secret>`. Keep this token server-side. Use `/api/health` for deployment readiness checks.
