import type { PublicPlayerBadge, RoomSettings, WireMessage } from '../types/multiplayer';
import { parseJoinRoomCode } from './peerTransport';
import type { MultiplayerTransport, TransportCallbacks } from './transport';
import {
  createSlidingRateLimiter,
  isAllowedGuestToHostMessage,
  isAllowedHostToGuestMessage,
  parseWireMessage,
  readGuestSeatToken,
  saveGuestSeatToken,
} from './wireSchema';

interface LocalEnvelope {
  fromRole: 'host' | 'guest';
  peerId: string;
  targetPeerId?: string;
  payload: WireMessage;
  closed?: boolean;
}

/**
 * BroadcastChannel-backed MultiplayerTransport with seat-lock, reconnect tokens,
 * schema validation, and rate limiting matching PeerJsTransport for multi-tab testing.
 */
export const LocalBroadcastTransport = {
  createRoom(settings: RoomSettings, callbacks: TransportCallbacks): MultiplayerTransport {
    const channelName = `gq-local-room-${settings.roomCode.toUpperCase()}`;
    const channel = new BroadcastChannel(channelName);
    const hostPeerId = `local-host-${Math.random().toString(36).slice(2, 8)}`;
    let seatedPeerId: string | null = null;
    let seatToken: string | null = null;
    let destroyed = false;
    const rateLimiter = createSlidingRateLimiter();

    window.setTimeout(() => {
      if (!destroyed) callbacks.onReady?.();
    }, 10);

    channel.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
      if (destroyed || !ev.data || ev.data.fromRole !== 'guest') return;
      const { peerId, payload, closed } = ev.data;

      if (closed) {
        if (peerId === seatedPeerId) {
          seatedPeerId = null;
          callbacks.onDisconnected?.();
        }
        return;
      }

      if (!rateLimiter.allowMessage(peerId)) {
        if (peerId === seatedPeerId) {
          seatedPeerId = null;
          callbacks.onError?.('Peer disconnected due to message flood rate limit.');
        }
        return;
      }

      const msg = parseWireMessage(payload);
      if (!msg || !isAllowedGuestToHostMessage(msg.type)) return;

      if (msg.type === 'HELLO') {
        const seatTaken = Boolean(seatedPeerId && seatedPeerId !== peerId);
        const isReconnect = Boolean(
          seatToken !== null && msg.reconnectToken && msg.reconnectToken === seatToken
        );

        if (seatTaken && !isReconnect) {
          channel.postMessage({
            fromRole: 'host',
            peerId: hostPeerId,
            targetPeerId: peerId,
            payload: { type: 'ROOM_FULL' },
          } satisfies LocalEnvelope);
          return;
        }

        seatedPeerId = peerId;
        if (!seatToken) {
          seatToken = `tok-${Math.random().toString(36).slice(2, 12)}`;
        }
        channel.postMessage({
          fromRole: 'host',
          peerId: hostPeerId,
          targetPeerId: peerId,
          payload: { type: 'SEAT_GRANTED', reconnectToken: seatToken },
        } satisfies LocalEnvelope);
        callbacks.onPeerConnected?.();
        callbacks.onMessage(msg);
        return;
      }

      if (peerId !== seatedPeerId) return;

      if (msg.type === 'PING') {
        channel.postMessage({
          fromRole: 'host',
          peerId: hostPeerId,
          targetPeerId: peerId,
          payload: { type: 'PONG', ts: msg.ts },
        } satisfies LocalEnvelope);
        return;
      }
      if (msg.type === 'PONG') {
        callbacks.onLatencyUpdate?.(Math.max(1, Date.now() - msg.ts));
        return;
      }
      callbacks.onMessage(msg);
    };

    return {
      send: (payload: WireMessage) => {
        if (!destroyed && seatedPeerId) {
          channel.postMessage({
            fromRole: 'host',
            peerId: hostPeerId,
            targetPeerId: seatedPeerId,
            payload,
          } satisfies LocalEnvelope);
        }
      },
      isConnected: () => Boolean(seatedPeerId),
      destroy: () => {
        destroyed = true;
        if (seatedPeerId) {
          try {
            channel.postMessage({
              fromRole: 'host',
              peerId: hostPeerId,
              targetPeerId: seatedPeerId,
              payload: { type: 'PING', ts: Date.now() },
              closed: true,
            } satisfies LocalEnvelope);
          } catch {
            // ignore
          }
        }
        channel.close();
      },
    };
  },

  joinRoom(
    rawRoomCode: string,
    guestProfile: PublicPlayerBadge,
    callbacks: TransportCallbacks
  ): MultiplayerTransport {
    const code = parseJoinRoomCode(rawRoomCode);
    const channelName = `gq-local-room-${code}`;
    const channel = new BroadcastChannel(channelName);
    const guestPeerId = `local-guest-${Math.random().toString(36).slice(2, 9)}`;
    let connected = false;
    let destroyed = false;
    const rateLimiter = createSlidingRateLimiter();

    channel.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
      if (destroyed || !ev.data || ev.data.fromRole !== 'host') return;
      if (ev.data.targetPeerId && ev.data.targetPeerId !== guestPeerId) return;

      if (ev.data.closed) {
        connected = false;
        callbacks.onDisconnected?.();
        return;
      }

      if (!rateLimiter.allowMessage(ev.data.peerId)) return;

      const msg = parseWireMessage(ev.data.payload);
      if (!msg || !isAllowedHostToGuestMessage(msg.type)) return;

      if (msg.type === 'SEAT_GRANTED') {
        saveGuestSeatToken(code, msg.reconnectToken);
        connected = true;
        return;
      }

      if (msg.type === 'ROOM_FULL') {
        destroyed = true;
        connected = false;
        channel.close();
        callbacks.onError?.('Room is full. Another player already occupies the seat.');
        return;
      }

      if (msg.type === 'PING') {
        channel.postMessage({
          fromRole: 'guest',
          peerId: guestPeerId,
          payload: { type: 'PONG', ts: msg.ts },
        } satisfies LocalEnvelope);
        return;
      }
      if (msg.type === 'PONG') {
        callbacks.onLatencyUpdate?.(Math.max(1, Date.now() - msg.ts));
        return;
      }
      callbacks.onMessage(msg);
    };

    window.setTimeout(() => {
      if (destroyed) return;
      callbacks.onReady?.();
      callbacks.onPeerConnected?.();
      const existingToken = readGuestSeatToken(code);
      channel.postMessage({
        fromRole: 'guest',
        peerId: guestPeerId,
        payload: {
          type: 'HELLO',
          guestProfile,
          ...(existingToken ? { reconnectToken: existingToken } : {}),
        },
      } satisfies LocalEnvelope);
    }, 25);

    return {
      send: (payload: WireMessage) => {
        if (!destroyed) {
          channel.postMessage({
            fromRole: 'guest',
            peerId: guestPeerId,
            payload,
          } satisfies LocalEnvelope);
        }
      },
      isConnected: () => connected,
      destroy: () => {
        destroyed = true;
        try {
          channel.postMessage({
            fromRole: 'guest',
            peerId: guestPeerId,
            payload: { type: 'PING', ts: Date.now() },
            closed: true,
          } satisfies LocalEnvelope);
        } catch {
          // ignore
        }
        channel.close();
      },
    };
  },
};
