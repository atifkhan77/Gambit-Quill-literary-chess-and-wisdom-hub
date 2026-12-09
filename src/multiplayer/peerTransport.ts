import Peer, { type DataConnection } from 'peerjs';
import type { PublicPlayerBadge, RoomSettings, WireMessage } from '../types/multiplayer';
import type { MultiplayerTransport, TransportCallbacks } from './transport';

// Unambiguous uppercase characters (excludes 0/O and 1/I)
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_PEER_PREFIX = 'gambit-quill-room-';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Extracts and normalizes a 6-character room code from raw code input or a full invite URL (?join=XXXXXX).
 */
export function parseJoinRoomCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  try {
    if (trimmed.includes('http://') || trimmed.includes('https://') || trimmed.includes('?')) {
      const url = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(trimmed.startsWith('?') ? `https://example.com/${trimmed}` : `https://example.com/?${trimmed}`);
      const joinParam = url.searchParams.get('join') ?? url.searchParams.get('room');
      if (joinParam) {
        return joinParam.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      }
    }
  } catch {
    // Fall through to raw cleanup
  }

  return trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function getInviteLink(roomCode: string): string {
  if (typeof window === 'undefined') return `?join=${roomCode}`;
  return `${window.location.origin}${window.location.pathname}?join=${roomCode}`;
}

function attachHeartbeat(conn: DataConnection): () => void {
  const intervalId = window.setInterval(() => {
    if (conn.open) {
      try {
        conn.send({ type: 'PING', ts: Date.now() } satisfies WireMessage);
      } catch {
        // Ignore transient send failures
      }
    }
  }, 4000);

  return () => window.clearInterval(intervalId);
}

export function createRoom(
  settings: RoomSettings,
  callbacks: TransportCallbacks
): MultiplayerTransport {
  const peerId = `${ROOM_PEER_PREFIX}${settings.roomCode.toUpperCase()}`;
  const peer = new Peer(peerId);
  let activeConn: DataConnection | null = null;
  let stopHeartbeat: (() => void) | null = null;
  let destroyed = false;

  peer.on('open', () => {
    if (!destroyed) callbacks.onReady?.();
  });

  peer.on('connection', (conn) => {
    if (destroyed) {
      conn.close();
      return;
    }

    // Replace stale connection if needed
    if (activeConn && activeConn.open) {
      activeConn.close();
    }
    stopHeartbeat?.();

    activeConn = conn;

    conn.on('open', () => {
      if (destroyed) return;
      callbacks.onPeerConnected?.();
      stopHeartbeat = attachHeartbeat(conn);
    });

    conn.on('data', (raw) => {
      if (destroyed) return;
      const msg = raw as WireMessage;
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'PING') {
        if (conn.open) {
          conn.send({ type: 'PONG', ts: msg.ts } satisfies WireMessage);
        }
        return;
      }
      if (msg.type === 'PONG') {
        callbacks.onLatencyUpdate?.(Math.max(1, Date.now() - msg.ts));
        return;
      }

      callbacks.onMessage(msg);
    });

    conn.on('close', () => {
      stopHeartbeat?.();
      stopHeartbeat = null;
      if (!destroyed) callbacks.onDisconnected?.();
    });

    conn.on('error', (err) => {
      if (!destroyed) {
        callbacks.onError?.(err.message || 'Peer connection error.');
      }
    });
  });

  peer.on('error', (err) => {
    if (!destroyed) {
      callbacks.onError?.(
        err.type === 'unavailable-id'
          ? 'Room code is already in use. Please generate a new room.'
          : err.message || 'Could not initialize WebRTC room.'
      );
    }
  });

  return {
    send: (message: WireMessage) => {
      if (activeConn && activeConn.open) {
        activeConn.send(message);
      }
    },
    isConnected: () => Boolean(activeConn?.open),
    destroy: () => {
      destroyed = true;
      stopHeartbeat?.();
      stopHeartbeat = null;
      try {
        activeConn?.close();
      } catch {
        // ignore
      }
      try {
        peer.destroy();
      } catch {
        // ignore
      }
    },
  };
}

export function joinRoom(
  rawRoomCode: string,
  guestProfile: PublicPlayerBadge,
  callbacks: TransportCallbacks
): MultiplayerTransport {
  const cleanCode = parseJoinRoomCode(rawRoomCode);
  const targetPeerId = `${ROOM_PEER_PREFIX}${cleanCode}`;
  const peer = new Peer();
  let conn: DataConnection | null = null;
  let stopHeartbeat: (() => void) | null = null;
  let destroyed = false;
  let connected = false;

  const timeoutId = window.setTimeout(() => {
    if (!connected && !destroyed) {
      callbacks.onError?.(
        `Connection timed out after 12s. Verify room "${cleanCode}" exists and the host tab is open.`
      );
      try {
        conn?.close();
        peer.destroy();
      } catch {
        // ignore
      }
    }
  }, 12_000);

  peer.on('open', () => {
    if (destroyed) return;
    callbacks.onReady?.();
    conn = peer.connect(targetPeerId, { reliable: true });

    conn.on('open', () => {
      if (destroyed || !conn) return;
      connected = true;
      window.clearTimeout(timeoutId);
      callbacks.onPeerConnected?.();
      conn.send({ type: 'HELLO', guestProfile } satisfies WireMessage);
      stopHeartbeat = attachHeartbeat(conn);
    });

    conn.on('data', (raw) => {
      if (destroyed || !conn) return;
      const msg = raw as WireMessage;
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'PING') {
        if (conn.open) {
          conn.send({ type: 'PONG', ts: msg.ts } satisfies WireMessage);
        }
        return;
      }
      if (msg.type === 'PONG') {
        callbacks.onLatencyUpdate?.(Math.max(1, Date.now() - msg.ts));
        return;
      }

      callbacks.onMessage(msg);
    });

    conn.on('close', () => {
      window.clearTimeout(timeoutId);
      stopHeartbeat?.();
      stopHeartbeat = null;
      if (!destroyed) callbacks.onDisconnected?.();
    });

    conn.on('error', (err) => {
      window.clearTimeout(timeoutId);
      if (!destroyed) {
        callbacks.onError?.(err.message || 'Connection error.');
      }
    });
  });

  peer.on('error', (err) => {
    window.clearTimeout(timeoutId);
    if (!destroyed) {
      callbacks.onError?.(
        err.type === 'peer-unavailable'
          ? `Room "${cleanCode}" was not found. Ask your friend for a fresh code.`
          : err.message || 'Could not reach room.'
      );
    }
  });

  return {
    send: (message: WireMessage) => {
      if (conn && conn.open) {
        conn.send(message);
      }
    },
    isConnected: () => Boolean(conn?.open),
    destroy: () => {
      destroyed = true;
      window.clearTimeout(timeoutId);
      stopHeartbeat?.();
      stopHeartbeat = null;
      try {
        conn?.close();
      } catch {
        // ignore
      }
      try {
        peer.destroy();
      } catch {
        // ignore
      }
    },
  };
}

export const PeerJsTransport = {
  createRoom,
  joinRoom,
};
