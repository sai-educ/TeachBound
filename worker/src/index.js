// worker/src/index.js
//
// Teach Bound collaboration server for Cloudflare Workers.
//
// One Durable Object instance per room. Speaks the same y-websocket wire
// protocol as server/index.js, so the browser client is identical either way.
//
// Runs inside the Workers Free plan: Durable Objects have been available there
// since April 2025, and the free plan has no overage billing — if a limit is
// hit, operations fail rather than generating a charge.

import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

const STORAGE_KEY = 'ydoc';
// Persisting on every keystroke would burn through the daily write quota, so
// writes are debounced. A crash loses at most this much drawing.
const PERSIST_DEBOUNCE_MS = 3000;
const MAX_ROOM_NAME_LENGTH = 64;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Upgrade'
};

export class WhiteboardRoom {
  constructor(state) {
    this.state = state;
    this.doc = new Y.Doc();
    this.awareness = new awarenessProtocol.Awareness(this.doc);
    this.awareness.setLocalState(null);
    this.persistTimer = null;

    // blockConcurrencyWhile guarantees no request is served until the saved
    // board has been restored, so a hibernated room never comes back empty.
    this.state.blockConcurrencyWhile(async () => {
      const saved = await this.state.storage.get(STORAGE_KEY);
      if (saved) {
        Y.applyUpdate(this.doc, new Uint8Array(saved));
      }
    });

    this.doc.on('update', (update, origin) => {
      this.broadcastDocUpdate(update, origin);
      this.schedulePersist();
    });

    this.awareness.on('update', this.handleAwarenessUpdate);
  }

  /** Sockets currently attached, via the hibernation API. */
  sockets() {
    return this.state.getWebSockets();
  }

  send(socket, message) {
    try {
      socket.send(message);
    } catch {
      try { socket.close(1011); } catch { /* already gone */ }
    }
  }

  broadcast(message, exclude = null) {
    for (const socket of this.sockets()) {
      if (socket === exclude) continue;
      this.send(socket, message);
    }
  }

  broadcastDocUpdate(update, origin) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    this.broadcast(encoding.toUint8Array(encoder), origin);
  }

  handleAwarenessUpdate = ({ added, updated, removed }, origin) => {
    // Record which awareness ids belong to which socket, so their cursors can
    // be cleared when that socket goes away. Hibernation can evict in-memory
    // maps, so this lives in the socket's own attachment.
    if (origin && typeof origin.deserializeAttachment === 'function') {
      const owned = new Set(origin.deserializeAttachment()?.ids || []);
      added.forEach((id) => owned.add(id));
      removed.forEach((id) => owned.delete(id));
      origin.serializeAttachment({ ids: Array.from(owned) });
    }

    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(
        this.awareness,
        added.concat(updated, removed)
      )
    );
    this.broadcast(encoding.toUint8Array(encoder));
  };

  schedulePersist() {
    if (this.persistTimer !== null) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.state.storage
        .put(STORAGE_KEY, Y.encodeStateAsUpdate(this.doc))
        .catch((error) => console.error('persist failed:', error.message));
    }, PERSIST_DEBOUNCE_MS);
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Hibernation: the room can be evicted while sockets stay open, so we are
    // not billed for idle classroom time.
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ ids: [] });

    this.sendHandshake(server);

    return new Response(null, { status: 101, webSocket: client });
  }

  sendHandshake(socket) {
    const syncEncoder = encoding.createEncoder();
    encoding.writeVarUint(syncEncoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(syncEncoder, this.doc);
    this.send(socket, encoding.toUint8Array(syncEncoder));

    const states = this.awareness.getStates();
    if (states.size === 0) return;

    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      awarenessProtocol.encodeAwarenessUpdate(
        this.awareness,
        Array.from(states.keys())
      )
    );
    this.send(socket, encoding.toUint8Array(awarenessEncoder));
  }

  /** Hibernation API handler: one incoming message. */
  async webSocketMessage(socket, data) {
    try {
      const message = new Uint8Array(
        data instanceof ArrayBuffer ? data : new TextEncoder().encode(data)
      );
      const decoder = decoding.createDecoder(message);
      const messageType = decoding.readVarUint(decoder);

      if (messageType === MESSAGE_SYNC) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.readSyncMessage(decoder, encoder, this.doc, socket);
        // Length 1 means it was a plain update with no reply to send.
        if (encoding.length(encoder) > 1) {
          this.send(socket, encoding.toUint8Array(encoder));
        }
        return;
      }

      if (messageType === MESSAGE_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(
          this.awareness,
          decoding.readVarUint8Array(decoder),
          socket
        );
      }
    } catch (error) {
      console.error('malformed message dropped:', error.message);
    }
  }

  async webSocketClose(socket) {
    this.releaseSocket(socket);
  }

  async webSocketError(socket) {
    this.releaseSocket(socket);
  }

  releaseSocket(socket) {
    let owned = [];
    try {
      owned = socket.deserializeAttachment()?.ids || [];
    } catch {
      // Attachment may be gone if the socket was already torn down.
    }
    if (owned.length > 0) {
      awarenessProtocol.removeAwarenessStates(this.awareness, owned, null);
    }
  }
}

/** Room name is the first path segment: wss://host/<room> */
const roomNameFromUrl = (url) => {
  const segment = url.pathname.split('/').filter(Boolean)[0];
  if (!segment) return 'default';
  return decodeURIComponent(segment).slice(0, MAX_ROOM_NAME_LENGTH);
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ status: 'ok' }), {
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
      });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Teach Bound Collaboration Server', {
        headers: { 'Content-Type': 'text/plain', ...CORS_HEADERS }
      });
    }

    // idFromName maps a room code to a stable Durable Object, so everyone with
    // the same code lands in the same room.
    const roomName = roomNameFromUrl(url);
    const id = env.WHITEBOARD_ROOM.idFromName(roomName);
    return env.WHITEBOARD_ROOM.get(id).fetch(request);
  }
};
