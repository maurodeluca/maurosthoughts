// DEAD_PIXEL.EXE — Renderer, scene, camera, first-person gun, PS1 materials and lights.
import { THREE, createRenderer } from './three-compat.js';
import { S } from './state.js';

// ── Renderer ──────────────────────────────────────────────
S.canvas = document.getElementById('game-canvas');
S.renderer = createRenderer({ canvas: S.canvas, antialias:false });

// ── 3D Gun + Hands (PS1 low-poly, rendered as overlay) ───
S.gunScene = new THREE.Scene();
S.gunCamera = new THREE.PerspectiveCamera(50, S.RW/S.RH, 0.01, 10);
S.gunCamera.position.set(0, 0, 0);
const gunFlash = document.getElementById('gun-flash');

// Gun materials (flat shading, no fog)
const matGunMetal = new THREE.MeshPhongMaterial({color:0x5a5656, flatShading:true, shininess:10});
const matGunDark = new THREE.MeshPhongMaterial({color:0x2a2626, flatShading:true, shininess:5});
const matGunBody = new THREE.MeshPhongMaterial({color:0x262222, flatShading:true, shininess:5});
const matGunAccent = new THREE.MeshPhongMaterial({color:0x8a1a1a, flatShading:true, shininess:8});
const matGunGrip = new THREE.MeshPhongMaterial({color:0x141212, flatShading:true, shininess:3});
const matSkin = new THREE.MeshPhongMaterial({color:0xc4956a, flatShading:true, shininess:5});
const matGlove = new THREE.MeshPhongMaterial({color:0x1a1a1a, flatShading:true, shininess:3});
const matSleeve = new THREE.MeshPhongMaterial({color:0x1e1a1a, flatShading:true, shininess:3});
S.matLED = new THREE.MeshBasicMaterial({color:S.ACC});
const matMuzzle = new THREE.MeshBasicMaterial({color:0xff8800, transparent:true, opacity:0});
const matPipOn = new THREE.MeshBasicMaterial({color:0xff6600});
const matPipOff = new THREE.MeshBasicMaterial({color:0x331100});

// Build the gun group
const gunGroup = new THREE.Group();

// Barrel (octagonal cylinder)
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.04,0.35,6), matGunMetal);
barrel.rotation.x=Math.PI/2; barrel.position.set(0,0,-0.28);
gunGroup.add(barrel);

// Barrel bore (dark inside)
const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.022,0.06,5), matGunDark);
bore.rotation.x=Math.PI/2; bore.position.set(0,0,-0.47);
gunGroup.add(bore);

// Receiver body (box, chunky)
const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.09,0.22), matGunBody);
receiver.position.set(0,-0.01,-0.15);
gunGroup.add(receiver);

// PCB accent strip on receiver
const pcbStrip = new THREE.Mesh(new THREE.BoxGeometry(0.125,0.015,0.18), matGunAccent);
pcbStrip.position.set(0,0.035,-0.15);
gunGroup.add(pcbStrip);

// Scope rail on top
const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03,0.02,0.16), matGunMetal);
rail.position.set(0,0.055,-0.17);
gunGroup.add(rail);

// Trigger guard
const guard = new THREE.Mesh(new THREE.TorusGeometry(0.025,0.006,4,6,Math.PI), matGunMetal);
guard.rotation.x=Math.PI; guard.position.set(0,-0.065,-0.1);
gunGroup.add(guard);

// Grip
const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.14,0.06), matGunGrip);
grip.position.set(0,-0.11,-0.07); grip.rotation.x=0.2;
gunGroup.add(grip);

// Grip texture ridges
for(let i=0;i<4;i++){
  const ridge=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.008,0.065), matGunAccent);
  ridge.position.set(0,-0.06-i*0.03,-0.07); ridge.rotation.x=0.2;
  gunGroup.add(ridge);
}

// LED indicator
const led = new THREE.Mesh(new THREE.BoxGeometry(0.015,0.015,0.015), S.matLED);
led.position.set(0.055,0.02,-0.12);
gunGroup.add(led);

// Muzzle flash (hidden, shown on fire)
const muzzleGeo = new THREE.ConeGeometry(0.08,0.2,5);
const muzzleFlash = new THREE.Mesh(muzzleGeo, matMuzzle);
muzzleFlash.rotation.x=-Math.PI/2; muzzleFlash.position.set(0,0.01,-0.52);
gunGroup.add(muzzleFlash);

// Ammo pips (3 small cubes on side)
const pips=[];
for(let i=0;i<3;i++){
  const pip=new THREE.Mesh(new THREE.BoxGeometry(0.012,0.012,0.012), matPipOn);
  pip.position.set(0.065,0.0-i*0.018,-0.13);
  gunGroup.add(pip); pips.push(pip);
}

// ── RIGHT HAND (trigger hand) ──
const rightHand = new THREE.Group();
// Forearm
const rForearm = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.08,0.18), matSleeve);
rForearm.position.set(0.06,-0.14,0.08); rForearm.rotation.x=0.3;
rightHand.add(rForearm);
// Wrist
const rWrist = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.06,0.06), matSkin);
rWrist.position.set(0.04,-0.12,-0.0); rWrist.rotation.x=0.15;
rightHand.add(rWrist);
// Palm wrapping grip
const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.1,0.07), matGlove);
rPalm.position.set(0.025,-0.09,-0.06); rPalm.rotation.x=0.2;
rightHand.add(rPalm);
// Fingers curled around grip
for(let i=0;i<3;i++){
  const finger=new THREE.Mesh(new THREE.BoxGeometry(0.025,0.03,0.055), matGlove);
  finger.position.set(0.01+i*0.025,-0.15,-0.06); finger.rotation.x=0.6;
  rightHand.add(finger);
}
// Trigger finger
const trigFinger = new THREE.Mesh(new THREE.BoxGeometry(0.02,0.02,0.04), matGlove);
trigFinger.position.set(-0.01,-0.065,-0.1); trigFinger.rotation.x=0.4;
rightHand.add(trigFinger);
// Thumb
const rThumb = new THREE.Mesh(new THREE.BoxGeometry(0.025,0.025,0.05), matGlove);
rThumb.position.set(-0.02,-0.06,-0.04); rThumb.rotation.z=0.4;
rightHand.add(rThumb);
gunGroup.add(rightHand);

// ── LEFT HAND (support hand) ──
const leftHand = new THREE.Group();
// Forearm
const lForearm = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.08,0.22), matSleeve);
lForearm.position.set(-0.07,-0.1,0.04); lForearm.rotation.set(0.2,0,0.15);
leftHand.add(lForearm);
// Wrist
const lWrist = new THREE.Mesh(new THREE.BoxGeometry(0.06,0.055,0.06), matSkin);
lWrist.position.set(-0.05,-0.07,-0.06); lWrist.rotation.set(0.1,0,0.1);
leftHand.add(lWrist);
// Palm under barrel
const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.06,0.08), matGlove);
lPalm.position.set(-0.01,-0.05,-0.2);
leftHand.add(lPalm);
// Fingers wrapping over barrel
for(let i=0;i<3;i++){
  const finger=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.035,0.025), matGlove);
  finger.position.set(-0.02+i*0.025,-0.025,-0.19); finger.rotation.x=-0.5;
  leftHand.add(finger);
}
// Thumb on side
const lThumb = new THREE.Mesh(new THREE.BoxGeometry(0.025,0.025,0.045), matGlove);
lThumb.position.set(-0.06,-0.04,-0.18); lThumb.rotation.z=-0.3;
leftHand.add(lThumb);
gunGroup.add(leftHand);

// Position gun in viewmodel space (bottom-right, DOOM-style)
gunGroup.position.set(0.18,-0.22,-0.45);
gunGroup.rotation.set(0,0,0);
S.gunScene.add(gunGroup);

// Viewmodel lighting
const gunAmbient = new THREE.AmbientLight(0x445544, 1.2);
S.gunScene.add(gunAmbient);
const gunDirLight = new THREE.DirectionalLight(0xaaccaa, 1.0);
gunDirLight.position.set(0.5,1,0.5);
S.gunScene.add(gunDirLight);
const gunPointLight = new THREE.PointLight(0xff8800,0,1.5);
gunPointLight.position.set(0,0,-0.5);
S.gunScene.add(gunPointLight);

let gunFireTimer=0;
let gunBob=0;
let gunRecoil=0;
const crosshairEl=document.getElementById('crosshair');
S.gunReloading = false;
let gunReloadTimer=0;
const GUN_RELOAD_TIME=1.0;
S.GUN_REST = {x:0.18, y:-0.22, z:-0.45};

export function fireGun(){
  gunFireTimer=0.15;
  gunRecoil=1.0;
  matMuzzle.opacity=0.95;
  gunPointLight.intensity=3.0;
  S.matLED.color.setHex(0xff4400);
  gunFlash.style.opacity='1';
  setTimeout(()=>{ gunFlash.style.opacity='0'; },80);
}

export function reloadGun(){
  if(S.gunReloading || S.player.pulseCooldown<=0 && S.player.laserShots>=3) return;
  S.gunReloading=true;
  gunReloadTimer=GUN_RELOAD_TIME;
  S.showMsg('RELOADING...',800);
}

export function updateGun(dt){
  // Reload
  if(S.gunReloading){
    gunReloadTimer-=dt;
    const t=1-gunReloadTimer/GUN_RELOAD_TIME;
    // Reload animation: gun drops down and comes back up
    const dropY = t<0.5 ? -t*0.3 : -(1-t)*0.3;
    const dropRot = t<0.5 ? t*0.6 : (1-t)*0.6;
    gunGroup.position.set(S.GUN_REST.x, S.GUN_REST.y+dropY, S.GUN_REST.z+0.05);
    gunGroup.rotation.set(-dropRot, 0, 0);
    if(gunReloadTimer<=0){
      S.gunReloading=false;
      S.player.laserShots=3;
      S.player.pulseCooldown=0;
      S.matLED.color.setHex(S.ACC);
      S.showMsg('RELOADED',600);
    }
    for(let i=0;i<3;i++) pips[i].material=i<S.player.laserShots?matPipOn:matPipOff;
    return;
  }

  // Recoil
  if(gunFireTimer>0){
    gunFireTimer-=dt;
    gunRecoil*=0.82;
    matMuzzle.opacity=gunFireTimer/0.15;
    gunPointLight.intensity=gunFireTimer/0.15*3;
    if(gunFireTimer<=0){
      matMuzzle.opacity=0;
      gunPointLight.intensity=0;
      S.matLED.color.setHex(S.player.laserShots>0?S.ACC:0xff4400);
    }
  } else {
    gunRecoil*=0.88;
  }

  // Bob when walking
  const moving=S.keys['KeyW']||S.keys['ArrowUp']||S.keys['KeyS']||S.keys['ArrowDown'];
  if(moving && S.gState==='playing') gunBob+=dt*8;
  else gunBob+=dt*2;
  const bobX=Math.sin(gunBob)*0.008*(moving?2:0.5);
  const bobY=Math.sin(gunBob*2)*0.006*(moving?2:0.5);

  gunGroup.position.set(
    S.GUN_REST.x+bobX,
    S.GUN_REST.y+bobY,
    S.GUN_REST.z+gunRecoil*0.08
  );
  gunGroup.rotation.set(
    -gunRecoil*0.15,
    0,
    gunRecoil*0.03
  );

  // Crosshair sway + recoil kick
  if(crosshairEl){
    const chX=bobX*180 + (Math.random()-0.5)*gunRecoil*4;
    const chY=bobY*180 - gunRecoil*18;
    const sc=1 + gunRecoil*0.3;
    crosshairEl.style.transform='translate(calc(-50% + '+chX.toFixed(1)+'px), calc(-50% + '+chY.toFixed(1)+'px)) scale('+sc.toFixed(2)+')';
    crosshairEl.style.opacity=gunRecoil>0.1?'1':'0.7';
  }

  // Ammo pips
  for(let i=0;i<3;i++){
    pips[i].material=i<S.player.laserShots?matPipOn:matPipOff;
  }
}

S.renderer.setSize(S.RW, S.RH, false);
S.renderer.setPixelRatio(1);

S.scene = new THREE.Scene();
S.scene.background = new THREE.Color(0x041a04);
S.scene.fog = new THREE.FogExp2(0x041a04, 0.055);

S.camera = new THREE.PerspectiveCamera(72, S.RW/S.RH, 0.1, 80);

// ── PS1 vertex-snap ───────────────────────────────────────
export function ps1mat(mat) {
  mat.flatShading = true;
  mat.onBeforeCompile = sh => {
    sh.uniforms.snapLevel = { value: S.SNAP };
    sh.vertexShader = 'uniform float snapLevel;\n' + sh.vertexShader;
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 sp = gl_Position;
      sp.xyz /= sp.w;
      sp.xy = floor(sp.xy * snapLevel + 0.5) / snapLevel;
      sp.xyz *= sp.w;
      gl_Position = sp;`
    );
  };
  return mat;
}

// ── Materials ─────────────────────────────────────────────
S.mFloor = ps1mat(new THREE.MeshLambertMaterial({ color:0x0a1e0a, emissive:0x010a01 }));
const mCeil    = ps1mat(new THREE.MeshLambertMaterial({ color:0x0e0b0b }));
S.mWall = ps1mat(new THREE.MeshLambertMaterial({ color:0x0d2a0d, emissive:0x010801 }));
S.mWallB = ps1mat(new THREE.MeshLambertMaterial({ color:0x081808, emissive:0x010601 }));
S.mWallC = ps1mat(new THREE.MeshLambertMaterial({ color:0x0a220a, emissive:0x010701 }));
S.mExitOff = ps1mat(new THREE.MeshLambertMaterial({ color:0x2a2222, emissive:0x120d0d }));
S.mExitOn = ps1mat(new THREE.MeshLambertMaterial({ color:S.ACC, emissive:(S.ACC>>1)&0x7f7f7f }));

// ── Lights (brighter!) ────────────────────────────────────
S.ambientLight = new THREE.AmbientLight(0x1c1414, 1.6);
S.scene.add(S.ambientLight);
const dirL = new THREE.DirectionalLight(0x88aa88, 0.3);
dirL.position.set(2,5,3); S.scene.add(dirL);

// Player light — electric signal glow
S.playerLight = new THREE.PointLight(S.ACC, 1.0, 12);
S.playerLight.position.set(0,1.5,0);
S.scene.add(S.playerLight);

// Brightness boost light (grows with pickups)
S.brightnessLight = new THREE.AmbientLight(0xffffff, 0);
S.scene.add(S.brightnessLight);

// ── World container ───────────────────────────────────────
S.world = new THREE.Group();
S.scene.add(S.world);

// ── Dynamic objects ───────────────────────────────────────
S.exitMesh = null; S.exitLight = null;
S.thoughtObjs = [];
S.enemies = [];
S.particles = [];
S.portalObjs = [];
let gridLines = [];
S.signalRunners = [];
S.skyDomes = [];

S.wallGeo = new THREE.BoxGeometry(S.CELL, S.WALL_H, S.CELL);
S.octGeo = new THREE.OctahedronGeometry(0.38, 0);
S.particleGeo = new THREE.BoxGeometry(0.04, 0.04, 0.04);

