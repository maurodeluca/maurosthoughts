// DEAD_PIXEL.EXE — Player state, keyboard/mouse and touch controls.
import { S } from './state.js';
import { getLevelConfig } from './level-config.js';
import { initAudio, startDrone, stopDrone } from './audio.js';

// ── Player state ──────────────────────────────────────────
S.player = {
  x:1*S.CELL, z:1*S.CELL,
  angle:0,
  speed:7.0, turnSpeed:3.2,
  hp:100, iframes:0, stepTimer:0,
  dashCooldown:0, dashTimer:0, isDashing:false, dashMomentum:false,
  hopY:0, hopVel:0, isHopping:false,
  pulseCooldown:0, laserShots:3, laserShotDelay:0,
  portalCooldown:0,
};

// ── Input ─────────────────────────────────────────────────
S.keys = {};
export function clearKeys(){ Object.keys(S.keys).forEach(k=>S.keys[k]=false); }
window.addEventListener('keydown', e => {
  // Typing a thought (or anything else) shouldn't move the player or trigger shortcuts.
  if(e.target.closest && e.target.closest('input, textarea, select')) return;
  S.keys[e.code]=true;
  if(e.code.startsWith('Arrow'))e.preventDefault();
  if(e.code==='Escape' && !S.terminalOpen){
    if(S.gState==='playing') S.pauseGame();
    else if(S.gState==='paused') S.resumeGame();
  }
  // Debug: press L to enter a level number
  if(S.DEBUG && S.gState==='playing' && e.code==='KeyL'){
    S.runUnranked = true;
    e.preventDefault();
    const input = prompt('Jump to level (1-20):');
    if(input!==null){
      const lvl = parseInt(input,10);
      if(lvl>=1 && lvl<=20){
        stopDrone(); S.currentLevel=lvl; S.initLevel(); S.resetPlayer();
        S.showScreen(null); initAudio(); startDrone(); S.gState='playing';
        S.flashLevel('LEVEL ' + lvl);
        const cfg = getLevelConfig(lvl);
        if(cfg.featureText) setTimeout(()=>S.showMsg(cfg.featureText, 4000), 1500);
      } else { S.showMsg('INVALID LEVEL',1500); }
    }
  }
  // Debug: G = toggle god mode
  if(S.DEBUG && S.gState==='playing' && e.code==='KeyG'){
    S.runUnranked = true;
    S.godMode=!S.godMode;
    S.showMsg(S.godMode?'GOD MODE ON':'GOD MODE OFF',1500);
  }
  // M = flash maze layout on minimap for 3 seconds
  if(S.gState==='playing' && e.code==='KeyM'){
    S.showMazeLayout=true;
    S.showMsg('MAP SCAN',800);
    if(S.mapTimer) clearTimeout(S.mapTimer);
    S.mapTimer=setTimeout(()=>{ S.showMazeLayout=false; S.mapTimer=null; },3000);
  }
  // T = flash terminal location on minimap for 3 seconds
  if(S.gState==='playing' && e.code==='KeyT' && S.terminalObj && !S.terminalObj.activated){
    S.showTerminalPing=true;
    S.showMsg('TERMINAL SCAN',800);
    if(S.terminalPingTimer) clearTimeout(S.terminalPingTimer);
    S.terminalPingTimer=setTimeout(()=>{ S.showTerminalPing=false; S.terminalPingTimer=null; },3000);
  }
  // Enter/Space on win screen = click the next/quit button
  if(S.gState==='win' && (e.code==='Enter' || e.code==='Space')){
    e.preventDefault();
    const btn = document.getElementById('btn-next');
    if(btn) btn.click();
  }
});
window.addEventListener('keyup', e => { S.keys[e.code]=false; });
window.addEventListener('mousedown', e => {
  if(e.button===0 && !e.target.closest('#touch-controls')) S.keys['Mouse0']=true;
});
window.addEventListener('mouseup', e => { if(e.button===0) S.keys['Mouse0']=false; });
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
    S.keys['KeyW'] = normY < -0.15;
    S.keys['KeyS'] = normY > 0.15;
    S.keys['KeyA'] = normX < -0.15;
    S.keys['KeyD'] = normX > 0.15;
  }

  function resetJoystick(){
    jKnob.style.left = '50%';
    jKnob.style.top = '50%';
    S.keys['KeyW'] = false;
    S.keys['KeyS'] = false;
    S.keys['KeyA'] = false;
    S.keys['KeyD'] = false;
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
      if(typeof S.player !== 'undefined' && S.gState === 'playing'){
        S.player.angle -= dx * 0.006;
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
        S.keys[keyCode] = true;
        window.dispatchEvent(new KeyboardEvent('keydown', {code:keyCode, bubbles:true}));
        setTimeout(() => { S.keys[keyCode] = false; }, 120);
      } else {
        S.keys[keyCode] = true;
        el.setPointerCapture(e.pointerId);
      }
    });

    el.addEventListener('pointerup', e => {
      e.preventDefault(); e.stopPropagation();
      el.classList.remove('active');
      if(!oneshot) S.keys[keyCode] = false;
    });

    el.addEventListener('pointercancel', e => {
      el.classList.remove('active');
      if(!oneshot) S.keys[keyCode] = false;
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
      if(S.gState === 'playing') S.pauseGame();
      else if(S.gState === 'paused') S.resumeGame();
    });
    pauseBtn.addEventListener('contextmenu', e => e.preventDefault());
  }

  // Terminal dismissal on tap/click
  document.addEventListener('pointerdown', e => {
    if(S.terminalOpen){
      const overlay = document.getElementById('terminal-overlay');
      if(overlay && overlay.style.display !== 'none'){
        overlay.style.display = 'none';
        S.terminalOpen = false;
        S.showMsg('AUDIO LOG ARCHIVED — +200 BONUS', 3000);
      }
    }
  });
})();

