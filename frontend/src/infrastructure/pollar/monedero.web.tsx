// Web preview: Pollar's native SDK is not used here; always plan B (device key).
import React, { createContext, useContext } from "react";

import { deviceMonedero, type MonederoApi } from "./deviceMonedero";

export type { MonederoApi } from "./deviceMonedero";

const Ctx = createContext<MonederoApi>(deviceMonedero);

export function useMonedero(): MonederoApi {
  return useContext(Ctx);
}

export function MonederoProvider({ children }: { children: React.ReactNode }) {
  return <Ctx.Provider value={deviceMonedero}>{children}</Ctx.Provider>;
}
