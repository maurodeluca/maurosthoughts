// DEAD_PIXEL.EXE — Menus, messages, minimap, brightness and HUD.
import { S } from './state.js';
import { getRunScore, renderScoreTable } from './leaderboard.js';
import { fmtTime, getLevelElapsed, getRunElapsed } from './timer.js';
import { getLevelConfig } from './level-config.js';

// Functions that earlier modules call (registered first; declarations are hoisted).
S.flashLevel = flashLevel;
S.rebuildToggleWallSet = rebuildToggleWallSet;
S.showMsg = showMsg;
S.showScreen = showScreen;

// ── UI refs ───────────────────────────────────────────────
S.scrTitle = document.getElementById('scr-title');
S.scrGO = document.getElementById('scr-go');
S.scrWin = document.getElementById('scr-win');
S.scrPause = document.getElementById('scr-pause');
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

document.getElementById('btn-start').onclick   = ((...a) => S.startGame(...a));
document.getElementById('btn-daily').onclick   = ((...a) => S.startDailyRun(...a));
document.getElementById('btn-restart').onclick = ((...a) => S.restartGame(...a));
document.getElementById('btn-next').onclick    = ((...a) => S.nextLevel(...a));
document.getElementById('btn-resume').onclick  = ((...a) => S.resumeGame(...a));
document.getElementById('btn-quit').onclick    = ((...a) => S.quitToTitle(...a));
document.getElementById('btn-no-mod').onclick  = function(){ S.runModifier=null; document.getElementById('scr-mods').classList.add('off'); S.actualStartGame(); };
document.getElementById('btn-sound').onclick   = function(){
  S.soundOn=!S.soundOn;
  this.textContent=S.soundOn?'♪  SOUND: ON':'♪  SOUND: OFF';
  if(S.AC) S.AC.destination.context[S.soundOn?'resume':'suspend']();
};

export function showScreen(id){
  [S.scrTitle,S.scrGO,S.scrWin,S.scrPause,scrMods].forEach(s=>s.classList.add('off'));
  if(id)id.classList.remove('off');
  document.body.classList.toggle('dp-in-menu', !!id);
  // Render high scores on title screen whenever it appears
  if(id===S.scrTitle) renderTitleBoard();
}

// Title screen: all-time / today tabs.
let titleBoard = 'all';
export function renderTitleBoard(){
  document.querySelectorAll('.hs-tab').forEach(t => t.classList.toggle('active', t.dataset.board === titleBoard));
  renderScoreTable(document.getElementById('title-scores'), undefined, titleBoard);
}
document.querySelectorAll('.hs-tab').forEach(t => t.addEventListener('click', () => { titleBoard = t.dataset.board; renderTitleBoard(); }));
const dailyDate = document.getElementById('daily-date');
if (dailyDate) dailyDate.textContent = S.todayKey();

// Pause menu: motion setting and a way back to the site.
const btnMotion = document.getElementById('btn-motion');
function renderMotionButton(){ if(btnMotion) btnMotion.innerHTML = '≈ &nbsp;MOTION: ' + (S.reduceMotion ? 'REDUCED' : 'FULL'); }
renderMotionButton();
if (btnMotion) btnMotion.onclick = () => {
  S.reduceMotion = !S.reduceMotion;
  localStorage.setItem('dp-motion', S.reduceMotion ? 'reduced' : 'full');
  document.documentElement.classList.toggle('dp-reduce-motion', S.reduceMotion);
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
export function showMsg(txt,dur=2500){
  msgEl.textContent=txt; msgEl.style.display='block';
  clearTimeout(msgTimer);
  msgTimer=setTimeout(()=>{msgEl.style.display='none';},dur);
}

let flashEl = null;
let flashTimer = null;
export function flash(txt){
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

export function flashLevel(txt){
  const el=document.createElement('div');
  el.className='level-flash'; el.textContent=txt;
  document.body.appendChild(el);
  setTimeout(()=>el.remove(),2600);
}

// ── Helpers ───────────────────────────────────────────────
export function cw(r,c){ return{x:c*S.CELL,z:r*S.CELL}; }
export function isWall(r,c){
  if(r<0||r>=S.MH||c<0||c>=S.MW)return true;
  return S.MAZE[r][c]===1;
}
S.PLAYER_R = 0.4;
function isBlocked(wx,wz){
  return isWall(Math.round(wz/S.CELL),Math.round(wx/S.CELL));
}
// Push player circle out of overlapping wall AABBs
export function resolveCollisions(wx,wz){
  const R=S.PLAYER_R, halfC=S.CELL/2;
  const gr=Math.round(wz/S.CELL), gc=Math.round(wx/S.CELL);
  for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){
    const cr=gr+dr, cc=gc+dc;
    if(!isWall(cr,cc)) continue;
    const cx=cc*S.CELL, cz=cr*S.CELL;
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
export function rebuildToggleWallSet(){
  _toggleWallSet.clear();
  S.toggleWallMeshes.forEach(tw=>{ _toggleWallSet.add(tw.r+','+tw.c); });
}
function isWallForEnemy(r,c){
  if(r<0||r>=S.MH||c<0||c>=S.MW)return true;
  if(S.MAZE[r][c]!==1) return false;
  return !_toggleWallSet.has(r+','+c);
}
function resolveCollisionsEnemy(wx,wz){
  const R=S.PLAYER_R, halfC=S.CELL/2;
  const gr=Math.round(wz/S.CELL), gc=Math.round(wx/S.CELL);
  for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){
    const cr=gr+dr, cc=gc+dc;
    if(!isWallForEnemy(cr,cc)) continue;
    const cx=cc*S.CELL, cz=cr*S.CELL;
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
export function canMoveToEnemy(wx,wz){
  const r=resolveCollisionsEnemy(wx,wz);
  const ddx=r.x-wx, ddz=r.z-wz;
  return ddx*ddx+ddz*ddz<0.01;
}

// ── Minimap ───────────────────────────────────────────────
function drawMinimap(){
  const MAP_SIZE = 200;
  const CZ = MAP_SIZE / Math.max(S.MW, S.MH);
  mmCanvas.width = MAP_SIZE; mmCanvas.height = MAP_SIZE;
  const offX = (MAP_SIZE - S.MW * CZ) / 2;
  const offY = (MAP_SIZE - S.MH * CZ) / 2;
  mmCtx.fillStyle = '#020802';
  mmCtx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
  // Lights Out modifier hides minimap
  if(S.runModifier?.id==='lights'){
    mmCtx.fillStyle='rgba(255,0,0,0.3)'; mmCtx.font='10px monospace'; mmCtx.textAlign='center';
    mmCtx.fillText('LIGHTS OUT',MAP_SIZE/2,MAP_SIZE/2);
    return;
  }
  if(S.showMazeLayout){
    for(let r=0;r<S.MH;r++) for(let c=0;c<S.MW;c++){
      const v=S.MAZE[r][c];
      mmCtx.fillStyle=v===1?'rgba('+S.UI_RGB+',0.16)':v===2?S.UI_CSS:'rgba(0,0,0,0.55)';
      mmCtx.fillRect(offX+c*CZ,offY+r*CZ,CZ,CZ);
      if(v!==1){mmCtx.strokeStyle='rgba(200,160,0,0.18)';mmCtx.strokeRect(offX+c*CZ,offY+r*CZ,CZ,CZ);}
    }
  }
  // Exit marker on minimap — always visible, pulsing
  for(let r=0;r<S.MH;r++) for(let c=0;c<S.MW;c++){
    if(S.MAZE[r][c]===2){
      const pulse=0.5+Math.sin(Date.now()*0.005)*0.3;
      const unlocked=S.score>=S.numFragments;
      mmCtx.fillStyle=unlocked?'rgba('+S.UI_RGB+','+pulse+')':'rgba('+S.hexToRgb(S.ACC2)+','+pulse+')';
      mmCtx.beginPath(); mmCtx.arc(offX+c*CZ+CZ/2, offY+r*CZ+CZ/2, Math.max(CZ*0.7,3), 0, Math.PI*2); mmCtx.fill();
      mmCtx.strokeStyle=unlocked?S.UI_CSS:'#c8a000'; mmCtx.lineWidth=1;
      mmCtx.beginPath(); mmCtx.arc(offX+c*CZ+CZ/2, offY+r*CZ+CZ/2, Math.max(CZ*0.9,4), 0, Math.PI*2); mmCtx.stroke();
    }
  }
  // Trap tiles on minimap
  S.TRAP_CELLS.forEach(([tr,tc])=>{
    mmCtx.fillStyle='rgba(255,40,40,0.3)';
    mmCtx.fillRect(offX+tc*CZ,offY+tr*CZ,CZ,CZ);
  });
  // Pickup items on minimap
  S.pickupObjs.forEach(p=>{
    if(p.collected) return;
    const pr=p.r, pc=p.c;
    mmCtx.fillStyle='rgba(0,200,255,0.6)';
    mmCtx.beginPath(); mmCtx.arc(offX+pc*CZ+CZ/2, offY+pr*CZ+CZ/2, Math.max(CZ*0.4,1.5), 0, Math.PI*2); mmCtx.fill();
  });
  // Bonus fragment on minimap
  if(S.bonusObj && !S.bonusObj.collected){
    const br=S.bonusObj.r, bc=S.bonusObj.c;
    mmCtx.fillStyle='rgba(255,215,0,0.7)';
    mmCtx.beginPath(); mmCtx.arc(offX+bc*CZ+CZ/2, offY+br*CZ+CZ/2, Math.max(CZ*0.5,2), 0, Math.PI*2); mmCtx.fill();
  }
  // Terminal on minimap — only show during T-key ping scan
  if(S.terminalObj && !S.terminalObj.activated && S.showTerminalPing){
    const tr=S.terminalObj.r, tc=S.terminalObj.c;
    // T-key ping: expanding radar rings toward terminal
    const pingT=(Date.now()%1000)/1000;
    for(let i=0;i<3;i++){
      const phase=(pingT+i/3)%1;
      const radius=CZ*1.5+phase*CZ*4;
      const alpha=0.8*(1-phase);
      mmCtx.beginPath();
      mmCtx.arc(offX+tc*CZ+CZ/2, offY+tr*CZ+CZ/2, radius, 0, Math.PI*2);
      mmCtx.strokeStyle='rgba('+S.UI_RGB+','+alpha+')';
      mmCtx.lineWidth=2;
      mmCtx.stroke();
    }
  }
  // Toggle walls on minimap — yellow when passable, hidden (normal wall) when solid
  S.toggleWallMeshes.forEach(tw=>{
    if(!tw.isWall){
      mmCtx.fillStyle='rgba(220,200,0,0.5)';
      mmCtx.fillRect(offX+tw.c*CZ,offY+tw.r*CZ,CZ,CZ);
    }
  });
  // Enemies with type-specific colors
  S.enemies.forEach(e=>{
    // Stalkers invisible on minimap unless scanner active or map scan (M key)
    if(e.type===S.ETYPE_STALKER && S.scannerTimer<=0 && !S.showMazeLayout) return;
    const ec=Math.round(e.mesh.position.x/S.CELL);
    const er=Math.round(e.mesh.position.z/S.CELL);
    let color;
    if(e.stunTimer>0) color='#ffee00';
    else if(e.chasing) color='#dd44ff';
    else {
      switch(e.type){
        case S.ETYPE_STALKER: color='#2266cc'; break;
        case S.ETYPE_SPRINTER: color='#ff8800'; break;
        case S.ETYPE_BLOCKER: color='#ff2222'; break;
        default: color='#6a0088'; break;
      }
    }
    mmCtx.fillStyle=color;
    mmCtx.fillRect(offX+ec*CZ+1,offY+er*CZ+1,Math.max(CZ-2,2),Math.max(CZ-2,2));
  });
  // Boss on minimap
  if(S.bossObj && S.isBossLevel && S.bossHP>0){
    const bc=Math.round(S.bossObj.mesh.position.x/S.CELL);
    const br=Math.round(S.bossObj.mesh.position.z/S.CELL);
    mmCtx.fillStyle='#ff0000';
    mmCtx.beginPath(); mmCtx.arc(offX+bc*CZ+CZ/2, offY+br*CZ+CZ/2, Math.max(CZ*0.8,3), 0, Math.PI*2); mmCtx.fill();
    mmCtx.strokeStyle='#ff4444'; mmCtx.lineWidth=1;
    mmCtx.beginPath(); mmCtx.arc(offX+bc*CZ+CZ/2, offY+br*CZ+CZ/2, Math.max(CZ,4), 0, Math.PI*2); mmCtx.stroke();
  }
  const portalColors = ['#ff00aa','#ffaa00','#8844ff','#44ff44'];
  S.PORTAL_PAIRS.forEach(([r1,c1,r2,c2], idx) => {
    mmCtx.fillStyle = portalColors[idx % portalColors.length];
    mmCtx.globalAlpha = 0.6 + Math.sin(Date.now()*0.004)*0.2;
    mmCtx.beginPath(); mmCtx.arc(offX+c1*CZ+CZ/2, offY+r1*CZ+CZ/2, Math.max(CZ*0.6,2), 0, Math.PI*2); mmCtx.fill();
    mmCtx.beginPath(); mmCtx.arc(offX+c2*CZ+CZ/2, offY+r2*CZ+CZ/2, Math.max(CZ*0.6,2), 0, Math.PI*2); mmCtx.fill();
    mmCtx.globalAlpha = 1;
  });
  // Fragments on minimap — drawn last so always visible on top
  S.thoughtObjs.forEach((t,i)=>{
    if(t.collected)return;
    const[tr,tc]=S.THOUGHT_CELLS[i];
    mmCtx.fillStyle='rgba('+S.UI_RGB+',0.7)';
    mmCtx.fillRect(offX+tc*CZ+1,offY+tr*CZ+1,Math.max(CZ-2,2),Math.max(CZ-2,2));
  });
  // Player dot + direction arrow
  const pc=Math.round(S.player.x/S.CELL), pr=Math.round(S.player.z/S.CELL);
  mmCtx.fillStyle=S.player.isDashing?'#ff6600':S.UI_CSS;
  mmCtx.fillRect(offX+pc*CZ+1,offY+pr*CZ+1,Math.max(CZ-2,2),Math.max(CZ-2,2));
  const cx=offX+pc*CZ+CZ/2, cy=offY+pr*CZ+CZ/2;
  const a=S.player.angle;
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
  mmCtx.fillStyle=S.player.isDashing?'#ff6600':'#ffffff';
  mmCtx.globalAlpha=0.85;
  mmCtx.fill();
  mmCtx.globalAlpha=1.0;
}

// ── Brightness system ─────────────────────────────────────
export function updateBrightness(){
  const ratio = S.score / S.numFragments;
  S.brightnessLight.intensity = ratio * 0.4;
  S.playerLight.distance = 12 + ratio * 6;
  // Fog clears slightly with each pickup
  const cfg = getLevelConfig(S.currentLevel);
  S.scene.fog.density = cfg.fogDensity - ratio * 0.012;
}

// ── Update HUD ────────────────────────────────────────────
export function updateHUD(){
  levelDisp.textContent = S.currentLevel;
  scoreDisp.textContent = S.score;
  maxDisp.textContent = S.numFragments;
  document.getElementById('pts-disp').textContent = getRunScore();
  if(S.score>=S.numFragments)      { statusDisp.textContent='LIBERATED'; statusDisp.style.color=S.UI_CSS; }
  else if(S.score>=S.numFragments/2){ statusDisp.textContent='RESISTING'; statusDisp.style.color='#ff6600'; }
  else                          { statusDisp.textContent='PROCESSING'; statusDisp.style.color=S.UI_CSS; }
  const maxHp=100+S.playerUpgrades.maxHp;
  const pct=Math.max(0, Math.min(100, S.player.hp/maxHp*100));
  hpFill.style.width=pct+'%';
  hpFill.style.background=pct>50?S.UI_CSS:pct>25?'#ff6600':'#ff1a2a';
  // Grow bar track width based on max HP (110px base, +27.5px per boss)
  const hpTrack=document.getElementById('hp-track');
  if(hpTrack) hpTrack.style.width=(110 * maxHp / 100)+'px';
  const dashCdHud = Math.max(1.2, 3.0 - S.playerUpgrades.dashCdBonus);
  const dashPct=Math.max(0,100-(S.player.dashCooldown/dashCdHud*100));
  dashFill.style.width=dashPct+'%';
  dashFill.style.background=dashPct>=100?'#ff6600':'#443300';
  dashInd.classList.toggle('dash-on',dashPct>=100);
  // Laser bar (always shown) — shows shots or recharge
  pulseBarWrap.style.display='';
  const pulseCdHud = Math.max(1, 5 - S.playerUpgrades.pulseCdBonus);
  let pulsePct;
  if(S.player.pulseCooldown>0){
    pulsePct=Math.max(0,100-(S.player.pulseCooldown/pulseCdHud*100));
  } else {
    pulsePct=Math.round(S.player.laserShots/3*100);
  }
  pulseFill.style.width=pulsePct+'%';
  pulseFill.style.background=S.player.laserShots>0&&S.player.pulseCooldown<=0?'#ff6600':'#443300';
  // Laser shot pips
  const pipsEl=document.getElementById('laser-pips');
  if(pipsEl){
    const s=S.player.laserShots;
    const on='#ff6600', off='#443300';
    pipsEl.innerHTML='<span style="color:'+(s>=1?on:off)+'">■</span> <span style="color:'+(s>=2?on:off)+'">■</span> <span style="color:'+(s>=3?on:off)+'">■</span>';
  }
  // Boss HP bar
  const bossHud=document.getElementById('boss-hud');
  const bossHpFill=document.getElementById('boss-hp-fill');
  if(bossHud && S.isBossLevel && S.bossHP>0){
    bossHud.style.display='block';
    const maxBossHP=S.bossMaxHP||300;
    bossHpFill.style.width=Math.max(0,S.bossHP/maxBossHP*100)+'%';
  } else if(bossHud) {
    bossHud.style.display='none';
  }

  // Speedrun timer
  const timerTotal=document.getElementById('timer-total');
  const timerLevel=document.getElementById('timer-level');
  if(timerTotal && S.runStartTime){
    timerTotal.textContent=fmtTime(getRunElapsed());
    timerLevel.textContent=fmtTime(getLevelElapsed());
  }

  // Active effects display
  const effectsEl=document.getElementById('active-effects');
  if(effectsEl){
    let html='';
    if(S.runModifier) html+='<div style="color:var(--amber)">MOD: '+S.runModifier.name.toUpperCase()+'</div>';
    html+='<div style="color:var(--muted);opacity:.35;font-size:8px">v1.0.0</div>';
    if(S.invincibleTimer>0) html+='<div style="color:#ffd700;font-weight:bold">◆ INVINCIBLE '+Math.ceil(S.invincibleTimer)+'s</div>';
    if(S.scannerTimer>0) html+='<div style="color:#00ccff">SCANNER '+Math.ceil(S.scannerTimer)+'s</div>';
    if(S.overclockTimer>0) html+='<div style="color:#ffaa00">OVERCLOCK '+Math.ceil(S.overclockTimer)+'s</div>';
    if(S.blackoutPhase==='active') html+='<div style="color:#ff4444">⚠ BLACKOUT</div>';
    effectsEl.innerHTML=html;
  }

  drawMinimap();
}

