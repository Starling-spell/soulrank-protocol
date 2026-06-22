import { createHash } from "node:crypto";

export interface StoredMetadata {
  uri: string;
  provider: "pinata" | "local-demo";
  hash: string;
}

export async function storeMetadataJson(payload: unknown): Promise<StoredMetadata> {
  const body = JSON.stringify(payload);
  const hash = createHash("sha256").update(body).digest("hex");

  if (process.env.PINATA_JWT && process.env.PINATA_API_URL) {
    const response = await fetch(process.env.PINATA_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PINATA_JWT}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        pinataContent: payload,
        pinataMetadata: {
          name: `soulrank-${hash.slice(0, 12)}`
        }
      })
    });

    if (response.ok) {
      const data = (await response.json()) as { IpfsHash?: string };
      if (data.IpfsHash) {
        return {
          uri: `ipfs://${data.IpfsHash}`,
          provider: "pinata",
          hash
        };
      }
    }
  }

  return {
    uri: `ipfs://soulrank-demo/${hash}`,
    provider: "local-demo",
    hash
  };
}
