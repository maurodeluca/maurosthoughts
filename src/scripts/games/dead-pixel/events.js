// DEAD_PIXEL.EXE — Blackouts, shifting walls and lore terminals.
import { S } from './state.js';
import { getLevelConfig } from './level-config.js';
import { sfxBlackout, sfxWallToggle } from './audio.js';
import { showMsg } from './hud.js';

// ── Fog blackout events ───────────────────────────────────
export function updateBlackout(dt){
  const cfg=getLevelConfig(S.currentLevel);
  if(S.blackoutPhase==='idle'){
    S.blackoutCooldown-=dt;
    if(S.blackoutCooldown<=0){
      S.blackoutPhase='warning'; S.blackoutTimer=1.5;
      sfxBlackout();
      showMsg('⚠ SIGNAL INTERFERENCE DETECTED',2000);
    }
  } else if(S.blackoutPhase==='warning'){
    S.blackoutTimer-=dt;
    // Fog starts increasing
    S.scene.fog.density=cfg.fogDensity + (1.5-S.blackoutTimer)/1.5 * 0.1;
    if(S.blackoutTimer<=0){ S.blackoutPhase='active'; S.blackoutTimer=3.5; }
  } else if(S.blackoutPhase==='active'){
    S.blackoutTimer-=dt;
    S.scene.fog.density=0.25; // near-zero visibility
    // HUD flicker
    if(Math.random()<0.1) document.getElementById('hud').style.opacity=Math.random()>0.5?'0.3':'1';
    if(S.blackoutTimer<=0){
      S.blackoutPhase='idle';
      S.blackoutCooldown=30+Math.random()*15;
      S.scene.fog.density=cfg.fogDensity;
      document.getElementById('hud').style.opacity='1';
    }
  }
}

// ── Dynamic wall toggle ───────────────────────────────────
export function updateToggleWalls(dt){
  if(S.TOGGLE_WALLS.length===0) return;
  S.wallToggleTimer-=dt;

  // Telegraph 2s before toggle
  if(S.wallToggleTimer<=2 && S.wallToggleTimer>0){
    S.toggleWallMeshes.forEach(tw=>{
      if(!tw.telegraphing){
        tw.telegraphing=true;
        tw.stripe.visible=true;
        tw.stripe.material.color.setHex(tw.isWall ? 0xffee00 : 0xff4444);
      }
      tw.stripe.material.opacity=0.3+Math.sin(Date.now()*0.02)*0.3;
    });
  }

  if(S.wallToggleTimer<=0){
    S.wallToggleTimer=20;
    sfxWallToggle();
    showMsg('CIRCUIT REROUTING...',2000);

    S.toggleWallMeshes.forEach(tw=>{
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
      S.MAZE[tw.r][tw.c]=tw.isWall?1:0;
    });

    // BFS check: ensure exit AND all uncollected fragments are still reachable from player
    const pr=Math.round(S.player.z/S.CELL), pc=Math.round(S.player.x/S.CELL);
    const visited=new Set();
    const q=[[pr,pc]]; visited.add(`${pr},${pc}`);
    while(q.length>0){
      const [cr,cc]=q.shift();
      [[0,1],[0,-1],[1,0],[-1,0]].forEach(([dr,dc])=>{
        const nr=cr+dr, nc=cc+dc;
        const key=`${nr},${nc}`;
        if(nr>=0 && nr<S.MH && nc>=0 && nc<S.MW && !visited.has(key) && S.MAZE[nr][nc]!==1){
          visited.add(key); q.push([nr,nc]);
        }
      });
    }
    // Check exit reachable
    let allReachable=false;
    for(let r=0;r<S.MH;r++) for(let c=0;c<S.MW;c++){
      if(S.MAZE[r]?.[c]===2 && visited.has(`${r},${c}`)){ allReachable=true; break; }
    }
    // Check all uncollected fragments reachable
    if(allReachable){
      for(let i=0;i<S.thoughtObjs.length;i++){
        if(S.thoughtObjs[i].collected) continue;
        const [fr,fc]=S.THOUGHT_CELLS[i];
        if(!visited.has(`${fr},${fc}`)){ allReachable=false; break; }
      }
    }
    // If not all reachable, revert toggle
    if(!allReachable){
      S.toggleWallMeshes.forEach(tw=>{
        tw.isWall=!tw.isWall;
        if(tw.isWall){
          tw.mesh.material.color.setHex(0x0d2a0d);
          tw.mesh.material.emissive.setHex(0x010801);
        } else {
          tw.mesh.material.color.setHex(0x8a7a20);
          tw.mesh.material.emissive.setHex(0x2a2500);
        }
        tw.floor.visible=!tw.isWall;
        S.MAZE[tw.r][tw.c]=tw.isWall?1:0;
      });
    }
  }
}

// ── Update terminal ───────────────────────────────────────
export function updateTerminal(dt){
  if(!S.terminalObj) return;
  const t=Date.now()*0.001;
  if(!S.terminalObj.activated){
    // Screen pulse
    S.terminalObj.screen.material.opacity=0.65+Math.sin(t*3)*0.3;
    S.terminalObj.light.intensity=0.8+Math.sin(t*2)*0.5;
    // Beacon pulse
    if(S.terminalObj.beacon){
      const bScale=1+Math.sin(t*2)*0.4;
      S.terminalObj.beacon.scale.set(bScale,bScale,1);
      S.terminalObj.beacon.material.opacity=0.3+Math.sin(t*2.5)*0.2;
    }
    // Pillar flicker
    if(S.terminalObj.pillar){
      S.terminalObj.pillar.material.opacity=0.15+Math.sin(t*5)*0.12;
    }
    // Proximity hint — use cell center for distance
    const tdx=S.player.x-S.terminalObj.c*S.CELL;
    const tdz=S.player.z-S.terminalObj.r*S.CELL;
    const tdist=Math.sqrt(tdx*tdx+tdz*tdz);
    if(!S.terminalObj._hintShown && tdist<8){
      showMsg('TERMINAL NEARBY — PRESS [F]', 3000);
      S.terminalObj._hintShown=true;
    }
    if(tdist>10) S.terminalObj._hintShown=false; // reset when player moves away
  } else {
    // Dim after activation
    S.terminalObj.screen.material.opacity=0.15;
    S.terminalObj.light.intensity=0.1;
    if(S.terminalObj.beacon) S.terminalObj.beacon.material.opacity=0.05;
    if(S.terminalObj.pillar) S.terminalObj.pillar.material.opacity=0.02;
  }
}

