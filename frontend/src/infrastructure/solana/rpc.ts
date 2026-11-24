import "@/src/polyfills";

import { Connection } from "@solana/web3.js";

import { config } from "../config";

let conn: Connection | null = null;

export function connection(): Connection {
  if (!conn) conn = new Connection(config.rpcUrl, { commitment: "confirmed", wsEndpoint: config.wsUrl });
  return conn;
}
