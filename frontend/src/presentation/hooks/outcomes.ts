import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

import { unseenOutcomes } from "@/src/domain/request";
import { storage } from "@/src/utils/storage";

import { useNow, useRequests } from "./queries";

const keyFor = (vault: string) => `seen-request-outcomes-${vault}`;
const MAX_REMEMBERED = 60;

// The guardian's answers the protegido has not seen yet. "Seen" is remembered on the phone.
export function useRequestOutcomes(vault: string | null | undefined) {
  const requests = useRequests(vault).data;
  const now = useNow(30_000);
  const [seen, setSeen] = useState<string[] | null>(null);

  useEffect(() => {
    if (!vault) return;
    let alive = true;
    storage.getItem(keyFor(vault), "[]").then((raw) => {
      if (!alive) return;
      try {
        setSeen(JSON.parse(raw ?? "[]") as string[]);
      } catch {
        setSeen([]);
      }
    });
    return () => {
      alive = false;
    };
  }, [vault]);

  const outcomes = useMemo(() => (seen && requests ? unseenOutcomes(requests, seen, now) : []), [seen, requests, now]);

  // A buzz when an answer arrives while she is looking at the screen.
  const newest = outcomes[0]?.id.toString();
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (newest && newest !== last.current && Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    last.current = newest;
  }, [newest]);

  const dismiss = useCallback(
    (id: bigint) => {
      if (!vault) return;
      setSeen((prev) => {
        const next = [...(prev ?? []), id.toString()].slice(-MAX_REMEMBERED);
        void storage.setItem(keyFor(vault), JSON.stringify(next));
        return next;
      });
    },
    [vault],
  );

  return { outcomes, dismiss };
}
