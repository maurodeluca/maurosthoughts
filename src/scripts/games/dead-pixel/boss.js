// DEAD_PIXEL.EXE — Boss fights.
import { THREE } from './three-compat.js';
import { S } from './state.js';
import { sfxHit, sfxPickup, sfxUpgrade } from './audio.js';
import { ps1mat } from './render.js';
import { makeMinionGeo } from './world.js';
import { triggerShake } from './effects.js';
import { canMoveToEnemy, showMsg, updateHUD } from './hud.js';
import { triggerDeath } from './enemies.js';

// Functions that earlier modules call (registered first; declarations are hoisted).
S.checkBossLootDrop = checkBossLootDrop;

// ── Boss loot drop on damage thresholds ───────────────────
export function checkBossLootDrop(){
  if(!S.bossObj || S.bossLootDrops >= S.bossLootTotal || S.bossMaxHP <= 0) return;
  // Drop at evenly spaced HP thresholds (e.g. 4 drops → at 75%, 50%, 25%, 0%)
  const nextThreshold = S.bossMaxHP * (1 - (S.bossLootDrops + 1) / S.bossLootTotal);
  if(S.bossHP > nextThreshold) return;
  S.bossLootDrops++;
  const lootType = (S.bossLootDrops % 2 === 1) ? S.PICKUP_REPAIR : S.PICKUP_INVINCIBLE;
  const lootConfigs = {
    [S.PICKUP_REPAIR]:    { geo:new THREE.BoxGeometry(0.4,0.4,0.4), color:0xff4488, emissive:0x441122, label:'REPAIR' },
    [S.PICKUP_INVINCIBLE]:{ geo:new THREE.OctahedronGeometry(0.4,0), color:0xffd700, emissive:0x886600, label:'SHIELD' },
  };
  const lc = lootConfigs[lootType];
  const angle = Math.random() * Math.PI * 2;
  const spread = 1.2 + Math.random() * 0.8;
  const bx = S.bossObj.mesh.position.x + Math.cos(angle) * spread;
  const bz = S.bossObj.mesh.position.z + Math.sin(angle) * spread;
  const lMat = ps1mat(new THREE.MeshLambertMaterial({ color:lc.color, emissive:lc.emissive }));
  const lMesh = new THREE.Mesh(lc.geo, lMat);
  lMesh.position.set(bx, S.WALL_H * 0.4, bz);
  const lLight = new THREE.PointLight(lc.color, 0.6, 5);
  lLight.position.copy(lMesh.position);
  S.world.add(lMesh); S.world.add(lLight);
  S.pickupObjs.push({ mesh:lMesh, light:lLight, type:lootType, collected:false, label:lc.label, r:Math.round(bz/S.CELL), c:Math.round(bx/S.CELL) });
  sfxPickup();
  showMsg('BOSS DROPPED '+lc.label+'!', 2000);
}

// ── Update boss ───────────────────────────────────────────
export function updateBoss(dt){
  if(!S.bossObj || !S.isBossLevel || S.bossHP<=0) {
    // Boss defeated
    if(S.bossObj && S.bossHP<=0){
      S.bossObj.mesh.visible=false; S.bossObj.aura.visible=false; S.bossObj.light.visible=false;
      if(!S.bossObj._defeated){
        S.bossObj._defeated=true;
        showMsg('BOSS DEFEATED — UPGRADE ACQUIRED', 4000);
        sfxUpgrade();
        // Permanent +25 max integrity on every boss kill
        S.playerUpgrades.maxHp+=25;
        S.player.hp=Math.min(S.player.hp+25, 100+S.playerUpgrades.maxHp);
        // Grant random permanent upgrade
        const upgrades=['speedBonus','dashCdBonus','pulseCdBonus'];
        const chosen=upgrades[Math.floor(Math.random()*upgrades.length)];
        switch(chosen){
          case 'speedBonus': S.playerUpgrades.speedBonus+=0.5; showMsg('UPGRADE: +25 MAX INTEGRITY & +SPEED',4000); break;
          case 'dashCdBonus': S.playerUpgrades.dashCdBonus+=0.3; showMsg('UPGRADE: +25 MAX INTEGRITY & -0.3s DASH CD',4000); break;
          case 'pulseCdBonus': S.playerUpgrades.pulseCdBonus+=1; showMsg('UPGRADE: +25 MAX INTEGRITY & -1s PULSE CD',4000); break;
        }
        // Unlock exit immediately
        S.score=S.numFragments;
        if(S.exitMesh){S.exitMesh.material=S.mExitOn.clone();S.exitMesh.material.flatShading=true;}
        if(S.exitLight){S.exitLight.intensity=1.2;S.exitLight.color.setHex(S.ACC);}
        const objEl=document.getElementById('hud-objective');
        if(objEl) objEl.textContent='OBJECTIVE: FIND THE EXIT';
        updateHUD();
      }
    }
    // Clean up minions
    S.bossMinions.forEach(m=>{ m.mesh.visible=false; m.light.visible=false; m.aura.visible=false; });
    S.bossMinions=[];
    return;
  }

  const bx=S.bossObj.mesh.position.x, bz=S.bossObj.mesh.position.z;
  const dx=S.player.x-bx, dz=S.player.z-bz;
  const dist=Math.sqrt(dx*dx+dz*dz);

  S.bossObj.mesh.rotation.y+=dt*2;
  S.bossObj.mesh.rotation.x+=dt*1;
  const pulse=1+Math.sin(Date.now()*0.003)*0.15;
  S.bossObj.aura.scale.set(pulse,1,pulse);
  S.bossObj.light.intensity=0.8+Math.sin(Date.now()*0.005)*0.4;
  // Color flashes based on HP
  const hpRatio=S.bossHP/(100+S.currentLevel*20);
  if(hpRatio<0.3) S.bossObj.mesh.material.emissive.setHex(0xaa0000);

  S.bossAttackCooldown-=dt;
  if(S.bossAttackCooldown<=0 && S.bossPhase==='idle'){
    // Choose attack
    const roll=Math.random();
    if(roll<0.35) S.bossPhase='charge';
    else if(roll<0.65) S.bossPhase='pulse';
    else S.bossPhase='summon';
    S.bossPhaseTimer=0;
    S.bossAttackCooldown=4;
  }

  // CHARGE attack
  if(S.bossPhase==='charge'){
    S.bossPhaseTimer+=dt;
    if(S.bossPhaseTimer<0.5){
      // Wind-up: flash
      S.bossObj.mesh.material.color.setHex(Math.floor(Date.now()/50)%2===0?0xffffff:0xcc0000);
    } else if(S.bossPhaseTimer<2){
      // Rush toward player at 3x speed
      const len=Math.sqrt(dx*dx+dz*dz);
      if(len>0.5){
        const spd=12;
        const mnx=bx+dx/len*spd*dt;
        const mnz=bz+dz/len*spd*dt;
        if(canMoveToEnemy(mnx,bz)) S.bossObj.mesh.position.x=mnx;
        if(canMoveToEnemy(bx,mnz)) S.bossObj.mesh.position.z=mnz;
      }
      S.bossObj.light.position.copy(S.bossObj.mesh.position);
      S.bossObj.aura.position.set(S.bossObj.mesh.position.x,0.05,S.bossObj.mesh.position.z);
      // Damage on contact
      if(dist<1.8 && S.player.iframes<=0 && !S.player.isDashing && !S.godMode && S.invincibleTimer<=0){
        S.player.iframes=2; S.player.hp=Math.max(0,S.player.hp-35); sfxHit(); triggerShake(10,0.3);
        showMsg('BOSS CHARGE HIT!'); updateHUD();
        if(S.player.hp<=0) triggerDeath();
      }
    } else {
      S.bossObj.mesh.material.color.setHex(0xcc0000);
      S.bossPhase='idle';
    }
  }

  // PULSE attack — expanding damage ring
  if(S.bossPhase==='pulse'){
    S.bossPhaseTimer+=dt;
    if(S.bossPhaseTimer<1){
      const radius=S.bossPhaseTimer*8;
      S.bossObj.aura.scale.set(radius,1,radius);
      S.bossObj.aura.material.opacity=0.6-S.bossPhaseTimer*0.4;
      if(dist<radius && dist>radius-1.5 && S.player.iframes<=0 && !S.player.isDashing && !S.godMode && S.invincibleTimer<=0){
        S.player.iframes=2; S.player.hp=Math.max(0,S.player.hp-25); sfxHit(); triggerShake(8,0.2);
        showMsg('BOSS PULSE — FIND COVER!'); updateHUD();
        if(S.player.hp<=0) triggerDeath();
      }
    } else {
      S.bossObj.aura.scale.set(pulse,1,pulse);
      S.bossObj.aura.material.opacity=0.3;
      S.bossPhase='idle';
    }
  }

  // SUMMON attack — spawn 2 minions
  if(S.bossPhase==='summon'){
    S.bossPhaseTimer+=dt;
    if(S.bossPhaseTimer>0.5 && S.bossMinions.length===0){
      showMsg('BOSS SUMMONS MINIONS!');
      for(let i=0;i<2;i++){
        const angle=Math.random()*Math.PI*2;
        const mr=Math.round(S.bossObj.c)+Math.round(Math.sin(angle)*3);
        const mc=Math.round(S.bossObj.r)+Math.round(Math.cos(angle)*3);
        const mGeo=makeMinionGeo(0.35);
        const mMat=ps1mat(new THREE.MeshLambertMaterial({color:0xff4444,emissive:0x440000}));
        const mMesh=new THREE.Mesh(mGeo,mMat);
        mMesh.position.set(mr*S.CELL,S.WALL_H/2,mc*S.CELL);
        const mLight=new THREE.PointLight(0xff4444,0.3,4);
        mLight.position.copy(mMesh.position);
        const mAuraGeo=new THREE.RingGeometry(0.4,0.45,6);
        const mAuraMat=new THREE.MeshBasicMaterial({color:0xff4444,transparent:true,opacity:0.2,side:THREE.DoubleSide});
        const mAura=new THREE.Mesh(mAuraGeo,mAuraMat);
        mAura.rotation.x=-Math.PI/2; mAura.position.copy(mMesh.position); mAura.position.y=0.05;
        S.world.add(mMesh); S.world.add(mLight); S.world.add(mAura);
        S.bossMinions.push({mesh:mMesh,light:mLight,aura:mAura,hp:1,speed:5});
      }
    }
    if(S.bossPhaseTimer>1.5) S.bossPhase='idle';
  }

  // Update minions
  S.bossMinions.forEach(m=>{
    if(m.hp<=0||!m.mesh.visible) return;
    const mdx=S.player.x-m.mesh.position.x, mdz=S.player.z-m.mesh.position.z;
    const mlen=Math.sqrt(mdx*mdx+mdz*mdz);
    if(mlen>0.3){
      const mnx=m.mesh.position.x+mdx/mlen*m.speed*dt;
      const mnz=m.mesh.position.z+mdz/mlen*m.speed*dt;
      if(canMoveToEnemy(mnx,m.mesh.position.z)) m.mesh.position.x=mnx;
      if(canMoveToEnemy(m.mesh.position.x,mnz)) m.mesh.position.z=mnz;
    }
    m.light.position.copy(m.mesh.position);
    m.aura.position.set(m.mesh.position.x,0.05,m.mesh.position.z);
    m.mesh.rotation.y+=dt*6;
    // Minions die from pulse or dash
    if(S.player.isDashing && mlen<1.2){ m.hp=0; m.mesh.visible=false; m.light.visible=false; m.aura.visible=false; }
    // Minions damage player
    if(mlen<0.8 && S.player.iframes<=0 && !S.player.isDashing && !S.godMode && S.invincibleTimer<=0){
      S.player.iframes=1.5; S.player.hp=Math.max(0,S.player.hp-15); sfxHit(); triggerShake(4,0.15);
      m.hp=0; m.mesh.visible=false; m.light.visible=false; m.aura.visible=false;
      updateHUD(); if(S.player.hp<=0) triggerDeath();
    }
  });

  // Player pulse damages boss
  // (handled in pulse section of updatePlayer)
}

