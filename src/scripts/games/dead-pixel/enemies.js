// DEAD_PIXEL.EXE — Enemy spawning, death effects, AI and the player's death.
import { THREE } from './three-compat.js';
import { S } from './state.js';
import { getRunScore, insertScore, isHighScore, renderScoreTable, showInitialsEntry } from './leaderboard.js';
import { fmtTime, getRunElapsed, recordSplit } from './timer.js';
import { getLevelConfig } from './level-config.js';
import { sfxBlockerPulse, sfxBossHit, sfxDeath, sfxHit, sfxTeleport, sfxTeleportWarn, stopDrone, tone } from './audio.js';
import { ps1mat } from './render.js';
import { makeBlockerGeo, makePatrolGeo, makeSprinterGeo, makeStalkerGeo } from './world.js';
import { triggerShake } from './effects.js';
import { canMoveToEnemy, cw, showMsg, showScreen, updateHUD } from './hud.js';
import { setTouchControls } from './flow.js';

// Functions that earlier modules call (registered first; declarations are hoisted).
S.killEnemy = killEnemy;

// ── Spawn a replacement enemy at a safe distance from the player ──
function spawnEnemy(){
  const cfg = getLevelConfig(S.currentLevel);
  const MIN_DIST = 8; // min cells from player
  // Collect all walkable cells far from player
  const pc = Math.round(S.player.x / S.CELL), pr = Math.round(S.player.z / S.CELL);
  const candidates = [];
  for(let r=1; r<S.MH-1; r++) for(let c=1; c<S.MW-1; c++){
    if(S.MAZE[r][c]!==0) continue;
    const d = Math.abs(r-pr)+Math.abs(c-pc);
    if(d >= MIN_DIST) candidates.push([r,c]);
  }
  if(!candidates.length) return; // no valid spot
  const [sr, sc] = candidates[Math.floor(Math.random()*candidates.length)];

  // Pick random type appropriate for current level
  let etype = S.ETYPE_PATROL;
  const roll = Math.random();
  if(S.currentLevel>=5 && roll<0.2) etype = S.ETYPE_BLOCKER;
  else if(S.currentLevel>=4 && roll<0.45) etype = S.ETYPE_SPRINTER;
  else if(S.currentLevel>=2 && roll<0.5) etype = S.ETYPE_STALKER;

  const stalkerGeo = makeStalkerGeo(0.55);
  const sprinterGeo = makeSprinterGeo(0.5);
  const blockerGeo = makeBlockerGeo(0.9);
  const eGeoSpawn = makePatrolGeo(0.5);
  const typeConfig = {
    [S.ETYPE_PATROL]:  { geo:eGeoSpawn,    color:0xcc22ff, emissive:0x550088, auraColor:0xdd44ff, lightColor:0xcc44ff, scale:1 },
    [S.ETYPE_STALKER]: { geo:stalkerGeo,   color:0x2244aa, emissive:0x112244, auraColor:0x3366cc, lightColor:0x2244aa, scale:0.9 },
    [S.ETYPE_SPRINTER]:{ geo:sprinterGeo,  color:0xff8800, emissive:0x884400, auraColor:0xffaa44, lightColor:0xff8800, scale:0.85 },
    [S.ETYPE_BLOCKER]: { geo:blockerGeo,   color:0xff2222, emissive:0x880000, auraColor:0xff4444, lightColor:0xff2222, scale:1.1 },
  }[etype];

  const mat = ps1mat(new THREE.MeshLambertMaterial({ color:typeConfig.color, emissive:typeConfig.emissive }));
  const mesh = new THREE.Mesh(typeConfig.geo, mat);
  mesh.position.set(sc*S.CELL, S.WALL_H/2, sr*S.CELL);
  mesh.scale.setScalar(typeConfig.scale);
  const auraGeo = new THREE.RingGeometry(0.8, 0.85, 8);
  const auraMat = new THREE.MeshBasicMaterial({ color:typeConfig.auraColor, transparent:true, opacity:etype===S.ETYPE_STALKER?0.05:0.2, side:THREE.DoubleSide });
  const aura = new THREE.Mesh(auraGeo, auraMat);
  aura.rotation.x = -Math.PI/2; aura.position.copy(mesh.position); aura.position.y=0.05;
  const light = new THREE.PointLight(typeConfig.lightColor, etype===S.ETYPE_STALKER?0.15:0.5, 6);
  light.position.copy(mesh.position);
  S.world.add(mesh); S.world.add(light); S.world.add(aura);

  const patrol = [[sr,sc]];
  if(etype!==S.ETYPE_BLOCKER){
    let ppr=sr, ppc=sc;
    for(let s=0;s<3;s++){
      const cands=[];
      for(let dr=-4;dr<=4;dr+=2) for(let dc=-4;dc<=4;dc+=2){
        const nr=ppr+dr, nc=ppc+dc;
        if(nr>0&&nr<S.MH-1&&nc>0&&nc<S.MW-1&&S.MAZE[nr]?.[nc]===0) cands.push([nr,nc]);
      }
      if(cands.length){ const ch=cands[Math.floor(Math.random()*cands.length)]; patrol.push(ch); ppr=ch[0]; ppc=ch[1]; }
    }
  }

  S.enemies.push({
    mesh, light, aura, type:etype,
    speed:(etype===S.ETYPE_SPRINTER?cfg.enemySpeed*1.8:etype===S.ETYPE_STALKER?cfg.enemySpeed*0.7:cfg.enemySpeed)+Math.random()*0.5,
    patrolIdx:0, patrol, chasing:false,
    chaseRange:etype===S.ETYPE_STALKER?cfg.enemyChaseRange*2:etype===S.ETYPE_BLOCKER?0:cfg.enemyChaseRange,
    dmg:cfg.enemyDmg, stunTimer:0, chaseTimer:0, chaseDuration:0, teleportCooldown:0, aoeCooldown:3,
    baseColor:typeConfig.color, baseEmissive:typeConfig.emissive, baseLightColor:typeConfig.lightColor, baseAuraColor:typeConfig.auraColor,
  });
}

// ── Death particles ───────────────────────────────────────
S.deathParticles = [];

export function updateDeathParticles(dt){
  for(let i = S.deathParticles.length - 1; i >= 0; i--){
    const p = S.deathParticles[i];
    p.life -= dt;
    if(p.life <= 0){
      S.world.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      S.deathParticles.splice(i, 1);
      continue;
    }
    p.vy -= 12 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mesh.rotation.x += p.spin * dt;
    p.mesh.rotation.y += p.spin * 1.3 * dt;
    const t = p.life / p.maxLife;
    p.mesh.material.opacity = t;
    p.mesh.scale.setScalar(Math.max(t, 0.2));
    if(p.mesh.position.y < 0.05){
      p.mesh.position.y = 0.05;
      p.vy = Math.abs(p.vy) * 0.3;
      p.vx *= 0.7;
      p.vz *= 0.7;
    }
  }
}

// ── Kill enemy helper (death animation + schedule respawn) ─
export function killEnemy(e){
  tone(200,'sawtooth',.15,.1); tone(400,'sine',.1,.06,.02); tone(100,'square',.2,.08,.04);

  const deathX = e.mesh.position.x;
  const deathY = e.mesh.position.y;
  const deathZ = e.mesh.position.z;
  const deathColor = e.baseColor || 0xcc22ff;

  // Flash white and expand
  if(e.mesh.material){
    e.mesh.material.color.setHex(0xffffff);
    e.mesh.material.emissive.setHex(0xffffff);
    e.mesh.material.transparent = true;
  }
  e.light.color.setHex(0xffffff);
  e.light.intensity = 3.0;

  const startScale = e.mesh.scale.x;
  let expandT = 0;
  const expandInterval = setInterval(() => {
    expandT += 16;
    const t = expandT / 200;
    if(t >= 1){
      clearInterval(expandInterval);
      e.mesh.visible = false; e.light.visible = false; e.aura.visible = false;
      e.stunTimer = 99999; e.mesh.position.set(-999, 0, -999);
    } else {
      const s = startScale * (1 + t * 1.5);
      e.mesh.scale.setScalar(s);
      if(e.mesh.material) e.mesh.material.opacity = 1 - t;
      e.light.intensity = 3.0 * (1 - t);
    }
  }, 16);

  // Spawn death particles
  const numParts = 8 + Math.floor(Math.random() * 6);
  for(let i = 0; i < numParts; i++){
    const pGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const pColor = Math.random() > 0.5 ? deathColor : 0xffffff;
    const pMat = new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: 1.0 });
    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.position.set(deathX, deathY, deathZ);
    S.world.add(pMesh);
    const angle = Math.random() * Math.PI * 2;
    const upAngle = (Math.random() - 0.3) * Math.PI;
    const speed = 3 + Math.random() * 5;
    S.deathParticles.push({
      mesh: pMesh,
      vx: Math.cos(angle) * Math.cos(upAngle) * speed,
      vy: Math.sin(upAngle) * speed + 2,
      vz: Math.sin(angle) * Math.cos(upAngle) * speed,
      life: 0.6 + Math.random() * 0.4,
      maxLife: 0.6 + Math.random() * 0.4,
      spin: (Math.random() - 0.5) * 15,
    });
  }

  // Flash point light at death position
  const flashLight = new THREE.PointLight(deathColor, 2.0, 8);
  flashLight.position.set(deathX, deathY, deathZ);
  S.world.add(flashLight);
  let flashT = 0;
  const flashInterval = setInterval(() => {
    flashT += 16;
    flashLight.intensity = 2.0 * Math.max(0, 1 - flashT / 300);
    if(flashT >= 300){
      clearInterval(flashInterval);
      S.world.remove(flashLight);
      flashLight.dispose();
    }
  }, 16);

  // Respawn a replacement after 4-7 seconds
  setTimeout(() => { if(S.gState === 'playing') spawnEnemy(); }, 4000 + Math.random() * 3000);
}

// ── Update enemies ────────────────────────────────────────
export function updateEnemies(dt){
  if (S.terminalOpen) return; // freeze enemies while reading terminal

  S.enemies.forEach(e=>{
    // Stunned enemies just spin
    if(e.stunTimer>0){
      e.stunTimer-=dt;
      e.mesh.rotation.x+=dt*8;
      e.mesh.rotation.y+=dt*10;
      e.mesh.material.color.setHex(0xffee00);
      e.mesh.material.emissive.setHex(0x887700);
      e.light.color.setHex(0xffee00);
      e.light.intensity=0.3+Math.sin(Date.now()*0.02)*0.2;
      e.aura.material.color.setHex(0xffee00);
      e.light.position.copy(e.mesh.position);
      e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);
      return;
    }
    // Reset to type-specific colors
    e.mesh.material.color.setHex(e.baseColor);
    e.mesh.material.emissive.setHex(e.baseEmissive);
    e.light.color.setHex(e.baseLightColor);
    e.aura.material.color.setHex(e.baseAuraColor);

    const ex=e.mesh.position.x, ez=e.mesh.position.z;
    const dx=S.player.x-ex, dz=S.player.z-ez;
    const dist=Math.sqrt(dx*dx+dz*dz);

    // BLOCKER — stationary, AOE pulse
    if(e.type===S.ETYPE_BLOCKER){
      e.chasing=false;
      e.mesh.rotation.y+=dt*1.5;
      e.aura.material.opacity=0.25+Math.sin(Date.now()*0.008)*0.15;
      const aPulse=1+Math.sin(Date.now()*0.006)*0.2;
      e.aura.scale.set(aPulse,1,aPulse);
      e.light.intensity=0.6+Math.sin(Date.now()*0.01)*0.3;
      e.aoeCooldown-=dt;
      if(e.aoeCooldown<=0){
        e.aoeCooldown=3;
        sfxBlockerPulse();
        // Damage player if in range
        if(dist<2.5&&S.player.iframes<=0&&!S.player.isDashing&&!S.godMode&&S.invincibleTimer<=0){
          S.player.iframes=1.5;
          const dmg=Math.floor(e.dmg*0.6);
          S.player.hp=Math.max(0,S.player.hp-dmg);
          sfxHit(); triggerShake(5,0.2);
          showMsg('BLOCKER PULSE — INTEGRITY DAMAGED');
          updateHUD();
          if(S.player.hp<=0){ triggerDeath(); }
        }
      }
      e.light.position.copy(e.mesh.position);
      e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);
      return;
    }

    // Chase detection
    e.chasing = dist < e.chaseRange;

    // SPRINTER — gives up chase after 4s
    if(e.type===S.ETYPE_SPRINTER){
      if(e.chasing) { e.chaseTimer+=dt; if(e.chaseTimer>4) { e.chasing=false; e.chaseTimer=0; } }
      else { e.chaseTimer=Math.max(0,e.chaseTimer-dt*0.5); }
    }

    // STALKER — dim aura when patrolling
    if(e.type===S.ETYPE_STALKER){
      e.aura.material.opacity=e.chasing?0.2:0.02;
      e.light.intensity=e.chasing?0.5:0.05;
    }

    // Track chase duration for teleport (Lv5+)
    if(e.chasing) e.chaseDuration+=dt; else e.chaseDuration=0;
    if(e.teleportCooldown>0) e.teleportCooldown-=dt;

    // TELEPORT — enemies Lv5+ that chase >5s can warp
    if(S.currentLevel>=5 && e.chasing && e.chaseDuration>5 && e.teleportCooldown<=0 && e.type!==S.ETYPE_BLOCKER){
      // Find a floor cell 4-6 cells from player (not adjacent)
      const pr=Math.round(S.player.z/S.CELL), pc=Math.round(S.player.x/S.CELL);
      const candidates=[];
      for(let dr=-6;dr<=6;dr++) for(let dc=-6;dc<=6;dc++){
        const nr=pr+dr, nc=pc+dc;
        const md=Math.abs(dr)+Math.abs(dc);
        if(md>=4 && md<=6 && nr>0 && nr<S.MH-1 && nc>0 && nc<S.MW-1 && S.MAZE[nr]?.[nc]===0){
          candidates.push([nr,nc]);
        }
      }
      if(candidates.length>0){
        sfxTeleportWarn();
        // Flash enemy white briefly
        e.mesh.material.color.setHex(0xffffff);
        e.mesh.material.emissive.setHex(0xffffff);
        setTimeout(()=>{
          if(!e.mesh) return;
          const [tr,tc]=candidates[Math.floor(Math.random()*candidates.length)];
          e.mesh.position.set(tc*S.CELL, S.WALL_H/2, tr*S.CELL);
          e.light.position.copy(e.mesh.position);
          e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);
          sfxTeleport();
        }, 500);
        e.teleportCooldown=12;
        e.chaseDuration=0;
      }
    }

    let tx,tz;
    if(e.chasing){
      tx=S.player.x; tz=S.player.z;
    } else {
      const pt=e.patrol[e.patrolIdx];
      const pw=cw(pt[0],pt[1]);
      tx=pw.x; tz=pw.z;
      if(Math.abs(ex-tx)<0.35&&Math.abs(ez-tz)<0.35){
        e.patrolIdx=(e.patrolIdx+1)%e.patrol.length;
      }
    }

    const len=Math.sqrt((tx-ex)**2+(tz-ez)**2);
    if(len>0.1){
      const spd=e.chasing?e.speed*1.55:e.speed;
      const mnx=ex+(tx-ex)/len*spd*dt;
      const mnz=ez+(tz-ez)/len*spd*dt;
      if(canMoveToEnemy(mnx,ez))e.mesh.position.x=mnx;
      if(canMoveToEnemy(ex,mnz))e.mesh.position.z=mnz;
    }
    e.light.position.copy(e.mesh.position);
    e.aura.position.set(e.mesh.position.x,0.05,e.mesh.position.z);

    e.mesh.rotation.x+=dt*(e.chasing?4.0:1.8);
    e.mesh.rotation.y+=dt*(e.chasing?5.0:2.2);
    if(e.type!==S.ETYPE_STALKER){
      e.light.intensity=e.chasing?0.8+Math.sin(Date.now()*0.012)*0.4:0.4;
    }
    const aPulse=1+Math.sin(Date.now()*0.006)*0.15;
    e.aura.scale.set(aPulse,1,aPulse);
    if(e.type!==S.ETYPE_STALKER){
      e.aura.material.opacity=e.chasing?0.35:0.15;
    }

    // Damage — 1 second warning flash before HP is taken
    const cdist=Math.sqrt((S.player.x-e.mesh.position.x)**2+(S.player.z-e.mesh.position.z)**2);
    if(cdist<1.1&&S.player.iframes<=0&&!S.player.isDashing&&!S.godMode&&S.invincibleTimer<=0){
      S.player.iframes=2.8;
      const dmg = e.dmg;
      S.player.hp=Math.max(0,S.player.hp-dmg);
      sfxHit(); triggerShake(8,0.3);
      showMsg('METRICS DETECTED — INTEGRITY COMPROMISED');
      updateHUD();
      if(S.player.hp<=0){ triggerDeath(); }
    }

    // Boss: take damage when player dashes through
    if(e===S.bossObj && S.player.isDashing && cdist<1.5){
      S.bossHP-=30; sfxBossHit(); triggerShake(6,0.2);
      showMsg('BOSS DAMAGED');
      S.checkBossLootDrop();
    }
  });
}

// ── Trigger death (extracted for reuse) ───────────────────
export function triggerDeath(){
  recordSplit();
  S.gState='dead'; stopDrone(); sfxDeath(); triggerShake(15,0.5);
  setTouchControls(false);
  document.getElementById('go-level').textContent='REACHED DEPTH: '+S.currentLevel+' — '+fmtTime(getRunElapsed());
  const runPts = getRunScore();
  document.getElementById('go-score').textContent='SCORE: '+runPts;
  document.getElementById('go-terminals').textContent='TERMINALS: '+S.visitedTerminals.size+'/'+S.LORE_ENTRIES.length;
  setTimeout(async ()=>{
    showScreen(S.scrGO);
    // Render splits
    const goSplits=document.getElementById('go-splits');
    if(goSplits && S.splits.length){
      let sh='<div style="font-size:9px;letter-spacing:.2em;color:var(--amber);opacity:.5;margin-bottom:4px">— SPLITS —</div>';
      S.splits.forEach(sp=>{
        sh+='<div style="font-size:10px;color:var(--muted)"><span style="color:var(--amber);opacity:.5">LV'+sp.level+'</span> &nbsp; <span style="color:var(--cyan)">'+fmtTime(sp.time)+'</span> <span style="opacity:.35">(+'+fmtTime(sp.levelTime)+')</span></div>';
      });
      goSplits.innerHTML=sh;
    } else if(goSplits) goSplits.innerHTML='';
    const goEntry = document.getElementById('go-entry');
    const goScores = document.getElementById('go-scores');
    const qualifies = await isHighScore(runPts);
    if(qualifies){
      showInitialsEntry(goEntry, async (initials)=>{
        await insertScore(initials, runPts);
        renderScoreTable(goScores, runPts);
      });
      renderScoreTable(goScores);
    } else {
      goEntry.style.display='none';
      renderScoreTable(goScores);
    }
  },600);
}

