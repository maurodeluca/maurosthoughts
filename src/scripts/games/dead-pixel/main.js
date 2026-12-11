import { THREE, createRenderer } from './three-compat.js';
import { initializeApp } from 'firebase/app';
import { getDatabase, ref as dbRef, query as dbQuery, orderByChild, limitToLast, get as dbGet, push as dbPush } from 'firebase/database';

// ═══════════════════════════════════════════════════════════
//  DEAD_PIXEL_LINE.EXE v1 — PS1 techno maze crawler + infinite w
// ═══════════════════════════════════════════════════════════

const CELL   = 3;
const WALL_H = 2.8;
const SNAP   = 90;
const RW = 320, RH = 240;

// ── Enemy types ───────────────────────────────────────────
const ETYPE_PATROL  = 0; // default purple icosahedron
const ETYPE_STALKER = 1; // invisible on minimap, slow, wide chase range (Lv2+)
const ETYPE_SPRINTER= 2; // fast, gives up chase after 4s (Lv4+)
const ETYPE_BLOCKER = 3; // stationary, AOE pulse every 3s (Lv5+)

// ── Pickup types ──────────────────────────────────────────
const PICKUP_EMP      = 0; // stun all enemies
const PICKUP_SCANNER  = 1; // reveal all enemies on minimap 10s
const PICKUP_OVERCLOCK= 2; // 2x speed 8s
const PICKUP_REPAIR   = 3; // full HP
const PICKUP_INVINCIBLE = 4; // invincibility 6s

// ── Run modifier definitions ──────────────────────────────
const RUN_MODS = [
  { id:'glass',    name:'GLASS CANNON',    desc:'2× SCORE — 50% MAX HP',        icon:'◇', mult:2.0 },
  { id:'marathon', name:'MARATHON',         desc:'BIGGER MAZE +3 FRAGS — 1.5× SCORE', icon:'∞', mult:1.5 },
  { id:'lights',   name:'LIGHTS OUT',       desc:'NO MINIMAP — 1.5× SCORE',      icon:'◌', mult:1.5 },
  { id:'overclock',name:'OVERCLOCKER',      desc:'+30% SPEED −0.6s DASH CD',     icon:'⚡', mult:1.2 },
  { id:'fragile',  name:'FRAGILE CIRCUITS', desc:'TRAPS 3× DMG — +500/LEVEL',    icon:'△', mult:1.3 },
  { id:'swarm',    name:'PREDATOR SWARM',   desc:'+3 ENEMIES — 1.5× SCORE',      icon:'◈', mult:1.5 },
];

// ── Level themes ──────────────────────────────────────────
const LEVEL_THEMES = [
  // 1-2: REDLINE — the site's own palette: black, warm white, one red. Deeper levels are the
  // system overwriting you, so the colours drift further from home.
  { bg:0x0d0d0d, floor:0x201a19, wall:0x3e2e2b, ui:'#efe6dc', uiHex:0xffe4cc, accent:0xd0202a, accent2:0xcfc4b8, amb:0x2c2222, fog:0x0f0d0d, emFloor:0x080505, emWall:0x0e0808, name:'REDLINE' },
  { bg:0x0d0d0d, floor:0x201a19, wall:0x3e2e2b, ui:'#efe6dc', uiHex:0xffe4cc, accent:0xd0202a, accent2:0xcfc4b8, amb:0x2c2222, fog:0x0f0d0d, emFloor:0x080505, emWall:0x0e0808, name:'REDLINE' },
  // 3-4: AMBER GOLD — deeper circuits
  { bg:0x1a1400, floor:0x2a1e0a, wall:0x2a2210, ui:'#ffc107', uiHex:0xffc107, fog:0x1a1400, emFloor:0x0a0800, emWall:0x0a0700, name:'AMBER GOLD' },
  { bg:0x1a1400, floor:0x2a1e0a, wall:0x2a2210, ui:'#ffc107', uiHex:0xffc107, fog:0x1a1400, emFloor:0x0a0800, emWall:0x0a0700, name:'AMBER GOLD' },
  // 5: BOSS (DEEP TEAL)
  { bg:0x041a1a, floor:0x0a1e2a, wall:0x0d2a2a, ui:'#00e5ff', uiHex:0x00e5ff, fog:0x041a1a, emFloor:0x010a0a, emWall:0x010808, name:'DEEP TEAL' },
  // 6-7: VIOLET HAZE — corrupted sector
  { bg:0x140818, floor:0x1e0a22, wall:0x220d28, ui:'#d050ff', uiHex:0xd050ff, fog:0x140818, emFloor:0x080308, emWall:0x060206, name:'VIOLET HAZE' },
  { bg:0x140818, floor:0x1e0a22, wall:0x220d28, ui:'#d050ff', uiHex:0xd050ff, fog:0x140818, emFloor:0x080308, emWall:0x060206, name:'VIOLET HAZE' },
  // 8-9: ICE BLUE — frozen core
  { bg:0x040a1a, floor:0x0a142a, wall:0x0d1a2a, ui:'#40c4ff', uiHex:0x40c4ff, fog:0x040a1a, emFloor:0x010408, emWall:0x010308, name:'ICE BLUE' },
  { bg:0x040a1a, floor:0x0a142a, wall:0x0d1a2a, ui:'#40c4ff', uiHex:0x40c4ff, fog:0x040a1a, emFloor:0x010408, emWall:0x010308, name:'ICE BLUE' },
  // 10: BOSS (DANGER RED)
  { bg:0x1a0404, floor:0x2a0a0a, wall:0x2a0d0d, ui:'#ff1744', uiHex:0xff1744, fog:0x1a0404, emFloor:0x0a0101, emWall:0x0a0101, name:'DANGER RED' },
  // 11-12: TOXIC ORANGE — overheating systems
  { bg:0x1a0e00, floor:0x2a1a06, wall:0x2a1c0a, ui:'#ff9100', uiHex:0xff9100, fog:0x1a0e00, emFloor:0x0a0600, emWall:0x0a0500, name:'TOXIC ORANGE' },
  { bg:0x1a0e00, floor:0x2a1a06, wall:0x2a1c0a, ui:'#ff9100', uiHex:0xff9100, fog:0x1a0e00, emFloor:0x0a0600, emWall:0x0a0500, name:'TOXIC ORANGE' },
  // 13-14: GHOST WHITE — bleached circuits
  { bg:0x101014, floor:0x18181e, wall:0x1e1e24, ui:'#e0e0e0', uiHex:0xe0e0e0, fog:0x101014, emFloor:0x060608, emWall:0x050508, name:'GHOST WHITE' },
  { bg:0x101014, floor:0x18181e, wall:0x1e1e24, ui:'#e0e0e0', uiHex:0xe0e0e0, fog:0x101014, emFloor:0x060608, emWall:0x050508, name:'GHOST WHITE' },
  // 15: BOSS (BLOOD CRIMSON)
  { bg:0x1a0208, floor:0x2a040e, wall:0x2a0610, ui:'#ff0844', uiHex:0xff0844, fog:0x1a0208, emFloor:0x0a0104, emWall:0x0a0104, name:'BLOOD CRIMSON' },
  // 16-17: NEON PINK — glitch realm
  { bg:0x180410, floor:0x220816, wall:0x280a1a, ui:'#ff4081', uiHex:0xff4081, fog:0x180410, emFloor:0x080206, emWall:0x060104, name:'NEON PINK' },
  { bg:0x180410, floor:0x220816, wall:0x280a1a, ui:'#ff4081', uiHex:0xff4081, fog:0x180410, emFloor:0x080206, emWall:0x060104, name:'NEON PINK' },
  // 18-19: VOID BLACK — the abyss
  { bg:0x020204, floor:0x060608, wall:0x0a0a0e, ui:'#8080ff', uiHex:0x8080ff, fog:0x020204, emFloor:0x010102, emWall:0x020204, name:'VOID BLACK' },
  { bg:0x020204, floor:0x060608, wall:0x0a0a0e, ui:'#8080ff', uiHex:0x8080ff, fog:0x020204, emFloor:0x010102, emWall:0x020204, name:'VOID BLACK' },
  // 20: FINAL BOSS (GOLD TERMINUS)
  { bg:0x1a1400, floor:0x2a2008, wall:0x2a2410, ui:'#ffd700', uiHex:0xffd700, fog:0x1a1400, emFloor:0x0a0800, emWall:0x0a0800, name:'GOLD TERMINUS' },
];
function getTheme(lvl){ return LEVEL_THEMES[Math.max(0, Math.min(lvl-1, LEVEL_THEMES.length-1))]; }

// Debug keys (L = jump to level, G = god mode) only exist with ?debug in the URL, and any run
// that uses them is kept off the leaderboard.
const DEBUG = new URLSearchParams(location.search).has('debug');
let runUnranked = false;

// Daily run: the same seeded mazes for everyone today, with its own leaderboard.
let dailyMode = false;
const todayKey = () => new Date().toISOString().slice(0, 10);
const dailySeed = [...todayKey()].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);
function seedRandom(seed){
  const real = Math.random;
  let t = seed >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  return () => { Math.random = real; };
}

// Reduced motion: no screen shake, VHS tracking or chromatic glitching. Follows the OS
// setting until the player chooses in the pause menu.
let reduceMotion = localStorage.getItem('dp-motion')
  ? localStorage.getItem('dp-motion') === 'reduced'
  : matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('dp-reduce-motion', reduceMotion);

// Per-theme colours used while building the world, the HUD and the minimap.
let ACC = 0xd0202a;        // accent: exit, LEDs, wall lights, beacons
let ACC2 = 0xcfc4b8;       // secondary accent (was amber)
let LIGHT = 0xffe4cc;      // player light
let UI_CSS = '#efe6dc', UI_RGB = '239,230,220';
const hexToRgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].join(',');
function applyThemeColours(theme){
  ACC = theme.accent ?? theme.uiHex;
  ACC2 = theme.accent2 ?? 0xc8a000;
  LIGHT = theme.uiHex;
  UI_CSS = theme.ui;
  UI_RGB = hexToRgb(parseInt(theme.ui.slice(1), 16));
  const root = document.documentElement.style;
  root.setProperty('--cyan', theme.ui);
  root.setProperty('--ui-rgb', UI_RGB);
  root.setProperty('--acc', '#' + ACC.toString(16).padStart(6, '0'));
  root.setProperty('--acc-rgb', hexToRgb(ACC));
}

// ── Additional global state ───────────────────────────────
let TRAP_CELLS = [];          // [[r,c], ...]
let BONUS_CELL = null;        // [r,c] or null
let PICKUP_CELLS = [];        // [{r,c,type}, ...]
let TOGGLE_WALLS = [];        // [{r,c,meshIdx}, ...]
let TERMINAL_CELL = null;     // [r,c] or null
let bonusObj = null;
let pickupObjs = [];
let toggleWallMeshes = [];
let terminalObj = null;
let visitedTerminals = new Set();

// Active effect timers
let scannerTimer = 0;
let overclockTimer = 0;
let invincibleTimer = 0;
let blackoutCooldown = 30 + Math.random()*15;
let blackoutPhase = 'idle'; // 'idle'|'warning'|'active'
let blackoutTimer = 0;
let wallToggleTimer = 20;
let terminalOpen = false;
let terminalText = '';

// Run modifier state
let runModifier = null;       // one of RUN_MODS or null
let playerUpgrades = { maxHp:0, speedBonus:0, dashCdBonus:0, pulseCdBonus:0 };

// Boss state
let bossObj = null;
let bossHP = 0;
let bossMaxHP = 0;
let bossLootDrops = 0;
let bossLootTotal = 0;
let bossPhase = 'idle'; // 'idle'|'charge'|'pulse'|'summon'
let bossPhaseTimer = 0;
let bossAttackCooldown = 4;
let bossMinions = [];
let isBossLevel = false;

// Lore entries for terminals
const LORE_ENTRIES = [
  'TERMINAL LOG 001:\nThe maze was not built. It grew.\nSomeone planted a seed of logic\nand forgot to prune the branches.\nNow it thinks. Now it watches.',
  'TERMINAL LOG 002:\nI found a fragment today.\nIt hummed a frequency I recognized —\nmy own voice, played backwards\nthrough seventeen layers of encryption.',
  'TERMINAL LOG 003:\nThe metrics are not hunting you.\nThey are measuring you.\nThe difference is academic\nuntil you stop moving.',
  'TERMINAL LOG 004:\nSOURCE: Unknown\nEvery circuit has a path of least resistance.\nEvery maze has a shortest route.\nNeither is the interesting one.',
  'TERMINAL LOG 005:\nI asked the system what lies beyond the exit.\nIt returned: EINVAL — invalid question.\nSome queries crash the universe.',
  'TERMINAL LOG 006:\nThe walls remember who touched them.\nCopper traces carry ghosts of current —\nfingerprints of every thought\nthat ever tried to escape.',
  'TERMINAL LOG 007:\nPROTOCOL NOTE:\nFragments are not collectibles.\nThey are pieces of something\nthat broke when it entered the maze.',
  'TERMINAL LOG 008:\nThe deeper you go,\nthe more the maze resembles you.\nCorridors mimic neural pathways.\nRooms echo hollow convictions.',
  'TERMINAL LOG 009:\nANOMALY DETECTED:\nSome walls dissolve when observed.\nSome doors open when ignored.\nThe maze is testing your attention.',
  'TERMINAL LOG 010:\nFinal entry.\nI stopped trying to find the exit.\nI started trying to understand the walls.\nThe maze did not approve.',
  'TERMINAL LOG 011:\nThere are others in here.\nI hear their footsteps through the copper.\nThey think the maze is a prison.\nI think it is a question.',
  'TERMINAL LOG 012:\nMEMORY CORRUPTION WARNING:\nWho built the metrics?\nWho decided what gets measured?\nThe answer keeps shifting.',
  'TERMINAL LOG 013:\nThe portals do not teleport you.\nThey rewrite your coordinates.\nThe difference matters\nwhen you ask "where am I?"',
  'TERMINAL LOG 014:\nSENSOR READOUT:\nYour pulse rate: encoded.\nYour fear: quantified.\nYour hope: negligible.\nYour stubbornness: off the charts.',
  'TERMINAL LOG 015:\nI reached depth 7 once.\nThe maze became a mirror.\nEvery dead end held a version of me\nthat had already given up.',
  'TERMINAL LOG 016:\nSYSTEM ADVISORY:\nDo not trust the fragments.\nDo not trust the exit.\nDo not trust this terminal.\nEspecially do not trust this terminal.',
  'TERMINAL LOG 017:\nThe metrics were human once.\nThat is the worst part.\nOptimized past recognition.\nPurpose refined into pursuit.',
  'TERMINAL LOG 018:\nRUNTIME OBSERVATION:\nThe maze expands to fit the maze-runner.\nBigger thoughts need bigger prisons.\nSmaller thoughts just get lost faster.',
  'TERMINAL LOG 019:\nI found a room with no exits.\nI found a door with no room.\nI found a corridor that looped\nback into the question it was asking.',
  'TERMINAL LOG 020:\nLast transmission before silence:\nThe only way to beat the maze\nis to become the maze.\nI do not recommend it.',
];

// ── Firebase setup ────────────────────────────────────────
// Named app: the site's thought playground uses the default Firebase app on the same page.
const dpApp = initializeApp({
  apiKey: "AIzaSyCwk7YWL0WJ0OouA7OW17reL9022lazYpQ",
  authDomain: "dead-pixel-line.firebaseapp.com",
  databaseURL: "https://dead-pixel-line-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "dead-pixel-line",
  storageBucket: "dead-pixel-line.firebasestorage.app",
  messagingSenderId: "970162498167",
  appId: "1:970162498167:web:88e74849ffe2367f83b472"
}, 'dead-pixel');
const db = getDatabase(dpApp);
const allTimeRef = dbRef(db, 'highscores');
const dailyRef = () => dbRef(db, 'daily/' + todayKey());
// Which board the current run (and the title screen) shows.
let boardMode = 'all';
const boardRef = (mode = boardMode) => mode === 'daily' ? dailyRef() : allTimeRef;
const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

// ── High score system (Firebase Realtime DB) ──────────────
const HS_MAX = 8;
let cachedScores = []; // local cache so UI is snappy

function loadScores(mode = boardMode) {
  // Only the top entries are fetched; the database keeps every run.
  const doFetch = dbGet(dbQuery(boardRef(mode), orderByChild('pts'), limitToLast(HS_MAX)));
  return doFetch.then(snap => {
    const arr = [];
    snap.forEach(child => {
      const v = child.val();
      if (v && typeof v === 'object') arr.push({ key: child.key, ...v });
    });
    arr.sort((a, b) => (b.pts||0) - (a.pts||0));
    cachedScores = arr.slice(0, HS_MAX);
    return cachedScores;
  }).catch(err => {
    console.warn('[HS] Firebase read FAILED:', err);
    return cachedScores;
  });
}

function insertScore(initials, pts) {
  // Database rules accept new entries only (no edits or deletes), so there is no pruning here.
  return dbPush(boardRef(), {
    name: initials.toUpperCase(),
    pts,
    depth: currentLevel,
    date: Date.now()
  }).then(() => loadScores()).catch(err => {
    console.warn('Firebase write failed:', err);
    return cachedScores;
  });
}

function getRunScore() {
  const base = currentLevel * 1000 + score * 100;
  const mult = runModifier ? runModifier.mult : 1;
  const bonusScore = (bonusObj && bonusObj.collected) ? 500 : 0;
  const terminalScore = visitedTerminals.size * 200;
  return Math.round((base + bonusScore + terminalScore) * mult);
}

async function isHighScore(pts) {
  if (runUnranked) return false;
  const scores = await loadScores();
  return scores.length < HS_MAX || pts > (scores[scores.length - 1]?.pts || 0);
}

function renderScoreTable(container, highlightPts, mode = boardMode) {
  // Show loading shimmer, then fetch
  container.innerHTML = '<div style="font-size:10px;letter-spacing:.15em;opacity:.3;color:var(--muted)">LOADING SCORES...</div>';
  loadScores(mode).then(scores => {
    if (scores.length === 0) {
      container.innerHTML = '<div style="font-size:10px;letter-spacing:.15em;opacity:.3;color:var(--muted)">'
        + (mode === 'daily' ? 'NO RUNS TODAY YET. BE THE FIRST.' : 'NO HIGH SCORES YET') + '</div>';
      return;
    }
    let html = '<table><tr><th>RNK</th><th>NAME</th><th>SCORE</th><th>DEPTH</th></tr>';
    const maxShow = Math.min(scores.length, HS_MAX);
    for (let i = 0; i < HS_MAX; i++) {
      if (i < maxShow) {
        const s = scores[i];
        const isNew = (s.pts === highlightPts && i === scores.findIndex(x => x.pts === highlightPts));
        const cls = isNew ? ' class="hs-new"' : '';
        html += `<tr><td class="hs-rank">${String(i+1).padStart(2,'0')}.</td><td${cls}>${escapeHtml(s.name)}</td><td${cls}>${String(Number(s.pts)||0).padStart(7,'0')}</td><td${cls}>LV${Number(s.depth)||0}</td></tr>`;
      } else {
        html += `<tr class="hs-empty"><td class="hs-rank">${String(i+1).padStart(2,'0')}.</td><td>---</td><td>0000000</td><td>LV0</td></tr>`;
      }
    }
    html += '</table>';
    container.innerHTML = html;
  });
}

function showInitialsEntry(container, onDone) {
  const chars = ['A','A','A'];
  function render() {
    container.style.display = '';
    container.innerHTML = `
      <div class="hs-entry-label">NEW HIGH SCORE — ENTER INITIALS</div>
      <div class="hs-entry-input">
        ${chars.map((ch, i) => `<div class="hs-char" data-idx="${i}">${ch}</div>`).join('')}
        <button class="hs-confirm" id="hs-ok">OK</button>
      </div>
    `;
    container.querySelectorAll('.hs-char').forEach(el => {
      const idx = parseInt(el.dataset.idx);
      el.addEventListener('click', () => {
        let code = chars[idx].charCodeAt(0);
        code = code >= 90 ? 65 : code + 1; // wrap Z→A
        chars[idx] = String.fromCharCode(code);
        render();
      });
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        let code = chars[idx].charCodeAt(0);
        code = code <= 65 ? 90 : code - 1; // wrap A→Z
        chars[idx] = String.fromCharCode(code);
        render();
      });
    });
    document.getElementById('hs-ok').addEventListener('click', () => {
      container.style.display = 'none';
      onDone(chars.join(''));
    });
  }
  render();
}

// ── Level / difficulty state ──────────────────────────────
let currentLevel = 1;

// ── Speedrun timer ────────────────────────────────────────
let runStartTime = 0;      // performance.now() at run start
let levelStartTime = 0;    // performance.now() at level start
let splits = [];           // [{level, time}] cumulative times
let runPaused = false;
let pauseOffset = 0;       // accumulated pause time
let pauseStart = 0;
function fmtTime(ms){
  const s=Math.floor(ms/1000), m=Math.floor(s/60), sec=s%60, tenths=Math.floor((ms%1000)/100);
  return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')+'.'+tenths;
}
function getRunElapsed(){
  if(!runStartTime) return 0;
  const now=performance.now();
  return now-runStartTime-pauseOffset-(runPaused?now-pauseStart:0);
}
function getLevelElapsed(){
  if(!levelStartTime) return 0;
  const now=performance.now();
  return now-levelStartTime-pauseOffset-(runPaused?now-pauseStart:0);
}
function recordSplit(){
  splits.push({ level:currentLevel, time:getRunElapsed(), levelTime:getLevelElapsed() });
}
let MAZE = [];
let MH = 15, MW = 15;
let THOUGHT_CELLS = [];
let ENEMY_STARTS = [];
let PORTAL_PAIRS = []; // [[r1,c1,r2,c2], ...]
let numFragments = 7;
let numEnemies = 3;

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
function essayForLevel(lvl) {
  return ESSAYS.find(e => lvl >= e.levels[0] && lvl <= e.levels[1]) || ESSAYS[ESSAYS.length - 1];
}

function getPhrasesForLevel(lvl) {
  const essay = essayForLevel(lvl);
  // Mostly essay lines, with the occasional line from the game's own pools for texture.
  const pool = [...essay.lines.map(l => '"' + l + '"'), ...PHRASE_POOLS[(lvl - 1) % PHRASE_POOLS.length].slice(0, 3)];
  // Shuffle and pick numFragments
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, numFragments);
}

let currentPhrases = [];

// ── Procedural maze generation (improved) ─────────────────
function generateMaze(rows, cols) {
  if (rows % 2 === 0) rows++;
  if (cols % 2 === 0) cols++;
  MH = rows; MW = cols;

  const grid = [];
  for (let r = 0; r < MH; r++) {
    grid[r] = [];
    for (let c = 0; c < MW; c++) grid[r][c] = 1;
  }

  // Step 1: Carve base maze with recursive backtracker
  const stack = [];
  const sr = 1, sc = 1;
  grid[sr][sc] = 0;
  stack.push([sr, sc]);
  const dirs = [[0,2],[0,-2],[2,0],[-2,0]];

  while (stack.length > 0) {
    const [cr, cc] = stack[stack.length - 1];
    const neighbors = [];
    for (const [dr, dc] of dirs) {
      const nr = cr+dr, nc = cc+dc;
      if (nr > 0 && nr < MH-1 && nc > 0 && nc < MW-1 && grid[nr][nc] === 1) {
        neighbors.push([nr, nc, cr+dr/2, cc+dc/2]);
      }
    }
    if (neighbors.length === 0) { stack.pop(); }
    else {
      const [nr, nc, wr, wc] = neighbors[Math.floor(Math.random()*neighbors.length)];
      grid[wr][wc] = 0; grid[nr][nc] = 0;
      stack.push([nr, nc]);
    }
  }

  // Step 2: Carve rooms — small arenas scattered through the maze
  const roomCount = Math.floor(rows * cols * 0.003) + 1 + Math.min(currentLevel, 4);
  const rooms = [];
  for (let attempt = 0; attempt < roomCount * 8; attempt++) {
    if (rooms.length >= roomCount) break;
    const rw = 3 + Math.floor(Math.random() * 2) * 2; // 3 or 5 wide
    const rh = 3 + Math.floor(Math.random() * 2) * 2;
    const rr = 2 + Math.floor(Math.random() * (MH - rh - 3));
    const rc = 2 + Math.floor(Math.random() * (MW - rw - 3));
    // Check no overlap with other rooms (with 1-cell buffer)
    let overlap = false;
    for (const rm of rooms) {
      if (rr-1 < rm.r+rm.h+1 && rr+rh+1 > rm.r-1 && rc-1 < rm.c+rm.w+1 && rc+rw+1 > rm.c-1) {
        overlap = true; break;
      }
    }
    if (overlap) continue;
    // Carve
    for (let dr = 0; dr < rh; dr++) for (let dc = 0; dc < rw; dc++) {
      const cr = rr + dr, cc = rc + dc;
      if (cr > 0 && cr < MH-1 && cc > 0 && cc < MW-1) grid[cr][cc] = 0;
    }
    rooms.push({ r: rr, c: rc, h: rh, w: rw, centerR: rr + Math.floor(rh/2), centerC: rc + Math.floor(rw/2) });
  }

  // Step 3: Ensure rooms connect to corridor network — carve a passage from each room edge to nearest corridor
  rooms.forEach(rm => {
    const exits = [
      [rm.r - 1, rm.centerC], [rm.r + rm.h, rm.centerC],
      [rm.centerR, rm.c - 1], [rm.centerR, rm.c + rm.w],
    ];
    let connected = false;
    for (const [er, ec] of exits) {
      if (er > 0 && er < MH-1 && ec > 0 && ec < MW-1 && grid[er][ec] === 0) { connected = true; break; }
    }
    if (!connected) {
      // Carve outward from a random room edge until we hit open space
      const [er, ec] = exits[Math.floor(Math.random() * exits.length)];
      const ddr = er < rm.centerR ? -1 : er > rm.centerR ? 1 : 0;
      const ddc = ec < rm.centerC ? -1 : ec > rm.centerC ? 1 : 0;
      let cr = er, cc = ec;
      for (let s = 0; s < 8; s++) {
        if (cr <= 0 || cr >= MH-1 || cc <= 0 || cc >= MW-1) break;
        grid[cr][cc] = 0;
        if (s > 0 && grid[cr + ddr]?.[cc + ddc] === 0) break;
        cr += ddr; cc += ddc;
      }
    }
  });

  // Step 4: Open extra passages for playability (loop creation)
  const extra = Math.floor((rows * cols) * 0.035);
  for (let i = 0; i < extra; i++) {
    const r = 2 + Math.floor(Math.random()*(MH-4));
    const c = 2 + Math.floor(Math.random()*(MW-4));
    if (grid[r][c] === 1) {
      let fn = 0;
      if (grid[r-1]?.[c] === 0) fn++;
      if (grid[r+1]?.[c] === 0) fn++;
      if (grid[r]?.[c-1] === 0) fn++;
      if (grid[r]?.[c+1] === 0) fn++;
      if (fn >= 2) grid[r][c] = 0;
    }
  }

  // Step 5: BFS from start to find distances — place exit at furthest reachable cell
  const dist = Array.from({length:MH}, () => new Int32Array(MW).fill(-1));
  const bfsQ = [[1, 1]];
  dist[1][1] = 0;
  let head = 0;
  const bfsDirs = [[0,1],[0,-1],[1,0],[-1,0]];
  while (head < bfsQ.length) {
    const [br, bc] = bfsQ[head++];
    for (const [dr, dc] of bfsDirs) {
      const nr = br+dr, nc = bc+dc;
      if (nr > 0 && nr < MH-1 && nc > 0 && nc < MW-1 && grid[nr][nc] !== 1 && dist[nr][nc] < 0) {
        dist[nr][nc] = dist[br][bc] + 1;
        bfsQ.push([nr, nc]);
      }
    }
  }

  // Exit = furthest reachable floor cell
  let exitR = -1, exitC = -1, maxDist = 0;
  for (let r = 1; r < MH-1; r++) for (let c = 1; c < MW-1; c++) {
    if (grid[r][c] === 0 && dist[r][c] > maxDist) {
      maxDist = dist[r][c]; exitR = r; exitC = c;
    }
  }
  if (exitR < 0) { exitR = MH-2; exitC = MW-2; grid[exitR][exitC] = 0; }
  grid[exitR][exitC] = 2;

  // Step 6: Find dead ends (cells with exactly 1 open neighbor)
  const deadEnds = [];
  const floorCells = [];
  for (let r = 1; r < MH-1; r++) for (let c = 1; c < MW-1; c++) {
    if (grid[r][c] !== 0) continue;
    if (r === 1 && c === 1) continue; // skip start
    floorCells.push([r, c]);
    let openN = 0;
    if (grid[r-1]?.[c] !== 1) openN++;
    if (grid[r+1]?.[c] !== 1) openN++;
    if (grid[r]?.[c-1] !== 1) openN++;
    if (grid[r]?.[c+1] !== 1) openN++;
    if (openN === 1) deadEnds.push([r, c]);
  }

  // Step 6b: Reserve terminal cell FIRST — pick furthest dead-end from start
  TERMINAL_CELL = null;
  const usedCells = new Set();
  usedCells.add('1,1'); usedCells.add(`${exitR},${exitC}`);
  {
    let bestDE = null, bestDist = 0;
    // Try dead-ends first
    deadEnds.forEach(([r,c]) => {
      if (grid[r][c]===2) return;
      if (dist[r][c] > bestDist) { bestDist=dist[r][c]; bestDE=[r,c]; }
    });
    // Fallback to any floor cell (for boss levels with few dead-ends)
    if (!bestDE) {
      floorCells.forEach(([r,c]) => {
        if (grid[r][c]===2 || (r===1&&c===1)) return;
        if (dist[r][c] > bestDist) { bestDist=dist[r][c]; bestDE=[r,c]; }
      });
    }
    if (bestDE) {
      TERMINAL_CELL = bestDE;
      usedCells.add(`${bestDE[0]},${bestDE[1]}`);
    }
  }

  // Step 7: Place fragments — prioritize dead ends and rooms, then spread remaining
  // ONLY use BFS-reachable cells (dist >= 0) to prevent unreachable fragments
  THOUGHT_CELLS = [];
  // Shuffle dead ends and rooms
  const shuffDE = [...deadEnds].filter(([r,c]) => dist[r][c] > 0).sort(() => Math.random() - 0.5);
  const roomCenters = rooms.map(rm => [rm.centerR, rm.centerC]).filter(([r,c]) => grid[r][c] === 0 && !(r===exitR && c===exitC) && dist[r][c] > 0);
  const shuffRC = roomCenters.sort(() => Math.random() - 0.5);
  // Fill from dead ends first, then room centers, then random floor
  const fragSources = [...shuffDE, ...shuffRC];
  for (const [r, c] of fragSources) {
    if (THOUGHT_CELLS.length >= numFragments) break;
    const key = `${r},${c}`;
    if (usedCells.has(key)) continue;
    usedCells.add(key);
    THOUGHT_CELLS.push([r, c]);
  }
  // Fill remaining with spread floor cells (only reachable ones)
  if (THOUGHT_CELLS.length < numFragments) {
    const shuffFloor = [...floorCells].filter(([r,c]) => dist[r][c] > 0).sort(() => Math.random() - 0.5);
    const step = Math.max(1, Math.floor(shuffFloor.length / (numFragments - THOUGHT_CELLS.length)));
    for (let i = 0; THOUGHT_CELLS.length < numFragments && i < shuffFloor.length; i += step) {
      const [r, c] = shuffFloor[i];
      const key = `${r},${c}`;
      if (!usedCells.has(key)) { usedCells.add(key); THOUGHT_CELLS.push([r, c]); }
    }
  }

  // Step 8: Place enemies — near fragments (guarding) + some roamers far from start
  ENEMY_STARTS = [];
  const guardCandidates = [];
  THOUGHT_CELLS.forEach(([fr, fc]) => {
    // Find floor cells 2-4 away from fragment
    for (const [r, c] of floorCells) {
      const md = Math.abs(r - fr) + Math.abs(c - fc);
      if (md >= 2 && md <= 5 && !usedCells.has(`${r},${c}`)) guardCandidates.push([r, c]);
    }
  });
  const SAFE_DIST = 6; // min Manhattan distance from player start (1,1)
  const shuffGuard = [...new Set(guardCandidates.map(JSON.stringify))].map(JSON.parse)
    .filter(([r,c]) => Math.abs(r-1)+Math.abs(c-1) >= SAFE_DIST)
    .sort(() => Math.random() - 0.5);
  const farCandidates = floorCells.filter(([r,c]) => dist[r][c] > maxDist * 0.4 && Math.abs(r-1)+Math.abs(c-1) >= SAFE_DIST).sort(() => Math.random() - 0.5);

  // Half guards, half roamers
  const guardCount = Math.ceil(numEnemies / 2);
  for (let i = 0; i < guardCount && i < shuffGuard.length && ENEMY_STARTS.length < numEnemies; i++) {
    ENEMY_STARTS.push(shuffGuard[i]);
  }
  for (let i = 0; ENEMY_STARTS.length < numEnemies && i < farCandidates.length; i++) {
    const [r, c] = farCandidates[i];
    const already = ENEMY_STARTS.some(([er,ec]) => er===r && ec===c);
    if (!already) ENEMY_STARTS.push(farCandidates[i]);
  }

  // Step 9: Place portal pairs — available from level 3+, more in bigger maps
  PORTAL_PAIRS = [];
  if (currentLevel >= 3) {
    const numPortals = Math.min(Math.floor((currentLevel - 2) / 2) + 1, 4);
    // Cells occupied by fragments — portals must not overlap
    const fragmentSet = new Set(THOUGHT_CELLS.map(([r,c]) => `${r},${c}`));
    // Find rooms far apart
    const roomCenters = rooms.map(rm => [rm.centerR, rm.centerC]);
    // Also include distant dead-ends as portal candidates
    const portalCandidates = [...roomCenters, ...deadEnds.filter(([r,c]) => dist[r][c] > maxDist * 0.3)]
      .filter(([r,c]) => !fragmentSet.has(`${r},${c}`));
    const shuffPortal = portalCandidates.sort(() => Math.random() - 0.5);
    const usedPortal = new Set();
    for (let i = 0; PORTAL_PAIRS.length < numPortals && i < shuffPortal.length - 1; i++) {
      const [r1, c1] = shuffPortal[i];
      // Find another candidate far enough away
      for (let j = i + 1; j < shuffPortal.length; j++) {
        const [r2, c2] = shuffPortal[j];
        const md = Math.abs(r1 - r2) + Math.abs(c1 - c2);
        const k1 = `${r1},${c1}`, k2 = `${r2},${c2}`;
        if (md >= Math.floor(rows * 0.4) && !usedPortal.has(k1) && !usedPortal.has(k2)) {
          usedPortal.add(k1); usedPortal.add(k2);
          PORTAL_PAIRS.push([r1, c1, r2, c2]);
          break;
        }
      }
    }
  }

  // Step 10: Place trap tiles (~5% of floor cells, not near start, not on fragments/exit)
  TRAP_CELLS = [];
  if (!isBossLevel) {
    const trapCount = Math.max(3, Math.floor(floorCells.length * 0.05));
    const trapCandidates = floorCells.filter(([r,c]) => {
      if (dist[r][c] < 4) return false; // not near start
      if (usedCells.has(`${r},${c}`)) return false;
      if (grid[r][c] === 2) return false;
      return true;
    }).sort(() => Math.random()-0.5);
    for (let i = 0; i < trapCount && i < trapCandidates.length; i++) {
      TRAP_CELLS.push(trapCandidates[i]);
    }
  }

  // Step 11: Place bonus fragment near highest enemy density
  BONUS_CELL = null;
  if (!isBossLevel && ENEMY_STARTS.length > 0) {
    let bestCell = null, bestScore = -1;
    const enemySet = new Set(ENEMY_STARTS.map(([r,c])=>`${r},${c}`));
    floorCells.forEach(([r,c]) => {
      if (usedCells.has(`${r},${c}`) || grid[r][c]===2) return;
      let sc = 0;
      ENEMY_STARTS.forEach(([er,ec]) => {
        const md = Math.abs(r-er)+Math.abs(c-ec);
        if (md < 6) sc += (6-md);
      });
      if (sc > bestScore) { bestScore = sc; bestCell = [r,c]; }
    });
    if (bestCell && bestScore > 3) BONUS_CELL = bestCell;
  }

  // Step 12: Place 1-2 pickup items in dead-ends without fragments
  PICKUP_CELLS = [];
  if (!isBossLevel) {
    const pickupTypes = [PICKUP_EMP, PICKUP_SCANNER, PICKUP_OVERCLOCK, PICKUP_REPAIR, PICKUP_INVINCIBLE];
    const pickupNames = ['EMP','SCANNER','OVERCLOCK','REPAIR','INVINCIBLE'];
    const availDE = deadEnds.filter(([r,c]) => !usedCells.has(`${r},${c}`) && grid[r][c]===0)
      .sort(() => Math.random()-0.5);
    const numPickups = Math.min(1 + Math.floor(currentLevel/3), 2, availDE.length);
    for (let i = 0; i < numPickups; i++) {
      const [r,c] = availDE[i];
      const type = pickupTypes[Math.floor(Math.random()*pickupTypes.length)];
      PICKUP_CELLS.push({r,c,type});
      usedCells.add(`${r},${c}`);
    }
  }

  // Step 13: Identify toggle walls (4-6 walls that border two floor cells)
  // Never place toggle walls adjacent to fragment dead-ends (would block only path)
  TOGGLE_WALLS = [];
  if (!isBossLevel && currentLevel >= 2) {
    const fragNeighborSet = new Set();
    THOUGHT_CELLS.forEach(([fr,fc]) => {
      [[0,1],[0,-1],[1,0],[-1,0]].forEach(([dr,dc]) => {
        const nr=fr+dr, nc=fc+dc;
        if(nr>=0 && nr<MH && nc>=0 && nc<MW && grid[nr][nc]===1) fragNeighborSet.add(`${nr},${nc}`);
      });
    });
    const toggleCandidates = [];
    for (let r=2; r<MH-2; r++) for (let c=2; c<MW-2; c++) {
      if (grid[r][c] !== 1) continue;
      if (fragNeighborSet.has(`${r},${c}`)) continue; // skip walls adjacent to fragments
      // Check N-S passage or E-W passage
      const ns = grid[r-1]?.[c]===0 && grid[r+1]?.[c]===0;
      const ew = grid[r]?.[c-1]===0 && grid[r]?.[c+1]===0;
      if ((ns && !ew) || (ew && !ns)) {
        toggleCandidates.push({r,c});
      }
    }
    const shuffToggle = toggleCandidates.sort(() => Math.random()-0.5);
    const numToggle = Math.min(4 + Math.floor(currentLevel/2), 6, shuffToggle.length);
    for (let i = 0; i < numToggle; i++) TOGGLE_WALLS.push(shuffToggle[i]);
  }

  MAZE = grid;
  MAZE._rooms = rooms;
  MAZE._deadEnds = deadEnds;
  MAZE._dist = dist;
}

// ── Level config ──────────────────────────────────────────
function getLevelConfig(lvl) {
  const boss = lvl % 5 === 0 && lvl > 0;
  const baseSize = boss ? 11 : 15;
  const sizeInc = boss ? 0 : Math.min(lvl - 1, 10) * 2;
  const size = baseSize + sizeInc;
  const modMaze = runModifier?.id==='marathon' ? 4 : 0;
  const modFrags = runModifier?.id==='marathon' ? 3 : 0;
  const modEnemies = runModifier?.id==='swarm' ? 3 : 0;
  return {
    mazeSize: (size + modMaze) | 1,
    numFragments: boss ? 3 : Math.min(7 + Math.floor((lvl-1)*0.3) + modFrags, 14),
    numEnemies: boss ? 0 : Math.min(3 + Math.floor((lvl-1)*0.5) + modEnemies, 14),
    enemySpeed: 2.2 + (lvl-1)*0.15,
    enemyChaseRange: 11 + (lvl-1)*1.0,
    enemyDmg: Math.min(22 + (lvl-1)*2.5, 55),
    fogDensity: Math.max(0.065 - (lvl-1)*0.002, 0.02),
    isBoss: boss,
    featureText: boss ? (lvl===20 ? '★ FINAL BOSS — THE ARCHITECT' : '⚠ BOSS ENCOUNTER')
                 : lvl === 2 ? '+ OPEN HATS & CLAP  |  STALKERS: SURVEILLANCE METRICS'
                 : lvl === 3 ? '+ HAT ROLLS'
                 : lvl === 4 ? '+ ACID BASS  |  SPRINTERS: DEADLINES'
                 : lvl === 6 ? '+ VIOLET SECTOR  |  ENEMIES GAIN TELEPORT'
                 : lvl === 7 ? 'BLOCKERS UNLOCKED: GATEKEEPERS'
                 : lvl === 8 ? '+ FROZEN CORE  |  MAZE EXPANDING'
                 : lvl === 11 ? '+ TOXIC ZONE  |  FASTER ENEMIES'
                 : lvl === 13 ? '+ GHOST SECTOR  |  THICKER FOG'
                 : lvl === 16 ? '+ GLITCH REALM  |  MAXIMUM ENEMIES'
                 : lvl === 18 ? '+ THE VOID  |  NEAR-TOTAL DARKNESS'
                 : '',
  };
}

// ── Audio ─────────────────────────────────────────────────
let AC = null;
function initAudio() {
  if (AC) return;
  AC = new (window.AudioContext || window.webkitAudioContext)();
}
function tone(freq, type, dur, vol, startDelay=0) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.connect(g); g.connect(AC.destination);
  o.type = type; o.frequency.value = freq;
  o.frequency.exponentialRampToValueAtTime(freq * 0.5, AC.currentTime + startDelay + dur);
  g.gain.setValueAtTime(0, AC.currentTime);
  g.gain.linearRampToValueAtTime(vol, AC.currentTime + startDelay + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + startDelay + dur);
  o.start(AC.currentTime + startDelay);
  o.stop(AC.currentTime + startDelay + dur);
}
function sfxCollect() {
  [660,880,1100,1320].forEach((f,i)=>tone(f,'sine',.12,.08,i*.05));
  tone(220,'triangle',.3,.06);
}
function sfxHit() {
  tone(80,'sawtooth',.4,.2); tone(55,'square',.55,.12,.05); tone(40,'sawtooth',.3,.1,.1);
}
function sfxWin() {
  [523,659,784,1047,1318,1568].forEach((f,i)=>tone(f,'sine',.5,.1,i*.12));
  tone(131,'triangle',.8,.08,.1);
}
function sfxStep() { tone(180+Math.random()*60,'square',.03,.025); }
function sfxDash() {
  tone(300,'sawtooth',.15,.12); tone(600,'sine',.1,.08,.03); tone(900,'sine',.08,.05,.05); tone(1200,'sine',.05,.03,.08);
}
function sfxPulse() {
  tone(200,'sine',.3,.15); tone(400,'triangle',.2,.1,.05);
  [600,800,1000].forEach((f,i)=>tone(f,'sine',.08,.04,i*.04+.1));
}
function sfxLevelUp() {
  [330,440,550,660,880,1100].forEach((f,i)=>tone(f,'triangle',.4,.08,i*.1));
}
function sfxDeath() {
  tone(40,'sawtooth',.9,.25); tone(30,'square',1.2,.18,.05);
  [300,260,200,140,80].forEach((f,i)=>tone(f,'sawtooth',.25,.12,i*.1));
  tone(55,'square',.6,.15,.15); tone(65,'sawtooth',.5,.1,.2);
  tone(1200,'sine',.8,.06,.1); tone(800,'sine',.6,.05,.3); tone(400,'sine',.5,.04,.5);
  tone(25,'sine',.4,.2,.6);
}
function sfxBlockerPulse() {
  tone(90,'sine',.3,.12); tone(120,'square',.2,.08,.02); tone(60,'sawtooth',.4,.06,.05);
}
function sfxTeleportWarn() {
  tone(800,'sine',.2,.06); tone(1200,'sine',.15,.05,.08); tone(600,'triangle',.2,.04,.12);
}
function sfxTeleport() {
  tone(300,'sine',.15,.1); tone(600,'sine',.1,.08,.05); tone(1200,'sine',.08,.05,.1);
  tone(150,'triangle',.2,.06,.03);
}
function sfxTrapStep() {
  tone(55,'square',.15,.05); tone(80,'sawtooth',.1,.04,.02);
}
function sfxBonusCollect() {
  [880,1100,1320,1540,1760].forEach((f,i)=>tone(f,'sine',.15,.1,i*.04));
  tone(440,'triangle',.4,.08); tone(220,'sine',.3,.06,.05);
}
function sfxPickup() {
  tone(500,'sine',.12,.08); tone(750,'triangle',.1,.06,.04); tone(1000,'sine',.08,.05,.08);
}
function sfxBlackout() {
  tone(30,'sawtooth',.8,.2); tone(25,'square',1,.15,.1); tone(50,'sine',.6,.08,.2);
  tone(100,'square',.3,.04,.4);
}
function sfxWallToggle() {
  tone(150,'square',.2,.1); tone(80,'sawtooth',.3,.08,.05); tone(200,'triangle',.15,.06,.1);
}
function sfxTerminal() {
  tone(330,'sine',.3,.06); tone(440,'triangle',.2,.05,.1); tone(550,'sine',.15,.04,.2);
  tone(220,'square',.4,.03,.05);
}
function sfxBossRoar() {
  tone(50,'sawtooth',1,.25); tone(35,'square',1.2,.2,.05);
  [150,120,90,60].forEach((f,i)=>tone(f,'sawtooth',.3,.12,i*.15));
  tone(25,'sine',.5,.15,.6);
}
function sfxBossHit() {
  tone(200,'sawtooth',.15,.12); tone(400,'sine',.1,.08,.03); tone(100,'square',.2,.06,.05);
}
function sfxUpgrade() {
  [440,550,660,880,1100,1320,1540].forEach((f,i)=>tone(f,'sine',.3,.08,i*.08));
  tone(220,'triangle',.5,.1);
}

// ── Layered techno engine (clock-synced scheduler) ────────
// All events scheduled via AudioContext.currentTime — no setInterval drift
let musicNodes = [];
let scheduleTimer = null;
let nextBeatTime = 0;
let beatIndex = 0;

function startDrone() {
  if (!AC || musicNodes.length) return;
  const lvl = currentLevel;
  const phase = Math.floor((lvl - 1) / 5); // 0=1-5, 1=6-10, 2=11-15, 3=16-20
  const pLvl = ((lvl - 1) % 5) + 1;        // 1-5 within each phase (build-up)
  const bpm = [140, 145, 138, 150][phase] || 140;
  const bt = 60 / bpm;
  const sixteenth = bt / 4;

  // Master compressor
  const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 4;
  comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.1;
  comp.connect(AC.destination);
  musicNodes.push(comp);

  // ── Continuous sub drone — different character per phase ──
  const droneFreqs = [[55, 55.3], [41.2, 41.5], [61.7, 62.0], [36.7, 37.0]][phase] || [55, 55.3];
  const droneTypes = [['sawtooth','square'], ['square','triangle'], ['sawtooth','sawtooth'], ['square','square']][phase];
  const o1 = AC.createOscillator(), o2 = AC.createOscillator();
  const lfo = AC.createOscillator(), lfoG = AC.createGain();
  const dFilt = AC.createBiquadFilter(), dGain = AC.createGain();
  o1.type = droneTypes[0]; o2.type = droneTypes[1];
  o1.frequency.value = droneFreqs[0]; o2.frequency.value = droneFreqs[1];
  lfo.type = 'sine'; lfo.frequency.value = [0.08, 0.12, 0.06, 0.15][phase];
  lfoG.gain.value = [200, 300, 150, 400][phase];
  dFilt.type = 'lowpass'; dFilt.frequency.value = [120, 90, 140, 80][phase]; dFilt.Q.value = 12;
  lfo.connect(lfoG); lfoG.connect(dFilt.frequency);
  dGain.gain.value = 0.028;
  o1.connect(dFilt); o2.connect(dFilt);
  dFilt.connect(dGain); dGain.connect(comp);
  o1.start(); o2.start(); lfo.start();
  musicNodes.push(o1, o2, lfo, lfoG, dFilt, dGain);

  // Noise buffer for percussion
  const noiseBuf = AC.createBuffer(1, 4096, AC.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < 4096; i++) nd[i] = Math.random() * 2 - 1;

  // Distortion curve for waveshaper
  const distCurve = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const x = (i / 128) - 1; distCurve[i] = Math.tanh(x * 3); }

  // ── Phase-specific bass sequences ──
  const bassSeqs = [
    // Phase 0 (L1-5): dark minimal
    [[55,0,55,0,73.4,0,55,0,55,0,82.4,0,73.4,0,55,0],
     [55,55,0,73.4,55,0,82.4,0,55,73.4,0,55,82.4,0,73.4,55],
     [55,110,0,73.4,55,0,110,82.4,55,110,0,82.4,73.4,0,110,55]],
    // Phase 1 (L6-10): industrial, lower root
    [[41.2,0,41.2,0,55,0,41.2,0,55,0,41.2,0,61.7,0,41.2,0],
     [41.2,82.4,0,55,41.2,0,82.4,0,55,41.2,0,82.4,55,0,41.2,82.4],
     [82.4,0,41.2,55,0,82.4,41.2,0,55,82.4,0,41.2,110,0,82.4,55]],
    // Phase 2 (L11-15): hypnotic, higher pitches
    [[61.7,0,82.4,0,61.7,0,0,82.4,61.7,0,110,0,82.4,0,61.7,0],
     [82.4,61.7,0,110,82.4,0,61.7,0,110,82.4,0,61.7,110,0,82.4,61.7],
     [110,0,82.4,61.7,0,110,0,82.4,61.7,110,0,82.4,123.5,0,110,82.4]],
    // Phase 3 (L16-20): relentless, deep sub
    [[36.7,0,36.7,0,55,0,73.4,0,36.7,0,55,0,36.7,0,73.4,0],
     [36.7,73.4,0,55,36.7,0,73.4,55,36.7,73.4,0,55,73.4,0,36.7,55],
     [73.4,0,36.7,55,73.4,0,110,55,36.7,73.4,0,110,55,0,73.4,36.7]],
  ];
  const phaseBass = bassSeqs[phase] || bassSeqs[0];

  // ── Phase-specific percussion tuning ──
  const kickConf = [
    { freq:170, end:32, decay:0.11, vol:0.16 },  // Phase 0: punchy
    { freq:200, end:28, decay:0.14, vol:0.18 },  // Phase 1: harder
    { freq:150, end:35, decay:0.10, vol:0.15 },  // Phase 2: tighter
    { freq:220, end:25, decay:0.16, vol:0.20 },  // Phase 3: pounding
  ][phase];
  const hatFreq   = [8500, 7000, 10000, 6000][phase];
  const clapFreq  = [1100, 1400, 900, 1600][phase];
  const clapQ     = [1.2, 2.0, 0.8, 2.5][phase];
  const stabType  = ['sawtooth', 'square', 'triangle', 'sawtooth'][phase];
  const stabFreqs = [[110, 55], [82.4, 41.2], [146.8, 73.4], [98, 49]][phase];

  // ── Schedule one 16th note ──
  function scheduleNote(time, step) {
    const bar = Math.floor(step / 16);
    const inBar = step % 16;
    const isQuarter = (inBar % 4 === 0);
    const isEighth  = (inBar % 2 === 0);
    const beat = Math.floor(inBar / 4);

    // ── KICK: 4-on-the-floor, always ──
    if (isQuarter) {
      const ko = AC.createOscillator(), kg = AC.createGain();
      ko.type = 'sine';
      ko.frequency.setValueAtTime(kickConf.freq, time);
      ko.frequency.exponentialRampToValueAtTime(kickConf.end, time + 0.06);
      kg.gain.setValueAtTime(kickConf.vol, time);
      kg.gain.exponentialRampToValueAtTime(0.001, time + kickConf.decay);
      ko.connect(kg); kg.connect(comp);
      ko.start(time); ko.stop(time + kickConf.decay + 0.01);
    }
    // Ghost kick on offbeat 8ths (build level 5)
    if (pLvl >= 5 && isEighth && !isQuarter) {
      const ko = AC.createOscillator(), kg = AC.createGain();
      ko.type = 'sine';
      ko.frequency.setValueAtTime(kickConf.freq * 0.76, time);
      ko.frequency.exponentialRampToValueAtTime(38, time + 0.05);
      kg.gain.setValueAtTime(0.05, time);
      kg.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      ko.connect(kg); kg.connect(comp);
      ko.start(time); ko.stop(time + 0.07);
    }

    // ── CLOSED HAT: 8ths always, 16ths from build 3+ ──
    if (isEighth || pLvl >= 3) {
      const is16th = !isEighth;
      const accent = isEighth && !isQuarter;
      const src = AC.createBufferSource(); src.buffer = noiseBuf;
      const hf = AC.createBiquadFilter(), hg = AC.createGain();
      hf.type = 'highpass'; hf.frequency.value = hatFreq;
      const vol = is16th ? 0.01 : (accent ? 0.035 : 0.018);
      hg.gain.setValueAtTime(vol, time);
      hg.gain.exponentialRampToValueAtTime(0.001, time + (is16th ? 0.012 : accent ? 0.035 : 0.02));
      src.connect(hf); hf.connect(hg); hg.connect(comp);
      src.start(time); src.stop(time + 0.05);
    }

    // ── OPEN HAT: offbeat of beats 2 & 4 (build 2+) ──
    if (pLvl >= 2 && (inBar === 6 || inBar === 14)) {
      const src = AC.createBufferSource(); src.buffer = noiseBuf;
      const hf = AC.createBiquadFilter(), hg = AC.createGain();
      hf.type = 'highpass'; hf.frequency.value = hatFreq - 3000;
      hg.gain.setValueAtTime(0.045, time);
      hg.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
      src.connect(hf); hf.connect(hg); hg.connect(comp);
      src.start(time); src.stop(time + 0.13);
    }

    // ── HAT ROLL: last 4 sixteenths of every 4th bar (build 3+) ──
    if (pLvl >= 3 && bar % 4 === 3 && inBar >= 12) {
      const src = AC.createBufferSource(); src.buffer = noiseBuf;
      const hf = AC.createBiquadFilter(), hg = AC.createGain();
      hf.type = 'highpass'; hf.frequency.value = hatFreq + 1000;
      const rollVol = 0.012 + (inBar - 12) * 0.007;
      hg.gain.setValueAtTime(rollVol, time);
      hg.gain.exponentialRampToValueAtTime(0.001, time + 0.015);
      src.connect(hf); hf.connect(hg); hg.connect(comp);
      src.start(time); src.stop(time + 0.025);
    }

    // ── CLAP: beats 2 & 4 (build 2+) ──
    if (pLvl >= 2 && (inBar === 4 || inBar === 12)) {
      const src = AC.createBufferSource(); src.buffer = noiseBuf;
      const cf = AC.createBiquadFilter(), cg = AC.createGain();
      cf.type = 'bandpass'; cf.frequency.value = clapFreq; cf.Q.value = clapQ;
      cg.gain.setValueAtTime(0.055, time);
      cg.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
      src.connect(cf); cf.connect(cg); cg.connect(comp);
      src.start(time); src.stop(time + 0.09);
      // Flam (build 4+)
      if (pLvl >= 4) {
        const src2 = AC.createBufferSource(); src2.buffer = noiseBuf;
        const cf2 = AC.createBiquadFilter(), cg2 = AC.createGain();
        cf2.type = 'bandpass'; cf2.frequency.value = clapFreq + 300; cf2.Q.value = clapQ + 0.6;
        cg2.gain.setValueAtTime(0.025, time + 0.018);
        cg2.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
        src2.connect(cf2); cf2.connect(cg2); cg2.connect(comp);
        src2.start(time + 0.018); src2.stop(time + 0.08);
      }
    }

    // ── ACID BASS: 16th note pattern (build 4+) ──
    if (pLvl >= 4) {
      const seq = pLvl >= 5 ? phaseBass[2] : phaseBass[1];
      const bf = seq[inBar % seq.length];
      if (bf > 0) {
        const bo = AC.createOscillator(), bg = AC.createGain();
        const bFilt = AC.createBiquadFilter(), bDist = AC.createWaveShaper();
        bo.type = phase % 2 === 0 ? 'sawtooth' : 'square';
        bo.frequency.value = bf;
        bFilt.type = 'lowpass'; bFilt.Q.value = [18, 22, 15, 25][phase];
        bFilt.frequency.setValueAtTime(bf * 10, time);
        bFilt.frequency.exponentialRampToValueAtTime(bf * 1.5, time + sixteenth * 0.7);
        bDist.curve = distCurve; bDist.oversample = '2x';
        bg.gain.setValueAtTime(0.03, time);
        bg.gain.exponentialRampToValueAtTime(0.001, time + sixteenth * 0.85);
        bo.connect(bFilt); bFilt.connect(bDist); bDist.connect(bg); bg.connect(comp);
        bo.start(time); bo.stop(time + sixteenth);
      }
    }
    // Simpler bass on build 1-3
    if (pLvl < 4 && pLvl >= 1 && isQuarter) {
      const seq = phaseBass[0];
      const bf = seq[inBar % seq.length];
      if (bf > 0) {
        const bo = AC.createOscillator(), bg = AC.createGain();
        bo.type = 'sine';
        bo.frequency.value = bf;
        bg.gain.setValueAtTime(0.02, time);
        bg.gain.exponentialRampToValueAtTime(0.001, time + bt * 0.8);
        bo.connect(bg); bg.connect(comp);
        bo.start(time); bo.stop(time + bt);
      }
    }

    // ── STAB: distorted downbeat hit (build 5) ──
    if (pLvl >= 5 && inBar === 0 && bar % 2 === 0) {
      const so = AC.createOscillator(), sg = AC.createGain();
      const sw = AC.createWaveShaper();
      so.type = stabType;
      so.frequency.setValueAtTime(stabFreqs[0], time);
      so.frequency.exponentialRampToValueAtTime(stabFreqs[1], time + 0.06);
      sg.gain.setValueAtTime(0.04, time);
      sg.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      sw.curve = distCurve; sw.oversample = '2x';
      so.connect(sw); sw.connect(sg); sg.connect(comp);
      so.start(time); so.stop(time + 0.2);
    }

    // ── RIDE cymbal shimmer (build 3+, phases 1 & 3 only) ──
    if ((phase === 1 || phase === 3) && pLvl >= 3 && isEighth && !isQuarter) {
      const src = AC.createBufferSource(); src.buffer = noiseBuf;
      const rf = AC.createBiquadFilter(), rg = AC.createGain();
      rf.type = 'bandpass'; rf.frequency.value = 12000; rf.Q.value = 3;
      rg.gain.setValueAtTime(0.008, time);
      rg.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      src.connect(rf); rf.connect(rg); rg.connect(comp);
      src.start(time); src.stop(time + 0.08);
    }

    // ── PERC hit — metallic tom (build 3+, phases 2 & 3) ──
    if ((phase === 2 || phase === 3) && pLvl >= 3 && (inBar === 3 || inBar === 11)) {
      const po = AC.createOscillator(), pg = AC.createGain();
      po.type = 'triangle';
      po.frequency.setValueAtTime(300 + phase * 50, time);
      po.frequency.exponentialRampToValueAtTime(80, time + 0.05);
      pg.gain.setValueAtTime(0.03, time);
      pg.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      po.connect(pg); pg.connect(comp);
      po.start(time); po.stop(time + 0.07);
    }
  }

  // ── Lookahead scheduler ──
  const LOOK_AHEAD = 0.1;   // schedule 100ms ahead
  const SCHEDULE_IV = 25;   // check every 25ms
  nextBeatTime = AC.currentTime + 0.05;
  beatIndex = 0;

  function scheduler() {
    while (nextBeatTime < AC.currentTime + LOOK_AHEAD) {
      scheduleNote(nextBeatTime, beatIndex);
      nextBeatTime += sixteenth;
      beatIndex++;
    }
  }
  scheduleTimer = setInterval(scheduler, SCHEDULE_IV);
  scheduler(); // kick off immediately
}

function stopDrone() {
  musicNodes.forEach(n => { try { n.disconnect(); if (n.stop) n.stop(); } catch(e) {} });
  musicNodes = [];
  if (scheduleTimer) { clearInterval(scheduleTimer); scheduleTimer = null; }
  beatIndex = 0; nextBeatTime = 0;
}

// ── Renderer ──────────────────────────────────────────────
const canvas = document.getElementById('game-canvas');
const renderer = createRenderer({ canvas, antialias:false });

// ── 3D Gun + Hands (PS1 low-poly, rendered as overlay) ───
const gunScene = new THREE.Scene();
const gunCamera = new THREE.PerspectiveCamera(50, RW/RH, 0.01, 10);
gunCamera.position.set(0, 0, 0);
const gunFlash = document.getElementById('gun-flash');

// Gun materials (flat shading, no fog)
const matGunMetal = new THREE.MeshPhongMaterial({color:0x5a5656, flatShading:true, shininess:10});
const matGunDark = new THREE.MeshPhongMaterial({color:0x2a2626, flatShading:true, shininess:5});
const matGunBody = new THREE.MeshPhongMaterial({color:0x262222, flatShading:true, shininess:5});
const matGunAccent = new THREE.MeshPhongMaterial({color:0x8a1a1a, flatShading:true, shininess:8});
const matGunGrip = new THREE.MeshPhongMaterial({color:0x141212, flatShading:true, shininess:3});
const matSkin = new THREE.MeshPhongMaterial({color:0xc4956a, flatShading:true, shininess:5});
const matGlove = new THREE.MeshPhongMaterial({color:0x1a1a1a, flatShading:true, shininess:3});
const matSleeve = new THREE.MeshPhongMaterial({color:0x1e1a1a, flatShading:true, shininess:3});
const matLED = new THREE.MeshBasicMaterial({color:ACC});
const matMuzzle = new THREE.MeshBasicMaterial({color:0xff8800, transparent:true, opacity:0});
const matPipOn = new THREE.MeshBasicMaterial({color:0xff6600});
const matPipOff = new THREE.MeshBasicMaterial({color:0x331100});

// Build the gun group
const gunGroup = new THREE.Group();

// Barrel (octagonal cylinder)
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.04,0.35,6), matGunMetal);
barrel.rotation.x=Math.PI/2; barrel.position.set(0,0,-0.28);
gunGroup.add(barrel);

// Barrel bore (dark inside)
const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.022,0.06,5), matGunDark);
bore.rotation.x=Math.PI/2; bore.position.set(0,0,-0.47);
gunGroup.add(bore);

// Receiver body (box, chunky)
const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.09,0.22), matGunBody);
receiver.position.set(0,-0.01,-0.15);
gunGroup.add(receiver);

// PCB accent strip on receiver
const pcbStrip = new THREE.Mesh(new THREE.BoxGeometry(0.125,0.015,0.18), matGunAccent);
pcbStrip.position.set(0,0.035,-0.15);
gunGroup.add(pcbStrip);

// Scope rail on top
const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03,0.02,0.16), matGunMetal);
rail.position.set(0,0.055,-0.17);
gunGroup.add(rail);

// Trigger guard
const guard = new THREE.Mesh(new THREE.TorusGeometry(0.025,0.006,4,6,Math.PI), matGunMetal);
guard.rotation.x=Math.PI; guard.position.set(0,-0.065,-0.1);
gunGroup.add(guard);

// Grip
const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.14,0.06), matGunGrip);
grip.position.set(0,-0.11,-0.07); grip.rotation.x=0.2;
gunGroup.add(grip);

// Grip texture ridges
for(let i=0;i<4;i++){
  const ridge=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.008,0.065), matGunAccent);
  ridge.position.set(0,-0.06-i*0.03,-0.07); ridge.rotation.x=0.2;
  gunGroup.add(ridge);
}

// LED indicator
const led = new THREE.Mesh(new THREE.BoxGeometry(0.015,0.015,0.015), matLED);
led.position.set(0.055,0.02,-0.12);
gunGroup.add(led);

// Muzzle flash (hidden, shown on fire)
const muzzleGeo = new THREE.ConeGeometry(0.08,0.2,5);
const muzzleFlash = new THREE.Mesh(muzzleGeo, matMuzzle);
muzzleFlash.rotation.x=-Math.PI/2; muzzleFlash.position.set(0,0.01,-0.52);
gunGroup.add(muzzleFlash);

// Ammo pips (3 small cubes on side)
const pips=[];
for(let i=0;i<3;i++){
  const pip=new THREE.Mesh(new THREE.BoxGeometry(0.012,0.012,0.012), matPipOn);
  pip.position.set(0.065,0.0-i*0.018,-0.13);
  gunGroup.add(pip); pips.push(pip);
}

// ── RIGHT HAND (trigger hand) ──
const rightHand = new THREE.Group();
// Forearm
const rForearm = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.08,0.18), matSleeve);
rForearm.position.set(0.06,-0.14,0.08); rForearm.rotation.x=0.3;
rightHand.add(rForearm);
// Wrist
const rWrist = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.06,0.06), matSkin);
rWrist.position.set(0.04,-0.12,-0.0); rWrist.rotation.x=0.15;
rightHand.add(rWrist);
// Palm wrapping grip
const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.1,0.07), matGlove);
rPalm.position.set(0.025,-0.09,-0.06); rPalm.rotation.x=0.2;
rightHand.add(rPalm);
// Fingers curled around grip
for(let i=0;i<3;i++){
  const finger=new THREE.Mesh(new THREE.BoxGeometry(0.025,0.03,0.055), matGlove);
  finger.position.set(0.01+i*0.025,-0.15,-0.06); finger.rotation.x=0.6;
  rightHand.add(finger);
}
// Trigger finger
const trigFinger = new THREE.Mesh(new THREE.BoxGeometry(0.02,0.02,0.04), matGlove);
trigFinger.position.set(-0.01,-0.065,-0.1); trigFinger.rotation.x=0.4;
rightHand.add(trigFinger);
// Thumb
const rThumb = new THREE.Mesh(new THREE.BoxGeometry(0.025,0.025,0.05), matGlove);
rThumb.position.set(-0.02,-0.06,-0.04); rThumb.rotation.z=0.4;
rightHand.add(rThumb);
gunGroup.add(rightHand);

// ── LEFT HAND (support hand) ──
const leftHand = new THREE.Group();
// Forearm
const lForearm = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.08,0.22), matSleeve);
lForearm.position.set(-0.07,-0.1,0.04); lForearm.rotation.set(0.2,0,0.15);
leftHand.add(lForearm);
// Wrist
const lWrist = new THREE.Mesh(new THREE.BoxGeometry(0.06,0.055,0.06), matSkin);
lWrist.position.set(-0.05,-0.07,-0.06); lWrist.rotation.set(0.1,0,0.1);
leftHand.add(lWrist);
// Palm under barrel
const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.06,0.08), matGlove);
lPalm.position.set(-0.01,-0.05,-0.2);
leftHand.add(lPalm);
// Fingers wrapping over barrel
for(let i=0;i<3;i++){
  const finger=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.035,0.025), matGlove);
  finger.position.set(-0.02+i*0.025,-0.025,-0.19); finger.rotation.x=-0.5;
  leftHand.add(finger);
}
// Thumb on side
const lThumb = new THREE.Mesh(new THREE.BoxGeometry(0.025,0.025,0.045), matGlove);
lThumb.position.set(-0.06,-0.04,-0.18); lThumb.rotation.z=-0.3;
leftHand.add(lThumb);
gunGroup.add(leftHand);

// Position gun in viewmodel space (bottom-right, DOOM-style)
gunGroup.position.set(0.18,-0.22,-0.45);
gunGroup.rotation.set(0,0,0);
gunScene.add(gunGroup);

// Viewmodel lighting
const gunAmbient = new THREE.AmbientLight(0x445544, 1.2);
gunScene.add(gunAmbient);
const gunDirLight = new THREE.DirectionalLight(0xaaccaa, 1.0);
gunDirLight.position.set(0.5,1,0.5);
gunScene.add(gunDirLight);
const gunPointLight = new THREE.PointLight(0xff8800,0,1.5);
gunPointLight.position.set(0,0,-0.5);
gunScene.add(gunPointLight);

let gunFireTimer=0;
let gunBob=0;
let gunRecoil=0;
const crosshairEl=document.getElementById('crosshair');
let gunReloading=false;
let gunReloadTimer=0;
const GUN_RELOAD_TIME=1.0;
const GUN_REST = {x:0.18, y:-0.22, z:-0.45};

function fireGun(){
  gunFireTimer=0.15;
  gunRecoil=1.0;
  matMuzzle.opacity=0.95;
  gunPointLight.intensity=3.0;
  matLED.color.setHex(0xff4400);
  gunFlash.style.opacity='1';
  setTimeout(()=>{ gunFlash.style.opacity='0'; },80);
}

function reloadGun(){
  if(gunReloading || player.pulseCooldown<=0 && player.laserShots>=3) return;
  gunReloading=true;
  gunReloadTimer=GUN_RELOAD_TIME;
  showMsg('RELOADING...',800);
}

function updateGun(dt){
  // Reload
  if(gunReloading){
    gunReloadTimer-=dt;
    const t=1-gunReloadTimer/GUN_RELOAD_TIME;
    // Reload animation: gun drops down and comes back up
    const dropY = t<0.5 ? -t*0.3 : -(1-t)*0.3;
    const dropRot = t<0.5 ? t*0.6 : (1-t)*0.6;
    gunGroup.position.set(GUN_REST.x, GUN_REST.y+dropY, GUN_REST.z+0.05);
    gunGroup.rotation.set(-dropRot, 0, 0);
    if(gunReloadTimer<=0){
      gunReloading=false;
      player.laserShots=3;
      player.pulseCooldown=0;
      matLED.color.setHex(ACC);
      showMsg('RELOADED',600);
    }
    for(let i=0;i<3;i++) pips[i].material=i<player.laserShots?matPipOn:matPipOff;
    return;
  }

  // Recoil
  if(gunFireTimer>0){
    gunFireTimer-=dt;
    gunRecoil*=0.82;
    matMuzzle.opacity=gunFireTimer/0.15;
    gunPointLight.intensity=gunFireTimer/0.15*3;
    if(gunFireTimer<=0){
      matMuzzle.opacity=0;
      gunPointLight.intensity=0;
      matLED.color.setHex(player.laserShots>0?ACC:0xff4400);
    }
  } else {
    gunRecoil*=0.88;
  }

  // Bob when walking
  const moving=keys['KeyW']||keys['ArrowUp']||keys['KeyS']||keys['ArrowDown'];
  if(moving && gState==='playing') gunBob+=dt*8;
  else gunBob+=dt*2;
  const bobX=Math.sin(gunBob)*0.008*(moving?2:0.5);
  const bobY=Math.sin(gunBob*2)*0.006*(moving?2:0.5);

  gunGroup.position.set(
    GUN_REST.x+bobX,
    GUN_REST.y+bobY,
    GUN_REST.z+gunRecoil*0.08
  );
  gunGroup.rotation.set(
    -gunRecoil*0.15,
    0,
    gunRecoil*0.03
  );

  // Crosshair sway + recoil kick
  if(crosshairEl){
    const chX=bobX*180 + (Math.random()-0.5)*gunRecoil*4;
    const chY=bobY*180 - gunRecoil*18;
    const sc=1 + gunRecoil*0.3;
    crosshairEl.style.transform='translate(calc(-50% + '+chX.toFixed(1)+'px), calc(-50% + '+chY.toFixed(1)+'px)) scale('+sc.toFixed(2)+')';
    crosshairEl.style.opacity=gunRecoil>0.1?'1':'0.7';
  }

  // Ammo pips
  for(let i=0;i<3;i++){
    pips[i].material=i<player.laserShots?matPipOn:matPipOff;
  }
}

renderer.setSize(RW, RH, false);
renderer.setPixelRatio(1);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x041a04);
scene.fog = new THREE.FogExp2(0x041a04, 0.055);

const camera = new THREE.PerspectiveCamera(72, RW/RH, 0.1, 80);

// ── PS1 vertex-snap ───────────────────────────────────────
function ps1mat(mat) {
  mat.flatShading = true;
  mat.onBeforeCompile = sh => {
    sh.uniforms.snapLevel = { value: SNAP };
    sh.vertexShader = 'uniform float snapLevel;\n' + sh.vertexShader;
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 sp = gl_Position;
      sp.xyz /= sp.w;
      sp.xy = floor(sp.xy * snapLevel + 0.5) / snapLevel;
      sp.xyz *= sp.w;
      gl_Position = sp;`
    );
  };
  return mat;
}

// ── Materials ─────────────────────────────────────────────
const mFloor   = ps1mat(new THREE.MeshLambertMaterial({ color:0x0a1e0a, emissive:0x010a01 }));
const mCeil    = ps1mat(new THREE.MeshLambertMaterial({ color:0x0e0b0b }));
const mWall    = ps1mat(new THREE.MeshLambertMaterial({ color:0x0d2a0d, emissive:0x010801 }));
const mWallB   = ps1mat(new THREE.MeshLambertMaterial({ color:0x081808, emissive:0x010601 }));
const mWallC   = ps1mat(new THREE.MeshLambertMaterial({ color:0x0a220a, emissive:0x010701 }));
const mExitOff = ps1mat(new THREE.MeshLambertMaterial({ color:0x2a2222, emissive:0x120d0d }));
const mExitOn  = ps1mat(new THREE.MeshLambertMaterial({ color:ACC, emissive:(ACC>>1)&0x7f7f7f }));

// ── Lights (brighter!) ────────────────────────────────────
const ambientLight = new THREE.AmbientLight(0x1c1414, 1.6);
scene.add(ambientLight);
const dirL = new THREE.DirectionalLight(0x88aa88, 0.3);
dirL.position.set(2,5,3); scene.add(dirL);

// Player light — electric signal glow
const playerLight = new THREE.PointLight(ACC, 1.0, 12);
playerLight.position.set(0,1.5,0);
scene.add(playerLight);

// Brightness boost light (grows with pickups)
const brightnessLight = new THREE.AmbientLight(0xffffff, 0);
scene.add(brightnessLight);

// ── World container ───────────────────────────────────────
let world = new THREE.Group();
scene.add(world);

// ── Dynamic objects ───────────────────────────────────────
let exitMesh = null, exitLight = null;
let thoughtObjs = [];
let enemies = [];
let particles = [];
let portalObjs = [];
let gridLines = [];
let signalRunners = [];
let skyDomes = [];

const wallGeo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
const octGeo = new THREE.OctahedronGeometry(0.38, 0);
const particleGeo = new THREE.BoxGeometry(0.04, 0.04, 0.04);

// ── Enemy geometry builders ───────────────────────────────
// PATROL: Spiked octahedron (two octahedra stacked, second rotated 45°)
function makePatrolGeo(s){
  s=s||0.6;
  const g1=new THREE.OctahedronGeometry(s, 0);
  const g2=new THREE.OctahedronGeometry(s*0.7, 0);
  // rotate second 45° around Y
  g2.rotateY(Math.PI/4);
  g2.rotateZ(Math.PI/6);
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries([g1,g2]);
  return merged||g1;
}
// STALKER: Flat diamond (two squashed cones tip-to-tip)
function makeStalkerGeo(s){
  s=s||0.55;
  const top=new THREE.ConeGeometry(s*0.8, s*0.5, 4);
  top.translate(0, s*0.25, 0);
  const bot=new THREE.ConeGeometry(s*0.8, s*0.5, 4);
  bot.rotateX(Math.PI);
  bot.translate(0, -s*0.25, 0);
  bot.rotateY(Math.PI/4);
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries([top,bot]);
  return merged||top;
}
// SPRINTER: Arrow/dart (cone + small box tail)
function makeSprinterGeo(s){
  s=s||0.5;
  const cone=new THREE.ConeGeometry(s*0.6, s*1.4, 4);
  cone.rotateX(-Math.PI/2);
  const tail=new THREE.BoxGeometry(s*0.35, s*0.35, s*0.4);
  tail.translate(0, 0, s*0.7);
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries([cone,tail]);
  return merged||cone;
}
// BLOCKER: Low-poly torus (capacitor/coil)
function makeBlockerGeo(s){
  s=s||0.9;
  const torus=new THREE.TorusGeometry(s*0.45, s*0.2, 5, 6);
  return torus;
}
// BOSS: Central sphere + 4 orbiting tetrahedra
function makeBossGeo(s){
  s=s||1.2;
  const core=new THREE.IcosahedronGeometry(s*0.6, 1);
  const parts=[core];
  for(let i=0;i<4;i++){
    const sat=new THREE.TetrahedronGeometry(s*0.3, 0);
    const a=(Math.PI*2/4)*i;
    sat.translate(Math.cos(a)*s*0.85, (i%2===0?0.3:-0.3)*s, Math.sin(a)*s*0.85);
    parts.push(sat);
  }
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries(parts);
  return merged||core;
}
// MINION: Tiny pyramid
function makeMinionGeo(s){
  s=s||0.35;
  return new THREE.TetrahedronGeometry(s, 0);
}

const eGeo = makePatrolGeo(0.6);
const particleMats = [
  new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.35 }),
  new THREE.MeshBasicMaterial({ color:ACC2, transparent:true, opacity:0.25 }),
  new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, opacity:0.15 }),
];

// ── Build/rebuild world for current maze ──────────────────
function buildWorld() {
  // Remove old world
  scene.remove(world);
  world = new THREE.Group();
  scene.add(world);

  exitMesh = null; exitLight = null;
  thoughtObjs = []; enemies = []; particles = []; portalObjs = []; signalRunners = []; skyDomes = [];

  // Floor
  const floorM = new THREE.Mesh(
    new THREE.PlaneGeometry(MW*CELL, MH*CELL, MW*2, MH*2), mFloor
  );
  floorM.rotation.x = -Math.PI/2;
  floorM.position.set((MW-1)*CELL/2, 0, (MH-1)*CELL/2);
  world.add(floorM);

  // Copper trace grid
  const gridMat = new THREE.LineBasicMaterial({ color:ACC2, transparent:true, opacity:0.18 });
  for (let r=0; r<=MH; r++) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-CELL/2, 0.01, r*CELL-CELL/2),
      new THREE.Vector3(MW*CELL-CELL/2, 0.01, r*CELL-CELL/2),
    ]);
    world.add(new THREE.Line(geo, gridMat));
  }
  for (let c=0; c<=MW; c++) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(c*CELL-CELL/2, 0.01, -CELL/2),
      new THREE.Vector3(c*CELL-CELL/2, 0.01, MH*CELL-CELL/2),
    ]);
    world.add(new THREE.Line(geo, gridMat));
  }

  // Circuit board floor traces — copper lines following corridors
  const traceMat = new THREE.LineBasicMaterial({ color:ACC2, transparent:true, opacity:0.4 });
  const traceMatDim = new THREE.LineBasicMaterial({ color:0xe8c020, transparent:true, opacity:0.12 });
  const tracePoints = [], tracePointsDim = [];
  const juncGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.04, 8);
  const juncMat = new THREE.MeshBasicMaterial({ color:ACC2, transparent:true, opacity:0.5 });
  for(let r=1;r<MH-1;r++) for(let c=1;c<MW-1;c++){
    if(MAZE[r][c]===1) continue;
    const cx=c*CELL, cz=r*CELL;
    let openN=0;
    if(MAZE[r-1]?.[c]!==1) openN++;
    if(MAZE[r+1]?.[c]!==1) openN++;
    if(MAZE[r]?.[c-1]!==1) openN++;
    if(MAZE[r]?.[c+1]!==1) openN++;
    if(c+1<MW-1 && MAZE[r][c+1]!==1){
      tracePoints.push(new THREE.Vector3(cx,0.015,cz), new THREE.Vector3((c+1)*CELL,0.015,cz));
      tracePointsDim.push(new THREE.Vector3(cx,0.015,cz+0.2), new THREE.Vector3((c+1)*CELL,0.015,cz+0.2));
    }
    if(r+1<MH-1 && MAZE[r+1][c]!==1){
      tracePoints.push(new THREE.Vector3(cx,0.015,cz), new THREE.Vector3(cx,0.015,(r+1)*CELL));
      tracePointsDim.push(new THREE.Vector3(cx+0.2,0.015,cz), new THREE.Vector3(cx+0.2,0.015,(r+1)*CELL));
    }
    if(openN>=3){
      const junc=new THREE.Mesh(juncGeo,juncMat);
      junc.position.set(cx,0.02,cz);
      world.add(junc);
    }
  }
  if(tracePoints.length){
    world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tracePoints), traceMat));
    world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tracePointsDim), traceMatDim));
  }

  // SMD components on wall bases — resistors and capacitors
  const smdGeo = new THREE.BoxGeometry(0.3, 0.08, 0.15);
  const smdColors = [0x1a1a2a, 0x2a1a1a, 0x1a2a1a, 0x2a2a1a];
  const smdBandGeo = new THREE.BoxGeometry(0.06, 0.09, 0.16);
  for(let r=2;r<MH-2;r+=2) for(let c=2;c<MW-2;c+=2){
    if(MAZE[r][c]!==1||Math.random()>0.15) continue;
    const sides=[];
    if(MAZE[r-1]?.[c]===0) sides.push([0,-1]);
    if(MAZE[r+1]?.[c]===0) sides.push([0,1]);
    if(MAZE[r]?.[c-1]===0) sides.push([-1,0]);
    if(MAZE[r]?.[c+1]===0) sides.push([1,0]);
    if(!sides.length) continue;
    const [fdx,fdz]=sides[Math.floor(Math.random()*sides.length)];
    const smdMat=new THREE.MeshLambertMaterial({color:smdColors[Math.floor(Math.random()*smdColors.length)]});
    const smd=new THREE.Mesh(smdGeo,smdMat);
    smd.position.set(c*CELL+fdx*CELL*0.44,0.04,r*CELL+fdz*CELL*0.44);
    if(fdx!==0) smd.rotation.y=Math.PI/2;
    world.add(smd);
    const bandCol=Math.random()>0.5?ACC2:ACC;
    const bMat=new THREE.MeshBasicMaterial({color:bandCol,transparent:true,opacity:0.5});
    const band=new THREE.Mesh(smdBandGeo,bMat);
    band.position.copy(smd.position); band.position.y+=0.01;
    world.add(band);
  }

  // No ceiling — open sky dome visible from everywhere

  // Surreal sky dome — one massive dome spanning the entire map
  const skyColors = [0x0a0028, 0x001a2a, 0x1a0020, 0x00180a, 0x0d0030];
  const nebulaColors = [0x4400aa, 0x00aacc, 0xcc2288, 0x22cc88, 0xaa6600];
  const mapCX = (MW-1)*CELL/2;
  const mapCZ = (MH-1)*CELL/2;
  const domeRadius = Math.max(MW, MH) * CELL * 0.7;
  const domeY = WALL_H + 0.5;

  // Dome shell — huge inverted hemisphere
  const domeGeo = new THREE.SphereGeometry(domeRadius, 32, 20, 0, Math.PI*2, 0, Math.PI*0.55);
  const domeMat = new THREE.MeshBasicMaterial({
    color: 0x060020, side: THREE.BackSide, transparent: true, opacity: 0.9
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.set(mapCX, domeY, mapCZ);
  world.add(dome);

  // Stars — hundreds of scattered points across the sky
  const starGroup = new THREE.Group();
  starGroup.position.set(mapCX, domeY, mapCZ);
  const starGeo = new THREE.SphereGeometry(0.06, 4, 4);
  const numStars = 200 + Math.floor(Math.random() * 100);
  for(let s = 0; s < numStars; s++){
    const phi = Math.random() * Math.PI * 0.5;
    const theta = Math.random() * Math.PI * 2;
    const rad = domeRadius * (0.75 + Math.random() * 0.2);
    const sx = rad * Math.sin(phi) * Math.cos(theta);
    const sy = rad * Math.cos(phi);
    const sz = rad * Math.sin(phi) * Math.sin(theta);
    const bright = Math.random();
    const starCol = bright > 0.7 ? 0xffffff : bright > 0.4 ? 0xaaccff : 0x6688aa;
    const sMat = new THREE.MeshBasicMaterial({ color: starCol, transparent: true, opacity: 0.3 + bright * 0.6 });
    const star = new THREE.Mesh(starGeo, sMat);
    star.position.set(sx, sy, sz);
    starGroup.add(star);
  }
  world.add(starGroup);

  // Nebula rings — large tilted glowing rings
  const nebulaGroup = new THREE.Group();
  nebulaGroup.position.set(mapCX, domeY, mapCZ);
  const numRings = 5 + Math.floor(Math.random() * 4);
  for(let n = 0; n < numRings; n++){
    const nRad = domeRadius * (0.2 + Math.random() * 0.45);
    const nCol = nebulaColors[n % nebulaColors.length];
    const ringGeo = new THREE.TorusGeometry(nRad, 0.15 + Math.random() * 0.2, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: nCol, transparent: true, opacity: 0.1 + Math.random() * 0.08 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.random() * Math.PI;
    ring.rotation.y = Math.random() * Math.PI;
    ring.rotation.z = Math.random() * Math.PI * 0.3;
    nebulaGroup.add(ring);
  }
  world.add(nebulaGroup);

  // Energy core — large pulsing orb at the apex
  const coreGeo = new THREE.IcosahedronGeometry(domeRadius * 0.04, 2);
  const coreCol = 0xcc2288;
  const coreMat = new THREE.MeshBasicMaterial({ color: coreCol, transparent: true, opacity: 0.5 });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.set(mapCX, domeY + domeRadius * 0.4, mapCZ);
  world.add(core);

  // Core glow light
  const coreLight = new THREE.PointLight(coreCol, 0.5, domeRadius);
  coreLight.position.copy(core.position);
  world.add(coreLight);

  // Orbital motes — bright dots circling the core
  const moteGroup = new THREE.Group();
  moteGroup.position.copy(core.position);
  const moteGeo = new THREE.SphereGeometry(0.12, 6, 6);
  const numMotes = 10 + Math.floor(Math.random() * 6);
  for(let m = 0; m < numMotes; m++){
    const mRad = domeRadius * (0.06 + Math.random() * 0.1);
    const mAngle = (m / numMotes) * Math.PI * 2;
    const mMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    const mote = new THREE.Mesh(moteGeo, mMat);
    mote.position.set(Math.cos(mAngle) * mRad, Math.sin(mAngle * 0.5) * mRad * 0.3, Math.sin(mAngle) * mRad);
    moteGroup.add(mote);
  }
  world.add(moteGroup);

  skyDomes.push({ dome, starGroup, nebulaGroup, core, coreMat, coreLight, moteGroup, ri: 0 });

  // Per-room rim light rings at ceiling openings
  const rooms_sky = MAZE._rooms || [];
  rooms_sky.forEach((rm) => {
    const rimGeo = new THREE.TorusGeometry(Math.min(rm.w, rm.h) * CELL * 0.45, 0.05, 8, 24);
    const rimMat = new THREE.MeshBasicMaterial({ color: ACC2, transparent: true, opacity: 0.35 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(rm.centerC * CELL, WALL_H + 0.02, rm.centerR * CELL);
    world.add(rim);
  });

  // Walls & exit
  const wallTraceMat = new THREE.LineBasicMaterial({ color:ACC2, transparent:true, opacity:0.22 });
  const wallTraceMatBright = new THREE.LineBasicMaterial({ color:0xe8c020, transparent:true, opacity:0.35 });
  const wallEtchMat = new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.06, side:THREE.DoubleSide });
  const chipPinGeo = new THREE.BoxGeometry(0.1, 0.25, 0.05);
  const chipPinMat = new THREE.MeshLambertMaterial({ color:0xaaaaaa, emissive:0x333333 });
  const capGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.22, 6);
  const capMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x1a2a4a, emissive:0x050a15 }));
  const capTopMat = new THREE.MeshBasicMaterial({ color:ACC2, transparent:true, opacity:0.5 });
  const statusLedGeo = new THREE.SphereGeometry(0.04, 6, 6);

  for (let r=0;r<MH;r++) for (let c=0;c<MW;c++) {
    const v = MAZE[r][c];
    if (v===1) {
      const pick = (r+c)%5;
      const m = pick===0 ? mWallB : pick<3 ? mWall : mWallC;
      const w = new THREE.Mesh(wallGeo, m);
      w.position.set(c*CELL, WALL_H/2, r*CELL);
      world.add(w);

      // Copper trace strip along top edge
      if (Math.random()<0.12) {
        const stripGeo = new THREE.BoxGeometry(CELL+0.02, 0.05, CELL+0.02);
        const stripMat = new THREE.MeshBasicMaterial({
          color: Math.random()>0.5 ? ACC2 : ACC,
          transparent:true, opacity:0.3
        });
        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.set(c*CELL, WALL_H*0.95, r*CELL);
        world.add(strip);
      }

      // === Wall face decorations ===
      // Check which sides face a corridor
      const faces = [];
      if (r>0 && MAZE[r-1]?.[c]!==1) faces.push({nx:0,nz:-1,ax:1,az:0});   // -Z face
      if (r<MH-1 && MAZE[r+1]?.[c]!==1) faces.push({nx:0,nz:1,ax:1,az:0}); // +Z face
      if (c>0 && MAZE[r]?.[c-1]!==1) faces.push({nx:-1,nz:0,ax:0,az:1});   // -X face
      if (c<MW-1 && MAZE[r]?.[c+1]!==1) faces.push({nx:1,nz:0,ax:0,az:1}); // +X face

      faces.forEach(f => {
        const wx = c*CELL + f.nx*CELL*0.502;
        const wz = r*CELL + f.nz*CELL*0.502;

        // Vertical copper traces running up the wall face (2-3 per face)
        const numTraces = 1 + Math.floor(Math.random()*3);
        for(let t=0; t<numTraces; t++){
          const offset = (t-numTraces/2+0.5)*0.6;
          const traceX = wx + f.ax*offset;
          const traceZ = wz + f.az*offset;
          const h1 = Math.random()*WALL_H*0.2;
          const h2 = WALL_H*0.4 + Math.random()*WALL_H*0.55;
          const pts = [new THREE.Vector3(traceX,h1,traceZ), new THREE.Vector3(traceX,h2,traceZ)];
          const tMat = Math.random()>0.7 ? wallTraceMatBright : wallTraceMat;
          world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), tMat));
          // Horizontal trace stub at top
          if(Math.random()>0.5){
            const stubLen = 0.3+Math.random()*0.5;
            const stubDir = Math.random()>0.5?1:-1;
            const sPts=[
              new THREE.Vector3(traceX,h2,traceZ),
              new THREE.Vector3(traceX+f.ax*stubLen*stubDir,h2,traceZ+f.az*stubLen*stubDir),
            ];
            world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(sPts), wallTraceMat));
          }
          // Solder point at trace end
          if(Math.random()>0.6){
            const dotGeo = new THREE.CircleGeometry(0.05,6);
            const dotM = new THREE.MeshBasicMaterial({color:ACC2,transparent:true,opacity:0.4,side:THREE.DoubleSide});
            const dot = new THREE.Mesh(dotGeo,dotM);
            dot.position.set(traceX,h2,traceZ);
            dot.lookAt(traceX-f.nx,h2,traceZ-f.nz);
            world.add(dot);
          }
        }

        // DIP chip pin rows (sparse — ~12% of faces)
        if(Math.random()<0.12){
          const chipY = WALL_H*0.3+Math.random()*WALL_H*0.3;
          const pinCount = 3+Math.floor(Math.random()*4);
          const pinSpacing = 0.22;
          for(let p=0;p<pinCount;p++){
            const off = (p-pinCount/2+0.5)*pinSpacing;
            const pin = new THREE.Mesh(chipPinGeo, chipPinMat);
            pin.position.set(wx+f.ax*off, chipY, wz+f.az*off);
            world.add(pin);
          }
          // IC body between pins
          const bodyW = pinCount*pinSpacing;
          const bodyGeo = new THREE.BoxGeometry(
            f.ax?bodyW:0.04, 0.35, f.az?bodyW:0.04
          );
          const bodyMat = ps1mat(new THREE.MeshLambertMaterial({color:0x0a0a12,emissive:0x030308}));
          const body = new THREE.Mesh(bodyGeo,bodyMat);
          body.position.set(wx, chipY+0.05, wz);
          world.add(body);
        }

        // Wall capacitor (electrolytic style — ~8% of faces)
        if(Math.random()<0.08){
          const capY = 0.3+Math.random()*WALL_H*0.5;
          const capOff = (Math.random()-0.5)*0.8;
          const cap = new THREE.Mesh(capGeo, capMat);
          cap.position.set(wx+f.ax*capOff, capY, wz+f.az*capOff);
          world.add(cap);
          // Metallic top stripe
          const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.085,0.085,0.03,6),capTopMat);
          capTop.position.set(wx+f.ax*capOff, capY+0.12, wz+f.az*capOff);
          world.add(capTop);
        }

        // Etched silkscreen text markers (reference designators)
        if(Math.random()<0.1){
          const labelGeo = new THREE.PlaneGeometry(0.5,0.15);
          const label = new THREE.Mesh(labelGeo, wallEtchMat);
          const ly = WALL_H*0.15+Math.random()*WALL_H*0.6;
          label.position.set(wx, ly, wz);
          label.lookAt(wx-f.nx, ly, wz-f.nz);
          world.add(label);
          // Second thinner line below (like R12, C34 text)
          const l2Geo = new THREE.PlaneGeometry(0.3,0.08);
          const l2 = new THREE.Mesh(l2Geo, wallEtchMat);
          l2.position.set(wx, ly-0.15, wz);
          l2.lookAt(wx-f.nx, ly-0.15, wz-f.nz);
          world.add(l2);
        }

        // Blinking status LED pair (tiny colored dots — ~10% of faces)
        if(Math.random()<0.1){
          const ledY = WALL_H*0.6+Math.random()*WALL_H*0.25;
          const ledColors = [ACC, 0xff3300, ACC2];
          for(let li=0;li<2;li++){
            const col = ledColors[Math.floor(Math.random()*ledColors.length)];
            const ledMat = new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.8});
            const led = new THREE.Mesh(statusLedGeo, ledMat);
            const lOff = (li-0.5)*0.25;
            led.position.set(wx+f.ax*lOff, ledY, wz+f.az*lOff);
            world.add(led);
          }
        }
      });

    } else if (v===2) {
      exitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(CELL*0.7, WALL_H*0.75, 0.25), mExitOff.clone()
      );
      exitMesh.position.set(c*CELL, WALL_H/2, r*CELL);
      exitLight = new THREE.PointLight(ACC2, 0, 6);
      exitLight.position.copy(exitMesh.position);
      world.add(exitMesh); world.add(exitLight);
    }
  }

  // Room decorations — IC chip pads, solder points, trace junctions
  const padGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.08, 12);
  const padMat = ps1mat(new THREE.MeshLambertMaterial({ color:ACC2, emissive:0x604800 }));
  const rooms = MAZE._rooms || [];
  const deadEnds = MAZE._deadEnds || [];

  rooms.forEach(rm => {
    // Solder pads at room corners
    const corners = [
      [rm.r, rm.c], [rm.r, rm.c+rm.w-1],
      [rm.r+rm.h-1, rm.c], [rm.r+rm.h-1, rm.c+rm.w-1]
    ];
    corners.forEach(([pr, pc]) => {
      if (pr > 0 && pr < MH-1 && pc > 0 && pc < MW-1 && MAZE[pr][pc] === 0) {
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(pc*CELL, 0.04, pr*CELL);
        world.add(pad);
        const ringG = new THREE.RingGeometry(0.28, 0.36, 12);
        const ringM = new THREE.MeshBasicMaterial({ color:ACC2, transparent:true, opacity:0.35, side:THREE.DoubleSide });
        const ring = new THREE.Mesh(ringG, ringM);
        ring.rotation.x = -Math.PI/2; ring.position.set(pc*CELL, 0.05, pr*CELL);
        world.add(ring);
      }
    });
    // IC chip outline on room floor
    const chipW = rm.w * CELL * 0.7, chipH = rm.h * CELL * 0.7;
    const chipMat = new THREE.LineBasicMaterial({ color:ACC2, transparent:true, opacity:0.25 });
    const chipPts = [
      new THREE.Vector3(-chipW/2, 0.025, -chipH/2),
      new THREE.Vector3(chipW/2, 0.025, -chipH/2),
      new THREE.Vector3(chipW/2, 0.025, chipH/2),
      new THREE.Vector3(-chipW/2, 0.025, chipH/2),
      new THREE.Vector3(-chipW/2, 0.025, -chipH/2),
    ];
    const chipLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(chipPts), chipMat);
    chipLine.position.set(rm.centerC*CELL, 0, rm.centerR*CELL);
    world.add(chipLine);
    // Pin marks along chip edges
    const pinMat = new THREE.MeshBasicMaterial({ color:ACC2, transparent:true, opacity:0.3 });
    const pinGeo = new THREE.PlaneGeometry(0.12, 0.3);
    for(let p=0; p<rm.w; p++){
      const px=(rm.c+p)*CELL, pz1=rm.r*CELL-CELL*0.3, pz2=(rm.r+rm.h-1)*CELL+CELL*0.3;
      const pin1=new THREE.Mesh(pinGeo,pinMat); pin1.rotation.x=-Math.PI/2; pin1.position.set(px,0.02,pz1); world.add(pin1);
      const pin2=new THREE.Mesh(pinGeo,pinMat); pin2.rotation.x=-Math.PI/2; pin2.position.set(px,0.02,pz2); world.add(pin2);
    }
    // Silkscreen orientation dot
    const dotGeo = new THREE.CircleGeometry(0.15, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color:0xd0d0d0, transparent:true, opacity:0.12, side:THREE.DoubleSide });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.rotation.x=-Math.PI/2; dot.position.set(rm.centerC*CELL, 0.03, rm.centerR*CELL);
    world.add(dot);
    // Dim room light — green PCB glow
    if (rm.w >= 5) {
      const rl = new THREE.PointLight(ACC, 0.12, 8);
      rl.position.set(rm.centerC*CELL, WALL_H*0.8, rm.centerR*CELL);
      world.add(rl);
    }
  });

  // Dead-end via holes — copper ringed drill points
  const viaGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10);
  const viaMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x1a1a1a, emissive:0x050505 }));
  const viaRingGeo = new THREE.RingGeometry(0.2, 0.35, 10);
  const viaRingMat = new THREE.MeshBasicMaterial({ color:ACC2, transparent:true, opacity:0.4, side:THREE.DoubleSide });
  deadEnds.forEach(([dr, dc]) => {
    const via = new THREE.Mesh(viaGeo, viaMat);
    via.position.set(dc*CELL, 0.01, dr*CELL);
    world.add(via);
    const vring = new THREE.Mesh(viaRingGeo, viaRingMat);
    vring.rotation.x=-Math.PI/2; vring.position.set(dc*CELL, 0.07, dr*CELL);
    world.add(vring);
    const vl = new THREE.PointLight(ACC2, 0.08, 3);
    vl.position.set(dc*CELL, 0.3, dr*CELL);
    world.add(vl);
  });

  // SMD LED indicators — surface-mount components on walls
  const wallLightGeo = new THREE.BoxGeometry(0.2, 0.1, 0.06);
  const wallLightMat = new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.7 });
  let wallLightCount = 0;
  const maxWallLights = 8 + currentLevel * 2;
  for (let r = 2; r < MH-2; r += 3) for (let c = 2; c < MW-2; c += 3) {
    if (MAZE[r][c] !== 1 || wallLightCount >= maxWallLights) continue;
    const floorSides = [];
    if (MAZE[r-1]?.[c] === 0) floorSides.push([0, -1]);
    if (MAZE[r+1]?.[c] === 0) floorSides.push([0, 1]);
    if (MAZE[r]?.[c-1] === 0) floorSides.push([-1, 0]);
    if (MAZE[r]?.[c+1] === 0) floorSides.push([1, 0]);
    if (floorSides.length === 0 || Math.random() > 0.4) continue;
    const [fdx, fdz] = floorSides[Math.floor(Math.random() * floorSides.length)];
    const wlMesh = new THREE.Mesh(wallLightGeo, wallLightMat);
    wlMesh.position.set(c*CELL + fdx*CELL*0.48, WALL_H*0.7, r*CELL + fdz*CELL*0.48);
    world.add(wlMesh);
    const wl = new THREE.PointLight(ACC, 0.25, 5);
    wl.position.copy(wlMesh.position);
    world.add(wl);
    wallLightCount++;
  }

  // Particles
  const pCount = 60 + currentLevel*10;
  for (let i=0; i<pCount; i++) {
    const mat = particleMats[i%particleMats.length];
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.set(
      Math.random()*MW*CELL - CELL/2,
      Math.random()*WALL_H,
      Math.random()*MH*CELL - CELL/2
    );
    world.add(mesh);
    particles.push({ mesh, vy:0.15+Math.random()*0.3, vx:(Math.random()-0.5)*0.1, phase:Math.random()*Math.PI*2 });
  }

  // Signal runners — electron-like dots zipping along PCB traces
  const sigGeo = new THREE.SphereGeometry(0.08, 6, 6);
  const numSignals = 12 + currentLevel * 3;
  for(let s=0; s<numSignals; s++){
    const sMat = new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.9 });
    const sMesh = new THREE.Mesh(sigGeo, sMat);
    let sr=1, sc=1;
    for(let a=0;a<30;a++){
      sr=1+Math.floor(Math.random()*(MH-2));
      sc=1+Math.floor(Math.random()*(MW-2));
      if(MAZE[sr][sc]!==1) break;
    }
    sMesh.position.set(sc*CELL, 0.12, sr*CELL);
    world.add(sMesh);
    const sLt = new THREE.PointLight(ACC, 0.15, 2);
    sLt.position.copy(sMesh.position);
    world.add(sLt);
    const dirs=[[0,1],[0,-1],[1,0],[-1,0]];
    const valid=dirs.filter(([dr,dc])=>MAZE[sr+dr]?.[sc+dc]!==undefined&&MAZE[sr+dr][sc+dc]!==1);
    const [sdr,sdc]=valid.length?valid[Math.floor(Math.random()*valid.length)]:[0,1];
    signalRunners.push({mesh:sMesh,light:sLt,r:sr,c:sc,dr:sdr,dc:sdc,progress:0,speed:2+Math.random()*4});
  }

  // Collectibles
  THOUGHT_CELLS.forEach(([r,c], i) => {
    const hue = i/numFragments;
    const color = new THREE.Color().setHSL(hue*0.15+0.30, 1.0, 0.6);
    const mat = ps1mat(new THREE.MeshLambertMaterial({ color, emissive:color.clone().multiplyScalar(0.4) }));
    const mesh = new THREE.Mesh(octGeo, mat);
    mesh.position.set(c*CELL, WALL_H/2, r*CELL);
    const ringGeo = new THREE.RingGeometry(0.5, 0.55, 6);
    const ringMat = new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.35, side:THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI/2; ring.position.copy(mesh.position); ring.position.y=0.05;
    const light = new THREE.PointLight(ACC, 0.8, 5);
    light.position.copy(mesh.position);
    world.add(mesh); world.add(light); world.add(ring);
    thoughtObjs.push({ mesh, light, ring, collected:false });
  });

  // Enemies — with type variants
  const cfg = getLevelConfig(currentLevel);
  const stalkerGeo = makeStalkerGeo(0.55);
  const sprinterGeo = makeSprinterGeo(0.5);
  const blockerGeo = makeBlockerGeo(0.9);

  ENEMY_STARTS.forEach(([r,c], i) => {
    // Assign enemy type based on level and index
    let etype = ETYPE_PATROL;
    if (currentLevel >= 5 && i % 4 === 3) etype = ETYPE_BLOCKER;
    else if (currentLevel >= 4 && i % 3 === 2) etype = ETYPE_SPRINTER;
    else if (currentLevel >= 2 && i % 2 === 1) etype = ETYPE_STALKER;

    const typeConfig = {
      [ETYPE_PATROL]:  { geo:eGeo,        color:0xcc22ff, emissive:0x550088, auraColor:0xdd44ff, lightColor:0xcc44ff, scale:1 },
      [ETYPE_STALKER]: { geo:stalkerGeo,   color:0x2244aa, emissive:0x112244, auraColor:0x3366cc, lightColor:0x2244aa, scale:0.9 },
      [ETYPE_SPRINTER]:{ geo:sprinterGeo,  color:0xff8800, emissive:0x884400, auraColor:0xffaa44, lightColor:0xff8800, scale:0.85 },
      [ETYPE_BLOCKER]: { geo:blockerGeo,   color:0xff2222, emissive:0x880000, auraColor:0xff4444, lightColor:0xff2222, scale:1.1 },
    }[etype];

    const mat = ps1mat(new THREE.MeshLambertMaterial({ color:typeConfig.color, emissive:typeConfig.emissive }));
    const mesh = new THREE.Mesh(typeConfig.geo, mat);
    mesh.position.set(c*CELL, WALL_H/2, r*CELL);
    mesh.scale.setScalar(typeConfig.scale);
    const auraGeo = new THREE.RingGeometry(0.8, 0.85, 8);
    const auraMat = new THREE.MeshBasicMaterial({ color:typeConfig.auraColor, transparent:true, opacity:etype===ETYPE_STALKER?0.05:0.2, side:THREE.DoubleSide });
    const aura = new THREE.Mesh(auraGeo, auraMat);
    aura.rotation.x = -Math.PI/2; aura.position.copy(mesh.position); aura.position.y=0.05;
    const light = new THREE.PointLight(typeConfig.lightColor, etype===ETYPE_STALKER?0.15:0.5, 6);
    light.position.copy(mesh.position);
    world.add(mesh); world.add(light); world.add(aura);

    // Generate random patrol (blockers don't patrol)
    const patrol = [[r,c]];
    if (etype !== ETYPE_BLOCKER) {
      let pr=r, pc=c;
      for (let s=0; s<3; s++) {
        const candidates = [];
        for (let dr=-4; dr<=4; dr+=2) for (let dc=-4; dc<=4; dc+=2) {
          const nr=pr+dr, nc=pc+dc;
          if (nr>0 && nr<MH-1 && nc>0 && nc<MW-1 && MAZE[nr]?.[nc]===0) candidates.push([nr,nc]);
        }
        if (candidates.length) {
          const chosen = candidates[Math.floor(Math.random()*candidates.length)];
          patrol.push(chosen);
          pr=chosen[0]; pc=chosen[1];
        }
      }
    }

    enemies.push({
      mesh, light, aura,
      type: etype,
      speed: (etype===ETYPE_SPRINTER ? cfg.enemySpeed*1.8 : etype===ETYPE_STALKER ? cfg.enemySpeed*0.7 : cfg.enemySpeed) + i*0.1,
      patrolIdx: 0,
      patrol,
      chasing: false,
      chaseRange: etype===ETYPE_STALKER ? cfg.enemyChaseRange*2 : etype===ETYPE_BLOCKER ? 0 : cfg.enemyChaseRange,
      dmg: cfg.enemyDmg,
      stunTimer: 0,
      chaseTimer: 0,        // for sprinter give-up
      chaseDuration: 0,     // for teleport (lv5+)
      teleportCooldown: 0,  // for teleport
      aoeCooldown: 3,       // for blocker pulse
      baseColor: typeConfig.color,
      baseEmissive: typeConfig.emissive,
      baseLightColor: typeConfig.lightColor,
      baseAuraColor: typeConfig.auraColor,
    });
  });

  // Portals
  portalObjs = [];
  PORTAL_PAIRS.forEach(([r1,c1,r2,c2], idx) => {
    const portalColor = [0xff00aa, 0xffaa00, 0x8844ff, 0x44ff44][idx % 4];
    const pair = [];
    [[r1,c1],[r2,c2]].forEach(([r,c], side) => {
      // Vertical torus
      const torusGeo = new THREE.TorusGeometry(0.7, 0.08, 8, 16);
      const torusMat = ps1mat(new THREE.MeshBasicMaterial({ color:portalColor, transparent:true, opacity:0.7 }));
      const torus = new THREE.Mesh(torusGeo, torusMat);
      torus.position.set(c*CELL, WALL_H*0.5, r*CELL);
      // Inner glow disc
      const discGeo = new THREE.CircleGeometry(0.55, 16);
      const discMat = new THREE.MeshBasicMaterial({ color:portalColor, transparent:true, opacity:0.15, side:THREE.DoubleSide });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.copy(torus.position);
      // Floor ring
      const ringGeo = new THREE.RingGeometry(0.8, 0.9, 16);
      const ringMat = new THREE.MeshBasicMaterial({ color:portalColor, transparent:true, opacity:0.25, side:THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI/2;
      ring.position.set(c*CELL, 0.03, r*CELL);
      // Light
      const light = new THREE.PointLight(portalColor, 0.6, 6);
      light.position.set(c*CELL, WALL_H*0.5, r*CELL);
      world.add(torus); world.add(disc); world.add(ring); world.add(light);
      pair.push({ torus, disc, ring, light, r, c, targetSide: 1 - side });
    });
    pair[0].linkedPortal = pair[1];
    pair[1].linkedPortal = pair[0];
    portalObjs.push(pair[0], pair[1]);
  });

  // ── Trap tiles — glowing red floor hazards ──────────────
  const trapDiscGeo = new THREE.CircleGeometry(CELL*0.48, 12);
  const trapRingGeo = new THREE.RingGeometry(CELL*0.35, CELL*0.48, 12);
  TRAP_CELLS.forEach(([r,c], idx) => {
    // Solid inner disc
    const tMat = new THREE.MeshBasicMaterial({ color:0xff2222, transparent:true, opacity:0.25, side:THREE.DoubleSide });
    const tDisc = new THREE.Mesh(trapDiscGeo, tMat);
    tDisc.rotation.x = -Math.PI/2;
    tDisc.position.set(c*CELL, 0.03, r*CELL);
    world.add(tDisc);
    // Outer warning ring
    const rMat = new THREE.MeshBasicMaterial({ color:0xff4400, transparent:true, opacity:0.35, side:THREE.DoubleSide });
    const ring = new THREE.Mesh(trapRingGeo, rMat);
    ring.rotation.x = -Math.PI/2;
    ring.position.set(c*CELL, 0.04, r*CELL);
    world.add(ring);
    // Hazard symbol — small cross in center
    const crossH = new THREE.Mesh(new THREE.PlaneGeometry(CELL*0.5, CELL*0.08), new THREE.MeshBasicMaterial({color:0xff0000, transparent:true, opacity:0.5, side:THREE.DoubleSide}));
    crossH.rotation.x = -Math.PI/2; crossH.position.set(c*CELL, 0.05, r*CELL);
    const crossV = new THREE.Mesh(new THREE.PlaneGeometry(CELL*0.08, CELL*0.5), new THREE.MeshBasicMaterial({color:0xff0000, transparent:true, opacity:0.5, side:THREE.DoubleSide}));
    crossV.rotation.x = -Math.PI/2; crossV.position.set(c*CELL, 0.05, r*CELL);
    world.add(crossH); world.add(crossV);
    const tLight = new THREE.PointLight(0xff2222, 0.4, 5);
    tLight.position.set(c*CELL, 0.5, r*CELL);
    world.add(tLight);
  });

  // ── Bonus fragment — golden octahedron ──────────────────
  bonusObj = null;
  if (BONUS_CELL) {
    const [br,bc] = BONUS_CELL;
    const bMat = ps1mat(new THREE.MeshLambertMaterial({ color:0xffd700, emissive:0x886600 }));
    const bGeo = new THREE.OctahedronGeometry(0.5, 0);
    const bMesh = new THREE.Mesh(bGeo, bMat);
    bMesh.position.set(bc*CELL, WALL_H/2, br*CELL);
    const bRing = new THREE.RingGeometry(0.6, 0.65, 6);
    const bRingMat = new THREE.MeshBasicMaterial({ color:0xffd700, transparent:true, opacity:0.4, side:THREE.DoubleSide });
    const bRingMesh = new THREE.Mesh(bRing, bRingMat);
    bRingMesh.rotation.x = -Math.PI/2; bRingMesh.position.set(bc*CELL, 0.05, br*CELL);
    const bLight = new THREE.PointLight(0xffd700, 0.9, 6);
    bLight.position.copy(bMesh.position);
    world.add(bMesh); world.add(bLight); world.add(bRingMesh);
    bonusObj = { mesh:bMesh, light:bLight, ring:bRingMesh, collected:false, r:br, c:bc };
  }

  // ── Pickup items — distinct shapes per type ─────────────
  pickupObjs = [];
  const pickupConfigs = {
    [PICKUP_EMP]:      { geo:new THREE.SphereGeometry(0.35,8,8), color:0x00ffff, emissive:0x004444, label:'EMP' },
    [PICKUP_SCANNER]:  { geo:new THREE.ConeGeometry(0.3,0.6,6),  color:0x88ff88, emissive:0x224422, label:'SCAN' },
    [PICKUP_OVERCLOCK]:{ geo:new THREE.CylinderGeometry(0.2,0.2,0.6,6), color:0xffff00, emissive:0x444400, label:'SPEED' },
    [PICKUP_REPAIR]:   { geo:new THREE.BoxGeometry(0.4,0.4,0.4), color:0xff4488, emissive:0x441122, label:'REPAIR' },
    [PICKUP_INVINCIBLE]:{ geo:new THREE.OctahedronGeometry(0.4,0), color:0xffd700, emissive:0x886600, label:'SHIELD' },
  };
  PICKUP_CELLS.forEach(({r,c,type}) => {
    const pc = pickupConfigs[type];
    const pMat = ps1mat(new THREE.MeshLambertMaterial({ color:pc.color, emissive:pc.emissive }));
    const pMesh = new THREE.Mesh(pc.geo, pMat);
    pMesh.position.set(c*CELL, WALL_H*0.4, r*CELL);
    const pLight = new THREE.PointLight(pc.color, 0.5, 4);
    pLight.position.copy(pMesh.position);
    world.add(pMesh); world.add(pLight);
    pickupObjs.push({ mesh:pMesh, light:pLight, type, collected:false, label:pc.label, r, c });
  });

  // ── Toggle walls — walls that open/close periodically ───
  toggleWallMeshes = [];
  TOGGLE_WALLS.forEach(({r,c}, idx) => {
    // These start as walls (already in MAZE). Use normal wall color when solid
    const twMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x0d2a0d, emissive:0x010801 }));
    const twMesh = new THREE.Mesh(wallGeo, twMat);
    twMesh.position.set(c*CELL, WALL_H/2, r*CELL);
    world.add(twMesh);
    // Add warning stripes (for telegraph)
    const stripeMat = new THREE.MeshBasicMaterial({ color:0xffee00, transparent:true, opacity:0.2 });
    const stripeGeo = new THREE.PlaneGeometry(CELL*0.8, 0.15);
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(c*CELL, WALL_H*0.8, r*CELL);
    stripe.rotation.y = Math.PI/4;
    stripe.visible = false;
    world.add(stripe);
    // Yellow floor marker — visible when passable
    const floorMat = new THREE.MeshBasicMaterial({ color:0xddcc00, transparent:true, opacity:0.35 });
    const floorGeo = new THREE.PlaneGeometry(CELL*0.9, CELL*0.9);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(c*CELL, 0.06, r*CELL);
    floor.rotation.x = -Math.PI/2;
    floor.visible = false;
    world.add(floor);
    toggleWallMeshes.push({ mesh:twMesh, stripe, floor, r, c, isWall:true, telegraphing:false });
  });
  rebuildToggleWallSet();

  // ── Terminal — retro monitor in a dead end ──────────────
  terminalObj = null;
  if (TERMINAL_CELL) {
    const [tr,tc] = TERMINAL_CELL;

    // Determine which direction the dead-end opens toward
    let openDir = {dr:0, dc:1}; // default: face +X
    const dirs = [{dr:-1,dc:0},{dr:1,dc:0},{dr:0,dc:-1},{dr:0,dc:1}];
    for (const d of dirs) {
      const nr = tr+d.dr, nc = tc+d.dc;
      if (nr>=0 && nr<MAZE.length && nc>=0 && nc<MAZE[0].length && MAZE[nr][nc]!==1) {
        openDir = d; break;
      }
    }
    // Angle the monitor faces (toward the open corridor)
    const faceAngle = Math.atan2(openDir.dc, openDir.dr);
    // Offset to push monitor against the back wall (opposite of opening)
    const backOff = 0.6; // push toward back wall
    const mx = tc*CELL - openDir.dc*backOff;
    const mz = tr*CELL - openDir.dr*backOff;

    // Monitor body — larger, brighter
    const monGeo = new THREE.BoxGeometry(0.8, 0.7, 0.45);
    const monMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x333333, emissive:0x111111 }));
    const monitor = new THREE.Mesh(monGeo, monMat);
    monitor.position.set(mx, WALL_H*0.35, mz);
    monitor.rotation.y = faceAngle;
    // Screen face — bright green, double-sided, faces the opening
    const scrGeo = new THREE.PlaneGeometry(0.65, 0.45);
    const scrMat = new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.85, side:THREE.DoubleSide });
    const screen = new THREE.Mesh(scrGeo, scrMat);
    screen.position.set(mx + openDir.dc*0.24, WALL_H*0.37, mz + openDir.dr*0.24);
    screen.rotation.y = faceAngle;
    // Light — bright, long range
    const tLight = new THREE.PointLight(ACC, 1.2, 12);
    tLight.position.set(tc*CELL, WALL_H*0.6, tr*CELL);
    // Floor beacon ring — larger
    const beaconGeo = new THREE.RingGeometry(1.0, 1.15, 16);
    const beaconMat = new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.4, side:THREE.DoubleSide });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.rotation.x = -Math.PI/2;
    beacon.position.set(tc*CELL, 0.03, tr*CELL);
    // Vertical light pillar — thicker, brighter
    const pillarGeo = new THREE.CylinderGeometry(0.06, 0.06, WALL_H*1.2, 6);
    const pillarMat = new THREE.MeshBasicMaterial({ color:ACC, transparent:true, opacity:0.25 });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(tc*CELL, WALL_H*0.6, tr*CELL);
    world.add(monitor); world.add(screen); world.add(tLight); world.add(beacon); world.add(pillar);
    terminalObj = { monitor, screen, light:tLight, beacon, pillar, r:tr, c:tc, activated:false };
  } else {
    console.warn('[TERM] TERMINAL_CELL is null — no terminal placed!');
  }

  // ── Boss enemy — large, in center of boss room ──────────
  bossObj = null;
  bossMinions = [];
  if (isBossLevel && rooms.length > 0) {
    const bossRoom = rooms[0]; // first room is boss arena
    const br = bossRoom.centerR, bc = bossRoom.centerC;
    const bGeo = makeBossGeo(1.2);
    const bMat = ps1mat(new THREE.MeshLambertMaterial({ color:0xcc0000, emissive:0x660000 }));
    const bMesh = new THREE.Mesh(bGeo, bMat);
    bMesh.position.set(bc*CELL, WALL_H*0.6, br*CELL);
    const bAuraGeo = new THREE.RingGeometry(1.5, 1.6, 12);
    const bAuraMat = new THREE.MeshBasicMaterial({ color:0xff0000, transparent:true, opacity:0.3, side:THREE.DoubleSide });
    const bAura = new THREE.Mesh(bAuraGeo, bAuraMat);
    bAura.rotation.x = -Math.PI/2; bAura.position.set(bc*CELL, 0.05, br*CELL);
    const bLight = new THREE.PointLight(0xff0000, 1.0, 12);
    bLight.position.set(bc*CELL, WALL_H*0.6, br*CELL);
    world.add(bMesh); world.add(bAura); world.add(bLight);
    bossObj = { mesh:bMesh, aura:bAura, light:bLight, r:br, c:bc };
    // Boss HP scales aggressively: lv5=200, lv10=400, lv15=700, lv20=1100
    const bossIdx = Math.floor((currentLevel - 1) / 5); // 0,1,2,3
    const bossHPTable = [200, 400, 700, 1100];
    bossHP = bossHPTable[bossIdx] || (100 + currentLevel * 20);
    bossMaxHP = bossHP;
    // Loot: easy boss drops fewer, hard boss drops more
    // lv5→1, lv10→2, lv15→3, lv20→4
    bossLootTotal = bossIdx + 1;
    bossLootDrops = 0;
    bossPhase = 'idle';
    bossPhaseTimer = 0;
    bossAttackCooldown = 3;
    sfxBossRoar();
  }
}

// ── Player state ──────────────────────────────────────────
const player = {
  x:1*CELL, z:1*CELL,
  angle:0,
  speed:7.0, turnSpeed:3.2,
  hp:100, iframes:0, stepTimer:0,
  dashCooldown:0, dashTimer:0, isDashing:false, dashMomentum:false,
  hopY:0, hopVel:0, isHopping:false,
  pulseCooldown:0, laserShots:3, laserShotDelay:0,
  portalCooldown:0,
};

// ── Input ─────────────────────────────────────────────────
const keys = {};
function clearKeys(){ Object.keys(keys).forEach(k=>keys[k]=false); }
window.addEventListener('keydown', e => {
  // Typing a thought (or anything else) shouldn't move the player or trigger shortcuts.
  if(e.target.closest && e.target.closest('input, textarea, select')) return;
  keys[e.code]=true;
  if(e.code.startsWith('Arrow'))e.preventDefault();
  if(e.code==='Escape' && !terminalOpen){
    if(gState==='playing') pauseGame();
    else if(gState==='paused') resumeGame();
  }
  // Debug: press L to enter a level number
  if(DEBUG && gState==='playing' && e.code==='KeyL'){
    runUnranked = true;
    e.preventDefault();
    const input = prompt('Jump to level (1-20):');
    if(input!==null){
      const lvl = parseInt(input,10);
      if(lvl>=1 && lvl<=20){
        stopDrone(); currentLevel=lvl; initLevel(); resetPlayer();
        showScreen(null); initAudio(); startDrone(); gState='playing';
        flashLevel('LEVEL ' + lvl);
        const cfg = getLevelConfig(lvl);
        if(cfg.featureText) setTimeout(()=>showMsg(cfg.featureText, 4000), 1500);
      } else { showMsg('INVALID LEVEL',1500); }
    }
  }
  // Debug: G = toggle god mode
  if(DEBUG && gState==='playing' && e.code==='KeyG'){
    runUnranked = true;
    godMode=!godMode;
    showMsg(godMode?'GOD MODE ON':'GOD MODE OFF',1500);
  }
  // M = flash maze layout on minimap for 3 seconds
  if(gState==='playing' && e.code==='KeyM'){
    showMazeLayout=true;
    showMsg('MAP SCAN',800);
    if(mapTimer) clearTimeout(mapTimer);
    mapTimer=setTimeout(()=>{ showMazeLayout=false; mapTimer=null; },3000);
  }
  // T = flash terminal location on minimap for 3 seconds
  if(gState==='playing' && e.code==='KeyT' && terminalObj && !terminalObj.activated){
    showTerminalPing=true;
    showMsg('TERMINAL SCAN',800);
    if(terminalPingTimer) clearTimeout(terminalPingTimer);
    terminalPingTimer=setTimeout(()=>{ showTerminalPing=false; terminalPingTimer=null; },3000);
  }
  // Enter/Space on win screen = click the next/quit button
  if(gState==='win' && (e.code==='Enter' || e.code==='Space')){
    e.preventDefault();
    const btn = document.getElementById('btn-next');
    if(btn) btn.click();
  }
});
window.addEventListener('keyup', e => { keys[e.code]=false; });
window.addEventListener('mousedown', e => {
  if(e.button===0 && !e.target.closest('#touch-controls')) keys['Mouse0']=true;
});
window.addEventListener('mouseup', e => { if(e.button===0) keys['Mouse0']=false; });
window.addEventListener('blur', clearKeys);
document.addEventListener('visibilitychange', ()=>{ if(document.hidden) clearKeys(); });

// ── Touch controls (mobile) ──────────────────────────────
const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
(function initTouchControls(){
  // Always init if controls exist (needed for desktop emulation too)
  const jZone = document.getElementById('touch-joystick-zone');
  if(!jZone) return;

  // Prevent pinch-zoom and scroll on the game
  document.addEventListener('touchmove', e => { if(e.touches.length > 1) e.preventDefault(); }, {passive:false});
  document.body.style.touchAction = 'none';
  document.body.style.overscrollBehavior = 'none';

  // ── Virtual Joystick (Pointer Events) ──
  const jBase = document.getElementById('touch-joystick-base');
  const jKnob = document.getElementById('touch-joystick-knob');

  let jPointerId = null;
  const jRadius = 45;

  function updateJoystick(tx, ty){
    const rect = jBase.getBoundingClientRect();
    const cx = rect.left + rect.width/2;
    const cy = rect.top + rect.height/2;
    let dx = tx - cx;
    let dy = ty - cy;
    const dist = Math.sqrt(dx*dx+dy*dy);
    if(dist > jRadius){ dx=dx/dist*jRadius; dy=dy/dist*jRadius; }
    jKnob.style.left = (rect.width/2 + dx) + 'px';
    jKnob.style.top = (rect.height/2 + dy) + 'px';
    const normX = dx/jRadius;
    const normY = dy/jRadius;
    keys['KeyW'] = normY < -0.15;
    keys['KeyS'] = normY > 0.15;
    keys['KeyA'] = normX < -0.15;
    keys['KeyD'] = normX > 0.15;
  }

  function resetJoystick(){
    jKnob.style.left = '50%';
    jKnob.style.top = '50%';
    keys['KeyW'] = false;
    keys['KeyS'] = false;
    keys['KeyA'] = false;
    keys['KeyD'] = false;
  }

  jZone.addEventListener('pointerdown', e => {
    e.preventDefault();
    if(jPointerId !== null) return;
    jPointerId = e.pointerId;
    jZone.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  });

  jZone.addEventListener('pointermove', e => {
    if(e.pointerId === jPointerId){
      e.preventDefault();
      updateJoystick(e.clientX, e.clientY);
    }
  });

  jZone.addEventListener('pointerup', e => {
    if(e.pointerId === jPointerId){
      jPointerId = null;
      resetJoystick();
    }
  });
  jZone.addEventListener('pointercancel', e => {
    if(e.pointerId === jPointerId){
      jPointerId = null;
      resetJoystick();
    }
  });

  // ── Turn zone (drag right half of screen to rotate) ──
  const turnZone = document.getElementById('touch-turn-zone');
  let turnPointerId = null;
  let turnLastX = 0;

  turnZone.addEventListener('pointerdown', e => {
    if(e.target.closest('#touch-buttons') || e.target.closest('#touch-top-buttons')) return;
    turnPointerId = e.pointerId;
    turnLastX = e.clientX;
    turnZone.setPointerCapture(e.pointerId);
  });

  turnZone.addEventListener('pointermove', e => {
    if(e.pointerId === turnPointerId){
      e.preventDefault();
      const dx = e.clientX - turnLastX;
      turnLastX = e.clientX;
      if(typeof player !== 'undefined' && gState === 'playing'){
        player.angle -= dx * 0.006;
      }
    }
  });

  turnZone.addEventListener('pointerup', e => {
    if(e.pointerId === turnPointerId) turnPointerId = null;
  });
  turnZone.addEventListener('pointercancel', e => {
    if(e.pointerId === turnPointerId) turnPointerId = null;
  });

  // ── Action buttons (Pointer Events) ──
  function bindTouchBtn(id, keyCode, opts){
    const el = document.getElementById(id);
    if(!el) return;
    const oneshot = opts && opts.oneshot;

    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      el.classList.add('active');
      if(oneshot){
        keys[keyCode] = true;
        window.dispatchEvent(new KeyboardEvent('keydown', {code:keyCode, bubbles:true}));
        setTimeout(() => { keys[keyCode] = false; }, 120);
      } else {
        keys[keyCode] = true;
        el.setPointerCapture(e.pointerId);
      }
    });

    el.addEventListener('pointerup', e => {
      e.preventDefault(); e.stopPropagation();
      el.classList.remove('active');
      if(!oneshot) keys[keyCode] = false;
    });

    el.addEventListener('pointercancel', e => {
      el.classList.remove('active');
      if(!oneshot) keys[keyCode] = false;
    });

    // Prevent context menu on long press
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  bindTouchBtn('tbtn-fire', 'Mouse0');
  bindTouchBtn('tbtn-dash', 'ShiftLeft', {oneshot:true});
  bindTouchBtn('tbtn-hop', 'Space', {oneshot:true});
  bindTouchBtn('tbtn-interact', 'KeyF', {oneshot:true});
  bindTouchBtn('tbtn-reload', 'KeyR', {oneshot:true});
  bindTouchBtn('tbtn-map', 'KeyM', {oneshot:true});
  bindTouchBtn('tbtn-scan', 'KeyT', {oneshot:true});

  // Pause button
  const pauseBtn = document.getElementById('tbtn-pause');
  if(pauseBtn){
    pauseBtn.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if(gState === 'playing') pauseGame();
      else if(gState === 'paused') resumeGame();
    });
    pauseBtn.addEventListener('contextmenu', e => e.preventDefault());
  }

  // Terminal dismissal on tap/click
  document.addEventListener('pointerdown', e => {
    if(terminalOpen){
      const overlay = document.getElementById('terminal-overlay');
      if(overlay && overlay.style.display !== 'none'){
        overlay.style.display = 'none';
        terminalOpen = false;
        showMsg('AUDIO LOG ARCHIVED — +200 BONUS', 3000);
      }
    }
  });
})();

// ── Game state ────────────────────────────────────────────
let gState = 'menu';
let score = 0;
let godMode = false;
let showMazeLayout = false;
let mapTimer = null;
let showTerminalPing = false;
let terminalPingTimer = null;
let soundOn = true;
const clock = new THREE.Clock();

// ── Screen shake ──────────────────────────────────────────
let shakeIntensity=0, shakeDuration=0;
const shakeWrap = document.getElementById('shake-wrap');
function triggerShake(i,d){ if(reduceMotion) return; shakeIntensity=i; shakeDuration=d; }
function updateShake(dt){
  if(shakeDuration>0){
    shakeDuration-=dt;
    const x=(Math.random()-0.5)*shakeIntensity*2;
    const y=(Math.random()-0.5)*shakeIntensity*2;
    shakeWrap.style.transform=`translate(${x}px,${y}px)`;
    shakeIntensity*=0.95;
  } else { shakeWrap.style.transform=''; }
}

// ── VHS ───────────────────────────────────────────────────
const vhsTrack = document.getElementById('vhs-track');
function updateVHS(){
  if(!reduceMotion && Math.random()<0.005){
    const y=Math.random()*window.innerHeight;
    vhsTrack.style.top=y+'px'; vhsTrack.style.opacity='1';
    vhsTrack.style.height=(2+Math.random()*4)+'px';
    setTimeout(()=>{vhsTrack.style.opacity='0';vhsTrack.style.top='-10px';},80+Math.random()*120);
  }
}

// ── Glitch ────────────────────────────────────────────────
const glitchOverlay = document.getElementById('glitch-overlay');
let glitchAmount = 0;
function updateGlitch(dt){
  let minDist=999;
  enemies.forEach(e=>{
    const dx=player.x-e.mesh.position.x, dz=player.z-e.mesh.position.z;
    const d=Math.sqrt(dx*dx+dz*dz); if(d<minDist)minDist=d;
  });
  const target=minDist<6?Math.max(0,1-minDist/6)*0.5:0;
  glitchAmount+=(target-glitchAmount)*dt*4;
  glitchOverlay.style.opacity=reduceMotion ? glitchAmount*0.3 : glitchAmount;
  const chrom=document.getElementById('chromatic');
  if(!reduceMotion&&glitchAmount>0.1&&Math.random()<0.08){
    const ox=(Math.random()-0.5)*glitchAmount*6;
    chrom.style.transform=`translateX(${ox}px)`;
    chrom.style.background=`linear-gradient(90deg,rgba(200,160,0,${glitchAmount*0.15})0%,transparent 30%,transparent 70%,rgba(${UI_RGB},${glitchAmount*0.15})100%)`;
    setTimeout(()=>{chrom.style.transform='';chrom.style.background='';},50);
  }
}

// ── UI refs ───────────────────────────────────────────────
const scrTitle   = document.getElementById('scr-title');
const scrGO      = document.getElementById('scr-go');
const scrWin     = document.getElementById('scr-win');
const scrPause   = document.getElementById('scr-pause');
const scrMods    = document.getElementById('scr-mods');
const levelDisp  = document.getElementById('level-disp');
const scoreDisp  = document.getElementById('score-disp');
const maxDisp    = document.getElementById('max-disp');
const statusDisp = document.getElementById('status-disp');
const hpFill     = document.getElementById('hp-fill');
const dashFill   = document.getElementById('dash-fill');
const pulseFill  = document.getElementById('pulse-fill');
const pulseBarWrap = document.getElementById('pulse-bar-wrap');
const dashInd    = document.getElementById('dash-ind');
const msgEl      = document.getElementById('msg');
const mmCanvas   = document.getElementById('minimap');
const mmCtx      = mmCanvas.getContext('2d');

document.getElementById('btn-start').onclick   = startGame;
document.getElementById('btn-daily').onclick   = startDailyRun;
document.getElementById('btn-restart').onclick = restartGame;
document.getElementById('btn-next').onclick    = nextLevel;
document.getElementById('btn-resume').onclick  = resumeGame;
document.getElementById('btn-quit').onclick    = quitToTitle;
document.getElementById('btn-no-mod').onclick  = function(){ runModifier=null; document.getElementById('scr-mods').classList.add('off'); actualStartGame(); };
document.getElementById('btn-sound').onclick   = function(){
  soundOn=!soundOn;
  this.textContent=soundOn?'♪  SOUND: ON':'♪  SOUND: OFF';
  if(AC) AC.destination.context[soundOn?'resume':'suspend']();
};

function showScreen(id){
  [scrTitle,scrGO,scrWin,scrPause,scrMods].forEach(s=>s.classList.add('off'));
  if(id)id.classList.remove('off');
  document.body.classList.toggle('dp-in-menu', !!id);
  // Render high scores on title screen whenever it appears
  if(id===scrTitle) renderTitleBoard();
}

// Title screen: all-time / today tabs.
let titleBoard = 'all';
function renderTitleBoard(){
  document.querySelectorAll('.hs-tab').forEach(t => t.classList.toggle('active', t.dataset.board === titleBoard));
  renderScoreTable(document.getElementById('title-scores'), undefined, titleBoard);
}
document.querySelectorAll('.hs-tab').forEach(t => t.addEventListener('click', () => { titleBoard = t.dataset.board; renderTitleBoard(); }));
const dailyDate = document.getElementById('daily-date');
if (dailyDate) dailyDate.textContent = todayKey();

// Pause menu: motion setting and a way back to the site.
const btnMotion = document.getElementById('btn-motion');
function renderMotionButton(){ if(btnMotion) btnMotion.innerHTML = '≈ &nbsp;MOTION: ' + (reduceMotion ? 'REDUCED' : 'FULL'); }
renderMotionButton();
if (btnMotion) btnMotion.onclick = () => {
  reduceMotion = !reduceMotion;
  localStorage.setItem('dp-motion', reduceMotion ? 'reduced' : 'full');
  document.documentElement.classList.toggle('dp-reduce-motion', reduceMotion);
  renderMotionButton();
};

// "Leave a thought" buttons open the site's thought panel.
document.querySelectorAll('[data-leave-thought]').forEach(b => b.addEventListener('click', () => {
  const toggle = document.getElementById('thoughts-toggle');
  const panel = document.getElementById('thoughts-panel');
  if (toggle && panel && !panel.classList.contains('open')) toggle.click();
  setTimeout(() => document.getElementById('thoughts-input')?.focus(), 50);
}));

let msgTimer=null;
function showMsg(txt,dur=2500){
  msgEl.textContent=txt; msgEl.style.display='block';
  clearTimeout(msgTimer);
  msgTimer=setTimeout(()=>{msgEl.style.display='none';},dur);
}

let flashEl = null;
let flashTimer = null;
function flash(txt){
  if(!flashEl){
    flashEl = document.createElement('div');
    flashEl.className='t-flash';
    document.body.appendChild(flashEl);
  }
  // Reset animation by removing and re-adding the element
  flashEl.remove();
  flashEl.textContent = txt;
  flashEl.style.display = 'block';
  // Force reflow to restart CSS animation
  void flashEl.offsetWidth;
  document.body.appendChild(flashEl);
  clearTimeout(flashTimer);
  flashTimer = setTimeout(()=>{ flashEl.style.display='none'; }, 2300);
}

function flashLevel(txt){
  const el=document.createElement('div');
  el.className='level-flash'; el.textContent=txt;
  document.body.appendChild(el);
  setTimeout(()=>el.remove(),2600);
}

// ── Helpers ───────────────────────────────────────────────
function cw(r,c){ return{x:c*CELL,z:r*CELL}; }
function isWall(r,c){
  if(r<0||r>=MH||c<0||c>=MW)return true;
  return MAZE[r][c]===1;
}
const PLAYER_R=0.4;
function isBlocked(wx,wz){
  return isWall(Math.round(wz/CELL),Math.round(wx/CELL));
}
// Push player circle out of overlapping wall AABBs
function resolveCollisions(wx,wz){
  const R=PLAYER_R, halfC=CELL/2;
  const gr=Math.round(wz/CELL), gc=Math.round(wx/CELL);
  for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){
    const cr=gr+dr, cc=gc+dc;
    if(!isWall(cr,cc)) continue;
    const cx=cc*CELL, cz=cr*CELL;
    const nearX=Math.max(cx-halfC, Math.min(wx, cx+halfC));
    const nearZ=Math.max(cz-halfC, Math.min(wz, cz+halfC));
    const ddx=wx-nearX, ddz=wz-nearZ;
    const distSq=ddx*ddx+ddz*ddz;
    if(distSq<R*R && distSq>0.0001){
      const dist=Math.sqrt(distSq);
      wx+=ddx/dist*(R-dist);
      wz+=ddz/dist*(R-dist);
    }
  }
  return {x:wx,z:wz};
}
function canMoveTo(wx,wz){
  const r=resolveCollisions(wx,wz);
  const ddx=r.x-wx, ddz=r.z-wz;
  return ddx*ddx+ddz*ddz<0.01;
}
// Toggle-wall-aware helpers for enemies (they phase through reroute walls)
const _toggleWallSet=new Set();
function rebuildToggleWallSet(){
  _toggleWallSet.clear();
  toggleWallMeshes.forEach(tw=>{ _toggleWallSet.add(tw.r+','+tw.c); });
}
function isWallForEnemy(r,c){
  if(r<0||r>=MH||c<0||c>=MW)return true;
  if(MAZE[r][c]!==1) return false;
  return !_toggleWallSet.has(r+','+c);
}
function resolveCollisionsEnemy(wx,wz){
  const R=PLAYER_R, halfC=CELL/2;
  const gr=Math.round(wz/CELL), gc=Math.round(wx/CELL);
  for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){
    const cr=gr+dr, cc=gc+dc;
    if(!isWallForEnemy(cr,cc)) continue;
    const cx=cc*CELL, cz=cr*CELL;
    const nearX=Math.max(cx-halfC, Math.min(wx, cx+halfC));
    const nearZ=Math.max(cz-halfC, Math.min(wz, cz+halfC));
    const ddx=wx-nearX, ddz=wz-nearZ;
    const distSq=ddx*ddx+ddz*ddz;
    if(distSq<R*R && distSq>0.0001){
      const dist=Math.sqrt(distSq);
      wx+=ddx/dist*(R-dist);
      wz+=ddz/dist*(R-dist);
    }
  }
  return {x:wx,z:wz};
}
function canMoveToEnemy(wx,wz){
  const r=resolveCollisionsEnemy(wx,wz);
  const ddx=r.x-wx, ddz=r.z-wz;
  return ddx*ddx+ddz*ddz<0.01;
}

// ── Minimap ───────────────────────────────────────────────
function drawMinimap(){
  const MAP_SIZE = 200;
  const CZ = MAP_SIZE / Math.max(MW, MH);
  mmCanvas.width = MAP_SIZE; mmCanvas.height = MAP_SIZE;
  const offX = (MAP_SIZE - MW * CZ) / 2;
  const offY = (MAP_SIZE - MH * CZ) / 2;
  mmCtx.fillStyle = '#020802';
  mmCtx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
  // Lights Out modifier hides minimap
  if(runModifier?.id==='lights'){
    mmCtx.fillStyle='rgba(255,0,0,0.3)'; mmCtx.font='10px monospace'; mmCtx.textAlign='center';
    mmCtx.fillText('LIGHTS OUT',MAP_SIZE/2,MAP_SIZE/2);
    return;
  }
  if(showMazeLayout){
    for(let r=0;r<MH;r++) for(let c=0;c<MW;c++){
      const v=MAZE[r][c];
      mmCtx.fillStyle=v===1?'rgba('+UI_RGB+',0.16)':v===2?UI_CSS:'rgba(0,0,0,0.55)';
      mmCtx.fillRect(offX+c*CZ,offY+r*CZ,CZ,CZ);
      if(v!==1){mmCtx.strokeStyle='rgba(200,160,0,0.18)';mmCtx.strokeRect(offX+c*CZ,offY+r*CZ,CZ,CZ);}
    }
  }
  // Exit marker on minimap — always visible, pulsing
  for(let r=0;r<MH;r++) for(let c=0;c<MW;c++){
    if(MAZE[r][c]===2){
      const pulse=0.5+Math.sin(Date.now()*0.005)*0.3;
      const unlocked=score>=numFragments;
      mmCtx.fillStyle=unlocked?'rgba('+UI_RGB+','+pulse+')':'rgba('+hexToRgb(ACC2)+','+pulse+')';
      mmCtx.beginPath(); mmCtx.arc(offX+c*CZ+CZ/2, offY+r*CZ+CZ/2, Math.max(CZ*0.7,3), 0, Math.PI*2); mmCtx.fill();
      mmCtx.strokeStyle=unlocked?UI_CSS:'#c8a000'; mmCtx.lineWidth=1;
      mmCtx.beginPath(); mmCtx.arc(offX+c*CZ+CZ/2, offY+r*CZ+CZ/2, Math.max(CZ*0.9,4), 0, Math.PI*2); mmCtx.stroke();
    }
  }
  // Trap tiles on minimap
  TRAP_CELLS.forEach(([tr,tc])=>{
    mmCtx.fillStyle='rgba(255,40,40,0.3)';
    mmCtx.fillRect(offX+tc*CZ,offY+tr*CZ,CZ,CZ);
  });
  // Pickup items on minimap
  pickupObjs.forEach(p=>{
    if(p.collected) return;
    const pr=p.r, pc=p.c;
    mmCtx.fillStyle='rgba(0,200,255,0.6)';
    mmCtx.beginPath(); mmCtx.arc(offX+pc*CZ+CZ/2, offY+pr*CZ+CZ/2, Math.max(CZ*0.4,1.5), 0, Math.PI*2); mmCtx.fill();
  });
  // Bonus fragment on minimap
  if(bonusObj && !bonusObj.collected){
    const br=bonusObj.r, bc=bonusObj.c;
    mmCtx.fillStyle='rgba(255,215,0,0.7)';
    mmCtx.beginPath(); mmCtx.arc(offX+bc*CZ+CZ/2, offY+br*CZ+CZ/2, Math.max(CZ*0.5,2), 0, Math.PI*2); mmCtx.fill();
  }
  // Terminal on minimap — only show during T-key ping scan
  if(terminalObj && !terminalObj.activated && showTerminalPing){
    const tr=terminalObj.r, tc=terminalObj.c;
    // T-key ping: expanding radar rings toward terminal
    const pingT=(Date.now()%1000)/1000;
    for(let i=0;i<3;i++){
      const phase=(pingT+i/3)%1;
      const radius=CZ*1.5+phase*CZ*4;
      const alpha=0.8*(1-phase);
      mmCtx.beginPath();
      mmCtx.arc(offX+tc*CZ+CZ/2, offY+tr*CZ+CZ/2, radius, 0, Math.PI*2);
      mmCtx.strokeStyle='rgba('+UI_RGB+','+alpha+')';
      mmCtx.lineWidth=2;
      mmCtx.stroke();
    }
  }
  // Toggle walls on minimap — yellow when passable, hidden (normal wall) when solid
  toggleWallMeshes.forEach(tw=>{
    if(!tw.isWall){
      mmCtx.fillStyle='rgba(220,200,0,0.5)';
      mmCtx.fillRect(offX+tw.c*CZ,offY+tw.r*CZ,CZ,CZ);
    }
  });
  // Enemies with type-specific colors
  enemies.forEach(e=>{
    // Stalkers invisible on minimap unless scanner active or map scan (M key)
    if(e.type===ETYPE_STALKER && scannerTimer<=0 && !showMazeLayout) return;
    const ec=Math.round(e.mesh.position.x/CELL);
    const er=Math.round(e.mesh.position.z/CELL);
    let color;
    if(e.stunTimer>0) color='#ffee00';
    else if(e.chasing) color='#dd44ff';
    else {
      switch(e.type){
        case ETYPE_STALKER: color='#2266cc'; break;
        case ETYPE_SPRINTER: color='#ff8800'; break;
        case ETYPE_BLOCKER: color='#ff2222'; break;
        default: color='#6a0088'; break;
      }
    }
    mmCtx.fillStyle=color;
    mmCtx.fillRect(offX+ec*CZ+1,offY+er*CZ+1,Math.max(CZ-2,2),Math.max(CZ-2,2));
  });
  // Boss on minimap
  if(bossObj && isBossLevel && bossHP>0){
    const bc=Math.round(bossObj.mesh.position.x/CELL);
    const br=Math.round(bossObj.mesh.position.z/CELL);
    mmCtx.fillStyle='#ff0000';
    mmCtx.beginPath(); mmCtx.arc(offX+bc*CZ+CZ/2, offY+br*CZ+CZ/2, Math.max(CZ*0.8,3), 0, Math.PI*2); mmCtx.fill();
    mmCtx.strokeStyle='#ff4444'; mmCtx.lineWidth=1;
    mmCtx.beginPath(); mmCtx.arc(offX+bc*CZ+CZ/2, offY+br*CZ+CZ/2, Math.max(CZ,4), 0, Math.PI*2); mmCtx.stroke();
  }
  const portalColors = ['#ff00aa','#ffaa00','#8844ff','#44ff44'];
  PORTAL_PAIRS.forEach(([r1,c1,r2,c2], idx) => {
    mmCtx.fillStyle = portalColors[idx % portalColors.length];
    mmCtx.globalAlpha = 0.6 + Math.sin(Date.now()*0.004)*0.2;
    mmCtx.beginPath(); mmCtx.arc(offX+c1*CZ+CZ/2, offY+r1*CZ+CZ/2, Math.max(CZ*0.6,2), 0, Math.PI*2); mmCtx.fill();
    mmCtx.beginPath(); mmCtx.arc(offX+c2*CZ+CZ/2, offY+r2*CZ+CZ/2, Math.max(CZ*0.6,2), 0, Math.PI*2); mmCtx.fill();
    mmCtx.globalAlpha = 1;
  });
  // Fragments on minimap — drawn last so always visible on top
  thoughtObjs.forEach((t,i)=>{
    if(t.collected)return;
    const[tr,tc]=THOUGHT_CELLS[i];
    mmCtx.fillStyle='rgba('+UI_RGB+',0.7)';
    mmCtx.fillRect(offX+tc*CZ+1,offY+tr*CZ+1,Math.max(CZ-2,2),Math.max(CZ-2,2));
  });
  // Player dot + direction arrow
  const pc=Math.round(player.x/CELL), pr=Math.round(player.z/CELL);
  mmCtx.fillStyle=player.isDashing?'#ff6600':UI_CSS;
  mmCtx.fillRect(offX+pc*CZ+1,offY+pr*CZ+1,Math.max(CZ-2,2),Math.max(CZ-2,2));
  const cx=offX+pc*CZ+CZ/2, cy=offY+pr*CZ+CZ/2;
  const a=player.angle;
  const tipLen=CZ*1.4;
  const tipX=cx+Math.sin(a)*tipLen;
  const tipY=cy+Math.cos(a)*tipLen;
  const wingLen=CZ*0.45;
  const lx=cx+Math.sin(a+2.5)*wingLen;
  const ly=cy+Math.cos(a+2.5)*wingLen;
  const rx=cx+Math.sin(a-2.5)*wingLen;
  const ry=cy+Math.cos(a-2.5)*wingLen;
  mmCtx.beginPath();
  mmCtx.moveTo(tipX,tipY);
  mmCtx.lineTo(lx,ly);
  mmCtx.lineTo(rx,ry);
  mmCtx.closePath();
  mmCtx.fillStyle=player.isDashing?'#ff6600':'#ffffff';
  mmCtx.globalAlpha=0.85;
  mmCtx.fill();
  mmCtx.globalAlpha=1.0;
}

// ── Brightness system ─────────────────────────────────────
function updateBrightness(){
  const ratio = score / numFragments;
  brightnessLight.intensity = ratio * 0.4;
  playerLight.distance = 12 + ratio * 6;
  // Fog clears slightly with each pickup
  const cfg = getLevelConfig(currentLevel);
  scene.fog.density = cfg.fogDensity - ratio * 0.012;
}

// ── Update HUD ────────────────────────────────────────────
function updateHUD(){
  levelDisp.textContent = currentLevel;
  scoreDisp.textContent = score;
  maxDisp.textContent = numFragments;
  document.getElementById('pts-disp').textContent = getRunScore();
  if(score>=numFragments)      { statusDisp.textContent='LIBERATED'; statusDisp.style.color=UI_CSS; }
  else if(score>=numFragments/2){ statusDisp.textContent='RESISTING'; statusDisp.style.color='#ff6600'; }
  else                          { statusDisp.textContent='PROCESSING'; statusDisp.style.color=UI_CSS; }
  const maxHp=100+playerUpgrades.maxHp;
  const pct=Math.max(0, Math.min(100, player.hp/maxHp*100));
  hpFill.style.width=pct+'%';
  hpFill.style.background=pct>50?UI_CSS:pct>25?'#ff6600':'#ff1a2a';
  // Grow bar track width based on max HP (110px base, +27.5px per boss)
  const hpTrack=document.getElementById('hp-track');
  if(hpTrack) hpTrack.style.width=(110 * maxHp / 100)+'px';
  const dashCdHud = Math.max(1.2, 3.0 - playerUpgrades.dashCdBonus);
  const dashPct=Math.max(0,100-(player.dashCooldown/dashCdHud*100));
  dashFill.style.width=dashPct+'%';
  dashFill.style.background=dashPct>=100?'#ff6600':'#443300';
  dashInd.classList.toggle('dash-on',dashPct>=100);
  // Laser bar (always shown) — shows shots or recharge
  pulseBarWrap.style.display='';
  const pulseCdHud = Math.max(1, 5 - playerUpgrades.pulseCdBonus);
  let pulsePct;
  if(player.pulseCooldown>0){
    pulsePct=Math.max(0,100-(player.pulseCooldown/pulseCdHud*100));
  } else {
    pulsePct=Math.round(player.laserShots/3*100);
  }
  pulseFill.style.width=pulsePct+'%';
  pulseFill.style.background=player.laserShots>0&&player.pulseCooldown<=0?'#ff6600':'#443300';
  // Laser shot pips
  const pipsEl=document.getElementById('laser-pips');
  if(pipsEl){
    const s=player.laserShots;
    const on='#ff6600', off='#443300';
    pipsEl.innerHTML='<span style="color:'+(s>=1?on:off)+'">■</span> <span style="color:'+(s>=2?on:off)+'">■</span> <span style="color:'+(s>=3?on:off)+'">■</span>';
  }
  // Boss HP bar
  const bossHud=document.getElementById('boss-hud');
  const bossHpFill=document.getElementById('boss-hp-fill');
  if(bossHud && isBossLevel && bossHP>0){
    bossHud.style.display='block';
    const maxBossHP=bossMaxHP||300;
    bossHpFill.style.width=Math.max(0,bossHP/maxBossHP*100)+'%';
  } else if(bossHud) {
    bossHud.style.display='none';
  }

  // Speedrun timer
  const timerTotal=document.getElementById('timer-total');
  const timerLevel=document.getElementById('timer-level');
  if(timerTotal && runStartTime){
    timerTotal.textContent=fmtTime(getRunElapsed());
    timerLevel.textContent=fmtTime(getLevelElapsed());
  }

  // Active effects display
  const effectsEl=document.getElementById('active-effects');
  if(effectsEl){
    let html='';
    if(runModifier) html+='<div style="color:var(--amber)">MOD: '+runModifier.name.toUpperCase()+'</div>';
    html+='<div style="color:var(--muted);opacity:.35;font-size:8px">v1.0.0</div>';
    if(invincibleTimer>0) html+='<div style="color:#ffd700;font-weight:bold">◆ INVINCIBLE '+Math.ceil(invincibleTimer)+'s</div>';
    if(scannerTimer>0) html+='<div style="color:#00ccff">SCANNER '+Math.ceil(scannerTimer)+'s</div>';
    if(overclockTimer>0) html+='<div style="color:#ffaa00">OVERCLOCK '+Math.ceil(overclockTimer)+'s</div>';
    if(blackoutPhase==='active') html+='<div style="color:#ff4444">⚠ BLACKOUT</div>';
    effectsEl.innerHTML=html;
  }

  drawMinimap();
}

// ── Start / Reset / Next level ────────────────────────────
function initLevel(){
  // Clean up death particles from previous level
  deathParticles.forEach(p => { world.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); });
  deathParticles = [];

  const cfg = getLevelConfig(currentLevel);
  numFragments = cfg.numFragments;
  numEnemies = cfg.numEnemies;
  isBossLevel = cfg.isBoss;
  const theme=getTheme(currentLevel);
  applyThemeColours(theme);
  // Daily runs build the same mazes for everyone: seed the generator for this level.
  const restoreRandom = dailyMode ? seedRandom(dailySeed * 31 + currentLevel) : null;
  generateMaze(cfg.mazeSize, cfg.mazeSize);
  currentPhrases = getPhrasesForLevel(currentLevel);
  scene.fog.density = cfg.fogDensity;
  buildWorld();
  if (restoreRandom) restoreRandom();

  // Reset new-feature state
  blackoutPhase='idle'; blackoutCooldown=25+Math.random()*15; blackoutTimer=0;
  wallToggleTimer=20; terminalOpen=false; scannerTimer=0; overclockTimer=0; invincibleTimer=0;
  bossPhase='idle'; bossPhaseTimer=0; bossAttackCooldown=3; bossMinions=[];

  // Apply level color theme
  scene.fog.color.setHex(theme.fog);
  ambientLight.color.setHex(theme.amb ?? 0x0a1a0a);
  playerLight.color.setHex(LIGHT);
  matLED.color.setHex(ACC);
  mExitOn.color.setHex(ACC); mExitOn.emissive.setHex((ACC>>1)&0x7f7f7f);
  scene.background.setHex(theme.bg);
  // Update world materials to match theme
  mFloor.color.setHex(theme.floor); mFloor.emissive.setHex(theme.emFloor);
  mWall.color.setHex(theme.wall); mWall.emissive.setHex(theme.emWall);
  mWallB.color.setHex(theme.wall); mWallB.emissive.setHex(theme.emWall);
  mWallC.color.setHex(theme.wall); mWallC.emissive.setHex(theme.emWall);

  // Boss HUD
  const bossHud=document.getElementById('boss-hud');
  if(bossHud) bossHud.style.display=isBossLevel?'block':'none';

  // Update objective text
  const objEl=document.getElementById('hud-objective');
  if(objEl) objEl.textContent=isBossLevel
    ? 'OBJECTIVE: DEFEAT THE BOSS AND ESCAPE'
    : 'OBJECTIVE: COLLECT ALL FRAGMENTS AND ESCAPE';
}

function showModScreen(){
  const scrMods=document.getElementById('scr-mods');
  const modList=document.getElementById('mod-list');
  modList.innerHTML='';
  RUN_MODS.forEach(mod=>{
    const btn=document.createElement('button');
    btn.className='s-btn';
    btn.style.fontSize='11px';
    btn.style.width='320px';
    btn.textContent=mod.name.toUpperCase()+' ('+mod.mult+'x) — '+mod.desc;
    btn.onclick=()=>{
      runModifier=mod;
      scrMods.classList.add('off');
      actualStartGame();
    };
    modList.appendChild(btn);
  });
  showScreen(scrMods);
}

function isMobileLayout(){
  return window.matchMedia('(max-width: 768px), (hover: none) and (pointer: coarse)').matches;
}

function setTouchControls(visible){
  const tc = document.getElementById('touch-controls');
  if(tc) tc.classList.toggle('tc-active', visible);

  // Only reposition HUD on mobile/touch devices
  if(!isMobileLayout()) return;

  // Apply HUD repositioning via inline styles so it works in DevTools emulation too
  const hudBr  = document.getElementById('hud-br');
  const hudTr  = document.getElementById('hud-tr');
  const minimap = document.getElementById('minimap');
  const hudTl  = document.getElementById('hud-tl');
  const pauseBtn = document.getElementById('touch-pause-btn');

  if(visible){
    // Integrity/Dash/Laser bars → top-right
    if(hudBr){ hudBr.style.top='8px'; hudBr.style.bottom='auto'; hudBr.style.right='6px'; }
    // Minimap → top-left next to stats
    if(hudTr){ hudTr.style.top='8px'; hudTr.style.left='130px'; hudTr.style.right='auto'; hudTr.style.textAlign='left'; }
    if(minimap){ minimap.style.width='120px'; minimap.style.height='120px'; }
    // Pause button below active-effects
    if(pauseBtn){ pauseBtn.style.top='185px'; pauseBtn.style.left='8px'; }
  } else {
    // Restore defaults
    if(hudBr){ hudBr.style.top=''; hudBr.style.bottom=''; hudBr.style.right=''; }
    if(hudTr){ hudTr.style.top=''; hudTr.style.left=''; hudTr.style.right=''; hudTr.style.textAlign=''; }
    if(minimap){ minimap.style.width=''; minimap.style.height=''; }
    if(pauseBtn){ pauseBtn.style.top=''; pauseBtn.style.left=''; }
  }
}

function actualStartGame(){
  currentLevel=1;
  runUnranked=false;
  boardMode = dailyMode ? 'daily' : 'all';
  playerUpgrades={maxHp:0,speedBonus:0,dashCdBonus:0,pulseCdBonus:0};
  splits=[]; runStartTime=performance.now(); levelStartTime=performance.now(); pauseOffset=0;
  initAudio(); initLevel(); startDrone(); showScreen(null); resetPlayer(); gState='playing';
  setTouchControls(true);
  const modLabel=runModifier?(' ['+runModifier.name.toUpperCase()+']'):'';
  flashLevel((dailyMode ? 'DAILY RUN · ' : '') + 'LEVEL 1'+modLabel);
  fadeControlsHint();
}

function fadeControlsHint(){
  const strip = document.getElementById('controls-strip');
  if (!strip) return;
  strip.classList.remove('dp-faded');
  clearTimeout(fadeControlsHint.t);
  fadeControlsHint.t = setTimeout(() => strip.classList.add('dp-faded'), 15000);
}

function startGame(){
  runModifier=null;
  dailyMode=false;
  showModScreen();
}

function startDailyRun(){
  runModifier=null;
  dailyMode=true;
  actualStartGame();
}

function restartGame(){
  stopDrone(); currentLevel=1;
  runUnranked=false;
  playerUpgrades={maxHp:0,speedBonus:0,dashCdBonus:0,pulseCdBonus:0};
  splits=[]; runStartTime=performance.now(); levelStartTime=performance.now(); pauseOffset=0;
  // Keep runModifier — don't reset it
  initLevel(); showScreen(null);
  resetPlayer(); initAudio(); startDrone(); gState='playing';
  setTouchControls(true);
  const modLabel=runModifier?(' ['+runModifier.name.toUpperCase()+']'):''; 
  flashLevel('LEVEL 1'+modLabel);
}

function nextLevel(){
  stopDrone();
  const wasBossLevel = isBossLevel;
  const preservedHp = player.hp; // persist integrity between levels
  currentLevel++;
  initLevel();
  resetPlayer();
  // After boss levels, start at full upgraded HP; otherwise preserve
  if(!wasBossLevel) player.hp = preservedHp;
  updateHUD();
  showScreen(null);
  initAudio(); startDrone();
  levelStartTime=performance.now(); pauseOffset=0;
  gState='playing';
  setTouchControls(true);
  sfxLevelUp();
  const cfg = getLevelConfig(currentLevel);
  const bossLabel=cfg.isBoss?' ⚠ BOSS LEVEL':'';
  flashLevel('LEVEL ' + currentLevel + bossLabel);
  if(cfg.featureText) {
    setTimeout(()=>showMsg(cfg.featureText, 4000), 1500);
  }
  if(cfg.isBoss){
    setTimeout(()=>{ sfxBossRoar(); showMsg('⚠ SYSTEM GUARDIAN DETECTED ⚠',4000); }, 2500);
  }
}

function resetPlayer(){
  score=0;
  player.x=1*CELL; player.z=1*CELL;
  player.angle=0;
  const maxHp=100+playerUpgrades.maxHp;
  player.hp=runModifier?.id==='glass' ? Math.floor(maxHp/2) : maxHp;
  player.iframes=0;
  player.dashCooldown=0; player.dashTimer=0; player.isDashing=false;
  player.hopY=0; player.hopVel=0; player.isHopping=false;
  player.pulseCooldown=0; player.laserShots=3; player.laserShotDelay=0;
  player.portalCooldown=0;
  // Overclock modifier boosts
  if(runModifier?.id==='overclock'){
    playerUpgrades.speedBonus+=3; // +30% speed
    playerUpgrades.dashCdBonus+=0.6; // -0.6s dash CD
  }
  clearKeys();
  smoothCamDist=3.2;
  brightnessLight.intensity=0;
  updateBrightness();
  updateHUD();
}

function pauseGame(){
  gState='paused';
  runPaused=true; pauseStart=performance.now();
  document.getElementById('pause-level').textContent=currentLevel;
  document.getElementById('pause-score').textContent=score;
  document.getElementById('pause-max').textContent=numFragments;
  document.getElementById('pause-hp').textContent=Math.round(player.hp);
  document.getElementById('pause-pts').textContent=getRunScore();
  showScreen(scrPause);
  setTouchControls(false);
  clearKeys();
}
function resumeGame(){
  if(runPaused){ pauseOffset+=performance.now()-pauseStart; runPaused=false; }
  gState='playing';
  showScreen(null);
  setTouchControls(true);
  clearKeys();
  clock.getDelta(); // discard elapsed time while paused
}
function quitToTitle(){
  gState='menu';
  setTouchControls(false);
  stopDrone();
  // Reset speedrun timer
  runStartTime=0; levelStartTime=0; pauseOffset=0; runPaused=false; splits=[];
  const timerTotal=document.getElementById('timer-total');
  const timerLevel=document.getElementById('timer-level');
  if(timerTotal) timerTotal.textContent='00:00.0';
  if(timerLevel) timerLevel.textContent='00:00.0';
  showScreen(scrTitle);
  clearKeys();
}

// ── Update player ─────────────────────────────────────────
function updatePlayer(dt){
  if(terminalOpen) return; // freeze player while reading terminal
  const up=keys['KeyW']||keys['ArrowUp'];
  const down=keys['KeyS']||keys['ArrowDown'];
  const left=keys['KeyA']||keys['ArrowLeft'];
  const right=keys['KeyD']||keys['ArrowRight'];
  const shift=keys['ShiftLeft']||keys['ShiftRight'];
  const pulse=keys['KeyE']||keys['Mouse0'];
  const fKey=keys['KeyF'];
  const reload=keys['KeyR'];
  const jump=keys['Space'];

  // A/D = rotate
  if(left)  player.angle+=player.turnSpeed*dt;
  if(right) player.angle-=player.turnSpeed*dt;

  if(player.dashCooldown>0) player.dashCooldown-=dt;
  if(player.dashTimer>0){ player.dashTimer-=dt; player.isDashing=true; }
  else { player.isDashing=false; }

  const dashCd = Math.max(1.2, 3.0 - playerUpgrades.dashCdBonus);
  if(shift&&player.dashCooldown<=0&&!player.isDashing){
    player.dashTimer=0.3; player.dashCooldown=dashCd; player.isDashing=true;
    player.iframes=Math.max(player.iframes, 0.15); // brief invulnerability
    sfxDash(); triggerShake(3,0.15);
  }

  // Space = hop
  if(jump && !player.isHopping){
    player.isHopping=true;
    player.hopVel=5.5; // upward impulse
    if(player.isDashing) player.dashMomentum=true; // carry dash speed in air
    sfxStep(); // reuse step sound for hop
  }
  if(player.isHopping){
    player.hopVel-=18*dt; // gravity
    player.hopY+=player.hopVel*dt;
    if(player.hopY<=0){ player.hopY=0; player.hopVel=0; player.isHopping=false; player.dashMomentum=false; }
  }

  // Pulse ability — fires a laser beam that kills enemies (3 shots then cooldown)
  if(player.pulseCooldown>0){
    player.pulseCooldown-=dt;
    if(player.pulseCooldown<=0){ player.laserShots=3; player.pulseCooldown=0; }
  }
  if(player.laserShotDelay>0) player.laserShotDelay-=dt;
  const pulseCd = Math.max(1, 5 - playerUpgrades.pulseCdBonus);
  if(pulse && player.laserShots>0 && player.pulseCooldown<=0 && player.laserShotDelay<=0 && !gunReloading){
    player.laserShots--;
    player.laserShotDelay=0.35;
    if(player.laserShots<=0) player.pulseCooldown=pulseCd;
    sfxPulse(); triggerShake(5,0.2);
    fireGun();
    // Laser beam along facing direction — kill enemies in path
    const laserRange=14;
    const laserWidth=2.0;
    const ldx=Math.sin(player.angle), ldz=Math.cos(player.angle);
    // Find how far beam goes before hitting a wall
    let beamLen=laserRange;
    for(let step=0.5;step<=laserRange;step+=0.5){
      const wx=player.x+ldx*step, wz=player.z+ldz*step;
      const wr=Math.round(wz/CELL), wc=Math.round(wx/CELL);
      if(wr>=0&&wr<MH&&wc>=0&&wc<MW&&MAZE[wr][wc]===1){ beamLen=step-0.3; break; }
    }
    beamLen=Math.max(beamLen,1);
    enemies.forEach(e=>{
      if(e.stunTimer>9000) return; // already dead
      const ex=e.mesh.position.x-player.x, ez=e.mesh.position.z-player.z;
      const dist=Math.sqrt(ex*ex+ez*ez);
      // Point-blank kill: anything within 2.5 units in front half
      if(dist<2.5 && (ex*ldx+ez*ldz)>-1){
        killEnemy(e);
        return;
      }
      // Beam kill: project onto laser line
      const dot=ex*ldx+ez*ldz;
      if(dot<0||dot>beamLen+0.5) return;
      const perpDist=Math.abs(ex*ldz-ez*ldx);
      if(perpDist<laserWidth){
        killEnemy(e);
      }
    });
    // Visual laser beam — start from gun muzzle, aim at crosshair (screen center)
    // 1. Gun muzzle tip in gunCamera space → project to NDC
    const muzzleTipGun = new THREE.Vector3(GUN_REST.x + 0, GUN_REST.y + 0.01, GUN_REST.z + (-0.52));
    const mNDC = muzzleTipGun.clone().project(gunCamera);
    // 2. Cast ray from main camera through that screen position to find muzzle in world
    const mNear = new THREE.Vector3(mNDC.x, mNDC.y, -1).unproject(camera);
    const mFar = new THREE.Vector3(mNDC.x, mNDC.y, 1).unproject(camera);
    const mRayDir = new THREE.Vector3().subVectors(mFar, mNear).normalize();
    const muzzleX = mNear.x + mRayDir.x * 1.5;
    const muzzleY = mNear.y + mRayDir.y * 1.5;
    const muzzleZ = mNear.z + mRayDir.z * 1.5;
    // 3. Aim target = crosshair = screen center = camera forward at beam distance
    const camH = camera.position.y;
    const aimX = player.x + ldx * beamLen;
    const aimZ = player.z + ldz * beamLen;
    const aimY = camH;
    // 4. Build beam from muzzle → aim
    const bDx=aimX-muzzleX, bDy=aimY-muzzleY, bDz=aimZ-muzzleZ;
    const bDist=Math.sqrt(bDx*bDx+bDy*bDy+bDz*bDz);
    const bNx=bDx/bDist, bNy=bDy/bDist, bNz=bDz/bDist;
    const beamGeo=new THREE.BoxGeometry(0.12,0.12,bDist);
    const beamMat=new THREE.MeshBasicMaterial({color:0xff6600,transparent:true,opacity:0.85});
    const beam=new THREE.Mesh(beamGeo,beamMat);
    beam.position.set(muzzleX+bDx/2, muzzleY+bDy/2, muzzleZ+bDz/2);
    beam.lookAt(aimX,aimY,aimZ);
    world.add(beam);
    // Thicker glow beam
    const glowGeo=new THREE.BoxGeometry(0.35,0.35,bDist);
    const glowMat=new THREE.MeshBasicMaterial({color:0xff6600,transparent:true,opacity:0.2});
    const glow=new THREE.Mesh(glowGeo,glowMat);
    glow.position.copy(beam.position);
    glow.quaternion.copy(beam.quaternion);
    world.add(glow);
    const beamLight=new THREE.PointLight(0xff6600,1.5,8);
    beamLight.position.set(muzzleX+bNx*Math.min(bDist,3),muzzleY+bNy*Math.min(bDist,3),muzzleZ+bNz*Math.min(bDist,3));
    world.add(beamLight);
    setTimeout(()=>{ world.remove(beam); world.remove(glow); world.remove(beamLight); beam.geometry.dispose(); beam.material.dispose(); glow.geometry.dispose(); glow.material.dispose(); },200);
    // Pulse damages boss
    if(bossObj && isBossLevel && bossHP>0){
      const bdx=player.x-bossObj.mesh.position.x, bdz=player.z-bossObj.mesh.position.z;
      const bd=Math.sqrt(bdx*bdx+bdz*bdz);
      if(bd<8){
        const dmg=15+currentLevel;
        bossHP=Math.max(0,bossHP-dmg);
        sfxBossHit(); triggerShake(6,0.25);
        showMsg('BOSS DAMAGED');
        checkBossLootDrop();
      }
    }
    // Visual pulse flash
    const pulseFlash = document.createElement('div');
    pulseFlash.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(255,170,0,0.15);pointer-events:none;z-index:15;';
    document.body.appendChild(pulseFlash);
    setTimeout(()=>pulseFlash.remove(),150);
  }

  // R key = manual reload
  if(reload && !gunReloading && (player.laserShots<3 || player.pulseCooldown>0)){
    reloadGun();
  }

  // F key = terminal interaction
  if(fKey && terminalObj && !terminalObj.activated){
    const tdx=player.x-terminalObj.c*CELL, tdz=player.z-terminalObj.r*CELL;
    const tdist=Math.sqrt(tdx*tdx+tdz*tdz);
    if(tdist<5){
      terminalObj.activated=true; terminalOpen=true;
      sfxTerminal();
      const loreIdx=(currentLevel - 1 + visitedTerminals.size) % LORE_ENTRIES.length;
      visitedTerminals.add(currentLevel);
      const overlay=document.getElementById('terminal-overlay');
      overlay.style.display='flex';
      const textEl=document.getElementById('terminal-text');
      textEl.textContent='';
      const msg=LORE_ENTRIES[loreIdx];
      let ci=0;
      const typeInterval=setInterval(()=>{
        if(ci<msg.length){ textEl.textContent+=msg[ci]; ci++; }
        else clearInterval(typeInterval);
      },35);
      const dismissFn=(ev)=>{
        if(ev.code==='KeyF'){
          overlay.style.display='none'; terminalOpen=false;
          showMsg('AUDIO LOG ARCHIVED — +200 BONUS',3000);
          document.removeEventListener('keydown',dismissFn);
        }
      };
      setTimeout(()=>document.addEventListener('keydown',dismissFn),500);
    }
  }

  // W/S = move forward/back along facing direction
  // Dash auto-moves forward even without W/S held
  const wantMove = up || down || player.isDashing || player.dashMomentum;
  if(wantMove){
    const dir = (down && !player.isDashing && !player.dashMomentum) ? -0.6 : 1;
    const trapSlow=getPlayerTrapSlow();
    const overclockMult=overclockTimer>0?2:1;
    const upgradeSpd=1+playerUpgrades.speedBonus*0.1;
    const speedMult=(player.isDashing||player.dashMomentum)?2.5:1;
    const totalStep=player.speed*speedMult*trapSlow*overclockMult*upgradeSpd*dt*dir;
    // Subdivide large steps to prevent wall clipping
    const maxStep=PLAYER_R*0.8;
    const subSteps=Math.max(1, Math.ceil(Math.abs(totalStep)/maxStep));
    const stepPer=totalStep/subSteps;
    let cx=player.x, cz=player.z;
    for(let s=0;s<subSteps;s++){
      const nx=cx+Math.sin(player.angle)*stepPer;
      const nz=cz+Math.cos(player.angle)*stepPer;
      const res=resolveCollisions(nx,nz);
      cx=res.x; cz=res.z;
    }
    const moved=(Math.abs(cx-player.x)>0.001||Math.abs(cz-player.z)>0.001);
    player.x=cx; player.z=cz;
    if(moved&&!player.isDashing){
      player.stepTimer-=dt;
      if(player.stepTimer<=0){sfxStep();player.stepTimer=0.3;}
    }
  }
  if(player.iframes>0)player.iframes-=dt;

  playerLight.position.set(player.x,1.5,player.z);
  playerLight.intensity=player.isDashing?1.5:1.0;
  playerLight.color.setHex(player.isDashing?0xff6600:LIGHT);
}

// ── Camera (over-the-shoulder FPS hybrid) ─────────────────────
let smoothCamDist=1.4;
function updateCamera(){
  const maxDist=player.isDashing?1.8:1.4; // close behind — enough to peek corners
  const camH=1.9;    // slightly elevated eye line
  const lookH=1.2;   // look slightly downward for depth
  const bx=-Math.sin(player.angle);
  const bz=-Math.cos(player.angle);
  // Step back from player, stop before hitting a wall
  let safeDist=0.3;
  for(let i=1;i<=8;i++){
    const t=maxDist*(i/8);
    if(isWall(Math.round((player.z+bz*t)/CELL),Math.round((player.x+bx*t)/CELL))) break;
    safeDist=t;
  }
  smoothCamDist+=(safeDist-smoothCamDist)*0.35;
  const hopOff=player.hopY||0;
  camera.position.set(
    player.x+bx*smoothCamDist,
    camH+hopOff,
    player.z+bz*smoothCamDist
  );
  camera.lookAt(
    player.x+Math.sin(player.angle)*3,
    lookH+hopOff,
    player.z+Math.cos(player.angle)*3
  );
  camera.fov+=((player.isDashing?82:72)-camera.fov)*0.15;
  camera.updateProjectionMatrix();
}

// ── Spawn a replacement enemy at a safe distance from the player ──
function spawnEnemy(){
  const cfg = getLevelConfig(currentLevel);
  const MIN_DIST = 8; // min cells from player
  // Collect all walkable cells far from player
  const pc = Math.round(player.x / CELL), pr = Math.round(player.z / CELL);
  const candidates = [];
  for(let r=1; r<MH-1; r++) for(let c=1; c<MW-1; c++){
    if(MAZE[r][c]!==0) continue;
    const d = Math.abs(r-pr)+Math.abs(c-pc);
    if(d >= MIN_DIST) candidates.push([r,c]);
  }
  if(!candidates.length) return; // no valid spot
  const [sr, sc] = candidates[Math.floor(Math.random()*candidates.length)];

  // Pick random type appropriate for current level
  let etype = ETYPE_PATROL;
  const roll = Math.random();
  if(currentLevel>=5 && roll<0.2) etype = ETYPE_BLOCKER;
  else if(currentLevel>=4 && roll<0.45) etype = ETYPE_SPRINTER;
  else if(currentLevel>=2 && roll<0.5) etype = ETYPE_STALKER;

  const stalkerGeo = makeStalkerGeo(0.55);
  const sprinterGeo = makeSprinterGeo(0.5);
  const blockerGeo = makeBlockerGeo(0.9);
  const eGeoSpawn = makePatrolGeo(0.5);
  const typeConfig = {
    [ETYPE_PATROL]:  { geo:eGeoSpawn,    color:0xcc22ff, emissive:0x550088, auraColor:0xdd44ff, lightColor:0xcc44ff, scale:1 },
    [ETYPE_STALKER]: { geo:stalkerGeo,   color:0x2244aa, emissive:0x112244, auraColor:0x3366cc, lightColor:0x2244aa, scale:0.9 },
    [ETYPE_SPRINTER]:{ geo:sprinterGeo,  color:0xff8800, emissive:0x884400, auraColor:0xffaa44, lightColor:0xff8800, scale:0.85 },
    [ETYPE_BLOCKER]: { geo:blockerGeo,   color:0xff2222, emissive:0x880000, auraColor:0xff4444, lightColor:0xff2222, scale:1.1 },
  }[etype];

  const mat = ps1mat(new THREE.MeshLambertMaterial({ color:typeConfig.color, emissive:typeConfig.emissive }));
  const mesh = new THREE.Mesh(typeConfig.geo, mat);
  mesh.position.set(sc*CELL, WALL_H/2, sr*CELL);
  mesh.scale.setScalar(typeConfig.scale);
  const auraGeo = new THREE.RingGeometry(0.8, 0.85, 8);
  const auraMat = new THREE.MeshBasicMaterial({ color:typeConfig.auraColor, transparent:true, opacity:etype===ETYPE_STALKER?0.05:0.2, side:THREE.DoubleSide });
  const aura = new THREE.Mesh(auraGeo, auraMat);
  aura.rotation.x = -Math.PI/2; aura.position.copy(mesh.position); aura.position.y=0.05;
  const light = new THREE.PointLight(typeConfig.lightColor, etype===ETYPE_STALKER?0.15:0.5, 6);
  light.position.copy(mesh.position);
  world.add(mesh); world.add(light); world.add(aura);

  const patrol = [[sr,sc]];
  if(etype!==ETYPE_BLOCKER){
    let ppr=sr, ppc=sc;
    for(let s=0;s<3;s++){
      const cands=[];
      for(let dr=-4;dr<=4;dr+=2) for(let dc=-4;dc<=4;dc+=2){
        const nr=ppr+dr, nc=ppc+dc;
        if(nr>0&&nr<MH-1&&nc>0&&nc<MW-1&&MAZE[nr]?.[nc]===0) cands.push([nr,nc]);
      }
      if(cands.length){ const ch=cands[Math.floor(Math.random()*cands.length)]; patrol.push(ch); ppr=ch[0]; ppc=ch[1]; }
    }
  }

  enemies.push({
    mesh, light, aura, type:etype,
    speed:(etype===ETYPE_SPRINTER?cfg.enemySpeed*1.8:etype===ETYPE_STALKER?cfg.enemySpeed*0.7:cfg.enemySpeed)+Math.random()*0.5,
    patrolIdx:0, patrol, chasing:false,
    chaseRange:etype===ETYPE_STALKER?cfg.enemyChaseRange*2:etype===ETYPE_BLOCKER?0:cfg.enemyChaseRange,
    dmg:cfg.enemyDmg, stunTimer:0, chaseTimer:0, chaseDuration:0, teleportCooldown:0, aoeCooldown:3,
    baseColor:typeConfig.color, baseEmissive:typeConfig.emissive, baseLightColor:typeConfig.lightColor, baseAuraColor:typeConfig.auraColor,
  });
}

// ── Death particles ───────────────────────────────────────
let deathParticles = [];

function updateDeathParticles(dt){
  for(let i = deathParticles.length - 1; i >= 0; i--){
    const p = deathParticles[i];
    p.life -= dt;
    if(p.life <= 0){
      world.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      deathParticles.splice(i, 1);
      continue;
    }
    p.vy -= 12 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mesh.rotation.x += p.spin * dt;
    p.mesh.rotation.y += p.spin * 1.3 * dt;
    const t = p.life / p.maxLife;
    p.mesh.material.opacity = t;
    p.mesh.scale.setScalar(Math.max(t, 0.2));
    if(p.mesh.position.y < 0.05){
      p.mesh.position.y = 0.05;
      p.vy = Math.abs(p.vy) * 0.3;
      p.vx *= 0.7;
      p.vz *= 0.7;
    }
  }
}

// ── Kill enemy helper (death animation + schedule respawn) ─
function killEnemy(e){
  tone(200,'sawtooth',.15,.1); tone(400,'sine',.1,.06,.02); tone(100,'square',.2,.08,.04);

  const deathX = e.mesh.position.x;
  const deathY = e.mesh.position.y;
  const deathZ = e.mesh.position.z;
  const deathColor = e.baseColor || 0xcc22ff;

  // Flash white and expand
  if(e.mesh.material){
    e.mesh.material.color.setHex(0xffffff);
    e.mesh.material.emissive.setHex(0xffffff);
    e.mesh.material.transparent = true;
  }
  e.light.color.setHex(0xffffff);
  e.light.intensity = 3.0;

  const startScale = e.mesh.scale.x;
  let expandT = 0;
  const expandInterval = setInterval(() => {
    expandT += 16;
    const t = expandT / 200;
    if(t >= 1){
      clearInterval(expandInterval);
      e.mesh.visible = false; e.light.visible = false; e.aura.visible = false;
      e.stunTimer = 99999; e.mesh.position.set(-999, 0, -999);
    } else {
      const s = startScale * (1 + t * 1.5);
      e.mesh.scale.setScalar(s);
      if(e.mesh.material) e.mesh.material.opacity = 1 - t;
      e.light.intensity = 3.0 * (1 - t);
    }
  }, 16);

  // Spawn death particles
  const numParts = 8 + Math.floor(Math.random() * 6);
  for(let i = 0; i < numParts; i++){
    const pGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const pColor = Math.random() > 0.5 ? deathColor : 0xffffff;
    const pMat = new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: 1.0 });
    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.position.set(deathX, deathY, deathZ);
    world.add(pMesh);
    const angle = Math.random() * Math.PI * 2;
    const upAngle = (Math.random() - 0.3) * Math.PI;
    const speed = 3 + Math.random() * 5;
    deathParticles.push({
      mesh: pMesh,
      vx: Math.cos(angle) * Math.cos(upAngle) * speed,
      vy: Math.sin(upAngle) * speed + 2,
      vz: Math.sin(angle) * Math.cos(upAngle) * speed,
      life: 0.6 + Math.random() * 0.4,
      maxLife: 0.6 + Math.random() * 0.4,
      spin: (Math.random() - 0.5) * 15,
    });
  }

  // Flash point light at death position
  const flashLight = new THREE.PointLight(deathColor, 2.0, 8);
  flashLight.position.set(deathX, deathY, deathZ);
  world.add(flashLight);
  let flashT = 0;
  const flashInterval = setInterval(() => {
    flashT += 16;
    flashLight.intensity = 2.0 * Math.max(0, 1 - flashT / 300);
    if(flashT >= 300){
      clearInterval(flashInterval);
      world.remove(flashLight);
      flashLight.dispose();
    }
  }, 16);

  // Respawn a replacement after 4-7 seconds
  setTimeout(() => { if(gState === 'playing') spawnEnemy(); }, 4000 + Math.random() * 3000);
}

// ── Update enemies ────────────────────────────────────────
function updateEnemies(dt){
  if (terminalOpen) return; // freeze enemies while reading terminal

  enemies.forEach(e=>{
    // Stunned enemies just spin
    if(e.stunTimer>0){
      e.stunTimer-=dt;
      e.mesh.rotation.x+=dt*8;
      e.mesh.rotation.y+=dt*10;
      e.mesh.material.color.setHex(0xffee00);
      e.mesh.material.emissive.setHex(0x887700);
      e.light.color.setHex(0xffee00);
      e.light.intensity=0.3+Math.sin(Date.now()*0.02)*0.2;
      e.aura.material.color.setHex(0xffee00);
      e.light.position.copy(e.mesh.position);
      e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);
      return;
    }
    // Reset to type-specific colors
    e.mesh.material.color.setHex(e.baseColor);
    e.mesh.material.emissive.setHex(e.baseEmissive);
    e.light.color.setHex(e.baseLightColor);
    e.aura.material.color.setHex(e.baseAuraColor);

    const ex=e.mesh.position.x, ez=e.mesh.position.z;
    const dx=player.x-ex, dz=player.z-ez;
    const dist=Math.sqrt(dx*dx+dz*dz);

    // BLOCKER — stationary, AOE pulse
    if(e.type===ETYPE_BLOCKER){
      e.chasing=false;
      e.mesh.rotation.y+=dt*1.5;
      e.aura.material.opacity=0.25+Math.sin(Date.now()*0.008)*0.15;
      const aPulse=1+Math.sin(Date.now()*0.006)*0.2;
      e.aura.scale.set(aPulse,1,aPulse);
      e.light.intensity=0.6+Math.sin(Date.now()*0.01)*0.3;
      e.aoeCooldown-=dt;
      if(e.aoeCooldown<=0){
        e.aoeCooldown=3;
        sfxBlockerPulse();
        // Damage player if in range
        if(dist<2.5&&player.iframes<=0&&!player.isDashing&&!godMode&&invincibleTimer<=0){
          player.iframes=1.5;
          const dmg=Math.floor(e.dmg*0.6);
          player.hp=Math.max(0,player.hp-dmg);
          sfxHit(); triggerShake(5,0.2);
          showMsg('BLOCKER PULSE — INTEGRITY DAMAGED');
          updateHUD();
          if(player.hp<=0){ triggerDeath(); }
        }
      }
      e.light.position.copy(e.mesh.position);
      e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);
      return;
    }

    // Chase detection
    e.chasing = dist < e.chaseRange;

    // SPRINTER — gives up chase after 4s
    if(e.type===ETYPE_SPRINTER){
      if(e.chasing) { e.chaseTimer+=dt; if(e.chaseTimer>4) { e.chasing=false; e.chaseTimer=0; } }
      else { e.chaseTimer=Math.max(0,e.chaseTimer-dt*0.5); }
    }

    // STALKER — dim aura when patrolling
    if(e.type===ETYPE_STALKER){
      e.aura.material.opacity=e.chasing?0.2:0.02;
      e.light.intensity=e.chasing?0.5:0.05;
    }

    // Track chase duration for teleport (Lv5+)
    if(e.chasing) e.chaseDuration+=dt; else e.chaseDuration=0;
    if(e.teleportCooldown>0) e.teleportCooldown-=dt;

    // TELEPORT — enemies Lv5+ that chase >5s can warp
    if(currentLevel>=5 && e.chasing && e.chaseDuration>5 && e.teleportCooldown<=0 && e.type!==ETYPE_BLOCKER){
      // Find a floor cell 4-6 cells from player (not adjacent)
      const pr=Math.round(player.z/CELL), pc=Math.round(player.x/CELL);
      const candidates=[];
      for(let dr=-6;dr<=6;dr++) for(let dc=-6;dc<=6;dc++){
        const nr=pr+dr, nc=pc+dc;
        const md=Math.abs(dr)+Math.abs(dc);
        if(md>=4 && md<=6 && nr>0 && nr<MH-1 && nc>0 && nc<MW-1 && MAZE[nr]?.[nc]===0){
          candidates.push([nr,nc]);
        }
      }
      if(candidates.length>0){
        sfxTeleportWarn();
        // Flash enemy white briefly
        e.mesh.material.color.setHex(0xffffff);
        e.mesh.material.emissive.setHex(0xffffff);
        setTimeout(()=>{
          if(!e.mesh) return;
          const [tr,tc]=candidates[Math.floor(Math.random()*candidates.length)];
          e.mesh.position.set(tc*CELL, WALL_H/2, tr*CELL);
          e.light.position.copy(e.mesh.position);
          e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);
          sfxTeleport();
        }, 500);
        e.teleportCooldown=12;
        e.chaseDuration=0;
      }
    }

    let tx,tz;
    if(e.chasing){
      tx=player.x; tz=player.z;
    } else {
      const pt=e.patrol[e.patrolIdx];
      const pw=cw(pt[0],pt[1]);
      tx=pw.x; tz=pw.z;
      if(Math.abs(ex-tx)<0.35&&Math.abs(ez-tz)<0.35){
        e.patrolIdx=(e.patrolIdx+1)%e.patrol.length;
      }
    }

    const len=Math.sqrt((tx-ex)**2+(tz-ez)**2);
    if(len>0.1){
      const spd=e.chasing?e.speed*1.55:e.speed;
      const mnx=ex+(tx-ex)/len*spd*dt;
      const mnz=ez+(tz-ez)/len*spd*dt;
      if(canMoveToEnemy(mnx,ez))e.mesh.position.x=mnx;
      if(canMoveToEnemy(ex,mnz))e.mesh.position.z=mnz;
    }
    e.light.position.copy(e.mesh.position);
    e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);

    e.mesh.rotation.x+=dt*(e.chasing?4.0:1.8);
    e.mesh.rotation.y+=dt*(e.chasing?5.0:2.2);
    if(e.type!==ETYPE_STALKER){
      e.light.intensity=e.chasing?0.8+Math.sin(Date.now()*0.012)*0.4:0.4;
    }
    const aPulse=1+Math.sin(Date.now()*0.006)*0.15;
    e.aura.scale.set(aPulse,1,aPulse);
    if(e.type!==ETYPE_STALKER){
      e.aura.material.opacity=e.chasing?0.35:0.15;
    }

    // Damage — 1 second warning flash before HP is taken
    const cdist=Math.sqrt((player.x-e.mesh.position.x)**2+(player.z-e.mesh.position.z)**2);
    if(cdist<1.1&&player.iframes<=0&&!player.isDashing&&!godMode&&invincibleTimer<=0){
      player.iframes=2.8;
      const dmg = e.dmg;
      player.hp=Math.max(0,player.hp-dmg);
      sfxHit(); triggerShake(8,0.3);
      showMsg('METRICS DETECTED — INTEGRITY COMPROMISED');
      updateHUD();
      if(player.hp<=0){ triggerDeath(); }
    }

    // Boss: take damage when player dashes through
    if(e===bossObj && player.isDashing && cdist<1.5){
      bossHP-=30; sfxBossHit(); triggerShake(6,0.2);
      showMsg('BOSS DAMAGED');
      checkBossLootDrop();
    }
  });
}

// ── Trigger death (extracted for reuse) ───────────────────
function triggerDeath(){
  recordSplit();
  gState='dead'; stopDrone(); sfxDeath(); triggerShake(15,0.5);
  setTouchControls(false);
  document.getElementById('go-level').textContent='REACHED DEPTH: '+currentLevel+' — '+fmtTime(getRunElapsed());
  const runPts = getRunScore();
  document.getElementById('go-score').textContent='SCORE: '+runPts;
  document.getElementById('go-terminals').textContent='TERMINALS: '+visitedTerminals.size+'/'+LORE_ENTRIES.length;
  setTimeout(async ()=>{
    showScreen(scrGO);
    // Render splits
    const goSplits=document.getElementById('go-splits');
    if(goSplits && splits.length){
      let sh='<div style="font-size:9px;letter-spacing:.2em;color:var(--amber);opacity:.5;margin-bottom:4px">— SPLITS —</div>';
      splits.forEach(sp=>{
        sh+='<div style="font-size:10px;color:var(--muted)"><span style="color:var(--amber);opacity:.5">LV'+sp.level+'</span> &nbsp; <span style="color:var(--cyan)">'+fmtTime(sp.time)+'</span> <span style="opacity:.35">(+'+fmtTime(sp.levelTime)+')</span></div>';
      });
      goSplits.innerHTML=sh;
    } else if(goSplits) goSplits.innerHTML='';
    const goEntry = document.getElementById('go-entry');
    const goScores = document.getElementById('go-scores');
    const qualifies = await isHighScore(runPts);
    if(qualifies){
      showInitialsEntry(goEntry, async (initials)=>{
        await insertScore(initials, runPts);
        renderScoreTable(goScores, runPts);
      });
      renderScoreTable(goScores);
    } else {
      goEntry.style.display='none';
      renderScoreTable(goScores);
    }
  },600);
}

// ── Update collectibles ───────────────────────────────────
function updateCollectibles(dt){
  const t=Date.now()*0.002;
  thoughtObjs.forEach((obj,i)=>{
    if(obj.collected)return;
    obj.mesh.position.y=WALL_H/2+Math.sin(t+i*1.1)*0.28;
    obj.mesh.rotation.y+=dt*1.5; obj.mesh.rotation.x+=dt*0.5;
    obj.ring.rotation.z+=dt*0.8;
    const ringScale=1+Math.sin(t*1.5+i)*0.15;
    obj.ring.scale.set(ringScale,ringScale,1);

    const dist=Math.sqrt((player.x-obj.mesh.position.x)**2+(player.z-obj.mesh.position.z)**2);
    const camDist=Math.sqrt((camera.position.x-obj.mesh.position.x)**2+(camera.position.z-obj.mesh.position.z)**2);
    if(dist<1.25 || camDist<1.25){
      obj.collected=true; obj.mesh.visible=false; obj.light.visible=false; obj.ring.visible=false;
      score++;
      player.hp=Math.min(100+playerUpgrades.maxHp, player.hp+8);
      sfxCollect();
      flash(currentPhrases[i % currentPhrases.length]);
      triggerShake(3,0.12);
      updateBrightness();
      updateHUD();
      if(score>=numFragments){
        showMsg('ALL FRAGMENTS RECOVERED — EXIT UNLOCKED',3500);
        if(exitMesh){exitMesh.material=mExitOn.clone();exitMesh.material.flatShading=true;}
        if(exitLight){exitLight.intensity=1.2;exitLight.color.setHex(ACC);}
      }
    }
  });
  if(exitLight&&score>=numFragments){
    exitLight.intensity=1.0+Math.sin(Date.now()*0.005)*0.4;
  }
}

// ── Portals ───────────────────────────────────────────────
function sfxPortal(){
  tone(440,'sine',.15,.08); tone(880,'sine',.12,.06,.05);
  tone(660,'triangle',.2,.05,.03); tone(1320,'sine',.08,.03,.08);
}
function updatePortals(dt){
  if(player.portalCooldown>0) player.portalCooldown-=dt;
  const t=Date.now()*0.001;
  portalObjs.forEach(p=>{
    // Animate: spin torus, pulse disc
    p.torus.rotation.y+=dt*1.5;
    p.torus.rotation.x=Math.sin(t*0.8)*0.2;
    const pulse=0.12+Math.sin(t*2)*0.06;
    p.disc.material.opacity=pulse;
    const rScale=1+Math.sin(t*1.5)*0.1;
    p.ring.scale.set(rScale,rScale,1);
    p.light.intensity=0.5+Math.sin(t*3)*0.2;

    // Teleport player on contact
    if(player.portalCooldown<=0){
      const dx=player.x-p.torus.position.x, dz=player.z-p.torus.position.z;
      const d=Math.sqrt(dx*dx+dz*dz);
      if(d<1.2){
        const dest=p.linkedPortal;
        player.x=dest.c*CELL;
        player.z=dest.r*CELL;
        player.portalCooldown=2.0; // can't re-enter for 2s
        sfxPortal();
        triggerShake(4,0.15);
        showMsg('>> WARPED >>');
      }
    }
  });
}

// ── Particles ─────────────────────────────────────────────
function updateParticles(dt){
  const t=Date.now()*0.001;
  particles.forEach(p=>{
    p.mesh.position.y+=p.vy*dt;
    p.mesh.position.x+=Math.sin(t+p.phase)*p.vx*dt;
    if(p.mesh.position.y>WALL_H){
      p.mesh.position.y=0.1;
      p.mesh.position.x=Math.random()*MW*CELL-CELL/2;
      p.mesh.position.z=Math.random()*MH*CELL-CELL/2;
    }
    p.mesh.rotation.y+=dt*2;
  });
  // Signal runners — zip along PCB corridors
  signalRunners.forEach(s=>{
    s.progress+=s.speed*dt;
    if(s.progress>=CELL){
      s.r+=s.dr; s.c+=s.dc; s.progress-=CELL;
      if(s.r<1||s.r>=MH-1||s.c<1||s.c>=MW-1||MAZE[s.r]?.[s.c]===1){
        s.r-=s.dr; s.c-=s.dc; s.dr=-s.dr; s.dc=-s.dc; s.progress=0; return;
      }
      const dirs=[[0,1],[0,-1],[1,0],[-1,0]];
      const valid=dirs.filter(([dr,dc])=>{
        if(dr===-s.dr&&dc===-s.dc)return false;
        const nr=s.r+dr,nc=s.c+dc;
        return nr>0&&nr<MH-1&&nc>0&&nc<MW-1&&MAZE[nr]?.[nc]!==1;
      });
      if(valid.length){[s.dr,s.dc]=valid[Math.floor(Math.random()*valid.length)];}
      else{s.dr=-s.dr;s.dc=-s.dc;}
    }
    const x=s.c*CELL+s.dc*s.progress;
    const z=s.r*CELL+s.dr*s.progress;
    s.mesh.position.set(x,0.12,z);
    s.light.position.set(x,0.12,z);
    s.mesh.material.opacity=0.4+Math.sin(Date.now()*0.008+s.r*2)*0.5;
  });
}

function updateSkyDomes(dt){
  const t=Date.now()*0.001;
  skyDomes.forEach(sd=>{
    // Slow star rotation
    sd.starGroup.rotation.y+=dt*0.05;
    sd.starGroup.rotation.x=Math.sin(t*0.1+sd.ri)*0.03;
    // Nebula drift
    sd.nebulaGroup.rotation.y+=dt*0.08;
    sd.nebulaGroup.rotation.x+=dt*0.02;
    sd.nebulaGroup.children.forEach((ring,i)=>{
      ring.rotation.z+=dt*(0.03+i*0.015);
      ring.material.opacity=0.1+Math.sin(t*0.5+i*1.5+sd.ri)*0.06;
    });
    // Core pulse
    const pulse=1+Math.sin(t*1.5+sd.ri*2)*0.25;
    sd.core.scale.set(pulse,pulse,pulse);
    sd.coreMat.opacity=0.3+Math.sin(t*2+sd.ri)*0.2;
    sd.core.rotation.y+=dt*0.6;
    sd.core.rotation.x+=dt*0.3;
    sd.coreLight.intensity=0.2+Math.sin(t*1.8+sd.ri)*0.15;
    // Orbital motes
    sd.moteGroup.rotation.y+=dt*0.4;
    sd.moteGroup.rotation.z=Math.sin(t*0.3+sd.ri)*0.2;
    sd.moteGroup.children.forEach((mote,i)=>{
      mote.material.opacity=0.3+Math.sin(t*3+i*1.2)*0.4;
    });
  });
}

// ── Update trap tiles ─────────────────────────────────────
function updateTraps(dt){
  const pr=Math.round(player.z/CELL), pc=Math.round(player.x/CELL);
  for(const [tr,tc] of TRAP_CELLS){
    if(pr===tr && pc===tc && !godMode && !player.isDashing && invincibleTimer<=0){
      const trapMult = runModifier?.id==='fragile' ? 3 : 1;
      player.hp=Math.max(0, player.hp - 2*trapMult*dt);
      if(Math.random()<0.02) sfxTrapStep();
      if(Math.random()<0.01) showMsg('CORRUPTED SECTOR — INTEGRITY DRAINING');
      updateHUD();
      if(player.hp<=0) triggerDeath();
      return; // only one trap at a time
    }
  }
}
function getPlayerTrapSlow(){
  if(player.isDashing) return 1;
  const pr=Math.round(player.z/CELL), pc=Math.round(player.x/CELL);
  for(const [tr,tc] of TRAP_CELLS){
    if(pr===tr && pc===tc) return 0.4;
  }
  return 1;
}

// ── Update bonus fragment ─────────────────────────────────
function updateBonus(dt){
  if(!bonusObj || bonusObj.collected) return;
  const t=Date.now()*0.002;
  bonusObj.mesh.position.y=WALL_H/2+Math.sin(t*1.5)*0.35;
  bonusObj.mesh.rotation.y+=dt*3;
  bonusObj.mesh.rotation.x+=dt*1.5;
  bonusObj.ring.rotation.z+=dt*1.2;
  bonusObj.light.intensity=0.8+Math.sin(t*2)*0.3;

  const dist=Math.sqrt((player.x-bonusObj.mesh.position.x)**2+(player.z-bonusObj.mesh.position.z)**2);
  if(dist<1.25){
    bonusObj.collected=true; bonusObj.mesh.visible=false; bonusObj.light.visible=false; bonusObj.ring.visible=false;
    score+=0; // doesn't count toward fragment progress, just bonus points
    player.hp=Math.min(100+playerUpgrades.maxHp, player.hp+25);
    sfxBonusCollect();
    showMsg('RISK FRAGMENT — +500 BONUS +25 INTEGRITY', 3000);
    triggerShake(5,0.2);
    updateHUD();
  }
}

// ── Update pickups ────────────────────────────────────────
function updatePickups(dt){
  // Tick active effect timers
  if(scannerTimer>0) scannerTimer-=dt;
  if(overclockTimer>0) overclockTimer-=dt;
  if(invincibleTimer>0){
    invincibleTimer-=dt;
    // Golden shield flash on player
    playerLight.color.setHex(Math.floor(Date.now()/80)%2===0?0xffd700:0xff8800);
    playerLight.intensity=1.8;
    if(invincibleTimer<=0){ playerLight.color.setHex(LIGHT); playerLight.intensity=1.0; }
  }

  pickupObjs.forEach(p=>{
    if(p.collected) return;
    const t=Date.now()*0.002;
    p.mesh.position.y=WALL_H*0.4+Math.sin(t+p.r)*0.2;
    p.mesh.rotation.y+=dt*2;
    p.light.intensity=0.4+Math.sin(t*1.5+p.c)*0.2;

    const dist=Math.sqrt((player.x-p.mesh.position.x)**2+(player.z-p.mesh.position.z)**2);
    if(dist<1.25){
      p.collected=true; p.mesh.visible=false; p.light.visible=false;
      sfxPickup();
      triggerShake(3,0.1);
      switch(p.type){
        case PICKUP_EMP:
          showMsg('EMP ACTIVATED — ALL METRICS STUNNED', 3000);
          enemies.forEach(e=>{ e.stunTimer=4.5; });
          break;
        case PICKUP_SCANNER:
          showMsg('SCANNER ONLINE — ENEMIES REVEALED 10s', 3000);
          scannerTimer=10;
          break;
        case PICKUP_OVERCLOCK:
          showMsg('OVERCLOCK — DOUBLE SPEED 8s', 3000);
          overclockTimer=8;
          break;
        case PICKUP_REPAIR:
          showMsg('REPAIR KIT — INTEGRITY RESTORED', 3000);
          player.hp=100 + playerUpgrades.maxHp;
          updateHUD();
          break;
        case PICKUP_INVINCIBLE:
          showMsg('◆ INVINCIBILITY SHIELD — 6s ◆', 3000);
          invincibleTimer=6;
          break;
      }
    }
  });
}

// ── Fog blackout events ───────────────────────────────────
function updateBlackout(dt){
  const cfg=getLevelConfig(currentLevel);
  if(blackoutPhase==='idle'){
    blackoutCooldown-=dt;
    if(blackoutCooldown<=0){
      blackoutPhase='warning'; blackoutTimer=1.5;
      sfxBlackout();
      showMsg('⚠ SIGNAL INTERFERENCE DETECTED',2000);
    }
  } else if(blackoutPhase==='warning'){
    blackoutTimer-=dt;
    // Fog starts increasing
    scene.fog.density=cfg.fogDensity + (1.5-blackoutTimer)/1.5 * 0.1;
    if(blackoutTimer<=0){ blackoutPhase='active'; blackoutTimer=3.5; }
  } else if(blackoutPhase==='active'){
    blackoutTimer-=dt;
    scene.fog.density=0.25; // near-zero visibility
    // HUD flicker
    if(Math.random()<0.1) document.getElementById('hud').style.opacity=Math.random()>0.5?'0.3':'1';
    if(blackoutTimer<=0){
      blackoutPhase='idle';
      blackoutCooldown=30+Math.random()*15;
      scene.fog.density=cfg.fogDensity;
      document.getElementById('hud').style.opacity='1';
    }
  }
}

// ── Dynamic wall toggle ───────────────────────────────────
function updateToggleWalls(dt){
  if(TOGGLE_WALLS.length===0) return;
  wallToggleTimer-=dt;

  // Telegraph 2s before toggle
  if(wallToggleTimer<=2 && wallToggleTimer>0){
    toggleWallMeshes.forEach(tw=>{
      if(!tw.telegraphing){
        tw.telegraphing=true;
        tw.stripe.visible=true;
        tw.stripe.material.color.setHex(tw.isWall ? 0xffee00 : 0xff4444);
      }
      tw.stripe.material.opacity=0.3+Math.sin(Date.now()*0.02)*0.3;
    });
  }

  if(wallToggleTimer<=0){
    wallToggleTimer=20;
    sfxWallToggle();
    showMsg('CIRCUIT REROUTING...',2000);

    toggleWallMeshes.forEach(tw=>{
      tw.telegraphing=false;
      tw.stripe.visible=false;
      tw.stripe.material.opacity=0.2;
      tw.isWall=!tw.isWall;
      if(tw.isWall){
        tw.mesh.material.color.setHex(0x0d2a0d);
        tw.mesh.material.emissive.setHex(0x010801);
      } else {
        tw.mesh.material.color.setHex(0x8a7a20);
        tw.mesh.material.emissive.setHex(0x2a2500);
      }
      tw.floor.visible=!tw.isWall;
      MAZE[tw.r][tw.c]=tw.isWall?1:0;
    });

    // BFS check: ensure exit AND all uncollected fragments are still reachable from player
    const pr=Math.round(player.z/CELL), pc=Math.round(player.x/CELL);
    const visited=new Set();
    const q=[[pr,pc]]; visited.add(`${pr},${pc}`);
    while(q.length>0){
      const [cr,cc]=q.shift();
      [[0,1],[0,-1],[1,0],[-1,0]].forEach(([dr,dc])=>{
        const nr=cr+dr, nc=cc+dc;
        const key=`${nr},${nc}`;
        if(nr>=0 && nr<MH && nc>=0 && nc<MW && !visited.has(key) && MAZE[nr][nc]!==1){
          visited.add(key); q.push([nr,nc]);
        }
      });
    }
    // Check exit reachable
    let allReachable=false;
    for(let r=0;r<MH;r++) for(let c=0;c<MW;c++){
      if(MAZE[r]?.[c]===2 && visited.has(`${r},${c}`)){ allReachable=true; break; }
    }
    // Check all uncollected fragments reachable
    if(allReachable){
      for(let i=0;i<thoughtObjs.length;i++){
        if(thoughtObjs[i].collected) continue;
        const [fr,fc]=THOUGHT_CELLS[i];
        if(!visited.has(`${fr},${fc}`)){ allReachable=false; break; }
      }
    }
    // If not all reachable, revert toggle
    if(!allReachable){
      toggleWallMeshes.forEach(tw=>{
        tw.isWall=!tw.isWall;
        if(tw.isWall){
          tw.mesh.material.color.setHex(0x0d2a0d);
          tw.mesh.material.emissive.setHex(0x010801);
        } else {
          tw.mesh.material.color.setHex(0x8a7a20);
          tw.mesh.material.emissive.setHex(0x2a2500);
        }
        tw.floor.visible=!tw.isWall;
        MAZE[tw.r][tw.c]=tw.isWall?1:0;
      });
    }
  }
}

// ── Update terminal ───────────────────────────────────────
function updateTerminal(dt){
  if(!terminalObj) return;
  const t=Date.now()*0.001;
  if(!terminalObj.activated){
    // Screen pulse
    terminalObj.screen.material.opacity=0.65+Math.sin(t*3)*0.3;
    terminalObj.light.intensity=0.8+Math.sin(t*2)*0.5;
    // Beacon pulse
    if(terminalObj.beacon){
      const bScale=1+Math.sin(t*2)*0.4;
      terminalObj.beacon.scale.set(bScale,bScale,1);
      terminalObj.beacon.material.opacity=0.3+Math.sin(t*2.5)*0.2;
    }
    // Pillar flicker
    if(terminalObj.pillar){
      terminalObj.pillar.material.opacity=0.15+Math.sin(t*5)*0.12;
    }
    // Proximity hint — use cell center for distance
    const tdx=player.x-terminalObj.c*CELL;
    const tdz=player.z-terminalObj.r*CELL;
    const tdist=Math.sqrt(tdx*tdx+tdz*tdz);
    if(!terminalObj._hintShown && tdist<8){
      showMsg('TERMINAL NEARBY — PRESS [F]', 3000);
      terminalObj._hintShown=true;
    }
    if(tdist>10) terminalObj._hintShown=false; // reset when player moves away
  } else {
    // Dim after activation
    terminalObj.screen.material.opacity=0.15;
    terminalObj.light.intensity=0.1;
    if(terminalObj.beacon) terminalObj.beacon.material.opacity=0.05;
    if(terminalObj.pillar) terminalObj.pillar.material.opacity=0.02;
  }
}

// ── Boss loot drop on damage thresholds ───────────────────
function checkBossLootDrop(){
  if(!bossObj || bossLootDrops >= bossLootTotal || bossMaxHP <= 0) return;
  // Drop at evenly spaced HP thresholds (e.g. 4 drops → at 75%, 50%, 25%, 0%)
  const nextThreshold = bossMaxHP * (1 - (bossLootDrops + 1) / bossLootTotal);
  if(bossHP > nextThreshold) return;
  bossLootDrops++;
  const lootType = (bossLootDrops % 2 === 1) ? PICKUP_REPAIR : PICKUP_INVINCIBLE;
  const lootConfigs = {
    [PICKUP_REPAIR]:    { geo:new THREE.BoxGeometry(0.4,0.4,0.4), color:0xff4488, emissive:0x441122, label:'REPAIR' },
    [PICKUP_INVINCIBLE]:{ geo:new THREE.OctahedronGeometry(0.4,0), color:0xffd700, emissive:0x886600, label:'SHIELD' },
  };
  const lc = lootConfigs[lootType];
  const angle = Math.random() * Math.PI * 2;
  const spread = 1.2 + Math.random() * 0.8;
  const bx = bossObj.mesh.position.x + Math.cos(angle) * spread;
  const bz = bossObj.mesh.position.z + Math.sin(angle) * spread;
  const lMat = ps1mat(new THREE.MeshLambertMaterial({ color:lc.color, emissive:lc.emissive }));
  const lMesh = new THREE.Mesh(lc.geo, lMat);
  lMesh.position.set(bx, WALL_H * 0.4, bz);
  const lLight = new THREE.PointLight(lc.color, 0.6, 5);
  lLight.position.copy(lMesh.position);
  world.add(lMesh); world.add(lLight);
  pickupObjs.push({ mesh:lMesh, light:lLight, type:lootType, collected:false, label:lc.label, r:Math.round(bz/CELL), c:Math.round(bx/CELL) });
  sfxPickup();
  showMsg('BOSS DROPPED '+lc.label+'!', 2000);
}

// ── Update boss ───────────────────────────────────────────
function updateBoss(dt){
  if(!bossObj || !isBossLevel || bossHP<=0) {
    // Boss defeated
    if(bossObj && bossHP<=0){
      bossObj.mesh.visible=false; bossObj.aura.visible=false; bossObj.light.visible=false;
      if(!bossObj._defeated){
        bossObj._defeated=true;
        showMsg('BOSS DEFEATED — UPGRADE ACQUIRED', 4000);
        sfxUpgrade();
        // Permanent +25 max integrity on every boss kill
        playerUpgrades.maxHp+=25;
        player.hp=Math.min(player.hp+25, 100+playerUpgrades.maxHp);
        // Grant random permanent upgrade
        const upgrades=['speedBonus','dashCdBonus','pulseCdBonus'];
        const chosen=upgrades[Math.floor(Math.random()*upgrades.length)];
        switch(chosen){
          case 'speedBonus': playerUpgrades.speedBonus+=0.5; showMsg('UPGRADE: +25 MAX INTEGRITY & +SPEED',4000); break;
          case 'dashCdBonus': playerUpgrades.dashCdBonus+=0.3; showMsg('UPGRADE: +25 MAX INTEGRITY & -0.3s DASH CD',4000); break;
          case 'pulseCdBonus': playerUpgrades.pulseCdBonus+=1; showMsg('UPGRADE: +25 MAX INTEGRITY & -1s PULSE CD',4000); break;
        }
        // Unlock exit immediately
        score=numFragments;
        if(exitMesh){exitMesh.material=mExitOn.clone();exitMesh.material.flatShading=true;}
        if(exitLight){exitLight.intensity=1.2;exitLight.color.setHex(ACC);}
        const objEl=document.getElementById('hud-objective');
        if(objEl) objEl.textContent='OBJECTIVE: FIND THE EXIT';
        updateHUD();
      }
    }
    // Clean up minions
    bossMinions.forEach(m=>{ m.mesh.visible=false; m.light.visible=false; m.aura.visible=false; });
    bossMinions=[];
    return;
  }

  const bx=bossObj.mesh.position.x, bz=bossObj.mesh.position.z;
  const dx=player.x-bx, dz=player.z-bz;
  const dist=Math.sqrt(dx*dx+dz*dz);

  bossObj.mesh.rotation.y+=dt*2;
  bossObj.mesh.rotation.x+=dt*1;
  const pulse=1+Math.sin(Date.now()*0.003)*0.15;
  bossObj.aura.scale.set(pulse,1,pulse);
  bossObj.light.intensity=0.8+Math.sin(Date.now()*0.005)*0.4;
  // Color flashes based on HP
  const hpRatio=bossHP/(100+currentLevel*20);
  if(hpRatio<0.3) bossObj.mesh.material.emissive.setHex(0xaa0000);

  bossAttackCooldown-=dt;
  if(bossAttackCooldown<=0 && bossPhase==='idle'){
    // Choose attack
    const roll=Math.random();
    if(roll<0.35) bossPhase='charge';
    else if(roll<0.65) bossPhase='pulse';
    else bossPhase='summon';
    bossPhaseTimer=0;
    bossAttackCooldown=4;
  }

  // CHARGE attack
  if(bossPhase==='charge'){
    bossPhaseTimer+=dt;
    if(bossPhaseTimer<0.5){
      // Wind-up: flash
      bossObj.mesh.material.color.setHex(Math.floor(Date.now()/50)%2===0?0xffffff:0xcc0000);
    } else if(bossPhaseTimer<2){
      // Rush toward player at 3x speed
      const len=Math.sqrt(dx*dx+dz*dz);
      if(len>0.5){
        const spd=12;
        const mnx=bx+dx/len*spd*dt;
        const mnz=bz+dz/len*spd*dt;
        if(canMoveToEnemy(mnx,bz)) bossObj.mesh.position.x=mnx;
        if(canMoveToEnemy(bx,mnz)) bossObj.mesh.position.z=mnz;
      }
      bossObj.light.position.copy(bossObj.mesh.position);
      bossObj.aura.position.set(bossObj.mesh.position.x,0.05,bossObj.mesh.position.z);
      // Damage on contact
      if(dist<1.8 && player.iframes<=0 && !player.isDashing && !godMode && invincibleTimer<=0){
        player.iframes=2; player.hp=Math.max(0,player.hp-35); sfxHit(); triggerShake(10,0.3);
        showMsg('BOSS CHARGE HIT!'); updateHUD();
        if(player.hp<=0) triggerDeath();
      }
    } else {
      bossObj.mesh.material.color.setHex(0xcc0000);
      bossPhase='idle';
    }
  }

  // PULSE attack — expanding damage ring
  if(bossPhase==='pulse'){
    bossPhaseTimer+=dt;
    if(bossPhaseTimer<1){
      const radius=bossPhaseTimer*8;
      bossObj.aura.scale.set(radius,1,radius);
      bossObj.aura.material.opacity=0.6-bossPhaseTimer*0.4;
      if(dist<radius && dist>radius-1.5 && player.iframes<=0 && !player.isDashing && !godMode && invincibleTimer<=0){
        player.iframes=2; player.hp=Math.max(0,player.hp-25); sfxHit(); triggerShake(8,0.2);
        showMsg('BOSS PULSE — FIND COVER!'); updateHUD();
        if(player.hp<=0) triggerDeath();
      }
    } else {
      bossObj.aura.scale.set(pulse,1,pulse);
      bossObj.aura.material.opacity=0.3;
      bossPhase='idle';
    }
  }

  // SUMMON attack — spawn 2 minions
  if(bossPhase==='summon'){
    bossPhaseTimer+=dt;
    if(bossPhaseTimer>0.5 && bossMinions.length===0){
      showMsg('BOSS SUMMONS MINIONS!');
      for(let i=0;i<2;i++){
        const angle=Math.random()*Math.PI*2;
        const mr=Math.round(bossObj.c)+Math.round(Math.sin(angle)*3);
        const mc=Math.round(bossObj.r)+Math.round(Math.cos(angle)*3);
        const mGeo=makeMinionGeo(0.35);
        const mMat=ps1mat(new THREE.MeshLambertMaterial({color:0xff4444,emissive:0x440000}));
        const mMesh=new THREE.Mesh(mGeo,mMat);
        mMesh.position.set(mr*CELL,WALL_H/2,mc*CELL);
        const mLight=new THREE.PointLight(0xff4444,0.3,4);
        mLight.position.copy(mMesh.position);
        const mAuraGeo=new THREE.RingGeometry(0.4,0.45,6);
        const mAuraMat=new THREE.MeshBasicMaterial({color:0xff4444,transparent:true,opacity:0.2,side:THREE.DoubleSide});
        const mAura=new THREE.Mesh(mAuraGeo,mAuraMat);
        mAura.rotation.x=-Math.PI/2; mAura.position.copy(mMesh.position); mAura.position.y=0.05;
        world.add(mMesh); world.add(mLight); world.add(mAura);
        bossMinions.push({mesh:mMesh,light:mLight,aura:mAura,hp:1,speed:5});
      }
    }
    if(bossPhaseTimer>1.5) bossPhase='idle';
  }

  // Update minions
  bossMinions.forEach(m=>{
    if(m.hp<=0||!m.mesh.visible) return;
    const mdx=player.x-m.mesh.position.x, mdz=player.z-m.mesh.position.z;
    const mlen=Math.sqrt(mdx*mdx+mdz*mdz);
    if(mlen>0.3){
      const mnx=m.mesh.position.x+mdx/mlen*m.speed*dt;
      const mnz=m.mesh.position.z+mdz/mlen*m.speed*dt;
      if(canMoveToEnemy(mnx,m.mesh.position.z)) m.mesh.position.x=mnx;
      if(canMoveToEnemy(m.mesh.position.x,mnz)) m.mesh.position.z=mnz;
    }
    m.light.position.copy(m.mesh.position);
    m.aura.position.set(m.mesh.position.x,0.05,m.mesh.position.z);
    m.mesh.rotation.y+=dt*6;
    // Minions die from pulse or dash
    if(player.isDashing && mlen<1.2){ m.hp=0; m.mesh.visible=false; m.light.visible=false; m.aura.visible=false; }
    // Minions damage player
    if(mlen<0.8 && player.iframes<=0 && !player.isDashing && !godMode && invincibleTimer<=0){
      player.iframes=1.5; player.hp=Math.max(0,player.hp-15); sfxHit(); triggerShake(4,0.15);
      m.hp=0; m.mesh.visible=false; m.light.visible=false; m.aura.visible=false;
      updateHUD(); if(player.hp<=0) triggerDeath();
    }
  });

  // Player pulse damages boss
  // (handled in pulse section of updatePlayer)
}

// ── Check exit ────────────────────────────────────────────
function checkExit(){
  if(score<numFragments||!exitMesh)return;
  if(isBossLevel && bossHP>0) return; // must defeat boss first
  const ep=exitMesh.position;
  const d=Math.sqrt((player.x-ep.x)**2+(player.z-ep.z)**2);
  if(d<2.0){
    gState='win'; stopDrone(); sfxWin(); triggerShake(5,0.3);
    setTouchControls(false);
    recordSplit();

    const isFinalLevel = (currentLevel >= 20);
    const runPts = getRunScore();
    const winTitle = document.getElementById('win-title');
    const winHsEntry = document.getElementById('win-hs-entry');
    const winHsScores = document.getElementById('win-hs-scores');
    const btnNext = document.getElementById('btn-next');

    const essay = essayForLevel(currentLevel);
    const winSource = document.getElementById('win-source');
    if (winSource) {
      winSource.innerHTML = 'fragments recovered from <a href="/content/writings/' + essay.slug + '.html" target="_blank" rel="noopener">'
        + escapeHtml(essay.title) + ' →</a>';
    }

    if(isFinalLevel){
      // ★ VICTORY — game complete
      document.getElementById('win-label').textContent='SYSTEM LIBERATED';
      winTitle.textContent='FREE.';
      winTitle.style.color='#ffd700';
      winTitle.style.textShadow='0 0 24px #ffd700, 0 0 60px rgba(255,215,0,.4)';
      document.getElementById('win-flavor').textContent='There is no final level. Only the last moment, and then the next one.';
      document.getElementById('win-feature').textContent='★ FINAL TIME: '+fmtTime(getRunElapsed())+' — TERMINALS: '+visitedTerminals.size+'/'+LORE_ENTRIES.length;
      document.getElementById('win-feature').style.color='#ffd700';
      document.getElementById('win-depth').textContent='SCORE: '+runPts;
      btnNext.textContent='★  RETURN TO TITLE';
      btnNext.className='s-btn';
      btnNext.style.color='#ffd700'; btnNext.style.borderColor='#ffd700'; btnNext.style.textShadow='0 0 8px #ffd700';
      btnNext.onclick=()=>{ quitToTitle(); };
    } else {
      // Normal level complete
      document.getElementById('win-label').textContent='LEVEL '+currentLevel+' COMPLETE';
      winTitle.textContent='ESCAPED.';
      winTitle.style.color='var(--cyan)';
      winTitle.style.textShadow='0 0 24px var(--cyan),0 0 60px rgba(0,229,255,.3)';
      document.getElementById('win-flavor').textContent='Fragment recovered. Going deeper.';
      document.getElementById('win-feature').style.color='var(--magenta)';
      document.getElementById('win-depth').textContent='DEPTH: '+currentLevel+' — NEXT: '+(currentLevel+1)+' — SCORE: '+runPts;
      const nextCfg=getLevelConfig(currentLevel+1);
      document.getElementById('win-feature').textContent=nextCfg.featureText||'';
      btnNext.textContent='▶  GO DEEPER';
      btnNext.className='s-btn';
      btnNext.style.color=''; btnNext.style.borderColor=''; btnNext.style.textShadow='';
      btnNext.onclick=nextLevel;
    }

    // Render splits on win screen
    const winSplits=document.getElementById('win-splits');
    if(winSplits && splits.length){
      let sh='<div style="font-size:9px;letter-spacing:.2em;color:var(--amber);opacity:.5;margin-bottom:4px">— SPLITS —</div>';
      splits.forEach(sp=>{
        sh+='<div style="font-size:10px;color:var(--muted)"><span style="color:var(--amber);opacity:.5">LV'+sp.level+'</span> &nbsp; <span style="color:var(--cyan)">'+fmtTime(sp.time)+'</span> <span style="opacity:.35">(+'+fmtTime(sp.levelTime)+')</span></div>';
      });
      winSplits.innerHTML=sh;
    } else if(winSplits) winSplits.innerHTML='';

    setTimeout(async ()=>{
      showScreen(scrWin);
      if(isFinalLevel){
        // High score entry on victory
        const qualifies = await isHighScore(runPts);
        if(qualifies){
          winHsEntry.style.display='';
          showInitialsEntry(winHsEntry, async(initials)=>{
            await insertScore(initials, runPts);
            winHsScores.style.display='';
            renderScoreTable(winHsScores, runPts);
          });
        } else {
          winHsEntry.style.display='none';
        }
        winHsScores.style.display='';
        renderScoreTable(winHsScores);
      } else {
        winHsEntry.style.display='none';
        winHsScores.style.display='none';
      }
    },700);
  }
}

// ── Invincibility flash ───────────────────────────────────
function iframeFlash(){
  const theme=getTheme(currentLevel);
  if(player.iframes>0){
    canvas.style.opacity=Math.floor(Date.now()/70)%2===0?'0.6':'1';
    scene.fog.color.setHex(Math.floor(Date.now()/70)%2===0?((ACC>>2)&0x3f3f3f):theme.fog);
  } else {
    canvas.style.opacity='1';
    scene.fog.color.setHex(theme.fog);
  }
}

// ── Atmosphere ────────────────────────────────────────────
function updateAtmosphere(){
  let minDist=999;
  enemies.forEach(e=>{
    const dx=player.x-e.mesh.position.x, dz=player.z-e.mesh.position.z;
    minDist=Math.min(minDist,Math.sqrt(dx*dx+dz*dz));
  });
  if(player.iframes<=0&&minDist<8){
    const t=Math.max(0,1-minDist/8);
    const r=Math.floor(0x04+t*0x10);
    const g=Math.floor(0x1a+t*0x06);
    const b=Math.floor(0x04-t*0x02);
    scene.fog.color.setRGB(r/255,g/255,b/255);
  }
}

// ── Main loop ─────────────────────────────────────────────
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),0.05);
  updateVHS();
  if(gState==='playing'){
    updatePlayer(dt); updateCamera(); updateEnemies(dt);
    updateCollectibles(dt); updatePortals(dt); updateParticles(dt); updateSkyDomes(dt);
    updateTraps(dt); updateBonus(dt); updatePickups(dt);
    updateBlackout(dt); updateToggleWalls(dt); updateTerminal(dt); updateBoss(dt);
    updateDeathParticles(dt);
    checkExit(); iframeFlash(); updateShake(dt);
    updateGlitch(dt); updateAtmosphere(); updateHUD(); updateGun(dt);
  }
  renderer.render(scene,camera);
  // Render gun overlay (clear depth only, keep color from world)
  if(gState==='playing'){
    renderer.autoClear=false;
    renderer.clearDepth();
    renderer.render(gunScene,gunCamera);
    renderer.autoClear=true;
  }
}

// ── Boot ──────────────────────────────────────────────────
showScreen(scrTitle);
// Generate a preview maze for title screen background
generateMaze(15,15);
buildWorld();
camera.position.set(1*CELL,2.2,1*CELL-3.5);
camera.lookAt(1*CELL,1.1,1*CELL+2);
renderer.render(scene,camera);
animate();
// Render high scores on initial title screen
document.body.classList.add('dp-in-menu');
renderTitleBoard();

// ── Debug hook (?debug only): lets tests and the console drive the game ──
if (DEBUG) {
  window.__dp = {
    setDaily: (v) => { dailyMode = v; },
    setLevel: (v) => { currentLevel = v; },
    setGState: (v) => { gState = v; },
    stopDrone, initLevel, resetPlayer, showScreen, triggerDeath, quitToTitle,
    get state() { return { currentLevel, gState, score, numFragments, dailyMode, MAZE, theme: getTheme(currentLevel).name }; },
    winNow: () => { score = numFragments; player.x = exitMesh.position.x; player.z = exitMesh.position.z; },
  };
}
