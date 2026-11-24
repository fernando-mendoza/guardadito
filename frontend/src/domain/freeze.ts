// Replica of is_frozen() in the program.
export function isFrozen(now: bigint, frozenUntil: bigint): boolean {
  return now < frozenUntil;
}
