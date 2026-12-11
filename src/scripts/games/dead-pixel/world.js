// DEAD_PIXEL.EXE — Enemy geometry and building the 3D world for the current maze.
import { THREE } from './three-compat.js';
import { S } from './state.js';
import { getLevelConfig } from './level-config.js';
import { sfxBossRoar } from './audio.js';
import { ps1mat } from './render.js';

// ── Enemy geometry builders ───────────────────────────────
// PATROL: Spiked octahedron (two octahedra stacked, second rotated 45°)
export function makePatrolGeo(s){
  s=s||0.6;
  const g1=new THREE.OctahedronGeometry(s, 0);
  const g2=new THREE.OctahedronGeometry(s*0.7, 0);
  // rotate second 45° around Y
  g2.rotateY(Math.PI/4);
  g2.rotateZ(Math.PI/6);
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries([g1,g2]);
  return merged||g1;
}
// STALKER: Flat diamond (two squashed cones tip-to-tip)
export function makeStalkerGeo(s){
  s=s||0.55;
  const top=new THREE.ConeGeometry(s*0.8, s*0.5, 4);
  top.translate(0, s*0.25, 0);
  const bot=new THREE.ConeGeometry(s*0.8, s*0.5, 4);
  bot.rotateX(Math.PI);
  bot.translate(0, -s*0.25, 0);
  bot.rotateY(Math.PI/4);
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries([top,bot]);
  return merged||top;
}
// SPRINTER: Arrow/dart (cone + small box tail)
export function makeSprinterGeo(s){
  s=s||0.5;
  const cone=new THREE.ConeGeometry(s*0.6, s*1.4, 4);
  cone.rotateX(-Math.PI/2);
  const tail=new THREE.BoxGeometry(s*0.35, s*0.35, s*0.4);
  tail.translate(0, 0, s*0.7);
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries([cone,tail]);
  return merged||cone;
}
// BLOCKER: Low-poly torus (capacitor/coil)
export function makeBlockerGeo(s){
  s=s||0.9;
  const torus=new THREE.TorusGeometry(s*0.45, s*0.2, 5, 6);
  return torus;
}
// BOSS: Central sphere + 4 orbiting tetrahedra
function makeBossGeo(s){
  s=s||1.2;
  const core=new THREE.IcosahedronGeometry(s*0.6, 1);
  const parts=[core];
  for(let i=0;i<4;i++){
    const sat=new THREE.TetrahedronGeometry(s*0.3, 0);
    const a=(Math.PI*2/4)*i;
    sat.translate(Math.cos(a)*s*0.85, (i%2===0?0.3:-0.3)*s, Math.sin(a)*s*0.85);
    parts.push(sat);
  }
  const merged=THREE.BufferGeometryUtils.mergeBufferGeometries(parts);
  return merged||core;
}
// MINION: Tiny pyramid
export function makeMinionGeo(s){
  s=s||0.35;
  return new THREE.TetrahedronGeometry(s, 0);
}

const eGeo = makePatrolGeo(0.6);
const particleMats = [
  new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.35 }),
  new THREE.MeshBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.25 }),
  new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, opacity:0.15 }),
];

// ── Build/rebuild world for current maze ──────────────────
export function buildWorld() {
  // Remove old world
  S.scene.remove(S.world);
  S.world = new THREE.Group();
  S.scene.add(S.world);

  S.exitMesh = null; S.exitLight = null;
  S.thoughtObjs = []; S.enemies = []; S.particles = []; S.portalObjs = []; S.signalRunners = []; S.skyDomes = [];

  // Floor
  const floorM = new THREE.Mesh(
    new THREE.PlaneGeometry(S.MW*S.CELL, S.MH*S.CELL, S.MW*2, S.MH*2), S.mFloor
  );
  floorM.rotation.x = -Math.PI/2;
  floorM.position.set((S.MW-1)*S.CELL/2, 0, (S.MH-1)*S.CELL/2);
  S.world.add(floorM);

  // Copper trace grid
  const gridMat = new THREE.LineBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.18 });
  for (let r=0; r<=S.MH; r++) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-S.CELL/2, 0.01, r*S.CELL-S.CELL/2),
      new THREE.Vector3(S.MW*S.CELL-S.CELL/2, 0.01, r*S.CELL-S.CELL/2),
    ]);
    S.world.add(new THREE.Line(geo, gridMat));
  }
  for (let c=0; c<=S.MW; c++) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(c*S.CELL-S.CELL/2, 0.01, -S.CELL/2),
      new THREE.Vector3(c*S.CELL-S.CELL/2, 0.01, S.MH*S.CELL-S.CELL/2),
    ]);
    S.world.add(new THREE.Line(geo, gridMat));
  }

  // Circuit board floor traces — copper lines following corridors
  const traceMat = new THREE.LineBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.4 });
  const traceMatDim = new THREE.LineBasicMaterial({ color:0xe8c020, transparent:true, opacity:0.12 });
  const tracePoints = [], tracePointsDim = [];
  const juncGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.04, 8);
  const juncMat = new THREE.MeshBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.5 });
  for(let r=1;r<S.MH-1;r++) for(let c=1;c<S.MW-1;c++){
    if(S.MAZE[r][c]===1) continue;
    const cx=c*S.CELL, cz=r*S.CELL;
    let openN=0;
    if(S.MAZE[r-1]?.[c]!==1) openN++;
    if(S.MAZE[r+1]?.[c]!==1) openN++;
    if(S.MAZE[r]?.[c-1]!==1) openN++;
    if(S.MAZE[r]?.[c+1]!==1) openN++;
    if(c+1<S.MW-1 && S.MAZE[r][c+1]!==1){
      tracePoints.push(new THREE.Vector3(cx,0.015,cz), new THREE.Vector3((c+1)*S.CELL,0.015,cz));
      tracePointsDim.push(new THREE.Vector3(cx,0.015,cz+0.2), new THREE.Vector3((c+1)*S.CELL,0.015,cz+0.2));
    }
    if(r+1<S.MH-1 && S.MAZE[r+1][c]!==1){
      tracePoints.push(new THREE.Vector3(cx,0.015,cz), new THREE.Vector3(cx,0.015,(r+1)*S.CELL));
      tracePointsDim.push(new THREE.Vector3(cx+0.2,0.015,cz), new THREE.Vector3(cx+0.2,0.015,(r+1)*S.CELL));
    }
    if(openN>=3){
      const junc=new THREE.Mesh(juncGeo,juncMat);
      junc.position.set(cx,0.02,cz);
      S.world.add(junc);
    }
  }
  if(tracePoints.length){
    S.world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tracePoints), traceMat));
    S.world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tracePointsDim), traceMatDim));
  }

  // SMD components on wall bases — resistors and capacitors
  const smdGeo = new THREE.BoxGeometry(0.3, 0.08, 0.15);
  const smdColors = [0x1a1a2a, 0x2a1a1a, 0x1a2a1a, 0x2a2a1a];
  const smdBandGeo = new THREE.BoxGeometry(0.06, 0.09, 0.16);
  for(let r=2;r<S.MH-2;r+=2) for(let c=2;c<S.MW-2;c+=2){
    if(S.MAZE[r][c]!==1||Math.random()>0.15) continue;
    const sides=[];
    if(S.MAZE[r-1]?.[c]===0) sides.push([0,-1]);
    if(S.MAZE[r+1]?.[c]===0) sides.push([0,1]);
    if(S.MAZE[r]?.[c-1]===0) sides.push([-1,0]);
    if(S.MAZE[r]?.[c+1]===0) sides.push([1,0]);
    if(!sides.length) continue;
    const [fdx,fdz]=sides[Math.floor(Math.random()*sides.length)];
    const smdMat=new THREE.MeshLambertMaterial({color:smdColors[Math.floor(Math.random()*smdColors.length)]});
    const smd=new THREE.Mesh(smdGeo,smdMat);
    smd.position.set(c*S.CELL+fdx*S.CELL*0.44,0.04,r*S.CELL+fdz*S.CELL*0.44);
    if(fdx!==0) smd.rotation.y=Math.PI/2;
    S.world.add(smd);
    const bandCol=Math.random()>0.5?S.ACC2:S.ACC;
    const bMat=new THREE.MeshBasicMaterial({color:bandCol,transparent:true,opacity:0.5});
    const band=new THREE.Mesh(smdBandGeo,bMat);
    band.position.copy(smd.position); band.position.y+=0.01;
    S.world.add(band);
  }

  // No ceiling — open sky dome visible from everywhere

  // Surreal sky dome — one massive dome spanning the entire map
  const skyColors = [0x0a0028, 0x001a2a, 0x1a0020, 0x00180a, 0x0d0030];
  const nebulaColors = [0x4400aa, 0x00aacc, 0xcc2288, 0x22cc88, 0xaa6600];
  const mapCX = (S.MW-1)*S.CELL/2;
  const mapCZ = (S.MH-1)*S.CELL/2;
  const domeRadius = Math.max(S.MW, S.MH) * S.CELL * 0.7;
  const domeY = S.WALL_H + 0.5;

  // Dome shell — huge inverted hemisphere
  const domeGeo = new THREE.SphereGeometry(domeRadius, 32, 20, 0, Math.PI*2, 0, Math.PI*0.55);
  const domeMat = new THREE.MeshBasicMaterial({
    color: 0x060020, side: THREE.BackSide, transparent: true, opacity: 0.9
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.set(mapCX, domeY, mapCZ);
  S.world.add(dome);

  // Stars — hundreds of scattered points across the sky
  const starGroup = new THREE.Group();
  starGroup.position.set(mapCX, domeY, mapCZ);
  const starGeo = new THREE.SphereGeometry(0.06, 4, 4);
  const numStars = 200 + Math.floor(Math.random() * 100);
  for(let s = 0; s < numStars; s++){
    const phi = Math.random() * Math.PI * 0.5;
    const theta = Math.random() * Math.PI * 2;
    const rad = domeRadius * (0.75 + Math.random() * 0.2);
    const sx = rad * Math.sin(phi) * Math.cos(theta);
    const sy = rad * Math.cos(phi);
    const sz = rad * Math.sin(phi) * Math.sin(theta);
    const bright = Math.random();
    const starCol = bright > 0.7 ? 0xffffff : bright > 0.4 ? 0xaaccff : 0x6688aa;
    const sMat = new THREE.MeshBasicMaterial({ color: starCol, transparent: true, opacity: 0.3 + bright * 0.6 });
    const star = new THREE.Mesh(starGeo, sMat);
    star.position.set(sx, sy, sz);
    starGroup.add(star);
  }
  S.world.add(starGroup);

  // Nebula rings — large tilted glowing rings
  const nebulaGroup = new THREE.Group();
  nebulaGroup.position.set(mapCX, domeY, mapCZ);
  const numRings = 5 + Math.floor(Math.random() * 4);
  for(let n = 0; n < numRings; n++){
    const nRad = domeRadius * (0.2 + Math.random() * 0.45);
    const nCol = nebulaColors[n % nebulaColors.length];
    const ringGeo = new THREE.TorusGeometry(nRad, 0.15 + Math.random() * 0.2, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: nCol, transparent: true, opacity: 0.1 + Math.random() * 0.08 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.random() * Math.PI;
    ring.rotation.y = Math.random() * Math.PI;
    ring.rotation.z = Math.random() * Math.PI * 0.3;
    nebulaGroup.add(ring);
  }
  S.world.add(nebulaGroup);

  // Energy core — large pulsing orb at the apex
  const coreGeo = new THREE.IcosahedronGeometry(domeRadius * 0.04, 2);
  const coreCol = 0xcc2288;
  const coreMat = new THREE.MeshBasicMaterial({ color: coreCol, transparent: true, opacity: 0.5 });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.set(mapCX, domeY + domeRadius * 0.4, mapCZ);
  S.world.add(core);

  // Core glow light
  const coreLight = new THREE.PointLight(coreCol, 0.5, domeRadius);
  coreLight.position.copy(core.position);
  S.world.add(coreLight);

  // Orbital motes — bright dots circling the core
  const moteGroup = new THREE.Group();
  moteGroup.position.copy(core.position);
  const moteGeo = new THREE.SphereGeometry(0.12, 6, 6);
  const numMotes = 10 + Math.floor(Math.random() * 6);
  for(let m = 0; m < numMotes; m++){
    const mRad = domeRadius * (0.06 + Math.random() * 0.1);
    const mAngle = (m / numMotes) * Math.PI * 2;
    const mMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    const mote = new THREE.Mesh(moteGeo, mMat);
    mote.position.set(Math.cos(mAngle) * mRad, Math.sin(mAngle * 0.5) * mRad * 0.3, Math.sin(mAngle) * mRad);
    moteGroup.add(mote);
  }
  S.world.add(moteGroup);

  S.skyDomes.push({ dome, starGroup, nebulaGroup, core, coreMat, coreLight, moteGroup, ri: 0 });

  // Per-room rim light rings at ceiling openings
  const rooms_sky = S.MAZE._rooms || [];
  rooms_sky.forEach((rm) => {
    const rimGeo = new THREE.TorusGeometry(Math.min(rm.w, rm.h) * S.CELL * 0.45, 0.05, 8, 24);
    const rimMat = new THREE.MeshBasicMaterial({ color: S.ACC2, transparent: true, opacity: 0.35 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(rm.centerC * S.CELL, S.WALL_H + 0.02, rm.centerR * S.CELL);
    S.world.add(rim);
  });

  // Walls & exit
  const wallTraceMat = new THREE.LineBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.22 });
  const wallTraceMatBright = new THREE.LineBasicMaterial({ color:0xe8c020, transparent:true, opacity:0.35 });
  const wallEtchMat = new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.06, side:THREE.DoubleSide });
  const chipPinGeo = new THREE.BoxGeometry(0.1, 0.25, 0.05);
  const chipPinMat = new THREE.MeshLambertMaterial({ color:0xaaaaaa, emissive:0x333333 });
  const capGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.22, 6);
  const capMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x1a2a4a, emissive:0x050a15 }));
  const capTopMat = new THREE.MeshBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.5 });
  const statusLedGeo = new THREE.SphereGeometry(0.04, 6, 6);

  for (let r=0;r<S.MH;r++) for (let c=0;c<S.MW;c++) {
    const v = S.MAZE[r][c];
    if (v===1) {
      const pick = (r+c)%5;
      const m = pick===0 ? S.mWallB : pick<3 ? S.mWall : S.mWallC;
      const w = new THREE.Mesh(S.wallGeo, m);
      w.position.set(c*S.CELL, S.WALL_H/2, r*S.CELL);
      S.world.add(w);

      // Copper trace strip along top edge
      if (Math.random()<0.12) {
        const stripGeo = new THREE.BoxGeometry(S.CELL+0.02, 0.05, S.CELL+0.02);
        const stripMat = new THREE.MeshBasicMaterial({
          color: Math.random()>0.5 ? S.ACC2 : S.ACC,
          transparent:true, opacity:0.3
        });
        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.set(c*S.CELL, S.WALL_H*0.95, r*S.CELL);
        S.world.add(strip);
      }

      // === Wall face decorations ===
      // Check which sides face a corridor
      const faces = [];
      if (r>0 && S.MAZE[r-1]?.[c]!==1) faces.push({nx:0,nz:-1,ax:1,az:0});   // -Z face
      if (r<S.MH-1 && S.MAZE[r+1]?.[c]!==1) faces.push({nx:0,nz:1,ax:1,az:0}); // +Z face
      if (c>0 && S.MAZE[r]?.[c-1]!==1) faces.push({nx:-1,nz:0,ax:0,az:1});   // -X face
      if (c<S.MW-1 && S.MAZE[r]?.[c+1]!==1) faces.push({nx:1,nz:0,ax:0,az:1}); // +X face

      faces.forEach(f => {
        const wx = c*S.CELL + f.nx*S.CELL*0.502;
        const wz = r*S.CELL + f.nz*S.CELL*0.502;

        // Vertical copper traces running up the wall face (2-3 per face)
        const numTraces = 1 + Math.floor(Math.random()*3);
        for(let t=0; t<numTraces; t++){
          const offset = (t-numTraces/2+0.5)*0.6;
          const traceX = wx + f.ax*offset;
          const traceZ = wz + f.az*offset;
          const h1 = Math.random()*S.WALL_H*0.2;
          const h2 = S.WALL_H*0.4 + Math.random()*S.WALL_H*0.55;
          const pts = [new THREE.Vector3(traceX,h1,traceZ), new THREE.Vector3(traceX,h2,traceZ)];
          const tMat = Math.random()>0.7 ? wallTraceMatBright : wallTraceMat;
          S.world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), tMat));
          // Horizontal trace stub at top
          if(Math.random()>0.5){
            const stubLen = 0.3+Math.random()*0.5;
            const stubDir = Math.random()>0.5?1:-1;
            const sPts=[
              new THREE.Vector3(traceX,h2,traceZ),
              new THREE.Vector3(traceX+f.ax*stubLen*stubDir,h2,traceZ+f.az*stubLen*stubDir),
            ];
            S.world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(sPts), wallTraceMat));
          }
          // Solder point at trace end
          if(Math.random()>0.6){
            const dotGeo = new THREE.CircleGeometry(0.05,6);
            const dotM = new THREE.MeshBasicMaterial({color:S.ACC2,transparent:true,opacity:0.4,side:THREE.DoubleSide});
            const dot = new THREE.Mesh(dotGeo,dotM);
            dot.position.set(traceX,h2,traceZ);
            dot.lookAt(traceX-f.nx,h2,traceZ-f.nz);
            S.world.add(dot);
          }
        }

        // DIP chip pin rows (sparse — ~12% of faces)
        if(Math.random()<0.12){
          const chipY = S.WALL_H*0.3+Math.random()*S.WALL_H*0.3;
          const pinCount = 3+Math.floor(Math.random()*4);
          const pinSpacing = 0.22;
          for(let p=0;p<pinCount;p++){
            const off = (p-pinCount/2+0.5)*pinSpacing;
            const pin = new THREE.Mesh(chipPinGeo, chipPinMat);
            pin.position.set(wx+f.ax*off, chipY, wz+f.az*off);
            S.world.add(pin);
          }
          // IC body between pins
          const bodyW = pinCount*pinSpacing;
          const bodyGeo = new THREE.BoxGeometry(
            f.ax?bodyW:0.04, 0.35, f.az?bodyW:0.04
          );
          const bodyMat = ps1mat(new THREE.MeshLambertMaterial({color:0x0a0a12,emissive:0x030308}));
          const body = new THREE.Mesh(bodyGeo,bodyMat);
          body.position.set(wx, chipY+0.05, wz);
          S.world.add(body);
        }

        // Wall capacitor (electrolytic style — ~8% of faces)
        if(Math.random()<0.08){
          const capY = 0.3+Math.random()*S.WALL_H*0.5;
          const capOff = (Math.random()-0.5)*0.8;
          const cap = new THREE.Mesh(capGeo, capMat);
          cap.position.set(wx+f.ax*capOff, capY, wz+f.az*capOff);
          S.world.add(cap);
          // Metallic top stripe
          const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.085,0.085,0.03,6),capTopMat);
          capTop.position.set(wx+f.ax*capOff, capY+0.12, wz+f.az*capOff);
          S.world.add(capTop);
        }

        // Etched silkscreen text markers (reference designators)
        if(Math.random()<0.1){
          const labelGeo = new THREE.PlaneGeometry(0.5,0.15);
          const label = new THREE.Mesh(labelGeo, wallEtchMat);
          const ly = S.WALL_H*0.15+Math.random()*S.WALL_H*0.6;
          label.position.set(wx, ly, wz);
          label.lookAt(wx-f.nx, ly, wz-f.nz);
          S.world.add(label);
          // Second thinner line below (like R12, C34 text)
          const l2Geo = new THREE.PlaneGeometry(0.3,0.08);
          const l2 = new THREE.Mesh(l2Geo, wallEtchMat);
          l2.position.set(wx, ly-0.15, wz);
          l2.lookAt(wx-f.nx, ly-0.15, wz-f.nz);
          S.world.add(l2);
        }

        // Blinking status LED pair (tiny colored dots — ~10% of faces)
        if(Math.random()<0.1){
          const ledY = S.WALL_H*0.6+Math.random()*S.WALL_H*0.25;
          const ledColors = [S.ACC, 0xff3300, S.ACC2];
          for(let li=0;li<2;li++){
            const col = ledColors[Math.floor(Math.random()*ledColors.length)];
            const ledMat = new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.8});
            const led = new THREE.Mesh(statusLedGeo, ledMat);
            const lOff = (li-0.5)*0.25;
            led.position.set(wx+f.ax*lOff, ledY, wz+f.az*lOff);
            S.world.add(led);
          }
        }
      });

    } else if (v===2) {
      S.exitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(S.CELL*0.7, S.WALL_H*0.75, 0.25), S.mExitOff.clone()
      );
      S.exitMesh.position.set(c*S.CELL, S.WALL_H/2, r*S.CELL);
      S.exitLight = new THREE.PointLight(S.ACC2, 0, 6);
      S.exitLight.position.copy(S.exitMesh.position);
      S.world.add(S.exitMesh); S.world.add(S.exitLight);
    }
  }

  // Room decorations — IC chip pads, solder points, trace junctions
  const padGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.08, 12);
  const padMat = ps1mat(new THREE.MeshLambertMaterial({ color:S.ACC2, emissive:0x604800 }));
  const rooms = S.MAZE._rooms || [];
  const deadEnds = S.MAZE._deadEnds || [];

  rooms.forEach(rm => {
    // Solder pads at room corners
    const corners = [
      [rm.r, rm.c], [rm.r, rm.c+rm.w-1],
      [rm.r+rm.h-1, rm.c], [rm.r+rm.h-1, rm.c+rm.w-1]
    ];
    corners.forEach(([pr, pc]) => {
      if (pr > 0 && pr < S.MH-1 && pc > 0 && pc < S.MW-1 && S.MAZE[pr][pc] === 0) {
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(pc*S.CELL, 0.04, pr*S.CELL);
        S.world.add(pad);
        const ringG = new THREE.RingGeometry(0.28, 0.36, 12);
        const ringM = new THREE.MeshBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.35, side:THREE.DoubleSide });
        const ring = new THREE.Mesh(ringG, ringM);
        ring.rotation.x = -Math.PI/2; ring.position.set(pc*S.CELL, 0.05, pr*S.CELL);
        S.world.add(ring);
      }
    });
    // IC chip outline on room floor
    const chipW = rm.w * S.CELL * 0.7, chipH = rm.h * S.CELL * 0.7;
    const chipMat = new THREE.LineBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.25 });
    const chipPts = [
      new THREE.Vector3(-chipW/2, 0.025, -chipH/2),
      new THREE.Vector3(chipW/2, 0.025, -chipH/2),
      new THREE.Vector3(chipW/2, 0.025, chipH/2),
      new THREE.Vector3(-chipW/2, 0.025, chipH/2),
      new THREE.Vector3(-chipW/2, 0.025, -chipH/2),
    ];
    const chipLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(chipPts), chipMat);
    chipLine.position.set(rm.centerC*S.CELL, 0, rm.centerR*S.CELL);
    S.world.add(chipLine);
    // Pin marks along chip edges
    const pinMat = new THREE.MeshBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.3 });
    const pinGeo = new THREE.PlaneGeometry(0.12, 0.3);
    for(let p=0; p<rm.w; p++){
      const px=(rm.c+p)*S.CELL, pz1=rm.r*S.CELL-S.CELL*0.3, pz2=(rm.r+rm.h-1)*S.CELL+S.CELL*0.3;
      const pin1=new THREE.Mesh(pinGeo,pinMat); pin1.rotation.x=-Math.PI/2; pin1.position.set(px,0.02,pz1); S.world.add(pin1);
      const pin2=new THREE.Mesh(pinGeo,pinMat); pin2.rotation.x=-Math.PI/2; pin2.position.set(px,0.02,pz2); S.world.add(pin2);
    }
    // Silkscreen orientation dot
    const dotGeo = new THREE.CircleGeometry(0.15, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color:0xd0d0d0, transparent:true, opacity:0.12, side:THREE.DoubleSide });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.rotation.x=-Math.PI/2; dot.position.set(rm.centerC*S.CELL, 0.03, rm.centerR*S.CELL);
    S.world.add(dot);
    // Dim room light — green PCB glow
    if (rm.w >= 5) {
      const rl = new THREE.PointLight(S.ACC, 0.12, 8);
      rl.position.set(rm.centerC*S.CELL, S.WALL_H*0.8, rm.centerR*S.CELL);
      S.world.add(rl);
    }
  });

  // Dead-end via holes — copper ringed drill points
  const viaGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10);
  const viaMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x1a1a1a, emissive:0x050505 }));
  const viaRingGeo = new THREE.RingGeometry(0.2, 0.35, 10);
  const viaRingMat = new THREE.MeshBasicMaterial({ color:S.ACC2, transparent:true, opacity:0.4, side:THREE.DoubleSide });
  deadEnds.forEach(([dr, dc]) => {
    const via = new THREE.Mesh(viaGeo, viaMat);
    via.position.set(dc*S.CELL, 0.01, dr*S.CELL);
    S.world.add(via);
    const vring = new THREE.Mesh(viaRingGeo, viaRingMat);
    vring.rotation.x=-Math.PI/2; vring.position.set(dc*S.CELL, 0.07, dr*S.CELL);
    S.world.add(vring);
    const vl = new THREE.PointLight(S.ACC2, 0.08, 3);
    vl.position.set(dc*S.CELL, 0.3, dr*S.CELL);
    S.world.add(vl);
  });

  // SMD LED indicators — surface-mount components on walls
  const wallLightGeo = new THREE.BoxGeometry(0.2, 0.1, 0.06);
  const wallLightMat = new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.7 });
  let wallLightCount = 0;
  const maxWallLights = 8 + S.currentLevel * 2;
  for (let r = 2; r < S.MH-2; r += 3) for (let c = 2; c < S.MW-2; c += 3) {
    if (S.MAZE[r][c] !== 1 || wallLightCount >= maxWallLights) continue;
    const floorSides = [];
    if (S.MAZE[r-1]?.[c] === 0) floorSides.push([0, -1]);
    if (S.MAZE[r+1]?.[c] === 0) floorSides.push([0, 1]);
    if (S.MAZE[r]?.[c-1] === 0) floorSides.push([-1, 0]);
    if (S.MAZE[r]?.[c+1] === 0) floorSides.push([1, 0]);
    if (floorSides.length === 0 || Math.random() > 0.4) continue;
    const [fdx, fdz] = floorSides[Math.floor(Math.random() * floorSides.length)];
    const wlMesh = new THREE.Mesh(wallLightGeo, wallLightMat);
    wlMesh.position.set(c*S.CELL + fdx*S.CELL*0.48, S.WALL_H*0.7, r*S.CELL + fdz*S.CELL*0.48);
    S.world.add(wlMesh);
    const wl = new THREE.PointLight(S.ACC, 0.25, 5);
    wl.position.copy(wlMesh.position);
    S.world.add(wl);
    wallLightCount++;
  }

  // Particles
  const pCount = 60 + S.currentLevel*10;
  for (let i=0; i<pCount; i++) {
    const mat = particleMats[i%particleMats.length];
    const mesh = new THREE.Mesh(S.particleGeo, mat);
    mesh.position.set(
      Math.random()*S.MW*S.CELL - S.CELL/2,
      Math.random()*S.WALL_H,
      Math.random()*S.MH*S.CELL - S.CELL/2
    );
    S.world.add(mesh);
    S.particles.push({ mesh, vy:0.15+Math.random()*0.3, vx:(Math.random()-0.5)*0.1, phase:Math.random()*Math.PI*2 });
  }

  // Signal runners — electron-like dots zipping along PCB traces
  const sigGeo = new THREE.SphereGeometry(0.08, 6, 6);
  const numSignals = 12 + S.currentLevel * 3;
  for(let s=0; s<numSignals; s++){
    const sMat = new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.9 });
    const sMesh = new THREE.Mesh(sigGeo, sMat);
    let sr=1, sc=1;
    for(let a=0;a<30;a++){
      sr=1+Math.floor(Math.random()*(S.MH-2));
      sc=1+Math.floor(Math.random()*(S.MW-2));
      if(S.MAZE[sr][sc]!==1) break;
    }
    sMesh.position.set(sc*S.CELL, 0.12, sr*S.CELL);
    S.world.add(sMesh);
    const sLt = new THREE.PointLight(S.ACC, 0.15, 2);
    sLt.position.copy(sMesh.position);
    S.world.add(sLt);
    const dirs=[[0,1],[0,-1],[1,0],[-1,0]];
    const valid=dirs.filter(([dr,dc])=>S.MAZE[sr+dr]?.[sc+dc]!==undefined&&S.MAZE[sr+dr][sc+dc]!==1);
    const [sdr,sdc]=valid.length?valid[Math.floor(Math.random()*valid.length)]:[0,1];
    S.signalRunners.push({mesh:sMesh,light:sLt,r:sr,c:sc,dr:sdr,dc:sdc,progress:0,speed:2+Math.random()*4});
  }

  // Collectibles
  S.THOUGHT_CELLS.forEach(([r,c], i) => {
    const hue = i/S.numFragments;
    const color = new THREE.Color().setHSL(hue*0.15+0.30, 1.0, 0.6);
    const mat = ps1mat(new THREE.MeshLambertMaterial({ color, emissive:color.clone().multiplyScalar(0.4) }));
    const mesh = new THREE.Mesh(S.octGeo, mat);
    mesh.position.set(c*S.CELL, S.WALL_H/2, r*S.CELL);
    const ringGeo = new THREE.RingGeometry(0.5, 0.55, 6);
    const ringMat = new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.35, side:THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI/2; ring.position.copy(mesh.position); ring.position.y=0.05;
    const light = new THREE.PointLight(S.ACC, 0.8, 5);
    light.position.copy(mesh.position);
    S.world.add(mesh); S.world.add(light); S.world.add(ring);
    S.thoughtObjs.push({ mesh, light, ring, collected:false });
  });

  // Enemies — with type variants
  const cfg = getLevelConfig(S.currentLevel);
  const stalkerGeo = makeStalkerGeo(0.55);
  const sprinterGeo = makeSprinterGeo(0.5);
  const blockerGeo = makeBlockerGeo(0.9);

  S.ENEMY_STARTS.forEach(([r,c], i) => {
    // Assign enemy type based on level and index
    let etype = S.ETYPE_PATROL;
    if (S.currentLevel >= 5 && i % 4 === 3) etype = S.ETYPE_BLOCKER;
    else if (S.currentLevel >= 4 && i % 3 === 2) etype = S.ETYPE_SPRINTER;
    else if (S.currentLevel >= 2 && i % 2 === 1) etype = S.ETYPE_STALKER;

    const typeConfig = {
      [S.ETYPE_PATROL]:  { geo:eGeo,        color:0xcc22ff, emissive:0x550088, auraColor:0xdd44ff, lightColor:0xcc44ff, scale:1 },
      [S.ETYPE_STALKER]: { geo:stalkerGeo,   color:0x2244aa, emissive:0x112244, auraColor:0x3366cc, lightColor:0x2244aa, scale:0.9 },
      [S.ETYPE_SPRINTER]:{ geo:sprinterGeo,  color:0xff8800, emissive:0x884400, auraColor:0xffaa44, lightColor:0xff8800, scale:0.85 },
      [S.ETYPE_BLOCKER]: { geo:blockerGeo,   color:0xff2222, emissive:0x880000, auraColor:0xff4444, lightColor:0xff2222, scale:1.1 },
    }[etype];

    const mat = ps1mat(new THREE.MeshLambertMaterial({ color:typeConfig.color, emissive:typeConfig.emissive }));
    const mesh = new THREE.Mesh(typeConfig.geo, mat);
    mesh.position.set(c*S.CELL, S.WALL_H/2, r*S.CELL);
    mesh.scale.setScalar(typeConfig.scale);
    const auraGeo = new THREE.RingGeometry(0.8, 0.85, 8);
    const auraMat = new THREE.MeshBasicMaterial({ color:typeConfig.auraColor, transparent:true, opacity:etype===S.ETYPE_STALKER?0.05:0.2, side:THREE.DoubleSide });
    const aura = new THREE.Mesh(auraGeo, auraMat);
    aura.rotation.x = -Math.PI/2; aura.position.copy(mesh.position); aura.position.y=0.05;
    const light = new THREE.PointLight(typeConfig.lightColor, etype===S.ETYPE_STALKER?0.15:0.5, 6);
    light.position.copy(mesh.position);
    S.world.add(mesh); S.world.add(light); S.world.add(aura);

    // Generate random patrol (blockers don't patrol)
    const patrol = [[r,c]];
    if (etype !== S.ETYPE_BLOCKER) {
      let pr=r, pc=c;
      for (let s=0; s<3; s++) {
        const candidates = [];
        for (let dr=-4; dr<=4; dr+=2) for (let dc=-4; dc<=4; dc+=2) {
          const nr=pr+dr, nc=pc+dc;
          if (nr>0 && nr<S.MH-1 && nc>0 && nc<S.MW-1 && S.MAZE[nr]?.[nc]===0) candidates.push([nr,nc]);
        }
        if (candidates.length) {
          const chosen = candidates[Math.floor(Math.random()*candidates.length)];
          patrol.push(chosen);
          pr=chosen[0]; pc=chosen[1];
        }
      }
    }

    S.enemies.push({
      mesh, light, aura,
      type: etype,
      speed: (etype===S.ETYPE_SPRINTER ? cfg.enemySpeed*1.8 : etype===S.ETYPE_STALKER ? cfg.enemySpeed*0.7 : cfg.enemySpeed) + i*0.1,
      patrolIdx: 0,
      patrol,
      chasing: false,
      chaseRange: etype===S.ETYPE_STALKER ? cfg.enemyChaseRange*2 : etype===S.ETYPE_BLOCKER ? 0 : cfg.enemyChaseRange,
      dmg: cfg.enemyDmg,
      stunTimer: 0,
      chaseTimer: 0,        // for sprinter give-up
      chaseDuration: 0,     // for teleport (lv5+)
      teleportCooldown: 0,  // for teleport
      aoeCooldown: 3,       // for blocker pulse
      baseColor: typeConfig.color,
      baseEmissive: typeConfig.emissive,
      baseLightColor: typeConfig.lightColor,
      baseAuraColor: typeConfig.auraColor,
    });
  });

  // Portals
  S.portalObjs = [];
  S.PORTAL_PAIRS.forEach(([r1,c1,r2,c2], idx) => {
    const portalColor = [0xff00aa, 0xffaa00, 0x8844ff, 0x44ff44][idx % 4];
    const pair = [];
    [[r1,c1],[r2,c2]].forEach(([r,c], side) => {
      // Vertical torus
      const torusGeo = new THREE.TorusGeometry(0.7, 0.08, 8, 16);
      const torusMat = ps1mat(new THREE.MeshBasicMaterial({ color:portalColor, transparent:true, opacity:0.7 }));
      const torus = new THREE.Mesh(torusGeo, torusMat);
      torus.position.set(c*S.CELL, S.WALL_H*0.5, r*S.CELL);
      // Inner glow disc
      const discGeo = new THREE.CircleGeometry(0.55, 16);
      const discMat = new THREE.MeshBasicMaterial({ color:portalColor, transparent:true, opacity:0.15, side:THREE.DoubleSide });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.copy(torus.position);
      // Floor ring
      const ringGeo = new THREE.RingGeometry(0.8, 0.9, 16);
      const ringMat = new THREE.MeshBasicMaterial({ color:portalColor, transparent:true, opacity:0.25, side:THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI/2;
      ring.position.set(c*S.CELL, 0.03, r*S.CELL);
      // Light
      const light = new THREE.PointLight(portalColor, 0.6, 6);
      light.position.set(c*S.CELL, S.WALL_H*0.5, r*S.CELL);
      S.world.add(torus); S.world.add(disc); S.world.add(ring); S.world.add(light);
      pair.push({ torus, disc, ring, light, r, c, targetSide: 1 - side });
    });
    pair[0].linkedPortal = pair[1];
    pair[1].linkedPortal = pair[0];
    S.portalObjs.push(pair[0], pair[1]);
  });

  // ── Trap tiles — glowing red floor hazards ──────────────
  const trapDiscGeo = new THREE.CircleGeometry(S.CELL*0.48, 12);
  const trapRingGeo = new THREE.RingGeometry(S.CELL*0.35, S.CELL*0.48, 12);
  S.TRAP_CELLS.forEach(([r,c], idx) => {
    // Solid inner disc
    const tMat = new THREE.MeshBasicMaterial({ color:0xff2222, transparent:true, opacity:0.25, side:THREE.DoubleSide });
    const tDisc = new THREE.Mesh(trapDiscGeo, tMat);
    tDisc.rotation.x = -Math.PI/2;
    tDisc.position.set(c*S.CELL, 0.03, r*S.CELL);
    S.world.add(tDisc);
    // Outer warning ring
    const rMat = new THREE.MeshBasicMaterial({ color:0xff4400, transparent:true, opacity:0.35, side:THREE.DoubleSide });
    const ring = new THREE.Mesh(trapRingGeo, rMat);
    ring.rotation.x = -Math.PI/2;
    ring.position.set(c*S.CELL, 0.04, r*S.CELL);
    S.world.add(ring);
    // Hazard symbol — small cross in center
    const crossH = new THREE.Mesh(new THREE.PlaneGeometry(S.CELL*0.5, S.CELL*0.08), new THREE.MeshBasicMaterial({color:0xff0000, transparent:true, opacity:0.5, side:THREE.DoubleSide}));
    crossH.rotation.x = -Math.PI/2; crossH.position.set(c*S.CELL, 0.05, r*S.CELL);
    const crossV = new THREE.Mesh(new THREE.PlaneGeometry(S.CELL*0.08, S.CELL*0.5), new THREE.MeshBasicMaterial({color:0xff0000, transparent:true, opacity:0.5, side:THREE.DoubleSide}));
    crossV.rotation.x = -Math.PI/2; crossV.position.set(c*S.CELL, 0.05, r*S.CELL);
    S.world.add(crossH); S.world.add(crossV);
    const tLight = new THREE.PointLight(0xff2222, 0.4, 5);
    tLight.position.set(c*S.CELL, 0.5, r*S.CELL);
    S.world.add(tLight);
  });

  // ── Bonus fragment — golden octahedron ──────────────────
  S.bonusObj = null;
  if (S.BONUS_CELL) {
    const [br,bc] = S.BONUS_CELL;
    const bMat = ps1mat(new THREE.MeshLambertMaterial({ color:0xffd700, emissive:0x886600 }));
    const bGeo = new THREE.OctahedronGeometry(0.5, 0);
    const bMesh = new THREE.Mesh(bGeo, bMat);
    bMesh.position.set(bc*S.CELL, S.WALL_H/2, br*S.CELL);
    const bRing = new THREE.RingGeometry(0.6, 0.65, 6);
    const bRingMat = new THREE.MeshBasicMaterial({ color:0xffd700, transparent:true, opacity:0.4, side:THREE.DoubleSide });
    const bRingMesh = new THREE.Mesh(bRing, bRingMat);
    bRingMesh.rotation.x = -Math.PI/2; bRingMesh.position.set(bc*S.CELL, 0.05, br*S.CELL);
    const bLight = new THREE.PointLight(0xffd700, 0.9, 6);
    bLight.position.copy(bMesh.position);
    S.world.add(bMesh); S.world.add(bLight); S.world.add(bRingMesh);
    S.bonusObj = { mesh:bMesh, light:bLight, ring:bRingMesh, collected:false, r:br, c:bc };
  }

  // ── Pickup items — distinct shapes per type ─────────────
  S.pickupObjs = [];
  const pickupConfigs = {
    [S.PICKUP_EMP]:      { geo:new THREE.SphereGeometry(0.35,8,8), color:0x00ffff, emissive:0x004444, label:'EMP' },
    [S.PICKUP_SCANNER]:  { geo:new THREE.ConeGeometry(0.3,0.6,6),  color:0x88ff88, emissive:0x224422, label:'SCAN' },
    [S.PICKUP_OVERCLOCK]:{ geo:new THREE.CylinderGeometry(0.2,0.2,0.6,6), color:0xffff00, emissive:0x444400, label:'SPEED' },
    [S.PICKUP_REPAIR]:   { geo:new THREE.BoxGeometry(0.4,0.4,0.4), color:0xff4488, emissive:0x441122, label:'REPAIR' },
    [S.PICKUP_INVINCIBLE]:{ geo:new THREE.OctahedronGeometry(0.4,0), color:0xffd700, emissive:0x886600, label:'SHIELD' },
  };
  S.PICKUP_CELLS.forEach(({r,c,type}) => {
    const pc = pickupConfigs[type];
    const pMat = ps1mat(new THREE.MeshLambertMaterial({ color:pc.color, emissive:pc.emissive }));
    const pMesh = new THREE.Mesh(pc.geo, pMat);
    pMesh.position.set(c*S.CELL, S.WALL_H*0.4, r*S.CELL);
    const pLight = new THREE.PointLight(pc.color, 0.5, 4);
    pLight.position.copy(pMesh.position);
    S.world.add(pMesh); S.world.add(pLight);
    S.pickupObjs.push({ mesh:pMesh, light:pLight, type, collected:false, label:pc.label, r, c });
  });

  // ── Toggle walls — walls that open/close periodically ───
  S.toggleWallMeshes = [];
  S.TOGGLE_WALLS.forEach(({r,c}, idx) => {
    // These start as walls (already in MAZE). Use normal wall color when solid
    const twMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x0d2a0d, emissive:0x010801 }));
    const twMesh = new THREE.Mesh(S.wallGeo, twMat);
    twMesh.position.set(c*S.CELL, S.WALL_H/2, r*S.CELL);
    S.world.add(twMesh);
    // Add warning stripes (for telegraph)
    const stripeMat = new THREE.MeshBasicMaterial({ color:0xffee00, transparent:true, opacity:0.2 });
    const stripeGeo = new THREE.PlaneGeometry(S.CELL*0.8, 0.15);
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(c*S.CELL, S.WALL_H*0.8, r*S.CELL);
    stripe.rotation.y = Math.PI/4;
    stripe.visible = false;
    S.world.add(stripe);
    // Yellow floor marker — visible when passable
    const floorMat = new THREE.MeshBasicMaterial({ color:0xddcc00, transparent:true, opacity:0.35 });
    const floorGeo = new THREE.PlaneGeometry(S.CELL*0.9, S.CELL*0.9);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(c*S.CELL, 0.06, r*S.CELL);
    floor.rotation.x = -Math.PI/2;
    floor.visible = false;
    S.world.add(floor);
    S.toggleWallMeshes.push({ mesh:twMesh, stripe, floor, r, c, isWall:true, telegraphing:false });
  });
  S.rebuildToggleWallSet();

  // ── Terminal — retro monitor in a dead end ──────────────
  S.terminalObj = null;
  if (S.TERMINAL_CELL) {
    const [tr,tc] = S.TERMINAL_CELL;

    // Determine which direction the dead-end opens toward
    let openDir = {dr:0, dc:1}; // default: face +X
    const dirs = [{dr:-1,dc:0},{dr:1,dc:0},{dr:0,dc:-1},{dr:0,dc:1}];
    for (const d of dirs) {
      const nr = tr+d.dr, nc = tc+d.dc;
      if (nr>=0 && nr<S.MAZE.length && nc>=0 && nc<S.MAZE[0].length && S.MAZE[nr][nc]!==1) {
        openDir = d; break;
      }
    }
    // Angle the monitor faces (toward the open corridor)
    const faceAngle = Math.atan2(openDir.dc, openDir.dr);
    // Offset to push monitor against the back wall (opposite of opening)
    const backOff = 0.6; // push toward back wall
    const mx = tc*S.CELL - openDir.dc*backOff;
    const mz = tr*S.CELL - openDir.dr*backOff;

    // Monitor body — larger, brighter
    const monGeo = new THREE.BoxGeometry(0.8, 0.7, 0.45);
    const monMat = ps1mat(new THREE.MeshLambertMaterial({ color:0x333333, emissive:0x111111 }));
    const monitor = new THREE.Mesh(monGeo, monMat);
    monitor.position.set(mx, S.WALL_H*0.35, mz);
    monitor.rotation.y = faceAngle;
    // Screen face — bright green, double-sided, faces the opening
    const scrGeo = new THREE.PlaneGeometry(0.65, 0.45);
    const scrMat = new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.85, side:THREE.DoubleSide });
    const screen = new THREE.Mesh(scrGeo, scrMat);
    screen.position.set(mx + openDir.dc*0.24, S.WALL_H*0.37, mz + openDir.dr*0.24);
    screen.rotation.y = faceAngle;
    // Light — bright, long range
    const tLight = new THREE.PointLight(S.ACC, 1.2, 12);
    tLight.position.set(tc*S.CELL, S.WALL_H*0.6, tr*S.CELL);
    // Floor beacon ring — larger
    const beaconGeo = new THREE.RingGeometry(1.0, 1.15, 16);
    const beaconMat = new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.4, side:THREE.DoubleSide });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.rotation.x = -Math.PI/2;
    beacon.position.set(tc*S.CELL, 0.03, tr*S.CELL);
    // Vertical light pillar — thicker, brighter
    const pillarGeo = new THREE.CylinderGeometry(0.06, 0.06, S.WALL_H*1.2, 6);
    const pillarMat = new THREE.MeshBasicMaterial({ color:S.ACC, transparent:true, opacity:0.25 });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(tc*S.CELL, S.WALL_H*0.6, tr*S.CELL);
    S.world.add(monitor); S.world.add(screen); S.world.add(tLight); S.world.add(beacon); S.world.add(pillar);
    S.terminalObj = { monitor, screen, light:tLight, beacon, pillar, r:tr, c:tc, activated:false };
  } else {
    console.warn('[TERM] TERMINAL_CELL is null — no terminal placed!');
  }

  // ── Boss enemy — large, in center of boss room ──────────
  S.bossObj = null;
  S.bossMinions = [];
  if (S.isBossLevel && rooms.length > 0) {
    const bossRoom = rooms[0]; // first room is boss arena
    const br = bossRoom.centerR, bc = bossRoom.centerC;
    const bGeo = makeBossGeo(1.2);
    const bMat = ps1mat(new THREE.MeshLambertMaterial({ color:0xcc0000, emissive:0x660000 }));
    const bMesh = new THREE.Mesh(bGeo, bMat);
    bMesh.position.set(bc*S.CELL, S.WALL_H*0.6, br*S.CELL);
    const bAuraGeo = new THREE.RingGeometry(1.5, 1.6, 12);
    const bAuraMat = new THREE.MeshBasicMaterial({ color:0xff0000, transparent:true, opacity:0.3, side:THREE.DoubleSide });
    const bAura = new THREE.Mesh(bAuraGeo, bAuraMat);
    bAura.rotation.x = -Math.PI/2; bAura.position.set(bc*S.CELL, 0.05, br*S.CELL);
    const bLight = new THREE.PointLight(0xff0000, 1.0, 12);
    bLight.position.set(bc*S.CELL, S.WALL_H*0.6, br*S.CELL);
    S.world.add(bMesh); S.world.add(bAura); S.world.add(bLight);
    S.bossObj = { mesh:bMesh, aura:bAura, light:bLight, r:br, c:bc };
    // Boss HP scales aggressively: lv5=200, lv10=400, lv15=700, lv20=1100
    const bossIdx = Math.floor((S.currentLevel - 1) / 5); // 0,1,2,3
    const bossHPTable = [200, 400, 700, 1100];
    S.bossHP = bossHPTable[bossIdx] || (100 + S.currentLevel * 20);
    S.bossMaxHP = S.bossHP;
    // Loot: easy boss drops fewer, hard boss drops more
    // lv5→1, lv10→2, lv15→3, lv20→4
    S.bossLootTotal = bossIdx + 1;
    S.bossLootDrops = 0;
    S.bossPhase = 'idle';
    S.bossPhaseTimer = 0;
    S.bossAttackCooldown = 3;
    sfxBossRoar();
  }
}

