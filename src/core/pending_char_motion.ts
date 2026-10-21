import type { CharMotion } from "./char_motion";

// Vim keeps keys of an incomplete command (counts included) in inputState.keyBuffer.
// "f" / "2f" waiting for its target character is the only shape that ends in f|F|t|T.
const PENDING_CHAR_MOTION = /^\d*([fFtT])$/;

export function pendingCharMotion(keyBuffer: readonly string[]): CharMotion | null {
  const match = PENDING_CHAR_MOTION.exec(keyBuffer.join(""));
  return (match?.[1] as CharMotion | undefined) ?? null;
}
