import * as Crypto from "expo-crypto";

/** A fresh key per save attempt; the unique index blocks duplicate submits. */
export function newIdempotencyKey(): string {
  return Crypto.randomUUID();
}
