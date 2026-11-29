import { describe, expect, it } from "vitest";

import { parseBlockhashAnswer } from "../../frontend/src/infrastructure/solana/freshBlockhash";

// The blockhash read made inside the wallet session must never break the signature: anything that
// is not a well-formed answer means "keep the blockhash you already had".
describe("blockhash renovado dentro de la sesión", () => {
  const ok = { jsonrpc: "2.0", id: 1, result: { context: { slot: 1 }, value: { blockhash: "5VX5ReNPcHNCdUTj6aiJNfGVZKxhpb445YnKhjGSEPLC", lastValidBlockHeight: 515000000 } } };

  it("lee una respuesta bien formada", () => {
    expect(parseBlockhashAnswer(JSON.stringify(ok))).toEqual({ blockhash: "5VX5ReNPcHNCdUTj6aiJNfGVZKxhpb445YnKhjGSEPLC", lastValidBlockHeight: 515000000 });
  });

  it("un error del RPC no da blockhash", () => {
    expect(parseBlockhashAnswer(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: 429, message: "Too many requests" } }))).toBeNull();
  });

  it("texto que no es JSON, vacío o con campos de otro tipo no da blockhash", () => {
    expect(parseBlockhashAnswer("<html>429</html>")).toBeNull();
    expect(parseBlockhashAnswer("")).toBeNull();
    expect(parseBlockhashAnswer(JSON.stringify({ result: { value: { blockhash: 7, lastValidBlockHeight: 1 } } }))).toBeNull();
    expect(parseBlockhashAnswer(JSON.stringify({ result: { value: { blockhash: "5VX5ReNPcHNCdUTj6aiJNfGVZKxhpb445YnKhjGSEPLC", lastValidBlockHeight: "1" } } }))).toBeNull();
    expect(parseBlockhashAnswer(JSON.stringify({ result: { value: { blockhash: "corto", lastValidBlockHeight: 1 } } }))).toBeNull();
  });
});
