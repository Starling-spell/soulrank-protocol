import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Protect server-funded relay operations with a server-only bearer secret. */
export function authorizeRelay(request: Request): boolean {
  const secret = (process.env.RELAYER_API_SECRET ?? "").trim();
  if (!secret) return false;

  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return false;

  const supplied = authorization.slice("Bearer ".length).trim();
  return Boolean(supplied) && timingSafeEqual(digest(supplied), digest(secret));
}

export function relayAuthError() {
  const configured = Boolean((process.env.RELAYER_API_SECRET ?? "").trim());
  return {
    error: configured ? "Unauthorized relay request" : "Relay API is disabled",
    status: configured ? 401 : 503
  };
}
