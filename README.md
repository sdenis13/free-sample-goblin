# Free Sample Goblin

A browser party game for phone and PC. Goblins sneak free samples in a supermarket while disguised among NPC shoppers. Whoever gets caught becomes the security guard (tag), and nobody wants to be the guard.

- **Client:** Three.js + Vite (`index.html`, `src/`)
- **Server:** one Cloudflare Worker (`worker/index.ts`) plus one Durable Object per room code (`worker/room.ts`), talking over WebSockets
- **Hosting:** Cloudflare Workers (static assets + Durable Objects), deployed by Workers Builds on every push to `main`

## Run locally

```bash
npm install
npm run preview   # builds the client, then serves the game + room server at http://localhost:8787
npm run dev       # Vite hot reload for the client (proxies /api to wrangler on :8787)
```

## API

| Route | What it does |
| --- | --- |
| `GET /api/health` | Health check |
| `POST /api/rooms` | Returns a new 4-letter room code |
| `GET /api/rooms/:code/ws` | WebSocket into that room (max 8 players) |

Messages are JSON: the client sends `hello` (name, device) and `state` (x, z, ry, moving). The room sends `welcome`, `join`, `state` and `leave`.

## Deploy (Cloudflare Workers Builds)

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository** → pick this repo.
2. Deploy command: `npx wrangler deploy` (it builds the client itself through the `build` hook in `wrangler.jsonc`, so the build command can stay empty).
3. Every push to `main` deploys automatically.

## Build plan

1. ✅ Project scaffold, approved 3D look, room server skeleton
2. Menu: create or join a room by code or link, name, info screen
3. Online movement: see other players in the store, 15 Hz snapshots with interpolation
4. Server-authoritative rules at 20 Hz: samples, stand memory, clothes stealing, guard tap and carry, office search, tag swap, 10-minute round
5. Phone polish and fair cross-play checks, then playtests
