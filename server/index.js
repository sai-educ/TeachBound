// server/index.js
//
// Teach Bound collaboration server.
//
// Speaks the y-websocket wire protocol directly against the stable Yjs 13
// stack (yjs + y-protocols + lib0), the same versions the browser client uses.
// We implement the relay logic here rather than depending on a helper package:
// `y-websocket@1.x` shipped `bin/utils` but is unmaintained and pulls vulnerable
// transitive deps, while `@y/websocket-server` only depends on Yjs 14
// prereleases. Owning the relay keeps client and server on identical, stable
// protocol versions.

import http from 'http';
import { WebSocketServer } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const PORT = process.env.PORT || 1234;

// y-websocket message types.
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

const PING_INTERVAL_MS = 30000;
const WS_READY_STATE_OPEN = 1;
const MAX_ROOM_NAME_LENGTH = 64;

/** @type {Map<string, WhiteboardRoom>} */
const rooms = new Map();

function send(socket, message) {
  if (socket.readyState !== WS_READY_STATE_OPEN) {
    socket.close();
    return;
  }
  try {
    socket.send(message, (error) => {
      if (error) socket.close();
    });
  } catch {
    socket.close();
  }
}

/**
 * One shared Yjs document plus the sockets currently editing it.
 * Each socket maps to the set of awareness client ids it owns, so those
 * cursors can be cleared when it disconnects.
 */
class WhiteboardRoom {
  constructor(name) {
    this.name = name;
    this.doc = new Y.Doc();
    this.awareness = new awarenessProtocol.Awareness(this.doc);
    this.awareness.setLocalState(null);
    /** @type {Map<import('ws').WebSocket, Set<number>>} */
    this.connections = new Map();

    this.doc.on('update', this.handleDocUpdate);
    this.awareness.on('update', this.handleAwarenessUpdate);
  }

  handleDocUpdate = (update, origin) => {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    this.broadcast(encoding.toUint8Array(encoder), origin);
  };

  handleAwarenessUpdate = ({ added, updated, removed }, origin) => {
    // `origin` is the socket that sent the update (null for local changes).
    const ownedIds = this.connections.get(origin);
    if (ownedIds) {
      added.forEach((clientId) => ownedIds.add(clientId));
      removed.forEach((clientId) => ownedIds.delete(clientId));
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

  /** Send to every open socket, optionally skipping the one that caused the change. */
  broadcast(message, exclude = null) {
    this.connections.forEach((_ownedIds, socket) => {
      if (socket === exclude) return;
      send(socket, message);
    });
  }

  addConnection(socket) {
    this.connections.set(socket, new Set());
  }

  removeConnection(socket) {
    const ownedIds = this.connections.get(socket);
    if (!ownedIds) return;

    this.connections.delete(socket);
    awarenessProtocol.removeAwarenessStates(
      this.awareness,
      Array.from(ownedIds),
      null
    );

    if (this.connections.size === 0) {
      this.destroy();
    }
  }

  destroy() {
    this.doc.off('update', this.handleDocUpdate);
    this.awareness.off('update', this.handleAwarenessUpdate);
    this.awareness.destroy();
    this.doc.destroy();
    rooms.delete(this.name);
    console.log(`[room:${this.name}] empty, released`);
  }
}

function getRoom(name) {
  let room = rooms.get(name);
  if (!room) {
    room = new WhiteboardRoom(name);
    rooms.set(name, room);
    console.log(`[room:${name}] created`);
  }
  return room;
}

/**
 * Room name is the first path segment: ws://host/<room>
 * Falls back to a shared default so a bare connection still works.
 */
function roomNameFromRequest(request) {
  const rawPath = (request.url || '/').split('?')[0];
  const segment = rawPath.split('/').filter(Boolean)[0];
  if (!segment) return 'default';
  // Bound the name so a hostile client cannot allocate unbounded room keys.
  return decodeURIComponent(segment).slice(0, MAX_ROOM_NAME_LENGTH);
}

function handleMessage(room, socket, data) {
  const message = new Uint8Array(
    data instanceof ArrayBuffer ? data : new Uint8Array(data)
  );
  const decoder = decoding.createDecoder(message);
  const messageType = decoding.readVarUint(decoder);

  if (messageType === MESSAGE_SYNC) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.readSyncMessage(decoder, encoder, room.doc, socket);
    // readSyncMessage only writes a reply for step1/step2 messages; a length of
    // 1 means it read a plain update and there is nothing to send back.
    if (encoding.length(encoder) > 1) {
      send(socket, encoding.toUint8Array(encoder));
    }
    return;
  }

  if (messageType === MESSAGE_AWARENESS) {
    // Passing `socket` as origin lets handleAwarenessUpdate attribute the
    // client ids to this connection.
    awarenessProtocol.applyAwarenessUpdate(
      room.awareness,
      decoding.readVarUint8Array(decoder),
      socket
    );
  }
}

function startKeepAlive(socket) {
  let isAlive = true;
  socket.on('pong', () => { isAlive = true; });

  return setInterval(() => {
    if (!isAlive) {
      socket.terminate();
      return;
    }
    isAlive = false;
    try {
      socket.ping();
    } catch {
      socket.terminate();
    }
  }, PING_INTERVAL_MS);
}

function sendHandshake(room, socket) {
  // Ask the client for its state vector.
  const syncEncoder = encoding.createEncoder();
  encoding.writeVarUint(syncEncoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(syncEncoder, room.doc);
  send(socket, encoding.toUint8Array(syncEncoder));

  // Then hand over everyone else's cursors.
  const states = room.awareness.getStates();
  if (states.size === 0) return;

  const awarenessEncoder = encoding.createEncoder();
  encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(
    awarenessEncoder,
    awarenessProtocol.encodeAwarenessUpdate(
      room.awareness,
      Array.from(states.keys())
    )
  );
  send(socket, encoding.toUint8Array(awarenessEncoder));
}

function handleConnection(socket, request) {
  socket.binaryType = 'arraybuffer';

  const room = getRoom(roomNameFromRequest(request));
  room.addConnection(socket);

  socket.on('message', (data) => {
    try {
      handleMessage(room, socket, data);
    } catch (error) {
      console.error('[collaboration] malformed message dropped:', error.message);
    }
  });

  const pingTimer = startKeepAlive(socket);
  const cleanUp = () => {
    clearInterval(pingTimer);
    room.removeConnection(socket);
  };
  socket.on('close', cleanUp);
  socket.on('error', cleanUp);

  sendHandshake(room, socket);
}

const server = http.createServer((request, response) => {
  if (request.url === '/health') {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ status: 'ok', rooms: rooms.size }));
    return;
  }
  response.writeHead(200, { 'Content-Type': 'text/plain' });
  response.end('Teach Bound Collaboration Server');
});

const wss = new WebSocketServer({ server });
wss.on('connection', handleConnection);

server.listen(PORT, () => {
  console.log(`Collaboration server running on port ${PORT}`);
});
