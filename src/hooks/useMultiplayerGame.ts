import { Chess, DEFAULT_POSITION, type Move, type PieceSymbol } from 'chess.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useGame } from '../context/useGame';
import {
  gradeScholarAnswer,
  pickScholarQuestion,
  type ActiveScholarQuestion,
  type HostPendingScholarQuestion,
} from '../features/scholarsClock/scholarsClock';
import {
  applyAuthoritativeHostMove,
  applyTakebackOnGame,
  buildRematchState,
  createInitialPlayingState,
  resolveHostColor,
} from '../multiplayer/engine';
import { LocalBroadcastTransport } from '../multiplayer/localTransport';
import { generateRoomCode, parseJoinRoomCode, PeerJsTransport } from '../multiplayer/peerTransport';
import type { MultiplayerTransport, TransportFactory } from '../multiplayer/transport';
import { clearGuestSeatToken } from '../multiplayer/wireSchema';
import {
  TIME_CONTROL_PRESETS,
  type ChatMessage,
  type HostColorPreference,
  type MultiplayerGameState,
  type PublicPlayerBadge,
  type RoomSettings,
  type TimeControlPreset,
  type WireMessage,
} from '../types/multiplayer';
import { generateUuid } from '../utils/profileUtils';
import {
  playCaptureSound,
  playCheckSound,
  playGameOverSound,
  playMoveSound,
} from '../utils/soundEffects';

const PLACEHOLDER_BADGE: PublicPlayerBadge = {
  playerId: 'pending',
  username: 'Player',
  avatarId: 'quill',
  rating: 1200,
  literaryTitle: 'Apprentice Scribe',
};

const INITIAL_LOBBY_STATE: MultiplayerGameState = {
  status: 'lobby',
  matchId: '',
  roomCode: '',
  localColor: 'w',
  hostProfile: PLACEHOLDER_BADGE,
  guestProfile: { ...PLACEHOLDER_BADGE, username: 'Friend' },
  fen: DEFAULT_POSITION,
  lastMove: null,
  whiteTimeMs: 0,
  blackTimeMs: 0,
  activeTurn: 'w',
  lastTickTimestamp: 0,
  timeControl: TIME_CONTROL_PRESETS[3],
  pendingDrawOfferFrom: null,
  pendingTakebackFrom: null,
  pendingRematchFrom: null,
};

function getActiveTransportFactory(): TransportFactory {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('transport') === 'local') {
      return LocalBroadcastTransport;
    }
  }
  return PeerJsTransport;
}

export function useMultiplayerGame() {
  const { publicBadge, settleMultiplayerMatch } = useGame();

  const [gameState, setGameState] = useState<MultiplayerGameState>(INITIAL_LOBBY_STATE);
  const [moveHistory, setMoveHistory] = useState<Move[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isHost, setIsHost] = useState<boolean>(false);
  const [activeScholarQuestion, setActiveScholarQuestion] = useState<ActiveScholarQuestion | null>(null);
  const [scholarFeedback, setScholarFeedback] = useState<string | null>(null);

  const chessRef = useRef<Chess>(new Chess());
  const transportRef = useRef<MultiplayerTransport | null>(null);
  const stateRef = useRef<MultiplayerGameState>(INITIAL_LOBBY_STATE);
  const isHostRef = useRef<boolean>(false);
  const roomSettingsRef = useRef<RoomSettings | null>(null);
  const disconnectTimerRef = useRef<number | null>(null);
  const hostPendingScholarRef = useRef<HostPendingScholarQuestion | null>(null);

  const clearDisconnectTimer = useCallback(() => {
    if (disconnectTimerRef.current !== null) {
      window.clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
  }, []);

  const maybeIssueScholarQuestion = useCallback((nextState: MultiplayerGameState) => {
    if (!isHostRef.current || !nextState.scholarsClock) return;
    const plyCount = chessRef.current.history().length;
    if (plyCount <= 0 || plyCount % 6 !== 0) return;
    const picked = pickScholarQuestion(plyCount, nextState.activeTurn);
    if (!picked) return;
    hostPendingScholarRef.current = picked.pending;
    setActiveScholarQuestion(picked.wireQuestion);
    setScholarFeedback(null);
    transportRef.current?.send({
      type: 'SCHOLAR_QUESTION',
      ...picked.wireQuestion,
    });
  }, []);

  const syncState = useCallback((next: MultiplayerGameState) => {
    stateRef.current = next;
    setGameState(next);
  }, []);

  const triggerSoundForMove = useCallback((chess: Chess, move?: Move) => {
    if (chess.isGameOver()) {
      playGameOverSound();
    } else if (chess.inCheck()) {
      playCheckSound();
    } else if (move?.captured) {
      playCaptureSound();
    } else {
      playMoveSound();
    }
  }, []);

  /**
   * Deterministic match end & idempotent Ink settlement called directly inside transition handlers.
   */
  const endAndSettleMatch = useCallback(
    (
      baseState: MultiplayerGameState,
      winner: 'w' | 'b' | 'draw',
      reason: NonNullable<MultiplayerGameState['gameOverReason']>
    ) => {
      playGameOverSound();
      const result: 'win' | 'loss' | 'draw' =
        winner === 'draw' ? 'draw' : winner === baseState.localColor ? 'win' : 'loss';

      const opponentProfile = isHostRef.current
        ? baseState.guestProfile
        : baseState.hostProfile;

      const plies = chessRef.current.history().length;
      const pgn = chessRef.current.pgn();

      if (baseState.scholarsClock) {
        syncState({
          ...baseState,
          status: 'ended',
          gameOverReason: reason,
          winner,
          inkAwarded: 0,
          settledNote: "Casual Scholar's Clock match (unrated, 0 Ink).",
          pendingDrawOfferFrom: null,
          pendingTakebackFrom: null,
        });
        return;
      }

      syncState({
        ...baseState,
        status: 'ended',
        gameOverReason: reason,
        winner,
        inkAwarded: 0,
        settledNote: 'Recording match outcome...',
        pendingDrawOfferFrom: null,
        pendingTakebackFrom: null,
      });

      void settleMultiplayerMatch({
        matchId: baseState.matchId,
        result,
        reason,
        opponentProfile,
        playerColor: baseState.localColor,
        pgn,
        plyCount: plies,
      })
        .then(({ inkAwarded, note }) => {
          const latest = stateRef.current;
          if (latest.matchId === baseState.matchId && latest.status === 'ended') {
            syncState({
              ...latest,
              inkAwarded,
              settledNote: note,
            });
          }
        })
        .catch(() => {
          const latest = stateRef.current;
          if (latest.matchId === baseState.matchId && latest.status === 'ended') {
            syncState({
              ...latest,
              inkAwarded: 0,
              settledNote: 'Match finished (settlement sync unavailable).',
            });
          }
        });
    },
    [settleMultiplayerMatch, syncState]
  );

  const handlePeerDisconnected = useCallback(() => {
    const cur = stateRef.current;
    if (cur.status === 'playing') {
      syncState({ ...cur, opponentReconnecting: true });
      clearDisconnectTimer();
      disconnectTimerRef.current = window.setTimeout(() => {
        const latest = stateRef.current;
        if (latest.status === 'playing' && latest.opponentReconnecting) {
          endAndSettleMatch(latest, latest.localColor, 'opponent_disconnected');
        }
      }, 8_000);
    }
  }, [clearDisconnectTimer, endAndSettleMatch, syncState]);

  const cleanupTransport = useCallback(() => {
    clearDisconnectTimer();
    transportRef.current?.destroy();
    transportRef.current = null;
    setPingMs(null);
  }, [clearDisconnectTimer]);

  useEffect(() => {
    return () => {
      cleanupTransport();
    };
  }, [cleanupTransport]);

  // Accurate 100ms chess clock loop using Date.now() delta
  const [liveClocks, setLiveClocks] = useState<{ w: number; b: number }>({ w: 0, b: 0 });
  const displayClocks =
    gameState.status === 'playing' && gameState.timeControl.initialMs > 0
      ? liveClocks
      : { w: gameState.whiteTimeMs, b: gameState.blackTimeMs };

  useEffect(() => {
    if (gameState.status !== 'playing' || gameState.timeControl.initialMs <= 0) {
      return;
    }

    const tick = () => {
      const s = stateRef.current;
      if (s.status !== 'playing') return;
      const elapsed = Math.max(0, Date.now() - s.lastTickTimestamp);
      const w = s.activeTurn === 'w' ? Math.max(0, s.whiteTimeMs - elapsed) : s.whiteTimeMs;
      const b = s.activeTurn === 'b' ? Math.max(0, s.blackTimeMs - elapsed) : s.blackTimeMs;
      setLiveClocks({ w, b });

      // Authoritative Host timeout detection
      if (isHostRef.current && (w === 0 || b === 0)) {
        const timedOutColor: 'w' | 'b' = w === 0 ? 'w' : 'b';
        const winner: 'w' | 'b' | 'draw' = chessRef.current.isInsufficientMaterial()
          ? 'draw'
          : timedOutColor === 'w'
          ? 'b'
          : 'w';
        const reason: NonNullable<MultiplayerGameState['gameOverReason']> =
          winner === 'draw' ? 'insufficient_material' : 'timeout';

        transportRef.current?.send({
          type: 'GAME_OVER',
          matchId: s.matchId,
          reason,
          winner,
          fen: s.fen,
        });

        endAndSettleMatch(
          {
            ...s,
            whiteTimeMs: w,
            blackTimeMs: b,
          },
          winner,
          reason
        );
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [
    gameState.status,
    gameState.timeControl.initialMs,
    gameState.whiteTimeMs,
    gameState.blackTimeMs,
    gameState.activeTurn,
    gameState.lastTickTimestamp,
    endAndSettleMatch,
  ]);

  const applyHostScholarGrade = useCallback(
    (questionId: string, optionIndex: number, senderColor: 'w' | 'b') => {
      if (!isHostRef.current) return;
      const graded = gradeScholarAnswer({
        pending: hostPendingScholarRef.current,
        questionId,
        optionIndex,
        senderColor,
      });
      hostPendingScholarRef.current = graded.updatedPending;
      if (!graded.accepted) return;

      const cur = stateRef.current;
      const nextWhite =
        senderColor === 'w' ? cur.whiteTimeMs + graded.bonusMs : cur.whiteTimeMs;
      const nextBlack =
        senderColor === 'b' ? cur.blackTimeMs + graded.bonusMs : cur.blackTimeMs;
      const updatedState: MultiplayerGameState = {
        ...cur,
        whiteTimeMs: nextWhite,
        blackTimeMs: nextBlack,
      };
      syncState(updatedState);
      transportRef.current?.send({
        type: 'STATE_SYNC',
        fen: updatedState.fen,
        lastMove: updatedState.lastMove,
        whiteTimeMs: nextWhite,
        blackTimeMs: nextBlack,
        activeTurn: updatedState.activeTurn,
        serverTimestamp: Date.now(),
      });
      transportRef.current?.send({
        type: 'SCHOLAR_OUTCOME',
        id: questionId,
        forColor: senderColor,
        correct: graded.correct,
        bonusMs: graded.bonusMs,
      });
      setActiveScholarQuestion(null);
      setScholarFeedback(
        graded.correct
          ? `Scholar's Clock: +10s awarded to ${senderColor === 'w' ? 'White' : 'Black'}!`
          : `Scholar's Clock: Incorrect — no bonus.`
      );
    },
    [syncState]
  );

  const handleIncomingMessage = useCallback(
    (msg: WireMessage) => {
      const s = stateRef.current;

      switch (msg.type) {
        case 'HELLO': {
          if (!isHostRef.current || !roomSettingsRef.current) return;
          clearDisconnectTimer();
          const settings = roomSettingsRef.current;

          // If match already underway and guest reconnected with valid seat token, resume seamlessly
          if (s.status === 'playing' && s.matchId) {
            const resumedHostState: MultiplayerGameState = {
              ...s,
              guestProfile: msg.guestProfile,
              opponentReconnecting: false,
            };
            syncState(resumedHostState);

            const resumedGuestState: MultiplayerGameState = {
              ...resumedHostState,
              localColor: resumedHostState.localColor === 'w' ? 'b' : 'w',
            };
            transportRef.current?.send({
              type: 'START_GAME',
              state: resumedGuestState,
              pgn: chessRef.current.pgn(),
            });
            return;
          }

          const hostColor = resolveHostColor(settings.hostColorPref);
          const now = Date.now();
          const matchId = generateUuid();
          chessRef.current = new Chess();
          setMoveHistory([]);

          const hostPlayingState = createInitialPlayingState(
            settings,
            msg.guestProfile,
            hostColor,
            matchId,
            now
          );
          syncState(hostPlayingState);

          const guestPlayingState: MultiplayerGameState = {
            ...hostPlayingState,
            localColor: hostColor === 'w' ? 'b' : 'w',
          };
          transportRef.current?.send({
            type: 'START_GAME',
            state: guestPlayingState,
            pgn: '',
          });
          break;
        }

        case 'START_GAME': {
          if (isHostRef.current) return; // Role guard: guests cannot initialize games
          clearDisconnectTimer();
          if (msg.pgn && msg.pgn.trim()) {
            try {
              const restored = new Chess();
              restored.loadPgn(msg.pgn);
              chessRef.current = restored;
            } catch {
              chessRef.current = new Chess(msg.state.fen);
            }
          } else {
            chessRef.current = new Chess(msg.state.fen);
          }
          setMoveHistory(chessRef.current.history({ verbose: true }));
          syncState({
            ...msg.state,
            lastTickTimestamp: Date.now(),
            opponentReconnecting: false,
          });
          break;
        }

        case 'MOVE': {
          if (!isHostRef.current) return;
          const outcome = applyAuthoritativeHostMove(chessRef.current, s, {
            from: msg.from,
            to: msg.to,
            promotion: msg.promotion,
          });
          if (!outcome.accepted || !outcome.nextState || !outcome.stateSync) return;

          setMoveHistory(chessRef.current.history({ verbose: true }));
          triggerSoundForMove(chessRef.current, outcome.move);
          transportRef.current?.send(outcome.stateSync);

          if (outcome.gameOver && outcome.gameOver.reason && outcome.gameOver.winner) {
            transportRef.current?.send(outcome.gameOver);
            endAndSettleMatch(
              outcome.nextState,
              outcome.gameOver.winner,
              outcome.gameOver.reason
            );
          } else {
            syncState(outcome.nextState);
            maybeIssueScholarQuestion(outcome.nextState);
          }
          break;
        }

        case 'STATE_SYNC': {
          if (isHostRef.current) return; // Role guard: only Host broadcasts canonical state
          // Sanity check clocks & FEN before applying
          if (
            msg.whiteTimeMs < 0 ||
            msg.blackTimeMs < 0 ||
            !Number.isFinite(msg.whiteTimeMs) ||
            !Number.isFinite(msg.blackTimeMs)
          ) {
            return;
          }
          let parsedCheck: Chess;
          try {
            parsedCheck = new Chess(msg.fen);
          } catch {
            return;
          }

          const prevMoves = chessRef.current.history({ verbose: true });
          if (msg.fen !== chessRef.current.fen()) {
            const appliedOptimistically =
              msg.lastMove &&
              prevMoves.length > 0 &&
              prevMoves[prevMoves.length - 1].from === msg.lastMove.from &&
              prevMoves[prevMoves.length - 1].to === msg.lastMove.to;

            if (!appliedOptimistically && msg.lastMove) {
              try {
                const played = chessRef.current.move({
                  from: msg.lastMove.from,
                  to: msg.lastMove.to,
                  promotion: 'q',
                });
                triggerSoundForMove(chessRef.current, played);
              } catch {
                chessRef.current = parsedCheck;
              }
            }
            if (chessRef.current.fen() !== msg.fen) {
              chessRef.current = parsedCheck;
            }
          }

          setMoveHistory(chessRef.current.history({ verbose: true }));
          syncState({
            ...s,
            fen: msg.fen,
            lastMove: msg.lastMove,
            whiteTimeMs: msg.whiteTimeMs,
            blackTimeMs: msg.blackTimeMs,
            activeTurn: msg.activeTurn,
            lastTickTimestamp: Date.now(),
            pendingDrawOfferFrom: null,
            pendingTakebackFrom: null,
          });
          break;
        }

        case 'CHAT_OR_QUOTE': {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `${msg.timestamp}-${Math.random().toString(36).slice(2, 6)}`,
              senderName: msg.senderName,
              text: msg.text,
              quoteAuthor: msg.quoteAuthor,
              timestamp: msg.timestamp,
              isLocal: false,
            },
          ]);
          break;
        }

        case 'OFFER_DRAW': {
          const oppColor: 'w' | 'b' = s.localColor === 'w' ? 'b' : 'w';
          syncState({ ...s, pendingDrawOfferFrom: oppColor });
          break;
        }

        case 'RESPOND_DRAW': {
          if (msg.accept) {
            endAndSettleMatch(s, 'draw', 'draw_agreed');
          } else {
            syncState({ ...s, pendingDrawOfferFrom: null });
          }
          break;
        }

        case 'REQUEST_TAKEBACK': {
          const oppColor: 'w' | 'b' = s.localColor === 'w' ? 'b' : 'w';
          syncState({ ...s, pendingTakebackFrom: oppColor });
          break;
        }

        case 'RESPOND_TAKEBACK': {
          if (msg.accept) {
            const requester = s.pendingTakebackFrom ?? s.localColor;
            const rolledBack = applyTakebackOnGame(chessRef.current, s, requester);
            setMoveHistory(chessRef.current.history({ verbose: true }));
            syncState(rolledBack);
          } else {
            syncState({ ...s, pendingTakebackFrom: null });
          }
          break;
        }

        case 'RESIGN': {
          endAndSettleMatch(s, s.localColor, 'resignation');
          break;
        }

        case 'OFFER_REMATCH': {
          const oppColor: 'w' | 'b' = s.localColor === 'w' ? 'b' : 'w';
          syncState({ ...s, pendingRematchFrom: oppColor });
          break;
        }

        case 'ACCEPT_REMATCH': {
          chessRef.current = new Chess();
          setMoveHistory([]);
          syncState(buildRematchState(s, msg.matchId));
          break;
        }

        case 'GAME_OVER': {
          if (isHostRef.current) return; // Role guard: only Host settles authoritative GAME_OVER
          if (chessRef.current.fen() !== msg.fen) {
            // Preserve PGN history if FEN matches; only reset if needed
            try {
              const test = new Chess(msg.fen);
              if (test.fen() !== chessRef.current.fen()) {
                chessRef.current = test;
              }
            } catch {
              // ignore
            }
          }
          endAndSettleMatch(
            { ...s, matchId: msg.matchId || s.matchId, fen: msg.fen },
            msg.winner,
            msg.reason ?? 'checkmate'
          );
          break;
        }

        case 'SCHOLAR_QUESTION': {
          if (isHostRef.current) return;
          setActiveScholarQuestion({
            id: msg.id,
            prompt: msg.prompt,
            options: msg.options,
            forColor: msg.forColor,
            issuedAt: msg.issuedAt,
          });
          setScholarFeedback(null);
          break;
        }

        case 'SCHOLAR_ANSWER': {
          if (!isHostRef.current) return;
          const guestColor: 'w' | 'b' = s.localColor === 'w' ? 'b' : 'w';
          applyHostScholarGrade(msg.id, msg.optionIndex, guestColor);
          break;
        }

        case 'SCHOLAR_OUTCOME': {
          if (isHostRef.current) return;
          setActiveScholarQuestion(null);
          setScholarFeedback(
            msg.correct
              ? `Scholar's Clock: +10s awarded to ${msg.forColor === 'w' ? 'White' : 'Black'}!`
              : `Scholar's Clock: Incorrect — no bonus.`
          );
          break;
        }
      }
    },
    [
      applyHostScholarGrade,
      clearDisconnectTimer,
      endAndSettleMatch,
      maybeIssueScholarQuestion,
      syncState,
      triggerSoundForMove,
    ]
  );

  const createOnlineRoom = useCallback(
    (
      hostColorPref: HostColorPreference,
      timeControl: TimeControlPreset,
      scholarsClock = false
    ) => {
      cleanupTransport();
      setErrorMessage(null);
      setChatMessages([]);
      setMoveHistory([]);
      setActiveScholarQuestion(null);
      setScholarFeedback(null);
      hostPendingScholarRef.current = null;

      const roomCode = generateRoomCode();
      const settings: RoomSettings = {
        roomCode,
        hostProfile: publicBadge,
        hostColorPref,
        timeControl,
        scholarsClock,
      };
      roomSettingsRef.current = settings;
      isHostRef.current = true;
      setIsHost(true);

      const waitingState: MultiplayerGameState = {
        ...INITIAL_LOBBY_STATE,
        status: 'waiting_for_guest',
        roomCode,
        hostProfile: publicBadge,
        timeControl,
        scholarsClock,
        whiteTimeMs: timeControl.initialMs,
        blackTimeMs: timeControl.initialMs,
      };
      syncState(waitingState);

      const factory = getActiveTransportFactory();
      transportRef.current = factory.createRoom(settings, {
        onMessage: handleIncomingMessage,
        onLatencyUpdate: setPingMs,
        onDisconnected: handlePeerDisconnected,
        onError: (msg) => {
          setErrorMessage(msg);
          syncState({ ...INITIAL_LOBBY_STATE });
        },
      });
    },
    [cleanupTransport, handleIncomingMessage, handlePeerDisconnected, publicBadge, syncState]
  );

  const joinOnlineRoom = useCallback(
    (rawCode: string) => {
      const cleanCode = parseJoinRoomCode(rawCode);
      if (cleanCode.length !== 6) {
        setErrorMessage('Please enter a valid 6-character room code or invite URL.');
        return;
      }

      cleanupTransport();
      setErrorMessage(null);
      setChatMessages([]);
      setMoveHistory([]);
      isHostRef.current = false;
      setIsHost(false);

      syncState({
        ...INITIAL_LOBBY_STATE,
        status: 'connecting',
        roomCode: cleanCode,
        guestProfile: publicBadge,
      });

      const factory = getActiveTransportFactory();
      transportRef.current = factory.joinRoom(cleanCode, publicBadge, {
        onMessage: handleIncomingMessage,
        onLatencyUpdate: setPingMs,
        onDisconnected: handlePeerDisconnected,
        onError: (msg) => {
          setErrorMessage(msg);
          syncState({ ...INITIAL_LOBBY_STATE });
        },
      });
    },
    [cleanupTransport, handleIncomingMessage, handlePeerDisconnected, publicBadge, syncState]
  );

  const makeLocalMove = useCallback(
    (from: string, to: string, promotion?: PieceSymbol): boolean => {
      const s = stateRef.current;
      if (s.status !== 'playing') return false;
      if (chessRef.current.turn() !== s.localColor) return false;

      if (isHostRef.current) {
        const outcome = applyAuthoritativeHostMove(chessRef.current, s, { from, to, promotion });
        if (!outcome.accepted || !outcome.nextState || !outcome.stateSync) return false;

        setMoveHistory(chessRef.current.history({ verbose: true }));
        triggerSoundForMove(chessRef.current, outcome.move);
        transportRef.current?.send(outcome.stateSync);

        if (outcome.gameOver && outcome.gameOver.reason && outcome.gameOver.winner) {
          transportRef.current?.send(outcome.gameOver);
          endAndSettleMatch(outcome.nextState, outcome.gameOver.winner, outcome.gameOver.reason);
        } else {
          syncState(outcome.nextState);
          maybeIssueScholarQuestion(outcome.nextState);
        }
        return true;
      }

      // Guest: optimistic move + send to Host
      let move: Move;
      try {
        move = chessRef.current.move({
          from,
          to,
          promotion: promotion ?? 'q',
        });
      } catch {
        return false;
      }
      if (!move) return false;

      setMoveHistory(chessRef.current.history({ verbose: true }));
      triggerSoundForMove(chessRef.current, move);
      syncState({
        ...s,
        fen: chessRef.current.fen(),
        lastMove: { from: move.from, to: move.to, san: move.san },
        activeTurn: chessRef.current.turn(),
        lastTickTimestamp: Date.now(),
      });

      transportRef.current?.send({
        type: 'MOVE',
        from,
        to,
        promotion,
        clientSentAt: Date.now(),
      });
      return true;
    },
    [endAndSettleMatch, maybeIssueScholarQuestion, syncState, triggerSoundForMove]
  );

  const sendChatMessage = useCallback(
    (text: string, quoteAuthor?: string) => {
      const clean = text.trim();
      if (!clean) return;
      const s = stateRef.current;
      const senderName = isHostRef.current ? s.hostProfile.username : s.guestProfile.username;
      const timestamp = Date.now();

      setChatMessages((prev) => [
        ...prev,
        {
          id: `${timestamp}-${Math.random().toString(36).slice(2, 6)}`,
          senderName,
          text: clean,
          quoteAuthor,
          timestamp,
          isLocal: true,
        },
      ]);

      transportRef.current?.send({
        type: 'CHAT_OR_QUOTE',
        senderName,
        text: clean,
        quoteAuthor,
        timestamp,
      });
    },
    []
  );

  const offerDraw = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'playing') return;
    syncState({ ...s, pendingDrawOfferFrom: s.localColor });
    transportRef.current?.send({ type: 'OFFER_DRAW' });
  }, [syncState]);

  const respondDraw = useCallback(
    (accept: boolean) => {
      const s = stateRef.current;
      transportRef.current?.send({ type: 'RESPOND_DRAW', accept });
      if (accept) {
        endAndSettleMatch(s, 'draw', 'draw_agreed');
      } else {
        syncState({ ...s, pendingDrawOfferFrom: null });
      }
    },
    [endAndSettleMatch, syncState]
  );

  const requestTakeback = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'playing' || moveHistory.length === 0) return;
    syncState({ ...s, pendingTakebackFrom: s.localColor });
    transportRef.current?.send({ type: 'REQUEST_TAKEBACK' });
  }, [moveHistory.length, syncState]);

  const respondTakeback = useCallback(
    (accept: boolean) => {
      const s = stateRef.current;
      transportRef.current?.send({ type: 'RESPOND_TAKEBACK', accept });
      if (accept) {
        const requester = s.pendingTakebackFrom ?? (s.localColor === 'w' ? 'b' : 'w');
        const rolledBack = applyTakebackOnGame(chessRef.current, s, requester);
        setMoveHistory(chessRef.current.history({ verbose: true }));
        syncState(rolledBack);
      } else {
        syncState({ ...s, pendingTakebackFrom: null });
      }
    },
    [syncState]
  );

  const resignMatch = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'playing') return;
    const winner: 'w' | 'b' = s.localColor === 'w' ? 'b' : 'w';
    transportRef.current?.send({ type: 'RESIGN' });
    endAndSettleMatch(s, winner, 'resignation');
  }, [endAndSettleMatch]);

  const offerRematch = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'ended') return;
    syncState({ ...s, pendingRematchFrom: s.localColor });
    transportRef.current?.send({ type: 'OFFER_REMATCH' });
  }, [syncState]);

  const acceptRematch = useCallback(() => {
    const s = stateRef.current;
    const nextMatchId = generateUuid();
    transportRef.current?.send({ type: 'ACCEPT_REMATCH', matchId: nextMatchId });
    chessRef.current = new Chess();
    setMoveHistory([]);
    syncState(buildRematchState(s, nextMatchId));
  }, [syncState]);

  const leaveRoom = useCallback(() => {
    const activeCode = stateRef.current.roomCode;
    if (activeCode) {
      clearGuestSeatToken(activeCode);
    }
    cleanupTransport();
    chessRef.current = new Chess();
    setMoveHistory([]);
    setChatMessages([]);
    setErrorMessage(null);
    syncState(INITIAL_LOBBY_STATE);
  }, [cleanupTransport, syncState]);

  const answerScholarQuestion = useCallback(
    (optionIndex: number) => {
      if (!activeScholarQuestion) return;
      const s = stateRef.current;
      if (activeScholarQuestion.forColor !== s.localColor) return;
      if (isHostRef.current) {
        applyHostScholarGrade(activeScholarQuestion.id, optionIndex, s.localColor);
      } else {
        transportRef.current?.send({
          type: 'SCHOLAR_ANSWER',
          id: activeScholarQuestion.id,
          optionIndex,
        });
        setActiveScholarQuestion(null);
      }
    },
    [activeScholarQuestion, applyHostScholarGrade]
  );

  return {
    gameState,
    moveHistory,
    chatMessages,
    pingMs,
    errorMessage,
    isHost,
    activeScholarQuestion,
    scholarFeedback,
    answerScholarQuestion,
    displayClocks,
    createOnlineRoom,
    joinOnlineRoom,
    makeLocalMove,
    sendChatMessage,
    offerDraw,
    respondDraw,
    requestTakeback,
    respondTakeback,
    resignMatch,
    offerRematch,
    acceptRematch,
    leaveRoom,
  };
}
