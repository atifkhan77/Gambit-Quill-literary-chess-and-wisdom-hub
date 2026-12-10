import type { BoardTheme, Book, Quote } from '../types/game';
import { THREE_IMMORTAL_GAMES_BOOK } from './immortalGamesBook';

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'classic-wood',
    name: 'Classic Wood',
    description: 'Warm maple and walnut squares inspired by a traditional study table.',
    lightSquare: '#f0d9b5',
    darkSquare: '#b58863',
    borderColor: '#5c3d28',
    cost: 0,
  },
  {
    id: 'royal-parchment',
    name: 'Royal Parchment',
    description: 'Aged vellum and burnished mahogany from an ancient archive.',
    lightSquare: '#f4ead2',
    darkSquare: '#8b4a39',
    borderColor: '#4e241b',
    cost: 50,
  },
  {
    id: 'midnight-obsidian',
    name: 'Midnight Obsidian',
    description: 'Moonlit silver slate paired with deep midnight indigo.',
    lightSquare: '#cfd8e3',
    darkSquare: '#344155',
    borderColor: '#1a2230',
    cost: 100,
  },
  {
    id: 'emerald-conservatory',
    name: 'Emerald Conservatory',
    description: 'Botanical ivory and forest baize for serene contemplation.',
    lightSquare: '#e6edd8',
    darkSquare: '#4a7c59',
    borderColor: '#254430',
    cost: 150,
  },
];

export const QUOTES: Quote[] = [
  // Default unlocked (3)
  {
    id: 'q-strat-default',
    bookId: 'book-quiet-strategy',
    bookTitle: 'The Art of Quiet Strategy',
    author: 'Marcus Vance',
    text: 'The loudest move on the board is rarely the strongest; true mastery whispers through squares left unclaimed.',
    tag: 'Strategy',
    isUnlockedByDefault: true,
    unlockHint: 'Available from the beginning of your journey.',
    unlockTrigger: 'default',
  },
  {
    id: 'q-stoic-default',
    bookId: 'book-stoic-mind',
    bookTitle: 'Letters from a Stoic Mind',
    author: 'Elena Aurelia',
    text: 'Between stimulus and response lies a silent breath; guard that space as though it were your king.',
    tag: 'Mindset',
    isUnlockedByDefault: true,
    unlockHint: 'Available from the beginning of your journey.',
    unlockTrigger: 'default',
  },
  {
    id: 'q-clock-default',
    bookId: 'book-clockwork-detective',
    bookTitle: 'The Clockwork Detective',
    author: 'Arthur Pendelton',
    text: 'Every mystery is merely an endgame whose opening moves were hidden behind velvet curtains.',
    tag: 'Mystery',
    isUnlockedByDefault: true,
    unlockHint: 'Available from the beginning of your journey.',
    unlockTrigger: 'default',
  },

  // Inline chapter quotes (6)
  {
    id: 'q-strat-ch1-inline',
    bookId: 'book-quiet-strategy',
    bookTitle: 'The Art of Quiet Strategy',
    author: 'Marcus Vance',
    text: 'He who controls the center does not rush to strike; he simply denies his rival room to breathe.',
    tag: 'Strategy',
    isUnlockedByDefault: false,
    unlockHint: 'Click the highlighted passage in Chapter 1 of The Art of Quiet Strategy.',
    unlockTrigger: 'inline',
  },
  {
    id: 'q-strat-ch2-inline',
    bookId: 'book-quiet-strategy',
    bookTitle: 'The Art of Quiet Strategy',
    author: 'Marcus Vance',
    text: 'A pawn pushed without purpose is a promise you can never take back.',
    tag: 'Strategy',
    isUnlockedByDefault: false,
    unlockHint: 'Click the highlighted passage in Chapter 2 of The Art of Quiet Strategy.',
    unlockTrigger: 'inline',
  },
  {
    id: 'q-stoic-ch1-inline',
    bookId: 'book-stoic-mind',
    bookTitle: 'Letters from a Stoic Mind',
    author: 'Elena Aurelia',
    text: 'Do not mourn the piece you sacrificed for harmony; mourn only the clarity you surrendered to anger.',
    tag: 'Mindset',
    isUnlockedByDefault: false,
    unlockHint: 'Click the highlighted passage in Chapter 1 of Letters from a Stoic Mind.',
    unlockTrigger: 'inline',
  },
  {
    id: 'q-stoic-ch3-inline',
    bookId: 'book-stoic-mind',
    bookTitle: 'Letters from a Stoic Mind',
    author: 'Elena Aurelia',
    text: 'Fortune sets the opening position, yet character decides how patiently we play the middle game.',
    tag: 'Wisdom',
    isUnlockedByDefault: false,
    unlockHint: 'Click the highlighted passage in Chapter 3 of Letters from a Stoic Mind.',
    unlockTrigger: 'inline',
  },
  {
    id: 'q-clock-ch1-inline',
    bookId: 'book-clockwork-detective',
    bookTitle: 'The Clockwork Detective',
    author: 'Arthur Pendelton',
    text: 'Brass gears never lie—only the watchmaker who winds them in the dark.',
    tag: 'Mystery',
    isUnlockedByDefault: false,
    unlockHint: 'Click the highlighted passage in Chapter 1 of The Clockwork Detective.',
    unlockTrigger: 'inline',
  },
  {
    id: 'q-clock-ch2-inline',
    bookId: 'book-clockwork-detective',
    bookTitle: 'The Clockwork Detective',
    author: 'Arthur Pendelton',
    text: 'Look not where the magician points his ivory cane, but where the dust has been disturbed.',
    tag: 'Wisdom',
    isUnlockedByDefault: false,
    unlockHint: 'Click the highlighted passage in Chapter 2 of The Clockwork Detective.',
    unlockTrigger: 'inline',
  },

  // Quiz mastery quotes (6)
  {
    id: 'q-strat-ch1-quiz',
    bookId: 'book-quiet-strategy',
    bookTitle: 'The Art of Quiet Strategy',
    author: 'Marcus Vance',
    text: 'Development is courtesy shown to your own pieces; invite every knight and bishop to the feast before sounding the horn.',
    tag: 'Strategy',
    isUnlockedByDefault: false,
    unlockHint: 'Master Chapter 1 of The Art of Quiet Strategy by passing its quiz.',
    unlockTrigger: 'quiz',
  },
  {
    id: 'q-strat-ch3-quiz',
    bookId: 'book-quiet-strategy',
    bookTitle: 'The Art of Quiet Strategy',
    author: 'Marcus Vance',
    text: 'In the endgame, a king ceases to be a fragile monarch and becomes a seasoned general.',
    tag: 'Strategy',
    isUnlockedByDefault: false,
    unlockHint: 'Master Chapter 3 of The Art of Quiet Strategy by passing its quiz.',
    unlockTrigger: 'quiz',
  },
  {
    id: 'q-stoic-ch2-quiz',
    bookId: 'book-stoic-mind',
    bookTitle: 'Letters from a Stoic Mind',
    author: 'Elena Aurelia',
    text: 'The clock ticks only to measure urgency; wisdom measures truth.',
    tag: 'Wisdom',
    isUnlockedByDefault: false,
    unlockHint: 'Master Chapter 2 of Letters from a Stoic Mind by passing its quiz.',
    unlockTrigger: 'quiz',
  },
  {
    id: 'q-stoic-ch3-quiz',
    bookId: 'book-stoic-mind',
    bookTitle: 'Letters from a Stoic Mind',
    author: 'Elena Aurelia',
    text: 'Even a forced retreat can become a sanctuary if you enter it with an unbroken mind.',
    tag: 'Mindset',
    isUnlockedByDefault: false,
    unlockHint: 'Master Chapter 3 of Letters from a Stoic Mind by passing its quiz.',
    unlockTrigger: 'quiz',
  },
  {
    id: 'q-clock-ch2-quiz',
    bookId: 'book-clockwork-detective',
    bookTitle: 'The Clockwork Detective',
    author: 'Arthur Pendelton',
    text: 'A clever alibi is like a poisoned pawn: tempting to take, fatal to digest.',
    tag: 'Mystery',
    isUnlockedByDefault: false,
    unlockHint: 'Master Chapter 2 of The Clockwork Detective by passing its quiz.',
    unlockTrigger: 'quiz',
  },
  {
    id: 'q-clock-ch3-quiz',
    bookId: 'book-clockwork-detective',
    bookTitle: 'The Clockwork Detective',
    author: 'Arthur Pendelton',
    text: 'No automaton outwits the human heart once the candles are lit and patience takes the chair.',
    tag: 'Wisdom',
    isUnlockedByDefault: false,
    unlockHint: 'Master Chapter 3 of The Clockwork Detective by passing its quiz.',
    unlockTrigger: 'quiz',
  },

  // Chess win milestone quotes (3)
  {
    id: 'q-chess-win-1',
    bookId: 'book-quiet-strategy',
    bookTitle: 'The Art of Quiet Strategy',
    author: 'Marcus Vance',
    text: 'Victory belongs first to the player who resists the urge to hurry.',
    tag: 'Strategy',
    isUnlockedByDefault: false,
    unlockHint: 'Win 1 Chess match against the Literary AI.',
    unlockTrigger: 'chess',
    chessWinsRequired: 1,
  },
  {
    id: 'q-chess-win-3',
    bookId: 'book-stoic-mind',
    bookTitle: 'Letters from a Stoic Mind',
    author: 'Elena Aurelia',
    text: 'Win with humility, lose with curiosity; both are teachers dressed in different robes.',
    tag: 'Mindset',
    isUnlockedByDefault: false,
    unlockHint: 'Win 3 Chess matches against the Literary AI.',
    unlockTrigger: 'chess',
    chessWinsRequired: 3,
  },
  {
    id: 'q-chess-win-5',
    bookId: 'book-clockwork-detective',
    bookTitle: 'The Clockwork Detective',
    author: 'Arthur Pendelton',
    text: 'When sixty-four squares align in silence, even time itself pauses to watch the checkmate.',
    tag: 'Wisdom',
    isUnlockedByDefault: false,
    unlockHint: 'Win 5 Chess matches against the Literary AI.',
    unlockTrigger: 'chess',
    chessWinsRequired: 5,
  },
];

export const BOOKS: Book[] = [
  {
    id: 'book-quiet-strategy',
    title: 'The Art of Quiet Strategy',
    author: 'Marcus Vance',
    coverAccentColor: '#9a3412',
    genre: 'Tactical Philosophy',
    description:
      'A meditative treatise on spatial harmony, patient tempo, and seeing beneath the surface of sixty-four squares.',
    chapters: [
      {
        id: 'strat-ch1',
        chapterNumber: 1,
        title: 'The Architecture of the Center',
        featuredQuoteIds: ['q-strat-ch1-inline', 'q-strat-ch1-quiz'],
        content: `Every contest of mind begins before the first clash of steel or wood. On the chessboard, as in daily craft, the novice looks immediately to the edges, chasing distant prizes and dramatic raids. Yet the four central squares—d4, d5, e4, and e5—hold the silent gravity of the entire battlefield.

Consider why a knight perched near the rim feels strangely diminished. From the edge, it touches at most four squares; placed near the center, its reach doubles to eight. Influence radiates outward from the heart of the board. When you place pawns and minor pieces where they watch the middle, you do not merely claim territory—you shorten the roads between your own forces while lengthening the journeys of your opponent.

[[quote:q-strat-ch1-inline|He who controls the center does not rush to strike; he simply denies his rival room to breathe.]]

Many eager players mistake motion for progress. They send a single knight bounding across enemy lines while their rooks still slumber behind unmoved pawns and their king remains uncastled in the drafty middle. Such premature raids resemble a speaker who shouts a conclusion before laying down a single premise. When the solitary attacker is pushed back by a modest pawn, the lost tempo cannot be bought back.

Instead, quiet strategy invites every piece into the conversation. Knights leap toward central outposts, bishops open clean diagonals, and the king slips gracefully behind a shelter of pawns through castling. Only when your army speaks in chorus should you search for tactical blows. Harmony precedes brilliance; preparation invites luck.`,
        quiz: [
          {
            id: 'sq-1-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'On move 4, your opponent pushes a rook pawn to h4 hoping to launch an early flank attack. Your knights are still on b1 and g1, and your king sits in the center.',
            prompt:
              'Applying Marcus Vance’s central architecture principle, what is the soundest strategic response?',
            options: [
              'Send your own knight immediately to g5 to punish their edge move before developing bishops.',
              'Stake a claim in d4/e4 and mobilize minor pieces toward central outposts so your army supports each other.',
              'Mirror their flank pawn with a4 to prevent them from gaining edge space.',
              'Shuffle your queen out to h5 to challenge their rook pawn directly.',
            ],
            correctIndex: 1,
            explanation:
              'Controlling d4, d5, e4, and e5 shortens lines of communication between your forces while an uncoordinated flank raid wastes precious tempo.',
            sourceExcerpt:
              'When you place pawns and minor pieces where they watch the middle, you do not merely claim territory—you shorten the roads between your own forces while lengthening the journeys of your opponent.',
          },
          {
            id: 'sq-1-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'Why does Marcus Vance compare a premature single-piece raid to shouting a conclusion before stating a premise?',
            options: [
              'Because the knight loses its ability to reach eight squares once it enters the center.',
              'Because attacking without backup forces you to retreat when a modest pawn challenges you, losing irrecoverable tempo.',
              'Because castling becomes illegal if a knight crosses the fourth rank early.',
              'Because rooks can only become active after the queens are traded.',
            ],
            correctIndex: 1,
            explanation:
              'An isolated piece lacks supporting premises; when chased back by an inexpensive pawn push, the attacker forfeits the initiative and development time.',
            sourceExcerpt:
              'Such premature raids resemble a speaker who shouts a conclusion before laying down a single premise. When the solitary attacker is pushed back by a modest pawn, the lost tempo cannot be bought back.',
          },
          {
            id: 'sq-1-3',
            type: 'sequence_order',
            cognitiveLevel: 'Analysis',
            prompt:
              'Order the three phases of opening harmony described in the chapter from foundation to strike:',
            items: [
              'Claim central squares (d4, d5, e4, e5) with pawns and minor pieces',
              'Open bishop diagonals and shelter the king behind pawns via castling',
              'Coordinate the full army in chorus before launching tactical blows',
            ],
            explanation:
              'Quiet strategy moves deliberately: first establish central influence, then finish development and king safety, and only then seek tactical strikes.',
            sourceExcerpt:
              'Only when your army speaks in chorus should you search for tactical blows. Harmony precedes brilliance; preparation invites luck.',
          },
          {
            id: 'sq-1-4',
            type: 'concept_match',
            cognitiveLevel: 'Comprehension',
            prompt:
              'Match each strategic element from the chapter with the concrete board advantage it provides:',
            pairs: [
              {
                left: 'Central Knight Outpost',
                right: 'Doubles reach from four edge squares to eight',
              },
              {
                left: 'Castling Early',
                right: 'Tucks the king behind pawns while uniting rooks',
              },
              {
                left: 'Premature Solitary Raid',
                right: 'Surrenders tempo when repelled by a humble pawn',
              },
            ],
            explanation:
              'Central pieces maximize mobility, castling solves both safety and rook activation, and lone raids lose time to simple pawn pushes.',
            sourceExcerpt:
              'From the edge, it touches at most four squares; placed near the center, its reach doubles to eight.',
          },
        ],
      },
      {
        id: 'strat-ch2',
        chapterNumber: 2,
        title: 'The Patience of Pawns and Tempo',
        featuredQuoteIds: ['q-strat-ch2-inline'],
        content: `Of all the wooden citizens upon the board, none teaches humility quite like the pawn. A queen can swoop across seven squares and return home a moment later; a rook can slide along an open file and retrace its steps. The pawn alone possesses no reverse gear. Once advanced, the square it leaves behind becomes an eternal memory—sometimes a fortified outpost for an enemy knight, sometimes a quiet doorway into your own camp.

[[quote:q-strat-ch2-inline|A pawn pushed without purpose is a promise you can never take back.]]

Because pawns are irreversible, master strategists treat every pawn move as an architectural commitment. Advancing a flank pawn to chase away a harmless bishop might feel assertive, yet it can weaken the dark or light squares around your castled king forever. Before pushing a pawn, ask two gentle questions: What new square does it guard, and what old square does it abandon?

Equally vital is the concept of tempo—the currency of time in a turn-based world. When you develop a piece while simultaneously threatening an enemy target, you gain a tempo, compelling your opponent to answer your rhythm rather than compose their own. Conversely, moving the same piece twice in the opening without cause grants your adversary a free turn to weave their plans.

Quiet strategy does not mean passive waiting. Sometimes the deepest move in a position is a calm prophylactic step—sliding a king one square off a dangerous diagonal or tucking a rook behind a future break—so that when the storm finally arrives, your house already stands upon stone.`,
        quiz: [
          {
            id: 'sq-2-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'Your opponent places a bishop on g4 pinning your knight. A teammate urges you to push h3 and g4 immediately to drive the bishop away from your castled kingside.',
            prompt:
              'Applying Marcus Vance’s warning about irreversible pawns, how should you evaluate pushing both flank pawns?',
            options: [
              'Push both immediately, because gaining space on the kingside always outweighs king shelter.',
              'Audit what old light or dark squares you abandon around your king—once pushed, those holes stay open forever.',
              'Ignore square weaknesses because pawns can retreat once the bishop leaves.',
              'Trade your queen first so enemy bishops can never target the kingside.',
            ],
            correctIndex: 1,
            explanation:
              'Pawns possess no reverse gear; chasing a harmless bishop with flank pawns often creates permanent structural wounds around your castled king.',
            sourceExcerpt:
              'Advancing a flank pawn to chase away a harmless bishop might feel assertive, yet it can weaken the dark or light squares around your castled king forever.',
          },
          {
            id: 'sq-2-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'How does the chapter distinguish quiet prophylactic strategy from passive waiting?',
            options: [
              'Prophylaxis retreats every piece behind the second rank until the opponent resigns.',
              'Prophylaxis takes deliberate preventive steps—like nudging a king off a risky diagonal—so your camp holds firm when tactics erupt.',
              'Passive waiting builds an unstoppable flank pawn storm on move three.',
              'Prophylaxis means moving the same knight twice in the opening to confuse your rival.',
            ],
            correctIndex: 1,
            explanation:
              'Quiet prophylaxis anticipates the storm in advance by fortifying weak squares or repositioning a rook before conflict begins.',
            sourceExcerpt:
              'Sometimes the deepest move in a position is a calm prophylactic step—sliding a king one square off a dangerous diagonal or tucking a rook behind a future break—so that when the storm finally arrives, your house already stands upon stone.',
          },
          {
            id: 'sq-2-3',
            type: 'concept_match',
            cognitiveLevel: 'Comprehension',
            prompt:
              'Pair each pawn or time concept from Chapter 2 with its true consequence on the board:',
            pairs: [
              {
                left: 'Irreversible Pawn Advance',
                right: 'Creates a permanent outpost or doorway behind itself',
              },
              {
                left: 'Developing with a Threat',
                right: 'Wins a tempo by forcing your rival onto your rhythm',
              },
              {
                left: 'Moving the Same Piece Twice Early',
                right: 'Grants your adversary a free turn to weave their plans',
              },
            ],
            explanation:
              'Every pawn push is permanent, active threats seize tempo, and aimless second moves donate initiative.',
            sourceExcerpt:
              'When you develop a piece while simultaneously threatening an enemy target, you gain a tempo, compelling your opponent to answer your rhythm rather than compose their own.',
          },
        ],
      },
      {
        id: 'strat-ch3',
        chapterNumber: 3,
        title: 'Clarity in the Endgame',
        featuredQuoteIds: ['q-strat-ch3-quiz'],
        content: `When the queens vanish from the board and only a handful of survivors remain, the clamor of the middlegame subsides into crystal silence. In this sparse landscape, deception no longer hides behind crowded ranks. Every square matters, and calculation replaces intuition as the final arbiter.

The greatest transformation of the endgame belongs to the king. Throughout the opening and middlegame, the king is sheltered behind wooden battlements, timid and guarded. Yet once heavy attackers leave the field, hiding the king in a corner becomes a costly error. A passive king watches helplessly while its opponent's monarch marches boldly to the center, escorting passed pawns and attacking weakened chains from behind.

Passed pawns—those brave foot soldiers with no enemy pawns blocking or guarding their path to the eighth rank—become the currency of victory. A rook belongs behind a passed pawn, pushing it forward like wind behind a sail, rather than standing awkwardly in front of it where its own advance blocks the promotion square.

Finally, the endgame rewards the art of opposition and Zugzwang: positions where the obligation to move becomes a burden rather than a privilege. When neither side wants to yield ground, the player who preserves a spare pawn tempo forces the rival king to step aside. Mastery in the endgame is nothing less than patience distilled—the willingness to improve your worst piece by one quiet square until victory ripens on its own.`,
        quiz: [
          {
            id: 'sq-3-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'The queens and knights have been traded off, leaving each side with a rook and a passed pawn on the a-file. Your rook currently sits on a7 directly in front of your passed pawn on a6.',
            prompt:
              'Based on Vance’s endgame principles, why should you reposition your rook behind the passed pawn?',
            options: [
              'Placing the rook in front keeps your king safely tucked on g1.',
              'Standing in front blocks your own promotion square, whereas sitting behind pushes the pawn forward like wind behind a sail.',
              'Rooks lose value if they move past the sixth rank.',
              'Moving behind the pawn forces an automatic Zugzwang.',
            ],
            correctIndex: 1,
            explanation:
              'A rook behind a passed pawn gains scope as the pawn advances, whereas a rook in front runs out of space and blocks the queening square.',
            sourceExcerpt:
              'A rook belongs behind a passed pawn, pushing it forward like wind behind a sail, rather than standing awkwardly in front of it where its own advance blocks the promotion square.',
          },
          {
            id: 'sq-3-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'Why does keeping the king sheltered in a corner shift from wise prudence in the middlegame to a costly error in the endgame?',
            options: [
              'Because pawns promote faster when a king stays on the back rank.',
              'Because once heavy attackers vanish, checkmate danger subsides and the monarch must march centrally to escort pawns and raid weak chains.',
              'Because the king gains knight movement in the endgame.',
              'Because keeping a king in the corner triggers stalemate automatically.',
            ],
            correctIndex: 1,
            explanation:
              'Without queens and heavy batteries stalking the king, passivity wastes your strongest endgame escort and cedes the center to the rival monarch.',
            sourceExcerpt:
              'Yet once heavy attackers leave the field, hiding the king in a corner becomes a costly error. A passive king watches helplessly while its opponent’s monarch marches boldly to the center.',
          },
          {
            id: 'sq-3-3',
            type: 'sequence_order',
            cognitiveLevel: 'Analysis',
            prompt:
              'Arrange the endgame transition sequence from queen trade to Zugzwang mastery:',
            items: [
              'Heavy attackers leave the board, removing immediate mating threats',
              'Activate the king toward the center and post rooks behind passed pawns',
              'Use spare pawn tempi and opposition to force the rival king aside in Zugzwang',
            ],
            explanation:
              'Endgame play flows from reduced tactical danger, to king and rook activation, to decisive tempo and opposition battles.',
            sourceExcerpt:
              'When neither side wants to yield ground, the player who preserves a spare pawn tempo forces the rival king to step aside.',
          },
        ],
      },
    ],
  },
  {
    id: 'book-stoic-mind',
    title: 'Letters from a Stoic Mind',
    author: 'Elena Aurelia',
    coverAccentColor: '#1e3a5f',
    genre: 'Philosophical Essays',
    description:
      'Timeless reflections on composure under pressure, emotional resilience after a blunder, and the discipline of steady attention.',
    chapters: [
      {
        id: 'stoic-ch1',
        chapterNumber: 1,
        title: 'On Losing a Piece Without Losing Yourself',
        featuredQuoteIds: ['q-stoic-ch1-inline'],
        content: `My dear friend, you wrote to me in frustration last evening after overlooking a hidden bishop and losing your rook in a single careless instant. You confessed that the mistake ruined not only that match, but your appetite for the next three games. Let us examine why a single wooden tower weighs so heavily upon your spirit.

The error itself happened in one second; the suffering that followed lasted all night. Notice the division between the two. The blunder belongs to the past, carved into notation that no amount of regret can rewrite. The agitation, however, is a fresh move you keep playing against yourself over and over.

[[quote:q-stoic-ch1-inline|Do not mourn the piece you sacrificed for harmony; mourn only the clarity you surrendered to anger.]]

When a setback strikes—whether a knight falls into a fork or a careful plan unravels at work—the mind craves dramatic revenge. It wants to throw pawns forward recklessly to prove it is not defeated. Yet anger is the poorest tactician in the room. It narrows your vision until you see only what you wish were true, blind to the quiet counterplay still resting right before your eyes.

Whenever a mistake occurs, practice the discipline of the reset. Sit back for five steady seconds. Look at the board not as the wounded victim of your earlier self, but as a fresh visitor encountering a fascinating puzzle for the first time. Ask simply: "Given this exact position now, what is the finest move available?" You will be astonished how often resilience turns a lost afternoon into a brilliant save.`,
        quiz: [
          {
            id: 'st-1-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'Midway through an intense match—or a high-stakes presentation—you realize you overlooked a simple detail and lost an advantage. Adrenaline urges you to immediately force a risky counter-gambit.',
            prompt:
              'Applying Elena Aurelia’s "discipline of the reset," what should your very first step be?',
            options: [
              'Push flank pawns recklessly to prove you are still dangerous.',
              'Pause five steady seconds, detach from your wounded pride, and evaluate the exact position like a fresh puzzle.',
              'Replay the mistake in your head until you memorize never to blink again.',
              'Resign at once so you do not have to endure a difficult defense.',
            ],
            correctIndex: 1,
            explanation:
              'Stepping back for five seconds separates the past blunder from present clarity, revealing quiet counterplay invisible to anger.',
            sourceExcerpt:
              'Look at the board not as the wounded victim of your earlier self, but as a fresh visitor encountering a fascinating puzzle for the first time.',
          },
          {
            id: 'st-1-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'Why does Elena Aurelia argue that a one-second blunder causes suffering that lasts all night?',
            options: [
              'Because the rating penalty takes hours to recover mathematically.',
              'Because while the mistake belongs irreversibly to the past, ongoing agitation is a fresh self-inflicted move we keep replaying.',
              'Because losing a rook makes every subsequent game statistically unwinnable.',
              'Because teammates never forgive careless oversights.',
            ],
            correctIndex: 1,
            explanation:
              'Aurelia separates the fixed historical error from our repeated present choice to stay agitated.',
            sourceExcerpt:
              'The blunder belongs to the past, carved into notation that no amount of regret can rewrite. The agitation, however, is a fresh move you keep playing against yourself over and over.',
          },
          {
            id: 'st-1-3',
            type: 'concept_match',
            cognitiveLevel: 'Comprehension',
            prompt:
              'Match each emotional reaction or Stoic practice with its effect on tactical vision:',
            pairs: [
              {
                left: 'Anger & Revenge',
                right: 'Narrows sight to wishful thinking and blinds counterplay',
              },
              {
                left: 'Five-Second Reset',
                right: 'Transforms a setback into an objective puzzle from move N',
              },
              {
                left: 'Obsessive Regret',
                right: 'Compounds a one-second error across the next three games',
              },
            ],
            explanation:
              'Revenge narrows vision, regret spills over into future games, while an objective reset unlocks resourceful saves.',
            sourceExcerpt:
              'Yet anger is the poorest tactician in the room. It narrows your vision until you see only what you wish were true, blind to the quiet counterplay still resting right before your eyes.',
          },
        ],
      },
      {
        id: 'stoic-ch2',
        chapterNumber: 2,
        title: 'The Quiet Tyranny of the Clock',
        featuredQuoteIds: ['q-stoic-ch2-quiz'],
        content: `Observe how differently a person thinks when a sandglass or ticking clock sits beside their elbow. Without haste, the mind traces clean branches of consequence: if I go here, she goes there, and my bishop remains defended. Yet the moment we surrender to the illusion of urgency, we stop seeing branches and start grabbing at shadows.

Modern life surrounds us with artificial clocks—notifications, hurried replies, and the quiet vanity of appearing quick rather than sound. We confuse speed of reaction with depth of understanding. Yet nobody remembers how briskly a flawed letter was posted; they remember whether its counsel held steady in a gale.

True composure does not mean moving sluggishly. It means refusing to let noise dictate your tempo. In moments of tension, deliberately anchor your attention to something small and physical: the weight of your breath, the grain of the desk beneath your wrist, the clear geometry of the rank in front of you. By slowing the inner pulse, you paradoxically recover time, because calm thought spots the obvious answer in ten seconds while panic wanders in circles for two minutes.

Guard your attention as a rare inkwell. Every anxious glance at the clock spills a drop you needed for writing clearly. Spend your focus on the move in front of you, and let the clock attend to itself.`,
        quiz: [
          {
            id: 'st-2-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'With two minutes left on your clock—or a flood of urgent messages in your inbox—you feel tempted to send the first rapid reply that crosses your mind to look decisive.',
            prompt:
              'According to Aurelia’s "Quiet Tyranny of the Clock," how can you regain speed without sacrificing soundness?',
            options: [
              'Glance at the countdown every five seconds so urgency keeps your adrenaline high.',
              'Anchor your focus physically—breath, desk grain, board geometry—so a calm mind spots the clean line in ten seconds instead of panicking for two minutes.',
              'Play only pre-memorized moves regardless of what changed on the board.',
              'Delay making any decision until only one second remains.',
            ],
            correctIndex: 1,
            explanation:
              'Slowing the inner pulse eliminates frantic circling and paradoxically saves real time on the clock.',
            sourceExcerpt:
              'By slowing the inner pulse, you paradoxically recover time, because calm thought spots the obvious answer in ten seconds while panic wanders in circles for two minutes.',
          },
          {
            id: 'st-2-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'Why does Aurelia warn that every anxious glance at the clock "spills a drop" from a rare inkwell?',
            options: [
              'Because clocks drain battery faster when watched closely.',
              'Because attention is finite; worrying about elapsed time steals the very mental focus required to choose well.',
              'Because staring at the clock violates tournament rules.',
              'Because writing chess notation uses up physical ink too fast.',
            ],
            correctIndex: 1,
            explanation:
              'Attention spent checking the timer cannot simultaneously calculate consequences cleanly.',
            sourceExcerpt:
              'Guard your attention as a rare inkwell. Every anxious glance at the clock spills a drop you needed for writing clearly.',
          },
          {
            id: 'st-2-3',
            type: 'sequence_order',
            cognitiveLevel: 'Analysis',
            prompt:
              'Order the mental shift Aurelia outlines for escaping hurried panic under time pressure:',
            items: [
              'Notice artificial urgency tempting you to confuse quick reaction with sound depth',
              'Anchor attention to breath, desk texture, and the board geometry in front of you',
              'Trace clear branches of consequence calmly to spot the sound choice efficiently',
            ],
            explanation:
              'Recognizing false urgency comes first, followed by physical grounding, which restores clean branch calculation.',
            sourceExcerpt:
              'Without haste, the mind traces clean branches of consequence: if I go here, she goes there, and my bishop remains defended.',
          },
        ],
      },
      {
        id: 'stoic-ch3',
        chapterNumber: 3,
        title: 'The Circle of Control',
        featuredQuoteIds: ['q-stoic-ch3-inline', 'q-stoic-ch3-quiz'],
        content: `No philosopher worth reading ever promised that careful preparation guarantees applause or victory. Even the finest grandmaster meets days when an opponent discovers an inspired resource, or when fatigue clouds the final calculation. What, then, remains wholly ours?

Only two things belong entirely inside your gates: the honesty of your effort before the choice, and the dignity of your bearing after the result. You cannot command the weather, the cards dealt across the felt, or the inspiration of the rival sitting opposite you. You can command whether you look carefully for threats, whether you treat your challenger with grace, and whether you inspect your defeats with curiosity rather than pride.

[[quote:q-stoic-ch3-inline|Fortune sets the opening position, yet character decides how patiently we play the middle game.]]

Consider a player who wins solely through an opponent's oversight and boasts of genius; that player learns nothing and grows brittle. Consider another who loses a hard-fought endgame, shakes hands warmly, and spends ten quiet minutes examining where the tide turned. Which of the two leaves the hall stronger?

Hold your ambitions lightly, yet hold your standards high. Play every move with care, accept every verdict with steadiness, and remember that the game is never merely the trophy on the shelf—it is the quiet person you become while studying the board.`,
        quiz: [
          {
            id: 'st-3-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'You prepared deeply for a championship match, checked every tactic twice, yet still lost a tense endgame because your opponent uncovered a subtle resource you could not foresee.',
            prompt:
              'Inside Aurelia’s "Circle of Control," which response preserves both dignity and long-term mastery?',
            options: [
              'Boast that you played better objectively and refuse to review the game.',
              'Shake hands warmly, inspect with curiosity where the tide turned, and measure yourself by honest effort and bearing.',
              'Abandon serious preparation since results depend purely on luck.',
              'Switch immediately to speed games where calculation matters less.',
            ],
            correctIndex: 1,
            explanation:
              'Honest effort before the choice and graceful, curious review afterward lie wholly inside your gates.',
            sourceExcerpt:
              'Only two things belong entirely inside your gates: the honesty of your effort before the choice, and the dignity of your bearing after the result.',
          },
          {
            id: 'st-3-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'Why does Aurelia claim a player who wins purely through a rival’s blunder grows "brittle"?',
            options: [
              'Because easy wins drain tournament Ink rewards.',
              'Because attributing luck to genius skips honest self-examination, leaving their real weaknesses untouched.',
              'Because opponents refuse rematches after blundering.',
              'Because boasting uses up opening preparation.',
            ],
            correctIndex: 1,
            explanation:
              'Mistaking an opponent’s oversight for personal mastery halts learning and cracks under stronger opposition.',
            sourceExcerpt:
              'Consider a player who wins solely through an opponent’s oversight and boasts of genius; that player learns nothing and grows brittle.',
          },
          {
            id: 'st-3-3',
            type: 'concept_match',
            cognitiveLevel: 'Comprehension',
            prompt:
              'Separate what lies outside your gates from what remains yours inside the Circle of Control:',
            pairs: [
              {
                left: 'Pre-Move Vigilance',
                right: 'Wholly inside your control before committing to a choice',
              },
              {
                left: 'Rival’s Inspired Resource',
                right: 'Outside your command, belonging to fortune and the opponent',
              },
              {
                left: 'Post-Loss Curiosity',
                right: 'Turns an adverse verdict into lasting personal strength',
              },
            ],
            explanation:
              'You govern your own care before moving and your grace and curiosity afterward—never the rival’s inspiration.',
            sourceExcerpt:
              'You can command whether you look carefully for threats, whether you treat your challenger with grace, and whether you inspect your defeats with curiosity rather than pride.',
          },
        ],
      },
    ],
  },
  {
    id: 'book-clockwork-detective',
    title: 'The Clockwork Detective',
    author: 'Arthur Pendelton',
    coverAccentColor: '#3f6212',
    genre: 'Mystery Novella',
    description:
      'In foggy 1894 London, inspector Clara Finch investigates a vanished chess automaton—and every clue hides inside the details.',
    chapters: [
      {
        id: 'clock-ch1',
        chapterNumber: 1,
        title: 'The Silent Automaton of Fleet Street',
        featuredQuoteIds: ['q-clock-ch1-inline'],
        content: `Rain drummed against the stained-glass transom of the Bellwether Salon as Inspector Clara Finch stepped over the velvet rope. At the center of the parlor stood an empty mahogany cabinet topped by an inlaid ebony chessboard. Half a dozen gas lamps hissed softly, casting bronze halos over the scattered ivory pieces—all except one.

"The Clockwork Baron vanished between eight and nine o'clock," whispered proprietor Nathaniel Cross, wringing his spectacles. "For three months, our brass automaton defeated every challenger in London without uttering a syllable. Tonight, I locked the parlor at eight sharp to fetch tea. When I returned at nine, the cabinet doors hung wide, the Baron's brass torso was gone, and only a single black knight remained resting on square f6."

Clara knelt beside the table with a pocket lens. No splintered wood marked the lock on the parlor door, and the tall street-facing windows remained latched from the inside with dry cobwebs bridging their brass bolts. Yet along the rim of the chessboard, she spotted three faint smudges of lavender wax and a tiny crescent-shaped scratch beside the hinged panel beneath the cabinet.

[[quote:q-clock-ch1-inline|Brass gears never lie—only the watchmaker who winds them in the dark.]]

"Tell me, Mr. Cross," Clara murmured, tapping the mahogany side panel gently with her knuckle. The wood answered with a hollow, echoing knock far too resonant for solid machinery. "How tall was your clockmaker, Mr. Julian Vance—and why does this pedestal smell faintly of peppermint lozenges and coal dust?"`,
        quiz: [
          {
            id: 'cl-1-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'Proprietor Nathaniel Cross insists a thief must have climbed in through the Fleet Street windows between eight and nine o’clock. You inspect the frames with your pocket lens.',
            prompt:
              'Which physical evidence allows Inspector Clara Finch to immediately rule out an outside window break-in?',
            options: [
              'A single black knight sits untouched on square f6.',
              'The tall windows are latched from the inside with unbroken dry cobwebs spanning their brass bolts.',
              'Gas lamps cast bronze halos across scattered ivory pieces.',
              'Rainwater drums loudly against the stained-glass transom.',
            ],
            correctIndex: 1,
            explanation:
              'Unbroken dry cobwebs bridging an interior bolt prove the window could not have been opened recently from inside or outside.',
            sourceExcerpt:
              'No splintered wood marked the lock on the parlor door, and the tall street-facing windows remained latched from the inside with dry cobwebs bridging their brass bolts.',
          },
          {
            id: 'cl-1-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'Why did Clara’s gentle knuckle-tap on the mahogany cabinet contradict Nathaniel Cross’s claim of a purely mechanical automaton?',
            options: [
              'Brass clockwork smells strongly of rainwater when wound tight.',
              'Solid clockwork machinery dampens sound, whereas the resonant hollow echo revealed hidden space large enough for a human operator.',
              'Mahogany cannot support an inlaid ebony chessboard without iron springs.',
              'The crescent scratch showed Cross had dropped the keys.',
            ],
            correctIndex: 1,
            explanation:
              'A genuinely gear-packed pedestal would sound dense; the hollow acoustic echo—paired with peppermint scent—betrayed human concealment.',
            sourceExcerpt:
              'The wood answered with a hollow, echoing knock far too resonant for solid machinery. "How tall was your clockmaker, Mr. Julian Vance—and why does this pedestal smell faintly of peppermint lozenges and coal dust?"',
          },
          {
            id: 'cl-1-3',
            type: 'concept_match',
            cognitiveLevel: 'Comprehension',
            prompt:
              'Connect each parlor clue Clara uncovered with what it logically implied about the disappearance:',
            pairs: [
              {
                left: 'Unbroken Dry Cobwebs on Window Bolts',
                right: 'Ruled out outside burglary through the street windows',
              },
              {
                left: 'Hollow Pedestal Echo & Peppermint',
                right: 'Betrayed a concealed human occupant inside the cabinet',
              },
              {
                left: 'Lavender Wax Smudges & Black Knight f6',
                right: 'Left deliberate personal traces of the operator’s exit',
              },
            ],
            explanation:
              'Each sensory detail eliminated impossible theories and pointed directly toward Julian Vance.',
            sourceExcerpt:
              'Yet along the rim of the chessboard, she spotted three faint smudges of lavender wax and a tiny crescent-shaped scratch beside the hinged panel beneath the cabinet.',
          },
        ],
      },
      {
        id: 'clock-ch2',
        chapterNumber: 2,
        title: 'Footprints in the Wax',
        featuredQuoteIds: ['q-clock-ch2-inline', 'q-clock-ch2-quiz'],
        content: `Clara followed the scent of coal dust to the back staircase leading down toward the Bellwether Salon's cellar boiler. Nathaniel Cross insisted the stairs were disused, yet the brass banister gleamed clean where a gloved palm had recently brushed away soot.

In the boiler room, beside a stack of discarded theater playbills, sat a velvet-lined trunk stamped with the initials J.V. Inside lay no brass automaton—only an intricate pair of articulated gauntlets, a pair of smoked spectacles, and a leather-bound notebook filled with Knight's Tour puzzles and railway timetables for Dover.

[[quote:q-clock-ch2-inline|Look not where the magician points his ivory cane, but where the dust has been disturbed.]]

"Of course," Clara breathed, holding a playbill toward the lantern. Two years earlier, Julian Vance had been a celebrated stage illusionist before a theatre fire ruined his livelihood. His "Clockwork Baron" had never been powered by springs at all; concealed inside the hollow mahogany pedestal, Vance himself had operated the articulated gauntlets via hidden mirrors and magnets beneath the board.

Why then had he staged a disappearance? Flipping to the final page of the notebook, Clara found a circled sum: five hundred pounds owed to a Fleet Street printer, sealed in lavender wax—the exact wax smudged along the chessboard rim. Someone had discovered Vance's secret and threatened exposure unless paid by midnight. Yet the midnight train to Dover had not departed yet; it waited twenty minutes hence at Charing Cross, and Vance had left one deliberate clue on f6.`,
        quiz: [
          {
            id: 'cl-2-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'Cross claims the back cellar stairs have not been touched in years. Walking down, you spot soot coating every handrail except for one bright, polished brass section.',
            prompt:
              'Applying Clara’s principle ("Look not where the magician points..."), what does that clean patch establish?',
            options: [
              'Housekeepers only polish the cellar brass on Thursdays.',
              'Someone used the supposedly disused stairs recently, brushing soot away with a gloved hand.',
              'Coal dust naturally avoids brass surfaces.',
              'A thief broke in upward from the Dover railway tunnel.',
            ],
            correctIndex: 1,
            explanation:
              'Disturbed dust contradicts Cross’s statement and maps the suspect’s true escape path to the boiler room.',
            sourceExcerpt:
              'Nathaniel Cross insisted the stairs were disused, yet the brass banister gleamed clean where a gloved palm had recently brushed away soot.',
          },
          {
            id: 'cl-2-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'How did the contents of the cellar trunk both explain the "Clockwork Baron’s" skill and reveal Vance’s motive to flee?',
            options: [
              'A steam engine showed he planned to patent a chess computer in Dover.',
              'Gauntlets, mirrors, and magnets proved a stage illusion, while a lavender-waxed £500 debt note exposed extortion forcing flight before midnight.',
              'The Knight’s Tour notebook proved Cross stole ivory pieces from his theater.',
              'Smoked spectacles confirmed Vance was actually a blindfold champion.',
            ],
            correctIndex: 1,
            explanation:
              'The illusionist tools solved the mechanical mystery, and the lavender wax seal matched the chessboard smudges and pointed to blackmail.',
            sourceExcerpt:
              'Concealed inside the hollow mahogany pedestal, Vance himself had operated the articulated gauntlets via hidden mirrors and magnets beneath the board... Someone had discovered Vance’s secret and threatened exposure unless paid by midnight.',
          },
          {
            id: 'cl-2-3',
            type: 'sequence_order',
            cognitiveLevel: 'Analysis',
            prompt:
              'Trace Clara’s deductive chain inside the Bellwether Salon from scent to destination:',
            items: [
              'Follow coal dust to a cellar stair banister wiped clean of soot',
              'Inspect trunk J.V. holding gauntlets, mirrors, magnets, and a lavender-sealed debt note',
              'Read the Dover railway timetable pointing to the midnight train at Charing Cross',
            ],
            explanation:
              'Physical trace -> workshop apparatus & motive -> escape timetable gave Clara twenty minutes to intercept Vance.',
            sourceExcerpt:
              'Yet the midnight train to Dover had not departed yet; it waited twenty minutes hence at Charing Cross, and Vance had left one deliberate clue on f6.',
          },
        ],
      },
      {
        id: 'clock-ch3',
        chapterNumber: 3,
        title: 'Endgame at Charing Cross',
        featuredQuoteIds: ['q-clock-ch3-quiz'],
        content: `Stepping onto the fog-wreathed platform of Charing Cross Station with five minutes to spare, Clara scanned the third-class carriages. Most passengers huddled behind collars and newspapers, but near the steaming locomotive stood a tall gentleman carrying a wooden hatbox and chewing quietly on a peppermint lozenge.

"A clever Knight's Tour, Mr. Vance," Clara said softly as she fell into step beside him. "Square f6—the classic launching point for a quiet retreat, and the knight's final leap toward the border."

Julian Vance froze for half a heartbeat before a rueful smile touched his pale face. "I wondered if anyone in London would notice the lavender wax, Inspector. For the record, I stole nothing from Mr. Cross. Every brass gear in that cabinet belonged to my workshop, and I only vanished because Mr. Cross himself discovered my secret—and demanded half my gate receipts to stay silent."

Clara studied his ink-stained fingers and the frayed cuffs of his coat. "Mr. Cross neglected to mention that blackmail was his preferred opening," she replied calmly. "Still, disappearing with the salon's centerpiece looks rather guilty on paper. Come back with me to Fleet Street; we shall return the hollow cabinet to the public light, settle your printer's note fairly, and place an honest man's blackmail ledger before the magistrate."

As the Dover train exhaled a silver plume of steam into the night, Vance inclined his head. Sometimes, Clara reflected, solving a mystery is not about trapping every piece on the board—it is about setting the honest ones free.`,
        quiz: [
          {
            id: 'cl-3-1',
            type: 'scenario',
            cognitiveLevel: 'Application',
            scenarioContext:
              'You confront Julian Vance beside the Dover train. He explains that every brass gear belonged to his own workshop and that proprietor Cross was extorting half his receipts—yet vanishing with the salon’s centerpiece still looks guilty on paper.',
            prompt:
              'How does Inspector Clara balance justice with compassion rather than merely arresting Vance or letting him vanish?',
            options: [
              'Destroy the lavender-wax ledger and send Vance secretly to Dover.',
              'Escort Vance back to return the cabinet openly, settle his legitimate printer’s debt, and bring Cross’s blackmail ledger before the magistrate.',
              'Confiscate the Clockwork Baron for Scotland Yard and ignore Cross’s extortion.',
              'Fine Vance five hundred pounds for the Knight’s Tour clue.',
            ],
            correctIndex: 1,
            explanation:
              'Clearing the disappearance openly prevents false guilt while ensuring the true crime—Cross’s extortion—faces the magistrate.',
            sourceExcerpt:
              'Come back with me to Fleet Street; we shall return the hollow cabinet to the public light, settle your printer’s note fairly, and place an honest man’s blackmail ledger before the magistrate.',
          },
          {
            id: 'cl-3-2',
            type: 'conceptual_mcq',
            cognitiveLevel: 'Analysis',
            prompt:
              'What double meaning did square f6 carry in Julian Vance’s parting message?',
            options: [
              'It marked the exact locker number holding Cross’s keys.',
              'In both chess and Knight’s Tour puzzles, f6 serves as a quiet launching point for retreat toward the edge.',
              'It challenged Clara to a three-move endgame problem in London.',
              'It indicated seat 6 in the third-class carriage to Dover.',
            ],
            correctIndex: 1,
            explanation:
              'A knight leaving f6 leaps naturally toward the board’s border—mirroring Vance’s midnight retreat toward the Dover coast.',
            sourceExcerpt:
              '"Square f6—the classic launching point for a quiet retreat, and the knight’s final leap toward the border."',
          },
          {
            id: 'cl-3-3',
            type: 'concept_match',
            cognitiveLevel: 'Comprehension',
            prompt:
              'Match each thread from Charing Cross Station with how Clara resolved the truth:',
            pairs: [
              {
                left: 'Peppermint Lozenge & Wooden Hatbox',
                right: 'Confirmed Vance’s identity among muffled platform travelers',
              },
              {
                left: 'Nathaniel Cross’s Secret Demand',
                right: 'Exposed the salon proprietor as the real blackmailer',
              },
              {
                left: 'Setting Honest Pieces Free',
                right: 'Preferred truth and fair restitution over mechanical arrest',
              },
            ],
            explanation:
              'Clara united physical observation at the platform with moral clarity about who truly committed the crime.',
            sourceExcerpt:
              'Sometimes, Clara reflected, solving a mystery is not about trapping every piece on the board—it is about setting the honest ones free.',
          },
        ],
      },
    ],
  },
  THREE_IMMORTAL_GAMES_BOOK,
];

export const AI_DIFFICULTIES: {
  id: 'novice' | 'tactician' | 'grandmaster';
  name: string;
  persona: string;
  depth: number;
  rewardInk: number;
  description: string;
}[] = [
  {
    id: 'novice',
    name: 'Novice',
    persona: 'The Apprentice Scribe',
    depth: 1,
    rewardInk: 15,
    description: 'Plays intuitive one-move responses. Ideal for relaxed play (+15 Ink on win).',
  },
  {
    id: 'tactician',
    name: 'Tactician',
    persona: 'The Stoic Tactician',
    depth: 2,
    rewardInk: 30,
    description: 'Spots short tactics and defends material carefully (+30 Ink on win).',
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster',
    persona: 'The Clockwork Baron',
    depth: 3,
    rewardInk: 50,
    description: 'Deep Alpha-Beta search with positional tables (+50 Ink on win).',
  },
];
