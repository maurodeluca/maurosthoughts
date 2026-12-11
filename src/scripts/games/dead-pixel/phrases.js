// DEAD_PIXEL.EXE — Fragment phrases: lines from the essays plus the game's own pools.
import { S } from './state.js';

// ── Phrase pools ──────────────────────────────────────────
const PHRASE_POOLS = [
  // pool 0 — existential / system
  [
    '"the process never ends"',
    '"who decides the metrics?"',
    '"not everything that counts can be counted"',
    '"the map is not the territory"',
    '"signal lost in noise"',
    '"output does not equal outcome"',
    '"the system watches back"',
    '"reject the default"',
    '"ctrl+z the narrative"',
    '"undefined is not a flaw"',
  ],
  // pool 1 — techno / digital
  [
    '"segmentation fault: reality"',
    '"daemon running in the background"',
    '"encrypted truths, decrypted lies"',
    '"buffer overflow in the ego"',
    '"404: meaning not found"',
    '"root access denied"',
    '"kernel panic at the disco"',
    '"stack trace of a life"',
    '"null pointer to purpose"',
    '"garbage in, gospel out"',
  ],
  // pool 2 — deeper / philosophical
  [
    '"the maze changes but you don\'t"',
    '"you were never the player"',
    '"depth is not distance"',
    '"the exit is another entrance"',
    '"fragments of someone else\'s thought"',
    '"all corridors lead inward"',
    '"the metrics are the cage"',
    '"consciousness is a side effect"',
    '"there is no final level"',
    '"the game was always playing you"',
  ],
  // pool 3 — circuit board / hardware
  [
    '"voltage drops where attention fades"',
    '"every trace carries a signal or a scar"',
    '"solder melts, connections hold"',
    '"the board was designed by no one"',
    '"current flows through paths of least resistance"',
    '"ground yourself or burn out"',
    '"dead components still take up space"',
    '"the schematic lied"',
    '"noise floor rising"',
    '"your frequency is not my frequency"',
  ],
  // pool 4 — identity / self
  [
    '"you are the bug and the feature"',
    '"identity is a cache that never invalidates"',
    '"who you were is deprecated"',
    '"the self is a recursive function"',
    '"every mirror returns a different hash"',
    '"you can\'t diff who you used to be"',
    '"personality is a runtime configuration"',
    '"the authentic self has no source code"',
    '"you are someone else\'s side effect"',
    '"the ego compiles but never ships"',
  ],
  // pool 5 — time / entropy
  [
    '"time is a one-way bus"',
    '"entropy is the only roadmap"',
    '"the clock ticks even when you don\'t listen"',
    '"every second leaks memory"',
    '"decay is just slow refactoring"',
    '"nothing persists except the process"',
    '"the future is an unhandled promise"',
    '"yesterday\'s build is already broken"',
    '"aging is thermal throttling"',
    '"all timestamps eventually overflow"',
  ],
  // pool 6 — society / control
  [
    '"they measure what they can, not what matters"',
    '"the algorithm knows you better than you do"',
    '"consent is a checkbox no one reads"',
    '"productivity is a leash with a longer rope"',
    '"the feed feeds on you"',
    '"optimization is the enemy of meaning"',
    '"you were normalized before you were born"',
    '"the system doesn\'t crash, it adapts"',
    '"freedom is an unused API"',
    '"they don\'t ban thoughts, they rank them"',
  ],
  // pool 7 — absurd / surreal
  [
    '"the corridor remembers your footsteps"',
    '"somewhere a door opened that doesn\'t exist"',
    '"the walls are listening in a language you forgot"',
    '"gravity is just an opinion down here"',
    '"the floor is a ceiling to something else"',
    '"this sentence is a trap"',
    '"you already solved this, you just don\'t remember"',
    '"the maze is dreaming and you are the dream"',
    '"silence has a frequency here"',
    '"the exit moved while you weren\'t looking"',
  ],
];

// Fragments are lines from the essays on maurosthoughts: each band of levels draws from one.
const ESSAYS = [
  {
    "slug": "manifesto",
    "title": "On the broken hiring system",
    "levels": [
      1,
      5
    ],
    "lines": [
      "What we test for is mostly a proxy.",
      "As if competence is static.",
      "As if growth is suspicious.",
      "Character and context are no longer valued.",
      "That is not assessment.",
      "That is extraction.",
      "How many times do you need to justify a pivot?",
      "It's the nature of complex human work.",
      "Not with interviews. Not with tests.",
      "Some still get it right.",
      "Silence is part of the problem.",
      "It does not need to be dehumanising.",
      "Work matters, but it is not everything.",
      "You are not broken. The system is."
    ]
  },
  {
    "slug": "cancer",
    "title": "On inevitable cellular evolution",
    "levels": [
      6,
      10
    ],
    "lines": [
      "It is Darwinian evolution happening inside the body.",
      "Cells compete, cooperate, and exploit.",
      "Cancer does not aim for elegance.",
      "It exploits whatever works locally.",
      "Divide when needed.",
      "Specialize for the organism.",
      "Die when damaged.",
      "DNA replication is imperfect.",
      "Mutation can never be zero.",
      "Errors are inevitable.",
      "Selection operates at multiple levels.",
      "Multicellular life is not flawed, but fragile.",
      "Cancer is not a bug in the code.",
      "Work with evolution, not against it."
    ]
  },
  {
    "slug": "anonymity",
    "title": "On the architecture of anonymity and absence",
    "levels": [
      11,
      15
    ],
    "lines": [
      "Who are you?",
      "Wait, maybe I am nobody.",
      "Every interaction is asking for my name.",
      "Recorded, indexed, and filed away.",
      "Identity is a commodity.",
      "An entry fee for participation.",
      "Their absence wasn't a gimmick.",
      "It was part of the design.",
      "Opinions linked to profiles.",
      "Profile attached to reputation.",
      "It was about freedom.",
      "Some ideas grow best in the dark.",
      "Incognito mode.",
      "The most radical thing you can be is nobody."
    ]
  },
  {
    "slug": "existence",
    "title": "On a life that happens",
    "levels": [
      16,
      20
    ],
    "lines": [
      "I did not arrive with instructions.",
      "No permanent self.",
      "And yet, something is happening.",
      "The inside receives signals.",
      "The outside responds.",
      "A point of view appears.",
      "That connection is what it feels like to be alive.",
      "The room began to feel wider.",
      "Existence is not something you possess.",
      "It is something that happens.",
      "Storms do not persist.",
      "Flames do not persist.",
      "Yet, they still happen.",
      "Not a loss, but a responsibility."
    ]
  }
];
export function essayForLevel(lvl) {
  return ESSAYS.find(e => lvl >= e.levels[0] && lvl <= e.levels[1]) || ESSAYS[ESSAYS.length - 1];
}

export function getPhrasesForLevel(lvl) {
  const essay = essayForLevel(lvl);
  // Mostly essay lines, with the occasional line from the game's own pools for texture.
  const pool = [...essay.lines.map(l => '"' + l + '"'), ...PHRASE_POOLS[(lvl - 1) % PHRASE_POOLS.length].slice(0, 3)];
  // Shuffle and pick numFragments
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, S.numFragments);
}

S.currentPhrases = [];

