import { NextRequest, NextResponse } from 'next/server';
import { broadcastState, buildSnapshot } from '@/lib/party';
import { subscribe, type HubEvent } from '@/lib/party-hub';
import { requirePartyMember } from '@/lib/party-route';

export const dynamic = 'force-dynamic';

const HEARTBEAT_MS = 10_000;

// GET: a Server-Sent Events stream of the room: "state" (the whole room, on
// every change), "chat" (one message), "removed" and "closed". A "ping" with
// the server clock goes out every 10 seconds so the browser can tell a quiet
// room from a dead connection.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePartyMember(id);
  if (actor instanceof NextResponse) return actor;

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          close();
        }
      };
      const close = () => {
        if (closed) return;
        closed = true;
        unsubscribe?.();
        if (heartbeat) clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          // already closed
        }
        // Tell the others this person went offline.
        broadcastState(id).catch(() => {});
      };

      unsubscribe = subscribe(id, actor.member.id, (event: HubEvent, data: unknown) => {
        send(event, data);
        if (event === 'removed' || event === 'closed') close();
      });
      request.signal.addEventListener('abort', close);
      heartbeat = setInterval(() => send('ping', { serverNow: Date.now() }), HEARTBEAT_MS);

      // First the room as it is now (to this browser), then tell everyone
      // that this person is here.
      send('state', await buildSnapshot(actor.party));
      broadcastState(id).catch(() => {});
    },
    cancel() {
      closed = true;
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
      broadcastState(id).catch(() => {});
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // nginx (in front of production) must not buffer the stream.
      'X-Accel-Buffering': 'no',
    },
  });
}
