import type { LiteraryPersona } from '../types/game';

export const LITERARY_PERSONAS: LiteraryPersona[] = [
  {
    id: 'aurelius',
    name: 'Marcus Aurelius',
    title: 'The Stoic Emperor',
    bookRef: 'Meditations & Stoic Letters',
    elo: 950,
    depth: 1,
    aggression: 0.75,
    unlockCost: 0,
    rewardInk: 15,
    avatarAccent: '#78350f',
    bio: 'Calm and defensive. Prioritizes king safety, solid pawn chains, and serene composure.',
    openings: [
      {
        name: 'Italian Game',
        eco: 'C50',
        moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'],
      },
      {
        name: 'Caro-Kann Defense',
        eco: 'B10',
        moves: ['e2e4', 'c7c6', 'd2d4', 'd7d5'],
      },
      {
        name: 'London System',
        eco: 'D02',
        moves: ['d2d4', 'd7d5', 'g1f3', 'g8f6', 'c1f4', 'e7e6'],
      },
    ],
    dialogue: {
      gameStart: [
        'Play with focus. What happens on the board is neither good nor bad—only your response matters.',
        'Steady your breath before the first move; haste clouds judgment.',
      ],
      playerCapture: [
        'A piece leaves the board, yet the center remains unshaken.',
        'Loss is merely change returning wooden soldiers to the box.',
      ],
      aiCapture: [
        'That square was left unguarded; I accept what duty offers.',
        'Order claims what disorder leaves unattended.',
      ],
      playerCheck: [
        'A check reminds the king to seek shelter, not panic.',
        'You press forward boldly; let us see if your structure endures.',
      ],
      aiCheck: [
        'Observe the king—even an emperor must respect a direct threat.',
        'Check. Pause and examine every escape before replying.',
      ],
      playerBlunder: [
        'Do not mourn the slip; view the position anew with clear eyes.',
        'An oversight happened a moment ago—your next move still belongs to you.',
      ],
      hintUsed: [
        'Seeking counsel is wisdom, not weakness.',
        'A clear mind welcomes illumination from any lamp.',
      ],
      aiWin: [
        'Victory belongs to steadiness today. Inspect the game with curiosity.',
      ],
      playerWin: [
        'Well played! Your discipline carried the day with quiet grace.',
      ],
    },
  },
  {
    id: 'holmes',
    name: 'Sherlock Holmes',
    title: 'The Consulting Detective',
    bookRef: 'The Clockwork Detective',
    elo: 1350,
    depth: 2,
    aggression: 1.05,
    unlockCost: 0,
    rewardInk: 30,
    avatarAccent: '#1e3a5f',
    bio: 'Balanced and observant. Spots short tactical forks and punishes exposed kings.',
    openings: [
      {
        name: 'Ruy Lopez',
        eco: 'C60',
        moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'],
      },
      {
        name: 'Sicilian Najdorf',
        eco: 'B90',
        moves: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'],
      },
      {
        name: 'English Opening',
        eco: 'A10',
        moves: ['c2c4', 'e7e5', 'b1c3', 'g8f6'],
      },
    ],
    dialogue: {
      gameStart: [
        'Observe the diagonals carefully—every pawn push leaves a clue.',
        'The game is afoot. Let us see what your opening reveals.',
      ],
      playerCapture: [
        'An intriguing exchange. Was it intuition, or part of a deeper deduction?',
        'You claim material, yet look closely at the squares you just vacated.',
      ],
      aiCapture: [
        'A loose defender is the simplest clue on Baker Street.',
        'Thank you—that piece left fingerprints on an undefended rank.',
      ],
      playerCheck: [
        'Sharp! You found the open line faster than Scotland Yard.',
        'A clever check—let me verify whether it leads anywhere.',
      ],
      aiCheck: [
        'Once you eliminate every safe square, whatever remains must be checkmate.',
        'Check. Look beneath the surface of that pin.',
      ],
      playerBlunder: [
        'Elementary, yet fatal. You overlooked the pin along that file.',
        'You saw, yet you did not observe! Look at the tactic you just invited.',
      ],
      hintUsed: [
        'Even a detective occasionally consults his magnifying glass.',
        'Data! Data! A good hint turns guesswork into science.',
      ],
      aiWin: [
        'The evidence converged on the eighth rank. Shall we review the moves?',
      ],
      playerWin: [
        'Brilliant deduction! You out-calculated me cleanly.',
      ],
    },
  },
  {
    id: 'greene',
    name: 'Robert Greene',
    title: 'The Grand Strategist',
    bookRef: 'The Art of Quiet Strategy',
    elo: 1650,
    depth: 3,
    aggression: 1.25,
    unlockCost: 75,
    rewardInk: 45,
    avatarAccent: '#7c2d12',
    bio: 'Deceptive flank maneuvers, prizes the bishop pair and piece mobility, exploits weak squares.',
    openings: [
      {
        name: "Queen's Gambit",
        eco: 'D06',
        moves: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6'],
      },
      {
        name: "King's Indian Defense",
        eco: 'E60',
        moves: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7'],
      },
      {
        name: 'French Defense',
        eco: 'C00',
        moves: ['e2e4', 'e7e6', 'd2d4', 'd7d5'],
      },
    ],
    dialogue: {
      gameStart: [
        'Conceal your intentions until the moment the trap springs shut.',
        'Control the center quietly, and let your opponent overextend.',
      ],
      playerCapture: [
        'Sometimes a small concession purchases a commanding diagonal.',
        'A bold capture—let us test whether it strengthens or weakens your flank.',
      ],
      aiCapture: [
        'Never take by force what maneuvering can make yours for free.',
        'Power flows toward the player who prepares two moves ahead.',
      ],
      playerCheck: [
        'A theatrical blow, yet real strategy unfolds in the quiet squares behind it.',
        'You strike at the king; I shall answer with counter-pressure.',
      ],
      aiCheck: [
        'Check. Notice how every defender is tied down simultaneously.',
        'When the flanks crumble, the center falls of its own weight.',
      ],
      playerBlunder: [
        'You pushed a pawn without asking what square it abandoned.',
        'Impatience just surrendered the initiative.',
      ],
      hintUsed: [
        'Wise generals study every map before committing their reserves.',
        'Strategic counsel sharpens the blade before the clash.',
      ],
      aiWin: [
        'Indirect leverage decided the endgame long before the final check.',
      ],
      playerWin: [
        'Masterful! You turned quiet positional pressure into a decisive breakthrough.',
      ],
    },
  },
  {
    id: 'moriarty',
    name: 'Professor Moriarty',
    title: 'The Napoleon of Crime',
    bookRef: 'The Analytical Endgame',
    elo: 1950,
    depth: 4,
    aggression: 1.35,
    unlockCost: 150,
    rewardInk: 65,
    avatarAccent: '#4c1d95',
    bio: 'Relentless tactical pressure. Sacrifices pawns for fierce initiative and deep combinations.',
    openings: [
      {
        name: "King's Gambit",
        eco: 'C30',
        moves: ['e2e4', 'e7e5', 'f2f4', 'e5f4', 'g1f3', 'g7g5'],
      },
      {
        name: 'Sicilian Dragon',
        eco: 'B70',
        moves: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'g7g6'],
      },
      {
        name: 'Nimzo-Indian Defense',
        eco: 'E20',
        moves: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4'],
      },
    ],
    dialogue: {
      gameStart: [
        'Every move you make is merely a thread in a web I have already spun.',
        'Come, match wits with the center of the web.',
      ],
      playerCapture: [
        'Take the bait if you dare; initiative weighs far more than a pawn.',
        'A tidy capture, yet my pieces swarm toward your king.',
      ],
      aiCapture: [
        'Calculated to the final ply. You cannot defend every square at once.',
        'A minor piece vanishes—your fortress begins to fracture.',
      ],
      playerCheck: [
        'An amusing spark! Let us see if your attack survives cold calculation.',
        'You dare check the Professor? Very well—watch the counterstrike.',
      ],
      aiCheck: [
        'All roads lead to the corner, my friend.',
        'Check. The geometry of this board is inescapable.',
      ],
      playerBlunder: [
        'One misstep on the edge of the abyss—and the whole structure collapses.',
        'I have waited three moves for precisely that inaccuracy.',
      ],
      hintUsed: [
        'Borrowing insight? You will need every scrap of clarity against me.',
        'Even an oracle struggles to untangle this web.',
      ],
      aiWin: [
        'Checkmate. The web closes—step into Game Review if you wish to see how.',
      ],
      playerWin: [
        'Impossible... you dismantled my deepest calculations! Take your Ink with honor.',
      ],
    },
  },
];
