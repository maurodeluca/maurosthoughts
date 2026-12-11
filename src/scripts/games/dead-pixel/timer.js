// DEAD_PIXEL.EXE — Current level, speedrun timer and splits, maze state.
import { S } from './state.js';

// ── Level / difficulty state ──────────────────────────────
S.currentLevel = 1;

// ── Speedrun timer ────────────────────────────────────────
S.runStartTime = 0;      // performance.now() at run start
S.levelStartTime = 0;    // performance.now() at level start
S.splits = [];           // [{level, time}] cumulative times
S.runPaused = false;
S.pauseOffset = 0;       // accumulated pause time
S.pauseStart = 0;
export function fmtTime(ms){
  const s=Math.floor(ms/1000), m=Math.floor(s/60), sec=s%60, tenths=Math.floor((ms%1000)/100);
  return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')+'.'+tenths;
}
export function getRunElapsed(){
  if(!S.runStartTime) return 0;
  const now=performance.now();
  return now-S.runStartTime-S.pauseOffset-(S.runPaused?now-S.pauseStart:0);
}
export function getLevelElapsed(){
  if(!S.levelStartTime) return 0;
  const now=performance.now();
  return now-S.levelStartTime-S.pauseOffset-(S.runPaused?now-S.pauseStart:0);
}
export function recordSplit(){
  S.splits.push({ level:S.currentLevel, time:getRunElapsed(), levelTime:getLevelElapsed() });
}
S.MAZE = [];
S.MH = 15; S.MW = 15;
S.THOUGHT_CELLS = [];
S.ENEMY_STARTS = [];
S.PORTAL_PAIRS = []; // [[r1,c1,r2,c2], ...]
S.numFragments = 7;
S.numEnemies = 3;

