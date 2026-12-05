# Teach Bound collaboration server (Cloudflare Workers)

Real-time collaboration backend, deployable on the **Cloudflare Workers Free
plan** at no cost. One Durable Object instance per room code.

## Why this can't cost money

Durable Objects have been available on the Workers Free plan since April 2025.
The free plan has **no overage billing**: per
[Cloudflare's pricing docs](https://developers.cloudflare.com/durable-objects/platform/pricing/),
"if you exceed any one of the free tier limits, further operations of that type
will fail with an error." You are never charged; requests just stop until the
daily reset at 00:00 UTC.

Free plan limits:

| Resource | Daily limit |
| --- | --- |
| Requests | 100,000 |
| Compute duration | 13,000 GB-s |
| Row reads | 5,000,000 |
| Row writes | 100,000 |
| Stored data | 5 GB total |

Incoming WebSocket messages bill at **20:1** (20 messages = 1 request), and
outgoing messages are free, so a classroom of 30 sits far inside the cap. The
Worker also uses the **WebSocket Hibernation API**, so an idle room costs no
compute duration while students have the tab open but aren't drawing.

## Deploy

```bash
cd worker
npm install
npx wrangler login
npm run deploy
```

`wrangler deploy` prints your Worker URL, e.g.
`https://teachbound-collab.<your-subdomain>.workers.dev`.

Then point the frontend at it — note the `wss://` scheme, not `https://`:

```bash
REACT_APP_COLLAB_URL=wss://teachbound-collab.<your-subdomain>.workers.dev npm run build
```

On Vercel, set `REACT_APP_COLLAB_URL` as an environment variable in the project
settings instead, then redeploy.

## Local development

```bash
cd worker
npm run dev        # serves on http://localhost:8787
```

Point the frontend at it with `REACT_APP_COLLAB_URL=ws://localhost:8787`.

Alternatively `server/` runs the same protocol as a plain Node process on
port 1234, which is what the root `npm start` launches.

## How it works

Each room code maps to a Durable Object via `idFromName(roomCode)`, so everyone
who enters the same code lands in the same object. The object holds a Yjs
document, relays sync and awareness messages between connected sockets, and
debounces a snapshot to Durable Object storage every 3 seconds so a board
survives all clients disconnecting.

Room codes are not secrets — anyone with the code can read and edit the board.
