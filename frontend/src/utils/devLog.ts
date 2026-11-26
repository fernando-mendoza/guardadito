// Development console lines with the time of day: the dev server prints none, and the order of
// two lines seconds apart is what tells a cause from a consequence. Nothing is written in a release.
// Pure TypeScript: also imported by code that is unit-tested from anchor/tests.
declare const __DEV__: boolean | undefined;

export const isDev = (): boolean => typeof __DEV__ !== "undefined" && !!__DEV__;

export function devLog(tag: string, message: string): void {
  if (!isDev()) return;
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  console.warn(`${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} [${tag}] ${message}`);
}
