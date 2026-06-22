# SoulRank API

## `GET /api/score/:address`

Returns the latest SoulRank result and compact score history.

## `GET /api/tier/:address`

Returns a compact tier payload for access control:

```json
{
  "wallet": "0x...",
  "tier": "Gold",
  "score": 742,
  "minted": true,
  "tokenId": "123",
  "lastUpdated": "2026-06-21T00:00:00.000Z"
}
```

## `GET /api/sybil-risk/:address`

Returns the current Sybil-risk review:

```json
{
  "wallet": "0x...",
  "sybilRisk": "Low",
  "confidence": 0.91,
  "flags": [],
  "evidenceHash": "ipfs://...",
  "lastUpdated": "2026-06-21T00:00:00.000Z"
}
```

## `POST /api/refresh/:address`

Runs indexing, scoring, GenLayer review, metadata storage, and optional demo mint.

```json
{
  "mint": true
}
```

## `GET /api/metadata/:wallet`

Returns ERC-721 metadata:

```json
{
  "name": "SoulRank Passport 0x1234...abcd",
  "image": "data:image/svg+xml;utf8,...",
  "attributes": [],
  "soulbound": true,
  "score": 742,
  "tier": "Gold"
}
```

## `GET /api/verify/:address`

Returns a minimal integration payload:

```json
{
  "wallet": "0x...",
  "valid": true,
  "minted": true,
  "tier": "Gold",
  "score": 742,
  "sybilRisk": "Low",
  "tokenId": "123",
  "metadataUri": "ipfs://...",
  "evidenceHash": "ipfs://...",
  "lastUpdated": "2026-06-21T00:00:00.000Z"
}
```

## SDK Shape

```ts
import {
  getWalletScore,
  getWalletTier,
  getSybilRisk,
  verifySoulRank
} from "@/lib/sdk";

const score = await getWalletScore(address);
const tier = await getWalletTier(address);
const risk = await getSybilRisk(address);
const verification = await verifySoulRank(address);
```
