# Deploy the `guardadito` program to Solana devnet

The app reads the program address from `EXPO_PUBLIC_PROGRAM_ID` (frontend `.env`).
The current build uses `4RocL5MnNzWGMT2e87w3eVLa2CWbd4BxR6h6CUKng265`.

## Option A — keep the same program ID (recommended)

1. Fund the deployer wallet `6Woeb3fgCEiXqfPUoofQx31rsu5ZHVJ2Jxf6XSFGGQf` with **2 SOL** at https://faucet.solana.com (select *Devnet*).
2. Ask the agent to run: `anchor deploy --provider.cluster devnet` from `/app/anchor`.
   No app change is needed: the ID already matches.

## Option B — deploy from your own machine

```bash
# Anchor 1.2.x + Solana CLI (Agave) installed
cd anchor
anchor keys sync          # writes YOUR program ID into lib.rs and Anchor.toml
anchor build
solana config set --url devnet
anchor deploy --provider.cluster devnet
```

Then send the new program ID to the agent so it updates `EXPO_PUBLIC_PROGRAM_ID`
(and the IDL-derived client in `frontend/src/program/` stays valid: the instruction
layout does not depend on the ID).

## After deploying

- Test USDC: https://faucet.circle.com → *Solana Devnet* → paste the guardian wallet address.
- Test SOL for the guardian wallet: https://faucet.solana.com.
- Local program tests (no network): `cd anchor && pnpm vitest run` (38 tests).
