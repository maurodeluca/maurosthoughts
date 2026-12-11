// DEAD_PIXEL.EXE — Constants, level themes, run modifiers, lore, debug/daily/motion flags and run state.
import { S } from './state.js';

// ═══════════════════════════════════════════════════════════
//  DEAD_PIXEL_LINE.EXE v1 — PS1 techno maze crawler + infinite w
// ═══════════════════════════════════════════════════════════

S.CELL = 3;
S.WALL_H = 2.8;
S.SNAP = 90;
S.RW = 320; S.RH = 240;

// ── Enemy types ───────────────────────────────────────────
S.ETYPE_PATROL = 0; // default purple icosahedron
S.ETYPE_STALKER = 1; // invisible on minimap, slow, wide chase range (Lv2+)
S.ETYPE_SPRINTER = 2; // fast, gives up chase after 4s (Lv4+)
S.ETYPE_BLOCKER = 3; // stationary, AOE pulse every 3s (Lv5+)

// ── Pickup types ──────────────────────────────────────────
S.PICKUP_EMP = 0; // stun all enemies
S.PICKUP_SCANNER = 1; // reveal all enemies on minimap 10s
S.PICKUP_OVERCLOCK = 2; // 2x speed 8s
S.PICKUP_REPAIR = 3; // full HP
S.PICKUP_INVINCIBLE = 4; // invincibility 6s

// ── Run modifier definitions ──────────────────────────────
S.RUN_MODS = [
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
export function getTheme(lvl){ return LEVEL_THEMES[Math.max(0, Math.min(lvl-1, LEVEL_THEMES.length-1))]; }

// Debug keys (L = jump to level, G = god mode) only exist with ?debug in the URL, and any run
// that uses them is kept off the leaderboard.
S.DEBUG = new URLSearchParams(location.search).has('debug');
S.runUnranked = false;

// Daily run: the same seeded mazes for everyone today, with its own leaderboard.
S.dailyMode = false;
S.todayKey = () => new Date().toISOString().slice(0, 10);
S.dailySeed = [...S.todayKey()].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);
export function seedRandom(seed){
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
S.reduceMotion = localStorage.getItem('dp-motion')
  ? localStorage.getItem('dp-motion') === 'reduced'
  : matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('dp-reduce-motion', S.reduceMotion);

// Per-theme colours used while building the world, the HUD and the minimap.
S.ACC = 0xd0202a;        // accent: exit, LEDs, wall lights, beacons
S.ACC2 = 0xcfc4b8;       // secondary accent (was amber)
S.LIGHT = 0xffe4cc;      // player light
S.UI_CSS = '#efe6dc'; S.UI_RGB = '239,230,220';
S.hexToRgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].join(',');
export function applyThemeColours(theme){
  S.ACC = theme.accent ?? theme.uiHex;
  S.ACC2 = theme.accent2 ?? 0xc8a000;
  S.LIGHT = theme.uiHex;
  S.UI_CSS = theme.ui;
  S.UI_RGB = S.hexToRgb(parseInt(theme.ui.slice(1), 16));
  const root = document.documentElement.style;
  root.setProperty('--cyan', theme.ui);
  root.setProperty('--ui-rgb', S.UI_RGB);
  root.setProperty('--acc', '#' + S.ACC.toString(16).padStart(6, '0'));
  root.setProperty('--acc-rgb', S.hexToRgb(S.ACC));
}

// ── Additional global state ───────────────────────────────
S.TRAP_CELLS = [];          // [[r,c], ...]
S.BONUS_CELL = null;        // [r,c] or null
S.PICKUP_CELLS = [];        // [{r,c,type}, ...]
S.TOGGLE_WALLS = [];        // [{r,c,meshIdx}, ...]
S.TERMINAL_CELL = null;     // [r,c] or null
S.bonusObj = null;
S.pickupObjs = [];
S.toggleWallMeshes = [];
S.terminalObj = null;
S.visitedTerminals = new Set();

// Active effect timers
S.scannerTimer = 0;
S.overclockTimer = 0;
S.invincibleTimer = 0;
S.blackoutCooldown = 30 + Math.random()*15;
S.blackoutPhase = 'idle'; // 'idle'|'warning'|'active'
S.blackoutTimer = 0;
S.wallToggleTimer = 20;
S.terminalOpen = false;
let terminalText = '';

// Run modifier state
S.runModifier = null;       // one of RUN_MODS or null
S.playerUpgrades = { maxHp:0, speedBonus:0, dashCdBonus:0, pulseCdBonus:0 };

// Boss state
S.bossObj = null;
S.bossHP = 0;
S.bossMaxHP = 0;
S.bossLootDrops = 0;
S.bossLootTotal = 0;
S.bossPhase = 'idle'; // 'idle'|'charge'|'pulse'|'summon'
S.bossPhaseTimer = 0;
S.bossAttackCooldown = 4;
S.bossMinions = [];
S.isBossLevel = false;

// Lore entries for terminals
S.LORE_ENTRIES = [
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

