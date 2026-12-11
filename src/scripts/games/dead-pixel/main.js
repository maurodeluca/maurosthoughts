// DEAD_PIXEL.EXE — Main loop and boot.
import './data.js';
import './leaderboard.js';
import './timer.js';
import './phrases.js';
import './maze.js';
import './level-config.js';
import './audio.js';
import './render.js';
import './world.js';
import './input.js';
import './effects.js';
import './hud.js';
import './flow.js';
import './player.js';
import './enemies.js';
import './pickups.js';
import './events.js';
import './boss.js';
import './exit.js';
import { S } from './state.js';
import { getTheme } from './data.js';
import { generateMaze } from './maze.js';
import { stopDrone } from './audio.js';
import { updateGun } from './render.js';
import { buildWorld } from './world.js';
import { updateGlitch, updateShake, updateVHS } from './effects.js';
import { renderTitleBoard, showScreen, updateHUD } from './hud.js';
import { initLevel, quitToTitle, resetPlayer } from './flow.js';
import { updateCamera, updatePlayer } from './player.js';
import { triggerDeath, updateDeathParticles, updateEnemies } from './enemies.js';
import { updateBonus, updateCollectibles, updateParticles, updatePickups, updatePortals, updateSkyDomes, updateTraps } from './pickups.js';
import { updateBlackout, updateTerminal, updateToggleWalls } from './events.js';
import { updateBoss } from './boss.js';
import { checkExit, iframeFlash, updateAtmosphere } from './exit.js';

// ── Main loop ─────────────────────────────────────────────
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(S.clock.getDelta(),0.05);
  updateVHS();
  if(S.gState==='playing'){
    updatePlayer(dt); updateCamera(); updateEnemies(dt);
    updateCollectibles(dt); updatePortals(dt); updateParticles(dt); updateSkyDomes(dt);
    updateTraps(dt); updateBonus(dt); updatePickups(dt);
    updateBlackout(dt); updateToggleWalls(dt); updateTerminal(dt); updateBoss(dt);
    updateDeathParticles(dt);
    checkExit(); iframeFlash(); updateShake(dt);
    updateGlitch(dt); updateAtmosphere(); updateHUD(); updateGun(dt);
  }
  S.renderer.render(S.scene,S.camera);
  // Render gun overlay (clear depth only, keep color from world)
  if(S.gState==='playing'){
    S.renderer.autoClear=false;
    S.renderer.clearDepth();
    S.renderer.render(S.gunScene,S.gunCamera);
    S.renderer.autoClear=true;
  }
}

// ── Boot ──────────────────────────────────────────────────
showScreen(S.scrTitle);
// Generate a preview maze for title screen background
generateMaze(15,15);
buildWorld();
S.camera.position.set(1*S.CELL,2.2,1*S.CELL-3.5);
S.camera.lookAt(1*S.CELL,1.1,1*S.CELL+2);
S.renderer.render(S.scene,S.camera);
animate();
// Render high scores on initial title screen
document.body.classList.add('dp-in-menu');
renderTitleBoard();

// ── Debug hook (?debug only): lets tests and the console drive the game ──
if (S.DEBUG) {
  window.__dp = {
    setDaily: (v) => { S.dailyMode = v; },
    setLevel: (v) => { S.currentLevel = v; },
    setGState: (v) => { S.gState = v; },
    stopDrone, initLevel, resetPlayer, showScreen, triggerDeath, quitToTitle,
    get state() { return { currentLevel: S.currentLevel, gState: S.gState, score: S.score, numFragments: S.numFragments, dailyMode: S.dailyMode, MAZE: S.MAZE, theme: getTheme(S.currentLevel).name }; },
    winNow: () => { S.score = S.numFragments; S.player.x = S.exitMesh.position.x; S.player.z = S.exitMesh.position.z; },
  };
}
