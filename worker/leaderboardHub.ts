import { DurableObject } from 'cloudflare:workers';
import { buildLeaderboardSnapshot, type LeaderboardSnapshot } from './leaderboardQueries';

interface HubEnv {
  DB: D1Database;
}

export class LeaderboardHub extends DurableObject<HubEnv> {
  private cachedSnapshot: LeaderboardSnapshot | null = null;

  constructor(ctx: DurableObjectState, env: HubEnv) {
    super(ctx, env);
    // Respond to 'ping' heartbeats at the edge without waking the Durable Object
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private async getOrLoadSnapshot(): Promise<LeaderboardSnapshot> {
    if (this.cachedSnapshot) {
      return this.cachedSnapshot;
    }
    const snapshot = await buildLeaderboardSnapshot(this.env.DB);
    this.cachedSnapshot = snapshot;
    return snapshot;
  }

  public async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket Upgrade header', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Use Cloudflare WebSocket Hibernation API so idle sockets cost zero duration
    this.ctx.acceptWebSocket(server);

    try {
      const snapshot = await this.getOrLoadSnapshot();
      server.send(JSON.stringify({ type: 'snapshot', data: snapshot }));
    } catch (err) {
      console.error('Failed to send initial leaderboard snapshot:', err);
    }

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  public async broadcastSnapshot(snapshot: LeaderboardSnapshot): Promise<number> {
    this.cachedSnapshot = snapshot;
    const payload = JSON.stringify({ type: 'snapshot', data: snapshot });
    const sockets = this.ctx.getWebSockets();

    let delivered = 0;
    for (const ws of sockets) {
      try {
        ws.send(payload);
        delivered += 1;
      } catch {
        try {
          ws.close(1011, 'Send failed');
        } catch {
          // Ignore close errors
        }
      }
    }

    return delivered;
  }

  public async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    if (message === 'ping') {
      try {
        ws.send('pong');
      } catch {
        // Ignore
      }
      return;
    }

    if (message === 'refresh') {
      try {
        const snapshot = await this.getOrLoadSnapshot();
        ws.send(JSON.stringify({ type: 'snapshot', data: snapshot }));
      } catch {
        // Ignore
      }
    }
  }

  public webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch {
      // Ignore
    }
  }

  public webSocketError(ws: WebSocket): void {
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // Ignore
    }
  }
}
