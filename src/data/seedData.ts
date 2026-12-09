import type { BoardTheme, Book, Quote } from '../types/game';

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
            question: 'Which four squares represent the primary center of the chessboard?',
            options: ['c3, c6, f3, f6', 'd4, d5, e4, e5', 'a1, a8, h1, h8', 'd3, e3, d6, e6'],
            correctIndex: 1,
            explanation: 'The chapter identifies d4, d5, e4, and e5 as the four central squares holding the gravity of the board.',
          },
          {
            id: 'sq-1-2',
            question: 'How many squares can a knight reach from the center compared to the rim?',
            options: [
              'Up to eight from the center versus at most four on the edge',
              'Six from the center versus two on the edge',
              'Ten from the center versus six on the edge',
              'A knight always controls the same number of squares',
            ],
            correctIndex: 0,
            explanation: 'Near the rim a knight touches at most four squares, whereas in the center its reach doubles to eight.',
          },
          {
            id: 'sq-1-3',
            question: 'What mistake do eager novices often make in the opening?',
            options: [
              'Castling too early',
              'Launching premature raids with one piece before developing the rest',
              'Trading queens on move ten',
              'Protecting their central pawns',
            ],
            correctIndex: 1,
            explanation: 'Vance warns against sending a single piece across enemy lines while knights, bishops, and rooks remain undeveloped.',
          },
          {
            id: 'sq-1-4',
            question: 'What dual purpose does castling serve according to the chapter?',
            options: [
              'It wins a pawn immediately',
              'It brings the king to shelter and helps connect/activate the rooks',
              'It forces a queen exchange',
              'It locks the center permanently',
            ],
            correctIndex: 1,
            explanation: 'Castling tucks the king behind a pawn shelter while bringing the rooks into play as part of harmonious development.',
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
            question: 'Why does Marcus Vance call every pawn move an "architectural commitment"?',
            options: [
              'Pawns are worth more points than rooks',
              'Pawns can never move backward, permanently changing square control',
              'Pawns can promote on the fourth rank',
              'Pawns block bishops from moving sideways',
            ],
            correctIndex: 1,
            explanation: 'Unlike other pieces, pawns have no reverse gear; squares they leave behind remain permanently altered.',
          },
          {
            id: 'sq-2-2',
            question: 'What two questions should you ask before pushing a pawn?',
            options: [
              'Can it capture a queen, and can it check the king?',
              'What new square does it guard, and what old square does it abandon?',
              'How fast can it promote, and is the clock ticking?',
              'Is it a white square or a dark square?',
            ],
            correctIndex: 1,
            explanation: 'The text recommends asking what new square the pawn guards and what old square it leaves undefended.',
          },
          {
            id: 'sq-2-3',
            question: 'What does it mean to "gain a tempo"?',
            options: [
              'Playing faster on the clock than your opponent',
              'Improving your position while creating a threat that forces a response',
              'Sacrificing a rook for two pawns',
              'Moving the same knight three times in a row',
            ],
            correctIndex: 1,
            explanation: 'Gaining a tempo means advancing your own plan while posing a threat that compels the opponent to respond.',
          },
          {
            id: 'sq-2-4',
            question: 'What is an example of a "prophylactic step" mentioned in the chapter?',
            options: [
              'Sliding a king off a dangerous diagonal before a storm arrives',
              'Giving away a queen for shock value',
              'Pushing all flank pawns forward simultaneously',
              'Refusing to castle for the entire game',
            ],
            correctIndex: 0,
            explanation: 'Prophylaxis anticipates threats early—such as stepping a king off an exposed diagonal before tactics erupt.',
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
            question: 'How does the king’s role change in the endgame?',
            options: [
              'It must remain tucked in the corner forever',
              'It becomes an active fighting piece that marches toward the center',
              'It gains the ability to move like a knight',
              'It can no longer capture pawns',
            ],
            correctIndex: 1,
            explanation: 'Once heavy attackers leave the board, an active king helps escort passed pawns and attack weak targets.',
          },
          {
            id: 'sq-3-2',
            question: 'Where does a rook ideally belong relative to a passed pawn?',
            options: [
              'Directly in front of the pawn on the promotion square',
              'Behind the passed pawn to support its advance',
              'As far away on the opposite edge as possible',
              'Pinned to its own king',
            ],
            correctIndex: 1,
            explanation: 'Placing the rook behind the passed pawn pushes it forward without blocking its path to promotion.',
          },
          {
            id: 'sq-3-3',
            question: 'What is "Zugzwang" as described in the chapter?',
            options: [
              'A double check from a knight and bishop',
              'A situation where having to move is a disadvantage',
              'A rule allowing two pawns to move at once',
              'An opening trap against the Sicilian Defense',
            ],
            correctIndex: 1,
            explanation: 'Zugzwang describes positions where the obligation to make a legal move worsens your position.',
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
            question: 'According to Elena Aurelia, what separates a blunder from prolonged suffering?',
            options: [
              'The blunder is in the past, whereas agitation is a fresh move you keep choosing',
              'Blunders only happen to beginners',
              'Suffering helps you calculate deeper variations',
              'Nothing; every mistake deserves hours of regret',
            ],
            correctIndex: 0,
            explanation: 'She distinguishes the one-second past error from the ongoing agitation we inflict on ourselves afterward.',
          },
          {
            id: 'st-1-2',
            question: 'Why is anger called "the poorest tactician in the room"?',
            options: [
              'It makes you resign too early every time',
              'It narrows vision and invites reckless attacks blind to real counterplay',
              'It violates tournament etiquette rules',
              'It forces you to play too slowly',
            ],
            correctIndex: 1,
            explanation: 'Anger narrows focus to reckless revenge and blinds the player to calm defensive or counterattacking resources.',
          },
          {
            id: 'st-1-3',
            question: 'What mental exercise does the letter recommend immediately after a mistake?',
            options: [
              'Flip the board and start a new match immediately',
              'View the board like a fresh visitor seeing a puzzle for the first time',
              'Blame the lighting in the room',
              'Memorize twenty moves of opening theory',
            ],
            correctIndex: 1,
            explanation: 'Aurelia advises sitting back and viewing the current position as a fresh puzzle to find the best move from here.',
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
            question: 'What illusion does the ticking clock create according to Chapter 2?',
            options: [
              'It makes the board look larger than it is',
              'It lures us into confusing speed of reaction with depth of understanding',
              'It improves tactical calculation automatically',
              'It guarantees a draw by repetition',
            ],
            correctIndex: 1,
            explanation: 'Urgency tempts people to mistake fast reactions for sound judgment.',
          },
          {
            id: 'st-2-2',
            question: 'How can anchoring to something physical (like breath or the desk) save time?',
            options: [
              'It pauses the tournament clock',
              'Calm thought spots the clear move quickly while panic wastes minutes circling',
              'It distracts the opponent',
              'It forces an automatic hint',
            ],
            correctIndex: 1,
            explanation: 'Slowing the inner pulse restores clarity so you find good moves faster than frantic overthinking.',
          },
          {
            id: 'st-2-3',
            question: 'What metaphor does Aurelia use for attention at the end of the letter?',
            options: [
              'A fragile glass pawn',
              'A rare inkwell that spills with every anxious glance',
              'A pendulum swinging in fog',
              'An iron fortress',
            ],
            correctIndex: 1,
            explanation: 'She compares attention to a rare inkwell, noting that anxious glances spill drops needed for clear thought.',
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
            question: 'Which two things lie wholly inside our control according to Elena Aurelia?',
            options: [
              'Our opponent’s blunders and the final score',
              'The honesty of our effort before a choice and the dignity of our bearing after the result',
              'Opening luck and tournament pairings',
              'Whether the weather stays fair',
            ],
            correctIndex: 1,
            explanation: 'She writes that only honest preparation/effort before choosing and dignified bearing afterward belong fully to us.',
          },
          {
            id: 'st-3-2',
            question: 'Why does a player who boasts after winning via an opponent’s blunder grow "brittle"?',
            options: [
              'Because they lose all their Ink points',
              'Because they learn nothing from the match and mistake luck for mastery',
              'Because knights are weaker in the endgame',
              'Because they always run out of time',
            ],
            correctIndex: 1,
            explanation: 'Celebrating unearned victories skips honest reflection and prevents genuine growth.',
          },
          {
            id: 'st-3-3',
            question: 'What makes a defeated player leave the hall stronger than a boastful winner?',
            options: [
              'Shaking hands warmly and calmly examining where the tide turned',
              'Demanding an immediate rematch under faster time controls',
              'Memorizing quotes without applying them',
              'Avoiding difficult opponents in the future',
            ],
            correctIndex: 0,
            explanation: 'Graceful defeat paired with curious analysis builds lasting strength.',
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
            question: 'Which single chess piece remained on the board when the Clockwork Baron vanished?',
            options: ['A white queen on d4', 'A black knight on f6', 'A white rook on a1', 'A black bishop on c5'],
            correctIndex: 1,
            explanation: 'Nathaniel Cross tells Clara that only a single black knight remained resting on square f6.',
          },
          {
            id: 'cl-1-2',
            question: 'How did Clara know nobody broke in through the street-facing windows?',
            options: [
              'An officer was standing outside watching them',
              'They were latched from the inside with unbroken dry cobwebs across the bolts',
              'The glass was replaced with solid iron',
              'Rainwater washed away footprints on the sill',
            ],
            correctIndex: 1,
            explanation: 'Clara observed inside latches with intact dry cobwebs bridging the brass bolts.',
          },
          {
            id: 'cl-1-3',
            question: 'What did Clara’s hollow knuckle-tap on the mahogany cabinet suggest?',
            options: [
              'The cabinet was filled with heavy steel springs',
              'There was empty hidden space inside the pedestal',
              'The wood was soaked with rainwater',
              'The chessboard was glued to the ceiling',
            ],
            correctIndex: 1,
            explanation: 'The hollow echo indicated room inside the pedestal—big enough for a person or hidden compartment rather than solid clockwork.',
          },
          {
            id: 'cl-1-4',
            question: 'What three sensory clues did Clara notice around the cabinet?',
            options: [
              'Broken glass, cigar ash, and mud',
              'Lavender wax smudges, peppermint scent, and coal dust',
              'Red ink, torn velvet, and silver coins',
              'Burnt paper, pine resin, and chalk',
            ],
            correctIndex: 1,
            explanation: 'She noted lavender wax smudges on the board rim plus peppermint lozenges and coal dust inside the pedestal.',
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
            question: 'How did the "Clockwork Baron" actually defeat London’s chess challengers?',
            options: [
              'With an experimental steam-powered computer',
              'Julian Vance hid inside the hollow pedestal and moved pieces via gauntlets, mirrors, and magnets',
              'Nathaniel Cross whispered moves through a speaking tube',
              'It only played pre-recorded openings',
            ],
            correctIndex: 1,
            explanation: 'Clara discovered articulated gauntlets, mirrors, and magnets proving the former illusionist operated the Baron from inside.',
          },
          {
            id: 'cl-2-2',
            question: 'What evidence connected the cellar trunk to the smudges on the chessboard?',
            options: [
              'A matching lavender wax seal on a printer’s debt note',
              'A torn ivory chess piece',
              'A wet umbrella from Fleet Street',
              'A silver pocket watch',
            ],
            correctIndex: 0,
            explanation: 'The final page of Vance’s notebook bore a lavender wax seal matching the smudges Clara found on the board rim.',
          },
          {
            id: 'cl-2-3',
            question: 'Where did the railway timetables in Vance’s notebook point?',
            options: ['Edinburgh', 'Dover (departing from Charing Cross)', 'Oxford', 'Brighton'],
            correctIndex: 1,
            explanation: 'The timetables showed a midnight train to Dover departing from Charing Cross.',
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
            question: 'How did Clara spot Julian Vance on the Charing Cross platform?',
            options: [
              'He was wearing the brass Baron helmet',
              'He was tall, carrying a wooden hatbox, and chewing a peppermint lozenge',
              'He was shouting chess moves at the conductor',
              'Nathaniel Cross pointed him out from the cab',
            ],
            correctIndex: 1,
            explanation: 'Matching the peppermint scent from the pedestal, Clara spotted the tall man carrying a hatbox and chewing peppermint.',
          },
          {
            id: 'cl-3-2',
            question: 'Who was actually blackmailing Julian Vance?',
            options: [
              'The Fleet Street printer',
              'The salon proprietor, Nathaniel Cross',
              'Inspector Clara Finch',
              'The stationmaster at Dover',
            ],
            correctIndex: 1,
            explanation: 'Vance revealed that Nathaniel Cross discovered the illusion and demanded half of his gate receipts for silence.',
          },
          {
            id: 'cl-3-3',
            question: 'How did Clara resolve the case at the end of the story?',
            options: [
              'She let Vance board the Dover train and burned his notebook',
              'She escorted Vance back to expose Cross’s blackmail and settle debts fairly',
              'She bought the Bellwether Salon herself',
              'She locked Vance inside the mahogany cabinet',
            ],
            correctIndex: 1,
            explanation: 'Clara brought Vance back to clear matters honestly and put Cross’s blackmail before the magistrate.',
          },
        ],
      },
    ],
  },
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
