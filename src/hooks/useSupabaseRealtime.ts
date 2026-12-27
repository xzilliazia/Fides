import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { getSupabaseClient } from "../services/supabase";

const DEFAULT_DEBOUNCE_MS = 200;

export interface RealtimeTableSpec {
  table: string;
  filter?: string;
  event?: "*" | "INSERT" | "UPDATE" | "DELETE";
}

export interface UseSupabaseRealtimeOptions {
  channelName: string;
  tables: readonly RealtimeTableSpec[];
  onSync: () => void;
  enabled?: boolean;
  debounceMs?: number;
}

function serializeTables(tables: readonly RealtimeTableSpec[]): string {
  return tables
    .map((spec) => `${spec.table}:${spec.event ?? "*"}:${spec.filter ?? ""}`)
    .join("|");
}

function parseTables(tablesKey: string): RealtimeTableSpec[] {
  if (!tablesKey) return [];
  return tablesKey.split("|").map((entry) => {
    const firstColon = entry.indexOf(":");
    const secondColon = entry.indexOf(":", firstColon + 1);
    const table = entry.slice(0, firstColon);
    const event = entry.slice(firstColon + 1, secondColon) as RealtimeTableSpec["event"];
    const filter = entry.slice(secondColon + 1);
    return filter ? { table, event, filter } : { table, event };
  });
}

/**
 * Subscribes to Supabase Realtime changes for one or more tables and also syncs on app resume.
 * Bursts of events are debounced into a single callback invocation.
 */
export function useSupabaseRealtime({
  channelName,
  tables,
  onSync,
  enabled = true,
  debounceMs = DEFAULT_DEBOUNCE_MS,
}: UseSupabaseRealtimeOptions): void {
  const onSyncRef = useRef(onSync);
  const tablesKey = serializeTables(tables);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled || !tablesKey) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        onSyncRef.current();
      }, debounceMs);
    };

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        scheduleSync();
      }
    });

    let client: ReturnType<typeof getSupabaseClient> | null = null;
    try {
      client = getSupabaseClient();
    } catch {
      return () => {
        if (timer) clearTimeout(timer);
        appStateSub.remove();
      };
    }

    const channel = client.channel(channelName);
    for (const spec of parseTables(tablesKey)) {
      channel.on(
        "postgres_changes",
        {
          event: spec.event ?? "*",
          schema: "public",
          table: spec.table,
          ...(spec.filter ? { filter: spec.filter } : {}),
        },
        scheduleSync,
      );
    }
    channel.subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      appStateSub.remove();
      void client?.removeChannel(channel);
    };
  }, [channelName, tablesKey, enabled, debounceMs]);
}
