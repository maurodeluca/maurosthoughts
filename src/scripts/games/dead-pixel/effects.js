// DEAD_PIXEL.EXE — Game state, screen shake, VHS tracking and glitch.
import { THREE } from './three-compat.js';
import { S } from './state.js';

// ── Game state ────────────────────────────────────────────
S.gState = 'menu';
S.score = 0;
S.godMode = false;
S.showMazeLayout = false;
S.mapTimer = null;
S.showTerminalPing = false;
S.terminalPingTimer = null;
S.soundOn = true;
S.clock = new THREE.Clock();

// ── Screen shake ──────────────────────────────────────────
let shakeIntensity=0, shakeDuration=0;
const shakeWrap = document.getElementById('shake-wrap');
export function triggerShake(i,d){ if(S.reduceMotion) return; shakeIntensity=i; shakeDuration=d; }
export function updateShake(dt){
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
export function updateVHS(){
  if(!S.reduceMotion && Math.random()<0.005){
    const y=Math.random()*window.innerHeight;
    vhsTrack.style.top=y+'px'; vhsTrack.style.opacity='1';
    vhsTrack.style.height=(2+Math.random()*4)+'px';
    setTimeout(()=>{vhsTrack.style.opacity='0';vhsTrack.style.top='-10px';},80+Math.random()*120);
  }
}

// ── Glitch ────────────────────────────────────────────────
const glitchOverlay = document.getElementById('glitch-overlay');
let glitchAmount = 0;
export function updateGlitch(dt){
  let minDist=999;
  S.enemies.forEach(e=>{
    const dx=S.player.x-e.mesh.position.x, dz=S.player.z-e.mesh.position.z;
    const d=Math.sqrt(dx*dx+dz*dz); if(d<minDist)minDist=d;
  });
  const target=minDist<6?Math.max(0,1-minDist/6)*0.5:0;
  glitchAmount+=(target-glitchAmount)*dt*4;
  glitchOverlay.style.opacity=S.reduceMotion ? glitchAmount*0.3 : glitchAmount;
  const chrom=document.getElementById('chromatic');
  if(!S.reduceMotion&&glitchAmount>0.1&&Math.random()<0.08){
    const ox=(Math.random()-0.5)*glitchAmount*6;
    chrom.style.transform=`translateX(${ox}px)`;
    chrom.style.background=`linear-gradient(90deg,rgba(200,160,0,${glitchAmount*0.15})0%,transparent 30%,transparent 70%,rgba(${S.UI_RGB},${glitchAmount*0.15})100%)`;
    setTimeout(()=>{chrom.style.transform='';chrom.style.background='';},50);
  }
}

