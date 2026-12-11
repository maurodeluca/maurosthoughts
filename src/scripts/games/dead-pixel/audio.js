// DEAD_PIXEL.EXE — Sound effects and the layered techno soundtrack.
import { S } from './state.js';

// ── Audio ─────────────────────────────────────────────────
S.AC = null;
export function initAudio() {
  if (S.AC) return;
  S.AC = new (window.AudioContext || window.webkitAudioContext)();
}
export function tone(freq, type, dur, vol, startDelay=0) {
  if (!S.AC) return;
  const o = S.AC.createOscillator(), g = S.AC.createGain();
  o.connect(g); g.connect(S.AC.destination);
  o.type = type; o.frequency.value = freq;
  o.frequency.exponentialRampToValueAtTime(freq * 0.5, S.AC.currentTime + startDelay + dur);
  g.gain.setValueAtTime(0, S.AC.currentTime);
  g.gain.linearRampToValueAtTime(vol, S.AC.currentTime + startDelay + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, S.AC.currentTime + startDelay + dur);
  o.start(S.AC.currentTime + startDelay);
  o.stop(S.AC.currentTime + startDelay + dur);
}
export function sfxCollect() {
  [660,880,1100,1320].forEach((f,i)=>tone(f,'sine',.12,.08,i*.05));
  tone(220,'triangle',.3,.06);
}
export function sfxHit() {
  tone(80,'sawtooth',.4,.2); tone(55,'square',.55,.12,.05); tone(40,'sawtooth',.3,.1,.1);
}
export function sfxWin() {
  [523,659,784,1047,1318,1568].forEach((f,i)=>tone(f,'sine',.5,.1,i*.12));
  tone(131,'triangle',.8,.08,.1);
}
export function sfxStep() { tone(180+Math.random()*60,'square',.03,.025); }
export function sfxDash() {
  tone(300,'sawtooth',.15,.12); tone(600,'sine',.1,.08,.03); tone(900,'sine',.08,.05,.05); tone(1200,'sine',.05,.03,.08);
}
export function sfxPulse() {
  tone(200,'sine',.3,.15); tone(400,'triangle',.2,.1,.05);
  [600,800,1000].forEach((f,i)=>tone(f,'sine',.08,.04,i*.04+.1));
}
export function sfxLevelUp() {
  [330,440,550,660,880,1100].forEach((f,i)=>tone(f,'triangle',.4,.08,i*.1));
}
export function sfxDeath() {
  tone(40,'sawtooth',.9,.25); tone(30,'square',1.2,.18,.05);
  [300,260,200,140,80].forEach((f,i)=>tone(f,'sawtooth',.25,.12,i*.1));
  tone(55,'square',.6,.15,.15); tone(65,'sawtooth',.5,.1,.2);
  tone(1200,'sine',.8,.06,.1); tone(800,'sine',.6,.05,.3); tone(400,'sine',.5,.04,.5);
  tone(25,'sine',.4,.2,.6);
}
export function sfxBlockerPulse() {
  tone(90,'sine',.3,.12); tone(120,'square',.2,.08,.02); tone(60,'sawtooth',.4,.06,.05);
}
export function sfxTeleportWarn() {
  tone(800,'sine',.2,.06); tone(1200,'sine',.15,.05,.08); tone(600,'triangle',.2,.04,.12);
}
export function sfxTeleport() {
  tone(300,'sine',.15,.1); tone(600,'sine',.1,.08,.05); tone(1200,'sine',.08,.05,.1);
  tone(150,'triangle',.2,.06,.03);
}
export function sfxTrapStep() {
  tone(55,'square',.15,.05); tone(80,'sawtooth',.1,.04,.02);
}
export function sfxBonusCollect() {
  [880,1100,1320,1540,1760].forEach((f,i)=>tone(f,'sine',.15,.1,i*.04));
  tone(440,'triangle',.4,.08); tone(220,'sine',.3,.06,.05);
}
export function sfxPickup() {
  tone(500,'sine',.12,.08); tone(750,'triangle',.1,.06,.04); tone(1000,'sine',.08,.05,.08);
}
export function sfxBlackout() {
  tone(30,'sawtooth',.8,.2); tone(25,'square',1,.15,.1); tone(50,'sine',.6,.08,.2);
  tone(100,'square',.3,.04,.4);
}
export function sfxWallToggle() {
  tone(150,'square',.2,.1); tone(80,'sawtooth',.3,.08,.05); tone(200,'triangle',.15,.06,.1);
}
export function sfxTerminal() {
  tone(330,'sine',.3,.06); tone(440,'triangle',.2,.05,.1); tone(550,'sine',.15,.04,.2);
  tone(220,'square',.4,.03,.05);
}
export function sfxBossRoar() {
  tone(50,'sawtooth',1,.25); tone(35,'square',1.2,.2,.05);
  [150,120,90,60].forEach((f,i)=>tone(f,'sawtooth',.3,.12,i*.15));
  tone(25,'sine',.5,.15,.6);
}
export function sfxBossHit() {
  tone(200,'sawtooth',.15,.12); tone(400,'sine',.1,.08,.03); tone(100,'square',.2,.06,.05);
}
export function sfxUpgrade() {
  [440,550,660,880,1100,1320,1540].forEach((f,i)=>tone(f,'sine',.3,.08,i*.08));
  tone(220,'triangle',.5,.1);
}

// ── Layered techno engine (clock-synced scheduler) ────────
// All events scheduled via AudioContext.currentTime — no setInterval drift
let musicNodes = [];
let scheduleTimer = null;
let nextBeatTime = 0;
let beatIndex = 0;

export function startDrone() {
  if (!S.AC || musicNodes.length) return;
  const lvl = S.currentLevel;
  const phase = Math.floor((lvl - 1) / 5); // 0=1-5, 1=6-10, 2=11-15, 3=16-20
  const pLvl = ((lvl - 1) % 5) + 1;        // 1-5 within each phase (build-up)
  const bpm = [140, 145, 138, 150][phase] || 140;
  const bt = 60 / bpm;
  const sixteenth = bt / 4;

  // Master compressor
  const comp = S.AC.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 4;
  comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.1;
  comp.connect(S.AC.destination);
  musicNodes.push(comp);

  // ── Continuous sub drone — different character per phase ──
  const droneFreqs = [[55, 55.3], [41.2, 41.5], [61.7, 62.0], [36.7, 37.0]][phase] || [55, 55.3];
  const droneTypes = [['sawtooth','square'], ['square','triangle'], ['sawtooth','sawtooth'], ['square','square']][phase];
  const o1 = S.AC.createOscillator(), o2 = S.AC.createOscillator();
  const lfo = S.AC.createOscillator(), lfoG = S.AC.createGain();
  const dFilt = S.AC.createBiquadFilter(), dGain = S.AC.createGain();
  o1.type = droneTypes[0]; o2.type = droneTypes[1];
  o1.frequency.value = droneFreqs[0]; o2.frequency.value = droneFreqs[1];
  lfo.type = 'sine'; lfo.frequency.value = [0.08, 0.12, 0.06, 0.15][phase];
  lfoG.gain.value = [200, 300, 150, 400][phase];
  dFilt.type = 'lowpass'; dFilt.frequency.value = [120, 90, 140, 80][phase]; dFilt.Q.value = 12;
  lfo.connect(lfoG); lfoG.connect(dFilt.frequency);
  dGain.gain.value = 0.028;
  o1.connect(dFilt); o2.connect(dFilt);
  dFilt.connect(dGain); dGain.connect(comp);
  o1.start(); o2.start(); lfo.start();
  musicNodes.push(o1, o2, lfo, lfoG, dFilt, dGain);

  // Noise buffer for percussion
  const noiseBuf = S.AC.createBuffer(1, 4096, S.AC.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < 4096; i++) nd[i] = Math.random() * 2 - 1;

  // Distortion curve for waveshaper
  const distCurve = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const x = (i / 128) - 1; distCurve[i] = Math.tanh(x * 3); }

  // ── Phase-specific bass sequences ──
  const bassSeqs = [
    // Phase 0 (L1-5): dark minimal
    [[55,0,55,0,73.4,0,55,0,55,0,82.4,0,73.4,0,55,0],
     [55,55,0,73.4,55,0,82.4,0,55,73.4,0,55,82.4,0,73.4,55],
     [55,110,0,73.4,55,0,110,82.4,55,110,0,82.4,73.4,0,110,55]],
    // Phase 1 (L6-10): industrial, lower root
    [[41.2,0,41.2,0,55,0,41.2,0,55,0,41.2,0,61.7,0,41.2,0],
     [41.2,82.4,0,55,41.2,0,82.4,0,55,41.2,0,82.4,55,0,41.2,82.4],
     [82.4,0,41.2,55,0,82.4,41.2,0,55,82.4,0,41.2,110,0,82.4,55]],
    // Phase 2 (L11-15): hypnotic, higher pitches
    [[61.7,0,82.4,0,61.7,0,0,82.4,61.7,0,110,0,82.4,0,61.7,0],
     [82.4,61.7,0,110,82.4,0,61.7,0,110,82.4,0,61.7,110,0,82.4,61.7],
     [110,0,82.4,61.7,0,110,0,82.4,61.7,110,0,82.4,123.5,0,110,82.4]],
    // Phase 3 (L16-20): relentless, deep sub
    [[36.7,0,36.7,0,55,0,73.4,0,36.7,0,55,0,36.7,0,73.4,0],
     [36.7,73.4,0,55,36.7,0,73.4,55,36.7,73.4,0,55,73.4,0,36.7,55],
     [73.4,0,36.7,55,73.4,0,110,55,36.7,73.4,0,110,55,0,73.4,36.7]],
  ];
  const phaseBass = bassSeqs[phase] || bassSeqs[0];

  // ── Phase-specific percussion tuning ──
  const kickConf = [
    { freq:170, end:32, decay:0.11, vol:0.16 },  // Phase 0: punchy
    { freq:200, end:28, decay:0.14, vol:0.18 },  // Phase 1: harder
    { freq:150, end:35, decay:0.10, vol:0.15 },  // Phase 2: tighter
    { freq:220, end:25, decay:0.16, vol:0.20 },  // Phase 3: pounding
  ][phase];
  const hatFreq   = [8500, 7000, 10000, 6000][phase];
  const clapFreq  = [1100, 1400, 900, 1600][phase];
  const clapQ     = [1.2, 2.0, 0.8, 2.5][phase];
  const stabType  = ['sawtooth', 'square', 'triangle', 'sawtooth'][phase];
  const stabFreqs = [[110, 55], [82.4, 41.2], [146.8, 73.4], [98, 49]][phase];

  // ── Schedule one 16th note ──
  function scheduleNote(time, step) {
    const bar = Math.floor(step / 16);
    const inBar = step % 16;
    const isQuarter = (inBar % 4 === 0);
    const isEighth  = (inBar % 2 === 0);
    const beat = Math.floor(inBar / 4);

    // ── KICK: 4-on-the-floor, always ──
    if (isQuarter) {
      const ko = S.AC.createOscillator(), kg = S.AC.createGain();
      ko.type = 'sine';
      ko.frequency.setValueAtTime(kickConf.freq, time);
      ko.frequency.exponentialRampToValueAtTime(kickConf.end, time + 0.06);
      kg.gain.setValueAtTime(kickConf.vol, time);
      kg.gain.exponentialRampToValueAtTime(0.001, time + kickConf.decay);
      ko.connect(kg); kg.connect(comp);
      ko.start(time); ko.stop(time + kickConf.decay + 0.01);
    }
    // Ghost kick on offbeat 8ths (build level 5)
    if (pLvl >= 5 && isEighth && !isQuarter) {
      const ko = S.AC.createOscillator(), kg = S.AC.createGain();
      ko.type = 'sine';
      ko.frequency.setValueAtTime(kickConf.freq * 0.76, time);
      ko.frequency.exponentialRampToValueAtTime(38, time + 0.05);
      kg.gain.setValueAtTime(0.05, time);
      kg.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      ko.connect(kg); kg.connect(comp);
      ko.start(time); ko.stop(time + 0.07);
    }

    // ── CLOSED HAT: 8ths always, 16ths from build 3+ ──
    if (isEighth || pLvl >= 3) {
      const is16th = !isEighth;
      const accent = isEighth && !isQuarter;
      const src = S.AC.createBufferSource(); src.buffer = noiseBuf;
      const hf = S.AC.createBiquadFilter(), hg = S.AC.createGain();
      hf.type = 'highpass'; hf.frequency.value = hatFreq;
      const vol = is16th ? 0.01 : (accent ? 0.035 : 0.018);
      hg.gain.setValueAtTime(vol, time);
      hg.gain.exponentialRampToValueAtTime(0.001, time + (is16th ? 0.012 : accent ? 0.035 : 0.02));
      src.connect(hf); hf.connect(hg); hg.connect(comp);
      src.start(time); src.stop(time + 0.05);
    }

    // ── OPEN HAT: offbeat of beats 2 & 4 (build 2+) ──
    if (pLvl >= 2 && (inBar === 6 || inBar === 14)) {
      const src = S.AC.createBufferSource(); src.buffer = noiseBuf;
      const hf = S.AC.createBiquadFilter(), hg = S.AC.createGain();
      hf.type = 'highpass'; hf.frequency.value = hatFreq - 3000;
      hg.gain.setValueAtTime(0.045, time);
      hg.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
      src.connect(hf); hf.connect(hg); hg.connect(comp);
      src.start(time); src.stop(time + 0.13);
    }

    // ── HAT ROLL: last 4 sixteenths of every 4th bar (build 3+) ──
    if (pLvl >= 3 && bar % 4 === 3 && inBar >= 12) {
      const src = S.AC.createBufferSource(); src.buffer = noiseBuf;
      const hf = S.AC.createBiquadFilter(), hg = S.AC.createGain();
      hf.type = 'highpass'; hf.frequency.value = hatFreq + 1000;
      const rollVol = 0.012 + (inBar - 12) * 0.007;
      hg.gain.setValueAtTime(rollVol, time);
      hg.gain.exponentialRampToValueAtTime(0.001, time + 0.015);
      src.connect(hf); hf.connect(hg); hg.connect(comp);
      src.start(time); src.stop(time + 0.025);
    }

    // ── CLAP: beats 2 & 4 (build 2+) ──
    if (pLvl >= 2 && (inBar === 4 || inBar === 12)) {
      const src = S.AC.createBufferSource(); src.buffer = noiseBuf;
      const cf = S.AC.createBiquadFilter(), cg = S.AC.createGain();
      cf.type = 'bandpass'; cf.frequency.value = clapFreq; cf.Q.value = clapQ;
      cg.gain.setValueAtTime(0.055, time);
      cg.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
      src.connect(cf); cf.connect(cg); cg.connect(comp);
      src.start(time); src.stop(time + 0.09);
      // Flam (build 4+)
      if (pLvl >= 4) {
        const src2 = S.AC.createBufferSource(); src2.buffer = noiseBuf;
        const cf2 = S.AC.createBiquadFilter(), cg2 = S.AC.createGain();
        cf2.type = 'bandpass'; cf2.frequency.value = clapFreq + 300; cf2.Q.value = clapQ + 0.6;
        cg2.gain.setValueAtTime(0.025, time + 0.018);
        cg2.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
        src2.connect(cf2); cf2.connect(cg2); cg2.connect(comp);
        src2.start(time + 0.018); src2.stop(time + 0.08);
      }
    }

    // ── ACID BASS: 16th note pattern (build 4+) ──
    if (pLvl >= 4) {
      const seq = pLvl >= 5 ? phaseBass[2] : phaseBass[1];
      const bf = seq[inBar % seq.length];
      if (bf > 0) {
        const bo = S.AC.createOscillator(), bg = S.AC.createGain();
        const bFilt = S.AC.createBiquadFilter(), bDist = S.AC.createWaveShaper();
        bo.type = phase % 2 === 0 ? 'sawtooth' : 'square';
        bo.frequency.value = bf;
        bFilt.type = 'lowpass'; bFilt.Q.value = [18, 22, 15, 25][phase];
        bFilt.frequency.setValueAtTime(bf * 10, time);
        bFilt.frequency.exponentialRampToValueAtTime(bf * 1.5, time + sixteenth * 0.7);
        bDist.curve = distCurve; bDist.oversample = '2x';
        bg.gain.setValueAtTime(0.03, time);
        bg.gain.exponentialRampToValueAtTime(0.001, time + sixteenth * 0.85);
        bo.connect(bFilt); bFilt.connect(bDist); bDist.connect(bg); bg.connect(comp);
        bo.start(time); bo.stop(time + sixteenth);
      }
    }
    // Simpler bass on build 1-3
    if (pLvl < 4 && pLvl >= 1 && isQuarter) {
      const seq = phaseBass[0];
      const bf = seq[inBar % seq.length];
      if (bf > 0) {
        const bo = S.AC.createOscillator(), bg = S.AC.createGain();
        bo.type = 'sine';
        bo.frequency.value = bf;
        bg.gain.setValueAtTime(0.02, time);
        bg.gain.exponentialRampToValueAtTime(0.001, time + bt * 0.8);
        bo.connect(bg); bg.connect(comp);
        bo.start(time); bo.stop(time + bt);
      }
    }

    // ── STAB: distorted downbeat hit (build 5) ──
    if (pLvl >= 5 && inBar === 0 && bar % 2 === 0) {
      const so = S.AC.createOscillator(), sg = S.AC.createGain();
      const sw = S.AC.createWaveShaper();
      so.type = stabType;
      so.frequency.setValueAtTime(stabFreqs[0], time);
      so.frequency.exponentialRampToValueAtTime(stabFreqs[1], time + 0.06);
      sg.gain.setValueAtTime(0.04, time);
      sg.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      sw.curve = distCurve; sw.oversample = '2x';
      so.connect(sw); sw.connect(sg); sg.connect(comp);
      so.start(time); so.stop(time + 0.2);
    }

    // ── RIDE cymbal shimmer (build 3+, phases 1 & 3 only) ──
    if ((phase === 1 || phase === 3) && pLvl >= 3 && isEighth && !isQuarter) {
      const src = S.AC.createBufferSource(); src.buffer = noiseBuf;
      const rf = S.AC.createBiquadFilter(), rg = S.AC.createGain();
      rf.type = 'bandpass'; rf.frequency.value = 12000; rf.Q.value = 3;
      rg.gain.setValueAtTime(0.008, time);
      rg.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      src.connect(rf); rf.connect(rg); rg.connect(comp);
      src.start(time); src.stop(time + 0.08);
    }

    // ── PERC hit — metallic tom (build 3+, phases 2 & 3) ──
    if ((phase === 2 || phase === 3) && pLvl >= 3 && (inBar === 3 || inBar === 11)) {
      const po = S.AC.createOscillator(), pg = S.AC.createGain();
      po.type = 'triangle';
      po.frequency.setValueAtTime(300 + phase * 50, time);
      po.frequency.exponentialRampToValueAtTime(80, time + 0.05);
      pg.gain.setValueAtTime(0.03, time);
      pg.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      po.connect(pg); pg.connect(comp);
      po.start(time); po.stop(time + 0.07);
    }
  }

  // ── Lookahead scheduler ──
  const LOOK_AHEAD = 0.1;   // schedule 100ms ahead
  const SCHEDULE_IV = 25;   // check every 25ms
  nextBeatTime = S.AC.currentTime + 0.05;
  beatIndex = 0;

  function scheduler() {
    while (nextBeatTime < S.AC.currentTime + LOOK_AHEAD) {
      scheduleNote(nextBeatTime, beatIndex);
      nextBeatTime += sixteenth;
      beatIndex++;
    }
  }
  scheduleTimer = setInterval(scheduler, SCHEDULE_IV);
  scheduler(); // kick off immediately
}

export function stopDrone() {
  musicNodes.forEach(n => { try { n.disconnect(); if (n.stop) n.stop(); } catch(e) {} });
  musicNodes = [];
  if (scheduleTimer) { clearInterval(scheduleTimer); scheduleTimer = null; }
  beatIndex = 0; nextBeatTime = 0;
}

