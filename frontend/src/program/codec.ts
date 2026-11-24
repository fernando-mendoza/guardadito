// Minimal Borsh writer/reader (little-endian), no TextEncoder dependency.
import bs58 from "bs58";

export function utf8Encode(s: string): Uint8Array {
  const out: number[] = [];
  for (const ch of s) {
    let c = ch.codePointAt(0) ?? 0;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else {
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      c = 0;
    }
  }
  return new Uint8Array(out);
}

export function utf8Decode(b: Uint8Array): string {
  let s = "";
  let i = 0;
  while (i < b.length) {
    const c = b[i++];
    if (c < 0x80) s += String.fromCodePoint(c);
    else if (c < 0xe0) s += String.fromCodePoint(((c & 31) << 6) | (b[i++] & 63));
    else if (c < 0xf0) s += String.fromCodePoint(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
    else s += String.fromCodePoint(((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
  }
  return s;
}

export function u64le(v: bigint): Uint8Array {
  const out = new Uint8Array(8);
  let x = BigInt.asUintN(64, v);
  for (let i = 0; i < 8; i++) {
    out[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return out;
}

export class Writer {
  private parts: number[] = [];
  bytes(b: Uint8Array) {
    for (const x of b) this.parts.push(x);
    return this;
  }
  u8(v: number) {
    this.parts.push(v & 0xff);
    return this;
  }
  u32(v: number) {
    for (let i = 0; i < 4; i++) this.parts.push((v >>> (8 * i)) & 0xff);
    return this;
  }
  u64(v: bigint) {
    return this.bytes(u64le(v));
  }
  i64(v: bigint) {
    return this.bytes(u64le(BigInt.asUintN(64, v)));
  }
  string(s: string) {
    const b = utf8Encode(s);
    this.u32(b.length);
    return this.bytes(b);
  }
  toBytes(): Uint8Array {
    return new Uint8Array(this.parts);
  }
}

export class Reader {
  constructor(
    private b: Uint8Array,
    public offset = 0,
  ) {}
  u8(): number {
    return this.b[this.offset++];
  }
  bool(): boolean {
    return this.u8() !== 0;
  }
  u32(): number {
    let v = 0;
    for (let i = 0; i < 4; i++) v += this.b[this.offset + i] * 2 ** (8 * i);
    this.offset += 4;
    return v;
  }
  i32(): number {
    const v = this.u32();
    return v >= 2 ** 31 ? v - 2 ** 32 : v;
  }
  u64(): bigint {
    let v = 0n;
    for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(this.b[this.offset + i]);
    this.offset += 8;
    return v;
  }
  i64(): bigint {
    return BigInt.asIntN(64, this.u64());
  }
  pubkey(): string {
    const s = bs58.encode(this.b.slice(this.offset, this.offset + 32));
    this.offset += 32;
    return s;
  }
  string(): string {
    const len = this.u32();
    const s = utf8Decode(this.b.slice(this.offset, this.offset + len));
    this.offset += len;
    return s;
  }
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
