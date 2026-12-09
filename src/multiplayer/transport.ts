import type { PublicPlayerBadge, RoomSettings, WireMessage } from '../types/multiplayer';

export interface TransportCallbacks {
  onReady?: () => void;
  onPeerConnected?: () => void;
  onMessage: (message: WireMessage) => void;
  onLatencyUpdate?: (pingMs: number) => void;
  onDisconnected?: () => void;
  onError?: (errorMessage: string) => void;
}

export interface MultiplayerTransport {
  send: (message: WireMessage) => void;
  destroy: () => void;
  isConnected: () => boolean;
}

export interface TransportFactory {
  createRoom: (settings: RoomSettings, callbacks: TransportCallbacks) => MultiplayerTransport;
  joinRoom: (
    roomCode: string,
    guestProfile: PublicPlayerBadge,
    callbacks: TransportCallbacks
  ) => MultiplayerTransport;
}
