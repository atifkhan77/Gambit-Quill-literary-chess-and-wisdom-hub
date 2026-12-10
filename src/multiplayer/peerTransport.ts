import Peer, { type DataConnection, type PeerJSOption } from 'peerjs';
import type { PublicPlayerBadge, RoomSettings, WireMessage } from '../types/multiplayer';
import type { MultiplayerTransport, TransportCallbacks } from './transport';
import {
  createSlidingRateLimiter,
  isAllowedGuestToHostMessage,
  isAllowedHostToGuestMessage,
  parseWireMessage,
  readGuestSeatToken,
  saveGuestSeatToken,
} from './wireSchema';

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
        : new URL(
            trimmed.startsWith('?')
              ? `https://example.com/${trimmed}`
              : `https://example.com/?${trimmed}`
          );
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

export async function getPeerOptions(): Promise<PeerJSOption> {
  const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  const turnUrl = (import.meta.env?.VITE_TURN_CREDENTIALS_URL as string | undefined)?.trim();

  if (turnUrl) {
    try {
      const res = await fetch(turnUrl);
      if (res.ok) {
        const data = (await res.json()) as
          | { iceServers?: RTCIceServer[] }
          | RTCIceServer[];
        const servers = Array.isArray(data) ? data : data?.iceServers;
        if (Array.isArray(servers) && servers.length > 0) {
          iceServers.push(...servers);
        }
      }
    } catch {
      // STUN-only fallback if TURN credentials fetch fails
    }
  }

  const forceRelay =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('relay') === '1';

  const host = (import.meta.env?.VITE_PEER_SERVER_HOST as string | undefined)?.trim();
  const portRaw = (import.meta.env?.VITE_PEER_SERVER_PORT as string | undefined)?.trim();
  const path = (import.meta.env?.VITE_PEER_SERVER_PATH as string | undefined)?.trim();

  const opts: PeerJSOption = {
    config: {
      iceServers,
      ...(forceRelay ? { iceTransportPolicy: 'relay' } : {}),
    },
  };

  if (host) {
    opts.host = host;
    if (portRaw) opts.port = Number(portRaw);
    if (path) opts.path = path;
  }

  return opts;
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
  let peer: Peer | null = null;
  let activeConn: DataConnection | null = null;
  let seatToken: string | null = null;
  let stopHeartbeat: (() => void) | null = null;
  let destroyed = false;
  const rateLimiter = createSlidingRateLimiter();

  void (async () => {
    const opts = await getPeerOptions();
    if (destroyed) return;

    peer = new Peer(peerId, opts);

    peer.on('open', () => {
      if (!destroyed) callbacks.onReady?.();
    });

    peer.on('connection', (conn) => {
      if (destroyed) {
        conn.close();
        return;
      }

      const connKey = `${conn.peer}-${Math.random().toString(36).slice(2, 7)}`;

      conn.on('data', (raw) => {
        if (destroyed) return;

        if (!rateLimiter.allowMessage(connKey)) {
          try {
            conn.close();
          } catch {
            // ignore
          }
          if (conn === activeConn) {
            callbacks.onError?.('Peer disconnected due to message flood rate limit.');
          }
          return;
        }

        const msg = parseWireMessage(raw);
        if (!msg || !isAllowedGuestToHostMessage(msg.type)) {
          return;
        }

        if (msg.type === 'HELLO') {
          const seatTaken = Boolean(activeConn && activeConn.open && activeConn !== conn);
          const isReconnect = Boolean(
            seatToken !== null && msg.reconnectToken && msg.reconnectToken === seatToken
          );

          if (seatTaken && !isReconnect) {
            try {
              conn.send({ type: 'ROOM_FULL' } satisfies WireMessage);
            } catch {
              // ignore
            }
            window.setTimeout(() => {
              try {
                conn.close();
              } catch {
                // ignore
              }
            }, 100);
            return;
          }

          if (activeConn && activeConn !== conn) {
            stopHeartbeat?.();
            try {
              activeConn.close();
            } catch {
              // ignore
            }
          }

          activeConn = conn;
          if (!seatToken) {
            seatToken = crypto.randomUUID();
          }
          try {
            conn.send({ type: 'SEAT_GRANTED', reconnectToken: seatToken } satisfies WireMessage);
          } catch {
            // ignore
          }
          stopHeartbeat?.();
          stopHeartbeat = attachHeartbeat(conn);
          callbacks.onPeerConnected?.();
          callbacks.onMessage(msg);
          return;
        }

        // Ignore non-HELLO traffic from unseated or usurping connections
        if (conn !== activeConn) {
          return;
        }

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
        rateLimiter.clear(connKey);
        if (conn !== activeConn) return;
        activeConn = null;
        stopHeartbeat?.();
        stopHeartbeat = null;
        if (!destroyed) callbacks.onDisconnected?.();
      });

      conn.on('error', (err) => {
        rateLimiter.clear(connKey);
        if (conn !== activeConn) return;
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
  })();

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
        peer?.destroy();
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
  let peer: Peer | null = null;
  let conn: DataConnection | null = null;
  let stopHeartbeat: (() => void) | null = null;
  let destroyed = false;
  let connected = false;
  const rateLimiter = createSlidingRateLimiter();

  const timeoutId = window.setTimeout(() => {
    if (!connected && !destroyed) {
      callbacks.onError?.(
        "Couldn't connect. You or your opponent may be on a restricted network."
      );
      try {
        conn?.close();
        peer?.destroy();
      } catch {
        // ignore
      }
    }
  }, 15_000);

  void (async () => {
    const opts = await getPeerOptions();
    if (destroyed) return;

    peer = new Peer(opts);

    peer.on('open', () => {
      if (destroyed || !peer) return;
      callbacks.onReady?.();
      conn = peer.connect(targetPeerId, { reliable: true });

      conn.on('open', () => {
        if (destroyed || !conn) return;
        connected = true;
        window.clearTimeout(timeoutId);
        callbacks.onPeerConnected?.();
        const existingToken = readGuestSeatToken(cleanCode);
        conn.send({
          type: 'HELLO',
          guestProfile,
          ...(existingToken ? { reconnectToken: existingToken } : {}),
        } satisfies WireMessage);
        stopHeartbeat = attachHeartbeat(conn);
      });

      conn.on('data', (raw) => {
        if (destroyed || !conn) return;

        if (!rateLimiter.allowMessage(targetPeerId)) {
          conn.close();
          callbacks.onError?.('Disconnected: host exceeded message rate limit.');
          return;
        }

        const msg = parseWireMessage(raw);
        if (!msg || !isAllowedHostToGuestMessage(msg.type)) {
          return;
        }

        if (msg.type === 'SEAT_GRANTED') {
          saveGuestSeatToken(cleanCode, msg.reconnectToken);
          return;
        }

        if (msg.type === 'ROOM_FULL') {
          destroyed = true;
          window.clearTimeout(timeoutId);
          stopHeartbeat?.();
          try {
            conn.close();
            peer?.destroy();
          } catch {
            // ignore
          }
          callbacks.onError?.('Room is full. Another player already occupies the seat.');
          return;
        }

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
        rateLimiter.clear(targetPeerId);
        window.clearTimeout(timeoutId);
        stopHeartbeat?.();
        stopHeartbeat = null;
        if (!destroyed) callbacks.onDisconnected?.();
      });

      conn.on('error', (err) => {
        rateLimiter.clear(targetPeerId);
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
  })();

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
        peer?.destroy();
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
