import { useEffect, useState, useCallback, useRef } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { normalizeRoomCode, isValidRoomCode } from '../roomCode';
import { ENABLE_COLLABORATION } from '../features';

/**
 * Collaboration server URL.
 *
 * Set REACT_APP_COLLAB_URL at build time to point at a deployed server (see
 * worker/ for a free Cloudflare Worker deployment). Falls back to the local
 * dev server, which is what `npm start` runs.
 */
const WS_URL = process.env.REACT_APP_COLLAB_URL || 'ws://localhost:1234';

const CURSOR_IDLE_MS = 10000;

export const useCollaboration = (updateElementsAndHistory, currentState) => {
    const [isConnected, setIsConnected] = useState(false);
    const [collabRoomId, setCollabRoomId] = useState(null);
    const [remoteCursors, setRemoteCursors] = useState({});
    const [peerCount, setPeerCount] = useState(0);
    const [connectionError, setConnectionError] = useState(null);

    // Created lazily so a Y.Doc is not allocated on every render.
    const ydocRef = useRef(null);
    if (ydocRef.current === null) {
        ydocRef.current = new Y.Doc();
    }
    const providerRef = useRef(null);
    const awarenessRef = useRef(null);

    // Parse room code from the URL on mount, so a shared link joins directly.
    useEffect(() => {
        if (!ENABLE_COLLABORATION) return;
        const params = new URLSearchParams(window.location.search);
        const room = params.get('room');
        if (room && isValidRoomCode(room)) {
            setCollabRoomId(normalizeRoomCode(room));
        }
    }, []);

    // Connect to the Yjs provider whenever the room changes.
    useEffect(() => {
        if (!ENABLE_COLLABORATION || !collabRoomId) {
            setIsConnected(false);
            setPeerCount(0);
            setRemoteCursors({});
            return undefined;
        }

        const ydoc = ydocRef.current;
        const provider = new WebsocketProvider(WS_URL, collabRoomId, ydoc);
        providerRef.current = provider;
        awarenessRef.current = provider.awareness;
        setConnectionError(null);

        const elementsMap = ydoc.getMap('elements');

        const handleStatus = (event) => {
            setIsConnected(event.status === 'connected');
            if (event.status === 'connected') setConnectionError(null);
        };

        const handleConnectionClose = () => {
            setIsConnected(false);
        };

        const handleElementsChange = (event) => {
            // Only adopt changes that came from another peer; our own writes are
            // already in local state.
            if (event.transaction.local) return;
            updateElementsAndHistory(() => Array.from(elementsMap.values()));
        };

        const handleAwarenessChange = () => {
            const states = provider.awareness.getStates();
            const cursors = {};
            const now = Date.now();

            states.forEach((state, clientId) => {
                if (clientId === provider.awareness.clientID) return;
                // Drop cursors from peers who have gone quiet, so stale pointers
                // do not linger on the board.
                if (state.cursor && now - (state.cursor.t || now) < CURSOR_IDLE_MS) {
                    cursors[clientId] = state.cursor;
                }
            });

            setRemoteCursors(cursors);
            // Everyone in the room except us.
            setPeerCount(Math.max(0, states.size - 1));
        };

        provider.on('status', handleStatus);
        provider.on('connection-close', handleConnectionClose);
        elementsMap.observe(handleElementsChange);
        provider.awareness.on('change', handleAwarenessChange);

        return () => {
            provider.off('status', handleStatus);
            provider.off('connection-close', handleConnectionClose);
            elementsMap.unobserve(handleElementsChange);
            provider.awareness.off('change', handleAwarenessChange);
            provider.disconnect();
            provider.destroy();
            providerRef.current = null;
            awarenessRef.current = null;
        };
    }, [collabRoomId, updateElementsAndHistory]);

    // Seed an empty room with whatever the host already had on their board, so
    // starting a session mid-lesson does not wipe the work.
    useEffect(() => {
        if (!ENABLE_COLLABORATION || !isConnected || !collabRoomId) return;

        const ydoc = ydocRef.current;
        const elementsMap = ydoc.getMap('elements');
        if (elementsMap.size !== 0 || currentState.length === 0) return;

        ydoc.transact(() => {
            currentState.forEach((element) => {
                elementsMap.set(String(element.id), element);
            });
        });
    }, [isConnected, collabRoomId, currentState]);

    const withElementsMap = useCallback((operation) => {
        if (!ENABLE_COLLABORATION || !collabRoomId || !ydocRef.current) return;
        operation(ydocRef.current.getMap('elements'), ydocRef.current);
    }, [collabRoomId]);

    const emitDraw = useCallback((element) => {
        withElementsMap((map) => map.set(String(element.id), element));
    }, [withElementsMap]);

    const emitUpdate = useCallback((element) => {
        withElementsMap((map) => map.set(String(element.id), element));
    }, [withElementsMap]);

    const emitDelete = useCallback((elementIds) => {
        withElementsMap((map, doc) => {
            doc.transact(() => {
                elementIds.forEach((id) => map.delete(String(id)));
            });
        });
    }, [withElementsMap]);

    const emitClear = useCallback(() => {
        withElementsMap((map, doc) => {
            doc.transact(() => {
                Array.from(map.keys()).forEach((key) => map.delete(key));
            });
        });
    }, [withElementsMap]);

    const emitCursorMove = useCallback((x, y, userColor) => {
        if (!ENABLE_COLLABORATION || !collabRoomId || !awarenessRef.current) return;
        awarenessRef.current.setLocalStateField('cursor', {
            x, y, color: userColor, t: Date.now()
        });
    }, [collabRoomId]);

    /** Join (or start) a room. Updates the URL so the link can be shared. */
    const joinRoom = useCallback((rawCode) => {
        if (!ENABLE_COLLABORATION) return false;
        const code = normalizeRoomCode(rawCode);
        if (!isValidRoomCode(code)) return false;

        window.history.pushState({}, '', `?room=${encodeURIComponent(code)}`);
        setCollabRoomId(code);
        return true;
    }, []);

    /** Leave the room and return to a purely local board. */
    const leaveRoom = useCallback(() => {
        window.history.pushState({}, '', window.location.pathname);
        setCollabRoomId(null);
    }, []);

    return {
        isConnected,
        collabRoomId,
        setCollabRoomId,
        joinRoom,
        leaveRoom,
        peerCount,
        connectionError,
        emitDraw,
        emitUpdate,
        emitDelete,
        emitClear,
        emitCursorMove,
        remoteCursors
    };
};
