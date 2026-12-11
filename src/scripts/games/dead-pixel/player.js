// DEAD_PIXEL.EXE — Player movement, abilities and camera.
import { THREE } from './three-compat.js';
import { S } from './state.js';
import { sfxBossHit, sfxDash, sfxPulse, sfxStep, sfxTerminal } from './audio.js';
import { fireGun, reloadGun } from './render.js';
import { triggerShake } from './effects.js';
import { isWall, resolveCollisions, showMsg } from './hud.js';

// ── Update player ─────────────────────────────────────────
export function updatePlayer(dt){
  if(S.terminalOpen) return; // freeze player while reading terminal
  const up=S.keys['KeyW']||S.keys['ArrowUp'];
  const down=S.keys['KeyS']||S.keys['ArrowDown'];
  const left=S.keys['KeyA']||S.keys['ArrowLeft'];
  const right=S.keys['KeyD']||S.keys['ArrowRight'];
  const shift=S.keys['ShiftLeft']||S.keys['ShiftRight'];
  const pulse=S.keys['KeyE']||S.keys['Mouse0'];
  const fKey=S.keys['KeyF'];
  const reload=S.keys['KeyR'];
  const jump=S.keys['Space'];

  // A/D = rotate
  if(left)  S.player.angle+=S.player.turnSpeed*dt;
  if(right) S.player.angle-=S.player.turnSpeed*dt;

  if(S.player.dashCooldown>0) S.player.dashCooldown-=dt;
  if(S.player.dashTimer>0){ S.player.dashTimer-=dt; S.player.isDashing=true; }
  else { S.player.isDashing=false; }

  const dashCd = Math.max(1.2, 3.0 - S.playerUpgrades.dashCdBonus);
  if(shift&&S.player.dashCooldown<=0&&!S.player.isDashing){
    S.player.dashTimer=0.3; S.player.dashCooldown=dashCd; S.player.isDashing=true;
    S.player.iframes=Math.max(S.player.iframes, 0.15); // brief invulnerability
    sfxDash(); triggerShake(3,0.15);
  }

  // Space = hop
  if(jump && !S.player.isHopping){
    S.player.isHopping=true;
    S.player.hopVel=5.5; // upward impulse
    if(S.player.isDashing) S.player.dashMomentum=true; // carry dash speed in air
    sfxStep(); // reuse step sound for hop
  }
  if(S.player.isHopping){
    S.player.hopVel-=18*dt; // gravity
    S.player.hopY+=S.player.hopVel*dt;
    if(S.player.hopY<=0){ S.player.hopY=0; S.player.hopVel=0; S.player.isHopping=false; S.player.dashMomentum=false; }
  }

  // Pulse ability — fires a laser beam that kills enemies (3 shots then cooldown)
  if(S.player.pulseCooldown>0){
    S.player.pulseCooldown-=dt;
    if(S.player.pulseCooldown<=0){ S.player.laserShots=3; S.player.pulseCooldown=0; }
  }
  if(S.player.laserShotDelay>0) S.player.laserShotDelay-=dt;
  const pulseCd = Math.max(1, 5 - S.playerUpgrades.pulseCdBonus);
  if(pulse && S.player.laserShots>0 && S.player.pulseCooldown<=0 && S.player.laserShotDelay<=0 && !S.gunReloading){
    S.player.laserShots--;
    S.player.laserShotDelay=0.35;
    if(S.player.laserShots<=0) S.player.pulseCooldown=pulseCd;
    sfxPulse(); triggerShake(5,0.2);
    fireGun();
    // Laser beam along facing direction — kill enemies in path
    const laserRange=14;
    const laserWidth=2.0;
    const ldx=Math.sin(S.player.angle), ldz=Math.cos(S.player.angle);
    // Find how far beam goes before hitting a wall
    let beamLen=laserRange;
    for(let step=0.5;step<=laserRange;step+=0.5){
      const wx=S.player.x+ldx*step, wz=S.player.z+ldz*step;
      const wr=Math.round(wz/S.CELL), wc=Math.round(wx/S.CELL);
      if(wr>=0&&wr<S.MH&&wc>=0&&wc<S.MW&&S.MAZE[wr][wc]===1){ beamLen=step-0.3; break; }
    }
    beamLen=Math.max(beamLen,1);
    S.enemies.forEach(e=>{
      if(e.stunTimer>9000) return; // already dead
      const ex=e.mesh.position.x-S.player.x, ez=e.mesh.position.z-S.player.z;
      const dist=Math.sqrt(ex*ex+ez*ez);
      // Point-blank kill: anything within 2.5 units in front half
      if(dist<2.5 && (ex*ldx+ez*ldz)>-1){
        S.killEnemy(e);
        return;
      }
      // Beam kill: project onto laser line
      const dot=ex*ldx+ez*ldz;
      if(dot<0||dot>beamLen+0.5) return;
      const perpDist=Math.abs(ex*ldz-ez*ldx);
      if(perpDist<laserWidth){
        S.killEnemy(e);
      }
    });
    // Visual laser beam — start from gun muzzle, aim at crosshair (screen center)
    // 1. Gun muzzle tip in gunCamera space → project to NDC
    const muzzleTipGun = new THREE.Vector3(S.GUN_REST.x + 0, S.GUN_REST.y + 0.01, S.GUN_REST.z + (-0.52));
    const mNDC = muzzleTipGun.clone().project(S.gunCamera);
    // 2. Cast ray from main camera through that screen position to find muzzle in world
    const mNear = new THREE.Vector3(mNDC.x, mNDC.y, -1).unproject(S.camera);
    const mFar = new THREE.Vector3(mNDC.x, mNDC.y, 1).unproject(S.camera);
    const mRayDir = new THREE.Vector3().subVectors(mFar, mNear).normalize();
    const muzzleX = mNear.x + mRayDir.x * 1.5;
    const muzzleY = mNear.y + mRayDir.y * 1.5;
    const muzzleZ = mNear.z + mRayDir.z * 1.5;
    // 3. Aim target = crosshair = screen center = camera forward at beam distance
    const camH = S.camera.position.y;
    const aimX = S.player.x + ldx * beamLen;
    const aimZ = S.player.z + ldz * beamLen;
    const aimY = camH;
    // 4. Build beam from muzzle → aim
    const bDx=aimX-muzzleX, bDy=aimY-muzzleY, bDz=aimZ-muzzleZ;
    const bDist=Math.sqrt(bDx*bDx+bDy*bDy+bDz*bDz);
    const bNx=bDx/bDist, bNy=bDy/bDist, bNz=bDz/bDist;
    const beamGeo=new THREE.BoxGeometry(0.12,0.12,bDist);
    const beamMat=new THREE.MeshBasicMaterial({color:0xff6600,transparent:true,opacity:0.85});
    const beam=new THREE.Mesh(beamGeo,beamMat);
    beam.position.set(muzzleX+bDx/2, muzzleY+bDy/2, muzzleZ+bDz/2);
    beam.lookAt(aimX,aimY,aimZ);
    S.world.add(beam);
    // Thicker glow beam
    const glowGeo=new THREE.BoxGeometry(0.35,0.35,bDist);
    const glowMat=new THREE.MeshBasicMaterial({color:0xff6600,transparent:true,opacity:0.2});
    const glow=new THREE.Mesh(glowGeo,glowMat);
    glow.position.copy(beam.position);
    glow.quaternion.copy(beam.quaternion);
    S.world.add(glow);
    const beamLight=new THREE.PointLight(0xff6600,1.5,8);
    beamLight.position.set(muzzleX+bNx*Math.min(bDist,3),muzzleY+bNy*Math.min(bDist,3),muzzleZ+bNz*Math.min(bDist,3));
    S.world.add(beamLight);
    setTimeout(()=>{ S.world.remove(beam); S.world.remove(glow); S.world.remove(beamLight); beam.geometry.dispose(); beam.material.dispose(); glow.geometry.dispose(); glow.material.dispose(); },200);
    // Pulse damages boss
    if(S.bossObj && S.isBossLevel && S.bossHP>0){
      const bdx=S.player.x-S.bossObj.mesh.position.x, bdz=S.player.z-S.bossObj.mesh.position.z;
      const bd=Math.sqrt(bdx*bdx+bdz*bdz);
      if(bd<8){
        const dmg=15+S.currentLevel;
        S.bossHP=Math.max(0,S.bossHP-dmg);
        sfxBossHit(); triggerShake(6,0.25);
        showMsg('BOSS DAMAGED');
        S.checkBossLootDrop();
      }
    }
    // Visual pulse flash
    const pulseFlash = document.createElement('div');
    pulseFlash.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(255,170,0,0.15);pointer-events:none;z-index:15;';
    document.body.appendChild(pulseFlash);
    setTimeout(()=>pulseFlash.remove(),150);
  }

  // R key = manual reload
  if(reload && !S.gunReloading && (S.player.laserShots<3 || S.player.pulseCooldown>0)){
    reloadGun();
  }

  // F key = terminal interaction
  if(fKey && S.terminalObj && !S.terminalObj.activated){
    const tdx=S.player.x-S.terminalObj.c*S.CELL, tdz=S.player.z-S.terminalObj.r*S.CELL;
    const tdist=Math.sqrt(tdx*tdx+tdz*tdz);
    if(tdist<5){
      S.terminalObj.activated=true; S.terminalOpen=true;
      sfxTerminal();
      const loreIdx=(S.currentLevel - 1 + S.visitedTerminals.size) % S.LORE_ENTRIES.length;
      S.visitedTerminals.add(S.currentLevel);
      const overlay=document.getElementById('terminal-overlay');
      overlay.style.display='flex';
      const textEl=document.getElementById('terminal-text');
      const msg=S.LORE_ENTRIES[loreIdx];
      // An invisible full copy reserves the final size, so the box doesn't grow while typing.
      textEl.querySelector('.tt-ghost').textContent=msg;
      const live=textEl.querySelector('.tt-live');
      live.textContent='';
      let ci=0;
      const typeInterval=setInterval(()=>{
        if(ci<msg.length){ live.textContent+=msg[ci]; ci++; }
        else clearInterval(typeInterval);
      },35);
      const dismissFn=(ev)=>{
        if(ev.code==='KeyF'){
          overlay.style.display='none'; S.terminalOpen=false;
          showMsg('AUDIO LOG ARCHIVED — +200 BONUS',3000);
          document.removeEventListener('keydown',dismissFn);
        }
      };
      setTimeout(()=>document.addEventListener('keydown',dismissFn),500);
    }
  }

  // W/S = move forward/back along facing direction
  // Dash auto-moves forward even without W/S held
  const wantMove = up || down || S.player.isDashing || S.player.dashMomentum;
  if(wantMove){
    const dir = (down && !S.player.isDashing && !S.player.dashMomentum) ? -0.6 : 1;
    const trapSlow=S.getPlayerTrapSlow();
    const overclockMult=S.overclockTimer>0?2:1;
    const upgradeSpd=1+S.playerUpgrades.speedBonus*0.1;
    const speedMult=(S.player.isDashing||S.player.dashMomentum)?2.5:1;
    const totalStep=S.player.speed*speedMult*trapSlow*overclockMult*upgradeSpd*dt*dir;
    // Subdivide large steps to prevent wall clipping
    const maxStep=S.PLAYER_R*0.8;
    const subSteps=Math.max(1, Math.ceil(Math.abs(totalStep)/maxStep));
    const stepPer=totalStep/subSteps;
    let cx=S.player.x, cz=S.player.z;
    for(let s=0;s<subSteps;s++){
      const nx=cx+Math.sin(S.player.angle)*stepPer;
      const nz=cz+Math.cos(S.player.angle)*stepPer;
      const res=resolveCollisions(nx,nz);
      cx=res.x; cz=res.z;
    }
    const moved=(Math.abs(cx-S.player.x)>0.001||Math.abs(cz-S.player.z)>0.001);
    S.player.x=cx; S.player.z=cz;
    if(moved&&!S.player.isDashing){
      S.player.stepTimer-=dt;
      if(S.player.stepTimer<=0){sfxStep();S.player.stepTimer=0.3;}
    }
  }
  if(S.player.iframes>0)S.player.iframes-=dt;

  S.playerLight.position.set(S.player.x,1.5,S.player.z);
  S.playerLight.intensity=S.player.isDashing?1.5:1.0;
  S.playerLight.color.setHex(S.player.isDashing?0xff6600:S.LIGHT);
}

// ── Camera (over-the-shoulder FPS hybrid) ─────────────────────
S.smoothCamDist = 1.4;
export function updateCamera(){
  const maxDist=S.player.isDashing?1.8:1.4; // close behind — enough to peek corners
  const camH=1.9;    // slightly elevated eye line
  const lookH=1.2;   // look slightly downward for depth
  const bx=-Math.sin(S.player.angle);
  const bz=-Math.cos(S.player.angle);
  // Step back from player, stop before hitting a wall
  let safeDist=0.3;
  for(let i=1;i<=8;i++){
    const t=maxDist*(i/8);
    if(isWall(Math.round((S.player.z+bz*t)/S.CELL),Math.round((S.player.x+bx*t)/S.CELL))) break;
    safeDist=t;
  }
  S.smoothCamDist+=(safeDist-S.smoothCamDist)*0.35;
  const hopOff=S.player.hopY||0;
  S.camera.position.set(
    S.player.x+bx*S.smoothCamDist,
    camH+hopOff,
    S.player.z+bz*S.smoothCamDist
  );
  S.camera.lookAt(
    S.player.x+Math.sin(S.player.angle)*3,
    lookH+hopOff,
    S.player.z+Math.cos(S.player.angle)*3
  );
  S.camera.fov+=((S.player.isDashing?82:72)-S.camera.fov)*0.15;
  S.camera.updateProjectionMatrix();
}

