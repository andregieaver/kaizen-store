import type { BrowserContext, WebSocketRoute } from "@playwright/test";

/**
 * A stand-in for Supabase Realtime's broadcast channels (D989), between the browsers of one spec: each context's sockets to
 * `/realtime/v1/websocket` are answered here, in the client's own protocol (Phoenix, vsn 2.0.0: text frames
 * `[join_ref, ref, topic, event, payload]` for joining and the heartbeat; a broadcast pushed as a binary frame of kind 3 and delivered as
 * kind 4), and a broadcast reaches every other socket joined to its topic, as `broadcast: { self: false }` asks. Nothing of the app's
 * changes: its client talks to this as it would to Supabase. Also keeps what was sent, by event, for a spec to read.
 */
export function realtimeRelay() {
  const joined = new Map<WebSocketRoute, Set<string>>();
  const heard: { topic: string; event: string; payload: unknown }[] = [];

  const relay = (from: WebSocketRoute, topic: string, event: string, body: Buffer, encoding: number) => {
    const t = Buffer.from(topic);
    const e = Buffer.from(event);
    const frame = Buffer.concat([Buffer.from([4, t.length, e.length, 0, encoding]), t, e, body]);
    for (const [socket, topics] of joined) if (socket !== from && topics.has(topic)) socket.send(frame);
    try {
      heard.push({ topic, event, payload: encoding === 1 ? JSON.parse(body.toString()) : null });
    } catch {
      // Not JSON: kept without its payload.
    }
  };

  const answer = (ws: WebSocketRoute) => {
    joined.set(ws, new Set());
    ws.onClose(() => joined.delete(ws));
    ws.onMessage((message) => {
      if (typeof message !== "string") {
        // A broadcast pushed: kind, then the lengths of join ref, ref, topic, event and metadata, the payload's encoding, then each.
        const kind = message[0];
        if (kind !== 3) return;
        const [joinRef, ref, topicLength, eventLength, metaLength, encoding] = [message[1], message[2], message[3], message[4], message[5], message[6]];
        let at = 7 + joinRef + ref;
        const topic = message.subarray(at, at + topicLength).toString();
        at += topicLength;
        const event = message.subarray(at, at + eventLength).toString();
        at += eventLength + metaLength;
        relay(ws, topic, event, message.subarray(at), encoding);
        return;
      }
      const [joinRef, ref, topic, event, payload] = JSON.parse(message) as [string | null, string | null, string, string, Record<string, unknown>];
      const reply = (response: Record<string, unknown>) => ws.send(JSON.stringify([joinRef, ref, topic, "phx_reply", { status: "ok", response }]));
      if (event === "phx_join") {
        joined.get(ws)?.add(topic);
        reply({ postgres_changes: [] });
      } else if (event === "phx_leave") {
        joined.get(ws)?.delete(topic);
        reply({});
      } else if (event === "heartbeat") reply({});
      else if (event === "broadcast" && typeof payload?.event === "string") {
        relay(ws, topic, payload.event, Buffer.from(JSON.stringify(payload.payload ?? {})), 1);
      }
    });
  };

  return {
    /** Answers the context's realtime sockets here (before its pages open). */
    attach: (context: BrowserContext) => context.routeWebSocket(/\/realtime\/v1\/websocket/, answer),
    /** The broadcasts relayed so far, of one event. */
    sent: (event: string) => heard.filter((message) => message.event === event),
  };
}
