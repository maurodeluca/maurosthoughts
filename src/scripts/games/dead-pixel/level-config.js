// DEAD_PIXEL.EXE — Per-level difficulty.
import { S } from './state.js';

// ── Level config ──────────────────────────────────────────
export function getLevelConfig(lvl) {
  const boss = lvl % 5 === 0 && lvl > 0;
  const baseSize = boss ? 11 : 15;
  const sizeInc = boss ? 0 : Math.min(lvl - 1, 10) * 2;
  const size = baseSize + sizeInc;
  const modMaze = S.runModifier?.id==='marathon' ? 4 : 0;
  const modFrags = S.runModifier?.id==='marathon' ? 3 : 0;
  const modEnemies = S.runModifier?.id==='swarm' ? 3 : 0;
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

