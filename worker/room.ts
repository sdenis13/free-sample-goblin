// One Durable Object per room code. First milestone: lobby presence + relaying player state.
// It uses the WebSocket Hibernation API so idle rooms cost nothing.
// Next milestones (see README): authoritative 20 Hz tick, guard/tag rules, round timer.
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './index';

const MAX_PLAYERS = 8;

type Player = { id: string; name: string; device: 'pc' | 'phone' };
type ClientMsg =
  | { t: 'hello'; name: string; device: 'pc' | 'phone' }
  | { t: 'state'; x: number; z: number; ry: number; moving: boolean };

export class Room extends DurableObject<Env> {
  async fetch(_req: Request): Promise<Response> {
    if (this.ctx.getWebSockets().length >= MAX_PLAYERS) {
      return new Response('room full', { status: 409 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, name: 'Goblin', device: 'pc' } satisfies Player);
    return new Response(null, { status: 101, webSocket: client });
  }

  private players(): Player[] {
    return this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment() as Player);
  }

  private broadcast(msg: unknown, except?: WebSocket) {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) if (ws !== except) ws.send(data);
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 2048) return;
    let msg: ClientMsg;
    try { msg = JSON.parse(raw); } catch { return; }
    const me = ws.deserializeAttachment() as Player;

    if (msg.t === 'hello') {
      me.name = String(msg.name || 'Goblin').slice(0, 16);
      me.device = msg.device === 'phone' ? 'phone' : 'pc';
      ws.serializeAttachment(me);
      ws.send(JSON.stringify({ t: 'welcome', you: me.id, players: this.players() }));
      this.broadcast({ t: 'join', player: me }, ws);
    } else if (msg.t === 'state') {
      const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);
      this.broadcast({ t: 'state', id: me.id, x: n(msg.x), z: n(msg.z), ry: n(msg.ry), moving: !!msg.moving }, ws);
    }
  }

  async webSocketClose(ws: WebSocket) {
    const me = ws.deserializeAttachment() as Player;
    this.broadcast({ t: 'leave', id: me.id }, ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }
}
