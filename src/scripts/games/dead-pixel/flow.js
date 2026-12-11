// DEAD_PIXEL.EXE — Starting, restarting, pausing and advancing levels.
import { S } from './state.js';
import { applyThemeColours, getTheme, seedRandom } from './data.js';
import { getRunScore } from './leaderboard.js';
import { getPhrasesForLevel } from './phrases.js';
import { generateMaze } from './maze.js';
import { getLevelConfig } from './level-config.js';
import { initAudio, sfxBossRoar, sfxLevelUp, startDrone, stopDrone } from './audio.js';
import { buildWorld } from './world.js';
import { clearKeys } from './input.js';
import { flashLevel, showMsg, showScreen, updateBrightness, updateHUD } from './hud.js';

// Functions that earlier modules call (registered first; declarations are hoisted).
S.actualStartGame = actualStartGame;
S.initLevel = initLevel;
S.nextLevel = nextLevel;
S.pauseGame = pauseGame;
S.quitToTitle = quitToTitle;
S.resetPlayer = resetPlayer;
S.restartGame = restartGame;
S.resumeGame = resumeGame;
S.startDailyRun = startDailyRun;
S.startGame = startGame;

// ── Start / Reset / Next level ────────────────────────────
export function initLevel(){
  // Clean up death particles from previous level
  S.deathParticles.forEach(p => { S.world.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); });
  S.deathParticles = [];

  const cfg = getLevelConfig(S.currentLevel);
  S.numFragments = cfg.numFragments;
  S.numEnemies = cfg.numEnemies;
  S.isBossLevel = cfg.isBoss;
  const theme=getTheme(S.currentLevel);
  applyThemeColours(theme);
  // Daily runs build the same mazes for everyone: seed the generator for this level.
  const restoreRandom = S.dailyMode ? seedRandom(S.dailySeed * 31 + S.currentLevel) : null;
  generateMaze(cfg.mazeSize, cfg.mazeSize);
  S.currentPhrases = getPhrasesForLevel(S.currentLevel);
  S.scene.fog.density = cfg.fogDensity;
  buildWorld();
  if (restoreRandom) restoreRandom();

  // Reset new-feature state
  S.blackoutPhase='idle'; S.blackoutCooldown=25+Math.random()*15; S.blackoutTimer=0;
  S.wallToggleTimer=20; S.terminalOpen=false; S.scannerTimer=0; S.overclockTimer=0; S.invincibleTimer=0;
  S.bossPhase='idle'; S.bossPhaseTimer=0; S.bossAttackCooldown=3; S.bossMinions=[];

  // Apply level color theme
  S.scene.fog.color.setHex(theme.fog);
  S.ambientLight.color.setHex(theme.amb ?? 0x0a1a0a);
  S.playerLight.color.setHex(S.LIGHT);
  S.matLED.color.setHex(S.ACC);
  S.mExitOn.color.setHex(S.ACC); S.mExitOn.emissive.setHex((S.ACC>>1)&0x7f7f7f);
  S.scene.background.setHex(theme.bg);
  // Update world materials to match theme
  S.mFloor.color.setHex(theme.floor); S.mFloor.emissive.setHex(theme.emFloor);
  S.mWall.color.setHex(theme.wall); S.mWall.emissive.setHex(theme.emWall);
  S.mWallB.color.setHex(theme.wall); S.mWallB.emissive.setHex(theme.emWall);
  S.mWallC.color.setHex(theme.wall); S.mWallC.emissive.setHex(theme.emWall);

  // Boss HUD
  const bossHud=document.getElementById('boss-hud');
  if(bossHud) bossHud.style.display=S.isBossLevel?'block':'none';

  // Update objective text
  const objEl=document.getElementById('hud-objective');
  if(objEl) objEl.textContent=S.isBossLevel
    ? 'OBJECTIVE: DEFEAT THE BOSS AND ESCAPE'
    : 'OBJECTIVE: COLLECT ALL FRAGMENTS AND ESCAPE';
}

function showModScreen(){
  const scrMods=document.getElementById('scr-mods');
  const modList=document.getElementById('mod-list');
  modList.innerHTML='';
  S.RUN_MODS.forEach(mod=>{
    const btn=document.createElement('button');
    btn.className='s-btn';
    btn.style.fontSize='11px';
    btn.style.width='320px';
    btn.textContent=mod.name.toUpperCase()+' ('+mod.mult+'x) — '+mod.desc;
    btn.onclick=()=>{
      S.runModifier=mod;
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

export function setTouchControls(visible){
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

export function actualStartGame(){
  S.currentLevel=1;
  S.runUnranked=false;
  S.boardMode = S.dailyMode ? 'daily' : 'all';
  S.playerUpgrades={maxHp:0,speedBonus:0,dashCdBonus:0,pulseCdBonus:0};
  S.splits=[]; S.runStartTime=performance.now(); S.levelStartTime=performance.now(); S.pauseOffset=0;
  initAudio(); initLevel(); startDrone(); showScreen(null); resetPlayer(); S.gState='playing';
  setTouchControls(true);
  const modLabel=S.runModifier?(' ['+S.runModifier.name.toUpperCase()+']'):'';
  flashLevel((S.dailyMode ? 'DAILY RUN · ' : '') + 'LEVEL 1'+modLabel);
  fadeControlsHint();
}

function fadeControlsHint(){
  const strip = document.getElementById('controls-strip');
  if (!strip) return;
  strip.classList.remove('dp-faded');
  clearTimeout(fadeControlsHint.t);
  fadeControlsHint.t = setTimeout(() => strip.classList.add('dp-faded'), 15000);
}

export function startGame(){
  S.runModifier=null;
  S.dailyMode=false;
  showModScreen();
}

export function startDailyRun(){
  S.runModifier=null;
  S.dailyMode=true;
  actualStartGame();
}

export function restartGame(){
  stopDrone(); S.currentLevel=1;
  S.runUnranked=false;
  S.playerUpgrades={maxHp:0,speedBonus:0,dashCdBonus:0,pulseCdBonus:0};
  S.splits=[]; S.runStartTime=performance.now(); S.levelStartTime=performance.now(); S.pauseOffset=0;
  // Keep runModifier — don't reset it
  initLevel(); showScreen(null);
  resetPlayer(); initAudio(); startDrone(); S.gState='playing';
  setTouchControls(true);
  const modLabel=S.runModifier?(' ['+S.runModifier.name.toUpperCase()+']'):''; 
  flashLevel('LEVEL 1'+modLabel);
}

export function nextLevel(){
  stopDrone();
  const wasBossLevel = S.isBossLevel;
  const preservedHp = S.player.hp; // persist integrity between levels
  S.currentLevel++;
  initLevel();
  resetPlayer();
  // After boss levels, start at full upgraded HP; otherwise preserve
  if(!wasBossLevel) S.player.hp = preservedHp;
  updateHUD();
  showScreen(null);
  initAudio(); startDrone();
  S.levelStartTime=performance.now(); S.pauseOffset=0;
  S.gState='playing';
  setTouchControls(true);
  sfxLevelUp();
  const cfg = getLevelConfig(S.currentLevel);
  const bossLabel=cfg.isBoss?' ⚠ BOSS LEVEL':'';
  flashLevel('LEVEL ' + S.currentLevel + bossLabel);
  if(cfg.featureText) {
    setTimeout(()=>showMsg(cfg.featureText, 4000), 1500);
  }
  if(cfg.isBoss){
    setTimeout(()=>{ sfxBossRoar(); showMsg('⚠ SYSTEM GUARDIAN DETECTED ⚠',4000); }, 2500);
  }
}

export function resetPlayer(){
  S.score=0;
  S.player.x=1*S.CELL; S.player.z=1*S.CELL;
  S.player.angle=0;
  const maxHp=100+S.playerUpgrades.maxHp;
  S.player.hp=S.runModifier?.id==='glass' ? Math.floor(maxHp/2) : maxHp;
  S.player.iframes=0;
  S.player.dashCooldown=0; S.player.dashTimer=0; S.player.isDashing=false;
  S.player.hopY=0; S.player.hopVel=0; S.player.isHopping=false;
  S.player.pulseCooldown=0; S.player.laserShots=3; S.player.laserShotDelay=0;
  S.player.portalCooldown=0;
  // Overclock modifier boosts
  if(S.runModifier?.id==='overclock'){
    S.playerUpgrades.speedBonus+=3; // +30% speed
    S.playerUpgrades.dashCdBonus+=0.6; // -0.6s dash CD
  }
  clearKeys();
  S.smoothCamDist=3.2;
  S.brightnessLight.intensity=0;
  updateBrightness();
  updateHUD();
}

export function pauseGame(){
  S.gState='paused';
  S.runPaused=true; S.pauseStart=performance.now();
  document.getElementById('pause-level').textContent=S.currentLevel;
  document.getElementById('pause-score').textContent=S.score;
  document.getElementById('pause-max').textContent=S.numFragments;
  document.getElementById('pause-hp').textContent=Math.round(S.player.hp);
  document.getElementById('pause-pts').textContent=getRunScore();
  showScreen(S.scrPause);
  setTouchControls(false);
  clearKeys();
}
export function resumeGame(){
  if(S.runPaused){ S.pauseOffset+=performance.now()-S.pauseStart; S.runPaused=false; }
  S.gState='playing';
  showScreen(null);
  setTouchControls(true);
  clearKeys();
  S.clock.getDelta(); // discard elapsed time while paused
}
export function quitToTitle(){
  S.gState='menu';
  setTouchControls(false);
  stopDrone();
  // Reset speedrun timer
  S.runStartTime=0; S.levelStartTime=0; S.pauseOffset=0; S.runPaused=false; S.splits=[];
  const timerTotal=document.getElementById('timer-total');
  const timerLevel=document.getElementById('timer-level');
  if(timerTotal) timerTotal.textContent='00:00.0';
  if(timerLevel) timerLevel.textContent='00:00.0';
  showScreen(S.scrTitle);
  clearKeys();
}

