import { createClient } from "npm:@supabase/supabase-js@2";

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";

type NotificationRecord = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
};

type RequestBody = {
  notificationId?: string;
  record?: NotificationRecord;
};

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Missing Supabase env" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const payload = (await request.json().catch(() => ({}))) as RequestBody;
  const nowIso = new Date().toISOString();

  let notifications: NotificationRecord[] = [];
  if (payload.record?.id) {
    // Atomically claim the row so duplicate triggers (Webhook + app invoke) never double-send.
    const { data, error } = await supabase
      .from("notifications")
      .update({ push_sent_at: nowIso })
      .eq("id", payload.record.id)
      .is("push_sent_at", null)
      .select("id,user_id,title,body,data");
    if (error) {
      console.error("Failed to claim notification by record id:", error.message);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    notifications = (data ?? []) as NotificationRecord[];
  } else if (payload.notificationId) {
    const { data, error } = await supabase
      .from("notifications")
      .update({ push_sent_at: nowIso })
      .eq("id", payload.notificationId)
      .is("push_sent_at", null)
      .select("id,user_id,title,body,data");
    if (error) {
      console.error("Failed to claim notification by id:", error.message);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    notifications = (data ?? []) as NotificationRecord[];
  } else {
    // Fallback for direct post-RPC invocation: dispatch latest unsent unread notifications from the last 60s.
    const cutoffIso = new Date(Date.now() - 60_000).toISOString();
    const { data: candidates, error: candidateError } = await supabase
      .from("notifications")
      .select("id")
      .is("read_at", null)
      .is("push_sent_at", null)
      .gte("created_at", cutoffIso)
      .order("created_at", { ascending: false })
      .limit(20);
    if (candidateError) {
      console.error("Failed to fetch unsent notifications:", candidateError.message);
      return new Response(JSON.stringify({ error: candidateError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    const candidateIds = (candidates ?? []).map((row) => row.id as string);
    if (candidateIds.length > 0) {
      const { data, error } = await supabase
        .from("notifications")
        .update({ push_sent_at: nowIso })
        .in("id", candidateIds)
        .is("push_sent_at", null)
        .select("id,user_id,title,body,data");
      if (error) {
        console.error("Failed to claim unsent notifications:", error.message);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      notifications = (data ?? []) as NotificationRecord[];
    }
  }

  if (notifications.length === 0) {
    return new Response(JSON.stringify({ sent: 0, deduplicated: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const claimedIds = notifications.map((item) => item.id);
  const userIds = [...new Set(notifications.map((item) => item.user_id))];
  const { data: tokenRows, error: tokenError } = await supabase
    .from("user_push_tokens")
    .select("user_id,expo_push_token")
    .in("user_id", userIds);

  if (tokenError) {
    console.error("Failed to fetch push tokens:", tokenError.message);
    await supabase
      .from("notifications")
      .update({ push_sent_at: null })
      .in("id", claimedIds);
    return new Response(JSON.stringify({ error: tokenError.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const tokensByUser = new Map<string, string[]>();
  for (const row of tokenRows ?? []) {
    const existing = tokensByUser.get(row.user_id) ?? [];
    existing.push(row.expo_push_token);
    tokensByUser.set(row.user_id, existing);
  }

  const messages = notifications.flatMap((notification) =>
    (tokensByUser.get(notification.user_id) ?? []).map((to) => ({
      to,
      sound: "default",
      title: notification.title,
      body: notification.body,
      data: notification.data ?? {},
    })),
  );

  if (messages.length === 0) {
    return new Response(JSON.stringify({ sent: 0 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const response = await fetch(EXPO_PUSH_ENDPOINT, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(messages),
  });

  const resultText = await response.text();
  if (!response.ok) {
    console.error("Expo push failed:", response.status, resultText);
    await supabase
      .from("notifications")
      .update({ push_sent_at: null })
      .in("id", claimedIds);
  }
  return new Response(resultText, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
});
