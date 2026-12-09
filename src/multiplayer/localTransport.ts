import type { PublicPlayerBadge, RoomSettings, WireMessage } from '../types/multiplayer';
import type { MultiplayerTransport, TransportCallbacks } from './transport';
import { parseJoinRoomCode } from './peerTransport';

interface LocalEnvelope {
  fromRole: 'host' | 'guest';
  payload: WireMessage;
}

/**
 * BroadcastChannel-backed MultiplayerTransport for deterministic same-browser multi-tab testing/local play.
 */
export const LocalBroadcastTransport = {
  createRoom(settings: RoomSettings, callbacks: TransportCallbacks): MultiplayerTransport {
    const channelName = `gq-local-room-${settings.roomCode.toUpperCase()}`;
    const channel = new BroadcastChannel(channelName);
    let connected = false;
    let destroyed = false;

    window.setTimeout(() => {
      if (!destroyed) callbacks.onReady?.();
    }, 10);

    channel.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
      if (destroyed || !ev.data || ev.data.fromRole !== 'guest') return;
      const msg = ev.data.payload;
      if (msg.type === 'HELLO') {
        connected = true;
        callbacks.onPeerConnected?.();
      }
      if (msg.type === 'PING') {
        channel.postMessage({
          fromRole: 'host',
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
        if (!destroyed) {
          channel.postMessage({ fromRole: 'host', payload } satisfies LocalEnvelope);
        }
      },
      isConnected: () => connected,
      destroy: () => {
        destroyed = true;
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
    let connected = false;
    let destroyed = false;

    channel.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
      if (destroyed || !ev.data || ev.data.fromRole !== 'host') return;
      const msg = ev.data.payload;
      if (msg.type === 'PING') {
        channel.postMessage({
          fromRole: 'guest',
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
      connected = true;
      callbacks.onPeerConnected?.();
      channel.postMessage({
        fromRole: 'guest',
        payload: { type: 'HELLO', guestProfile },
      } satisfies LocalEnvelope);
    }, 25);

    return {
      send: (payload: WireMessage) => {
        if (!destroyed) {
          channel.postMessage({ fromRole: 'guest', payload } satisfies LocalEnvelope);
        }
      },
      isConnected: () => connected,
      destroy: () => {
        destroyed = true;
        channel.close();
      },
    };
  },
};
