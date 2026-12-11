// DEAD_PIXEL.EXE — Fragments, portals, particles, traps, bonus fragment and power-ups.
import { S } from './state.js';
import { sfxBonusCollect, sfxCollect, sfxPickup, sfxTrapStep, tone } from './audio.js';
import { triggerShake } from './effects.js';
import { flash, showMsg, updateBrightness, updateHUD } from './hud.js';
import { triggerDeath } from './enemies.js';

// Functions that earlier modules call (registered first; declarations are hoisted).
S.getPlayerTrapSlow = getPlayerTrapSlow;

// ── Update collectibles ───────────────────────────────────
export function updateCollectibles(dt){
  const t=Date.now()*0.002;
  S.thoughtObjs.forEach((obj,i)=>{
    if(obj.collected)return;
    obj.mesh.position.y=S.WALL_H/2+Math.sin(t+i*1.1)*0.28;
    obj.mesh.rotation.y+=dt*1.5; obj.mesh.rotation.x+=dt*0.5;
    obj.ring.rotation.z+=dt*0.8;
    const ringScale=1+Math.sin(t*1.5+i)*0.15;
    obj.ring.scale.set(ringScale,ringScale,1);

    const dist=Math.sqrt((S.player.x-obj.mesh.position.x)**2+(S.player.z-obj.mesh.position.z)**2);
    const camDist=Math.sqrt((S.camera.position.x-obj.mesh.position.x)**2+(S.camera.position.z-obj.mesh.position.z)**2);
    if(dist<1.25 || camDist<1.25){
      obj.collected=true; obj.mesh.visible=false; obj.light.visible=false; obj.ring.visible=false;
      S.score++;
      S.player.hp=Math.min(100+S.playerUpgrades.maxHp, S.player.hp+8);
      sfxCollect();
      flash(S.currentPhrases[i % S.currentPhrases.length]);
      triggerShake(3,0.12);
      updateBrightness();
      updateHUD();
      if(S.score>=S.numFragments){
        showMsg('ALL FRAGMENTS RECOVERED — EXIT UNLOCKED',3500);
        if(S.exitMesh){S.exitMesh.material=S.mExitOn.clone();S.exitMesh.material.flatShading=true;}
        if(S.exitLight){S.exitLight.intensity=1.2;S.exitLight.color.setHex(S.ACC);}
      }
    }
  });
  if(S.exitLight&&S.score>=S.numFragments){
    S.exitLight.intensity=1.0+Math.sin(Date.now()*0.005)*0.4;
  }
}

// ── Portals ───────────────────────────────────────────────
function sfxPortal(){
  tone(440,'sine',.15,.08); tone(880,'sine',.12,.06,.05);
  tone(660,'triangle',.2,.05,.03); tone(1320,'sine',.08,.03,.08);
}
export function updatePortals(dt){
  if(S.player.portalCooldown>0) S.player.portalCooldown-=dt;
  const t=Date.now()*0.001;
  S.portalObjs.forEach(p=>{
    // Animate: spin torus, pulse disc
    p.torus.rotation.y+=dt*1.5;
    p.torus.rotation.x=Math.sin(t*0.8)*0.2;
    const pulse=0.12+Math.sin(t*2)*0.06;
    p.disc.material.opacity=pulse;
    const rScale=1+Math.sin(t*1.5)*0.1;
    p.ring.scale.set(rScale,rScale,1);
    p.light.intensity=0.5+Math.sin(t*3)*0.2;

    // Teleport player on contact
    if(S.player.portalCooldown<=0){
      const dx=S.player.x-p.torus.position.x, dz=S.player.z-p.torus.position.z;
      const d=Math.sqrt(dx*dx+dz*dz);
      if(d<1.2){
        const dest=p.linkedPortal;
        S.player.x=dest.c*S.CELL;
        S.player.z=dest.r*S.CELL;
        S.player.portalCooldown=2.0; // can't re-enter for 2s
        sfxPortal();
        triggerShake(4,0.15);
        showMsg('>> WARPED >>');
      }
    }
  });
}

// ── Particles ─────────────────────────────────────────────
export function updateParticles(dt){
  const t=Date.now()*0.001;
  S.particles.forEach(p=>{
    p.mesh.position.y+=p.vy*dt;
    p.mesh.position.x+=Math.sin(t+p.phase)*p.vx*dt;
    if(p.mesh.position.y>S.WALL_H){
      p.mesh.position.y=0.1;
      p.mesh.position.x=Math.random()*S.MW*S.CELL-S.CELL/2;
      p.mesh.position.z=Math.random()*S.MH*S.CELL-S.CELL/2;
    }
    p.mesh.rotation.y+=dt*2;
  });
  // Signal runners — zip along PCB corridors
  S.signalRunners.forEach(s=>{
    s.progress+=s.speed*dt;
    if(s.progress>=S.CELL){
      s.r+=s.dr; s.c+=s.dc; s.progress-=S.CELL;
      if(s.r<1||s.r>=S.MH-1||s.c<1||s.c>=S.MW-1||S.MAZE[s.r]?.[s.c]===1){
        s.r-=s.dr; s.c-=s.dc; s.dr=-s.dr; s.dc=-s.dc; s.progress=0; return;
      }
      const dirs=[[0,1],[0,-1],[1,0],[-1,0]];
      const valid=dirs.filter(([dr,dc])=>{
        if(dr===-s.dr&&dc===-s.dc)return false;
        const nr=s.r+dr,nc=s.c+dc;
        return nr>0&&nr<S.MH-1&&nc>0&&nc<S.MW-1&&S.MAZE[nr]?.[nc]!==1;
      });
      if(valid.length){[s.dr,s.dc]=valid[Math.floor(Math.random()*valid.length)];}
      else{s.dr=-s.dr;s.dc=-s.dc;}
    }
    const x=s.c*S.CELL+s.dc*s.progress;
    const z=s.r*S.CELL+s.dr*s.progress;
    s.mesh.position.set(x,0.12,z);
    s.light.position.set(x,0.12,z);
    s.mesh.material.opacity=0.4+Math.sin(Date.now()*0.008+s.r*2)*0.5;
  });
}

export function updateSkyDomes(dt){
  const t=Date.now()*0.001;
  S.skyDomes.forEach(sd=>{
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
export function updateTraps(dt){
  const pr=Math.round(S.player.z/S.CELL), pc=Math.round(S.player.x/S.CELL);
  for(const [tr,tc] of S.TRAP_CELLS){
    if(pr===tr && pc===tc && !S.godMode && !S.player.isDashing && S.invincibleTimer<=0){
      const trapMult = S.runModifier?.id==='fragile' ? 3 : 1;
      S.player.hp=Math.max(0, S.player.hp - 2*trapMult*dt);
      if(Math.random()<0.02) sfxTrapStep();
      if(Math.random()<0.01) showMsg('CORRUPTED SECTOR — INTEGRITY DRAINING');
      updateHUD();
      if(S.player.hp<=0) triggerDeath();
      return; // only one trap at a time
    }
  }
}
export function getPlayerTrapSlow(){
  if(S.player.isDashing) return 1;
  const pr=Math.round(S.player.z/S.CELL), pc=Math.round(S.player.x/S.CELL);
  for(const [tr,tc] of S.TRAP_CELLS){
    if(pr===tr && pc===tc) return 0.4;
  }
  return 1;
}

// ── Update bonus fragment ─────────────────────────────────
export function updateBonus(dt){
  if(!S.bonusObj || S.bonusObj.collected) return;
  const t=Date.now()*0.002;
  S.bonusObj.mesh.position.y=S.WALL_H/2+Math.sin(t*1.5)*0.35;
  S.bonusObj.mesh.rotation.y+=dt*3;
  S.bonusObj.mesh.rotation.x+=dt*1.5;
  S.bonusObj.ring.rotation.z+=dt*1.2;
  S.bonusObj.light.intensity=0.8+Math.sin(t*2)*0.3;

  const dist=Math.sqrt((S.player.x-S.bonusObj.mesh.position.x)**2+(S.player.z-S.bonusObj.mesh.position.z)**2);
  if(dist<1.25){
    S.bonusObj.collected=true; S.bonusObj.mesh.visible=false; S.bonusObj.light.visible=false; S.bonusObj.ring.visible=false;
    S.score+=0; // doesn't count toward fragment progress, just bonus points
    S.player.hp=Math.min(100+S.playerUpgrades.maxHp, S.player.hp+25);
    sfxBonusCollect();
    showMsg('RISK FRAGMENT — +500 BONUS +25 INTEGRITY', 3000);
    triggerShake(5,0.2);
    updateHUD();
  }
}

// ── Update pickups ────────────────────────────────────────
export function updatePickups(dt){
  // Tick active effect timers
  if(S.scannerTimer>0) S.scannerTimer-=dt;
  if(S.overclockTimer>0) S.overclockTimer-=dt;
  if(S.invincibleTimer>0){
    S.invincibleTimer-=dt;
    // Golden shield flash on player
    S.playerLight.color.setHex(Math.floor(Date.now()/80)%2===0?0xffd700:0xff8800);
    S.playerLight.intensity=1.8;
    if(S.invincibleTimer<=0){ S.playerLight.color.setHex(S.LIGHT); S.playerLight.intensity=1.0; }
  }

  S.pickupObjs.forEach(p=>{
    if(p.collected) return;
    const t=Date.now()*0.002;
    p.mesh.position.y=S.WALL_H*0.4+Math.sin(t+p.r)*0.2;
    p.mesh.rotation.y+=dt*2;
    p.light.intensity=0.4+Math.sin(t*1.5+p.c)*0.2;

    const dist=Math.sqrt((S.player.x-p.mesh.position.x)**2+(S.player.z-p.mesh.position.z)**2);
    if(dist<1.25){
      p.collected=true; p.mesh.visible=false; p.light.visible=false;
      sfxPickup();
      triggerShake(3,0.1);
      switch(p.type){
        case S.PICKUP_EMP:
          showMsg('EMP ACTIVATED — ALL METRICS STUNNED', 3000);
          S.enemies.forEach(e=>{ e.stunTimer=4.5; });
          break;
        case S.PICKUP_SCANNER:
          showMsg('SCANNER ONLINE — ENEMIES REVEALED 10s', 3000);
          S.scannerTimer=10;
          break;
        case S.PICKUP_OVERCLOCK:
          showMsg('OVERCLOCK — DOUBLE SPEED 8s', 3000);
          S.overclockTimer=8;
          break;
        case S.PICKUP_REPAIR:
          showMsg('REPAIR KIT — INTEGRITY RESTORED', 3000);
          S.player.hp=100 + S.playerUpgrades.maxHp;
          updateHUD();
          break;
        case S.PICKUP_INVINCIBLE:
          showMsg('◆ INVINCIBILITY SHIELD — 6s ◆', 3000);
          S.invincibleTimer=6;
          break;
      }
    }
  });
}

