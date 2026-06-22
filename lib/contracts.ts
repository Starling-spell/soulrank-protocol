export const SOULRANK_SBT_ABI = [
  {
    type: "function",
    name: "mintSoulRank",
    stateMutability: "nonpayable",
    inputs: [{ name: "wallet", type: "address" }],
    outputs: [{ name: "tokenId", type: "uint256" }]
  },
  {
    type: "function",
    name: "updateMetadata",
    stateMutability: "nonpayable",
    inputs: [
      { name: "wallet", type: "address" },
      { name: "metadataURI", type: "string" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "getTokenId",
    stateMutability: "view",
    inputs: [{ name: "wallet", type: "address" }],
    outputs: [{ name: "", type: "uint256" }]
  },
  {
    type: "function",
    name: "getScore",
    stateMutability: "view",
    inputs: [{ name: "wallet", type: "address" }],
    outputs: [{ name: "", type: "uint16" }]
  },
  {
    type: "function",
    name: "lockTransfer",
    stateMutability: "pure",
    inputs: [],
    outputs: []
  }
] as const;

export const SCORE_REGISTRY_ABI = [
  {
    type: "function",
    name: "submitScoreResult",
    stateMutability: "nonpayable",
    inputs: [
      { name: "wallet", type: "address" },
      {
        name: "result",
        type: "tuple",
        components: [
          { name: "score", type: "uint16" },
          { name: "tier", type: "string" },
          { name: "sybilRisk", type: "string" },
          { name: "confidenceBps", type: "uint16" },
          { name: "evidenceHash", type: "string" },
          { name: "metadataURI", type: "string" },
          { name: "genLayerTxHash", type: "bytes32" },
          { name: "metadataUpdateAllowed", type: "bool" },
          { name: "updatedAt", type: "uint64" }
        ]
      }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "getLatestScore",
    stateMutability: "view",
    inputs: [{ name: "wallet", type: "address" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "score", type: "uint16" },
          { name: "tier", type: "string" },
          { name: "sybilRisk", type: "string" },
          { name: "confidenceBps", type: "uint16" },
          { name: "evidenceHash", type: "string" },
          { name: "metadataURI", type: "string" },
          { name: "genLayerTxHash", type: "bytes32" },
          { name: "metadataUpdateAllowed", type: "bool" },
          { name: "updatedAt", type: "uint64" }
        ]
      }
    ]
  }
] as const;
