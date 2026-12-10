import type { AvatarId } from './game';

export type TimeControlPreset =
  | { id: 'bullet_1'; label: '1 min (Bullet)'; initialMs: 60_000; incrementMs: 0 }
  | { id: 'blitz_3_2'; label: '3 | 2 (Blitz)'; initialMs: 180_000; incrementMs: 2_000 }
  | { id: 'rapid_10'; label: '10 min (Rapid)'; initialMs: 600_000; incrementMs: 0 }
  | { id: 'untimed'; label: 'Casual (No Clock)'; initialMs: 0; incrementMs: 0 };

export const TIME_CONTROL_PRESETS: TimeControlPreset[] = [
  { id: 'bullet_1', label: '1 min (Bullet)', initialMs: 60_000, incrementMs: 0 },
  { id: 'blitz_3_2', label: '3 | 2 (Blitz)', initialMs: 180_000, incrementMs: 2_000 },
  { id: 'rapid_10', label: '10 min (Rapid)', initialMs: 600_000, incrementMs: 0 },
  { id: 'untimed', label: 'Casual (No Clock)', initialMs: 0, incrementMs: 0 },
];

export type HostColorPreference = 'white' | 'black' | 'random';

export interface PublicPlayerBadge {
  playerId: string;
  username: string;
  avatarId: AvatarId;
  rating: number;
  literaryTitle: string;
  title?: string;
}

export interface RoomSettings {
  roomCode: string;
  hostProfile: PublicPlayerBadge;
  hostColorPref: HostColorPreference;
  timeControl: TimeControlPreset;
  scholarsClock?: boolean;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  text: string;
  quoteAuthor?: string;
  timestamp: number;
  isLocal?: boolean;
}

export interface MultiplayerGameState {
  status: 'lobby' | 'connecting' | 'waiting_for_guest' | 'playing' | 'ended';
  matchId: string;
  roomCode: string;
  localColor: 'w' | 'b';
  hostProfile: PublicPlayerBadge;
  guestProfile: PublicPlayerBadge;
  fen: string;
  lastMove: { from: string; to: string; san: string } | null;
  whiteTimeMs: number;
  blackTimeMs: number;
  activeTurn: 'w' | 'b';
  lastTickTimestamp: number;
  timeControl: TimeControlPreset;
  scholarsClock?: boolean;
  gameOverReason?:
    | 'checkmate'
    | 'timeout'
    | 'resignation'
    | 'draw_agreed'
    | 'stalemate'
    | 'insufficient_material'
    | 'opponent_disconnected';
  winner?: 'w' | 'b' | 'draw';
  inkAwarded?: number;
  settledNote?: string;
  pendingDrawOfferFrom?: 'w' | 'b' | null;
  pendingTakebackFrom?: 'w' | 'b' | null;
  pendingRematchFrom?: 'w' | 'b' | null;
  opponentReconnecting?: boolean;
}

export type WireMessage =
  | { type: 'HELLO'; guestProfile: PublicPlayerBadge; reconnectToken?: string }
  | { type: 'SEAT_GRANTED'; reconnectToken: string }
  | { type: 'ROOM_FULL' }
  | { type: 'START_GAME'; state: MultiplayerGameState; pgn?: string }
  | { type: 'MOVE'; from: string; to: string; promotion?: string; clientSentAt: number }
  | {
      type: 'STATE_SYNC';
      fen: string;
      lastMove: { from: string; to: string; san: string } | null;
      whiteTimeMs: number;
      blackTimeMs: number;
      activeTurn: 'w' | 'b';
      serverTimestamp: number;
    }
  | {
      type: 'CHAT_OR_QUOTE';
      senderName: string;
      text: string;
      quoteAuthor?: string;
      timestamp: number;
    }
  | { type: 'OFFER_DRAW' }
  | { type: 'RESPOND_DRAW'; accept: boolean }
  | { type: 'REQUEST_TAKEBACK' }
  | { type: 'RESPOND_TAKEBACK'; accept: boolean }
  | { type: 'RESIGN' }
  | { type: 'OFFER_REMATCH' }
  | { type: 'ACCEPT_REMATCH'; matchId: string }
  | {
      type: 'GAME_OVER';
      matchId: string;
      reason: MultiplayerGameState['gameOverReason'];
      winner: 'w' | 'b' | 'draw';
      fen: string;
    }
  | {
      type: 'SCHOLAR_QUESTION';
      id: string;
      prompt: string;
      options: string[];
      forColor: 'w' | 'b';
      issuedAt: number;
    }
  | {
      type: 'SCHOLAR_ANSWER';
      id: string;
      optionIndex: number;
    }
  | {
      type: 'SCHOLAR_OUTCOME';
      id: string;
      forColor: 'w' | 'b';
      correct: boolean;
      bonusMs: number;
    }
  | { type: 'PING'; ts: number }
  | { type: 'PONG'; ts: number };
