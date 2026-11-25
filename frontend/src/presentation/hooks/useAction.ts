import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useCallback, useState } from "react";
import { Platform } from "react-native";

import { describeError, translateError, UserError, type Role } from "@/src/domain/errors";

import { useToast } from "../components/Toast";

// Runs a signed action: busy state, error toast in Spanish, refresh of all queries.
export function useAction(role: Role) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const qc = useQueryClient();

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, successMessage?: string): Promise<T | undefined> => {
      setBusy(true);
      try {
        const result = await fn();
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        if (successMessage) toast.show(successMessage, "success");
        qc.invalidateQueries();
        // The RPC is several servers: the one that answers the first refresh may not have the
        // transaction yet. Ask once more a moment later.
        setTimeout(() => qc.invalidateQueries(), 2_500);
        return result;
      } catch (e) {
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        if (__DEV__ && !(e instanceof UserError)) console.warn(`[action:${role}] ${describeError(e)}`);
        toast.show(translateError(e, role), "error");
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [qc, role, toast],
  );

  return { busy, run };
}
