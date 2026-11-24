// Must be imported before any Solana code (first line of app/_layout.tsx).
import "react-native-get-random-values";
import { Buffer } from "buffer";

const g = globalThis as unknown as { Buffer?: typeof Buffer };
if (!g.Buffer) g.Buffer = Buffer;
