// DEAD_PIXEL.EXE — Level exit, invincibility flash and atmosphere.
import { S } from './state.js';
import { getTheme } from './data.js';
import { getRunScore, insertScore, isHighScore, renderScoreTable, showInitialsEntry } from './leaderboard.js';
import { fmtTime, getRunElapsed, recordSplit } from './timer.js';
import { essayForLevel } from './phrases.js';
import { getLevelConfig } from './level-config.js';
import { sfxWin, stopDrone } from './audio.js';
import { triggerShake } from './effects.js';
import { showScreen } from './hud.js';
import { nextLevel, quitToTitle, setTouchControls } from './flow.js';

// ── Check exit ────────────────────────────────────────────
export function checkExit(){
  if(S.score<S.numFragments||!S.exitMesh)return;
  if(S.isBossLevel && S.bossHP>0) return; // must defeat boss first
  const ep=S.exitMesh.position;
  const d=Math.sqrt((S.player.x-ep.x)**2+(S.player.z-ep.z)**2);
  if(d<2.0){
    S.gState='win'; stopDrone(); sfxWin(); triggerShake(5,0.3);
    setTouchControls(false);
    recordSplit();

    const isFinalLevel = (S.currentLevel >= 20);
    const runPts = getRunScore();
    const winTitle = document.getElementById('win-title');
    const winHsEntry = document.getElementById('win-hs-entry');
    const winHsScores = document.getElementById('win-hs-scores');
    const btnNext = document.getElementById('btn-next');

    const essay = essayForLevel(S.currentLevel);
    const winSource = document.getElementById('win-source');
    if (winSource) {
      winSource.innerHTML = 'fragments recovered from <a href="/content/writings/' + essay.slug + '.html" target="_blank" rel="noopener">'
        + S.escapeHtml(essay.title) + ' →</a>';
    }

    if(isFinalLevel){
      // ★ VICTORY — game complete
      document.getElementById('win-label').textContent='SYSTEM LIBERATED';
      winTitle.textContent='FREE.';
      winTitle.style.color='#ffd700';
      winTitle.style.textShadow='0 0 24px #ffd700, 0 0 60px rgba(255,215,0,.4)';
      document.getElementById('win-flavor').textContent='There is no final level. Only the last moment, and then the next one.';
      document.getElementById('win-feature').textContent='★ FINAL TIME: '+fmtTime(getRunElapsed())+' — TERMINALS: '+S.visitedTerminals.size+'/'+S.LORE_ENTRIES.length;
      document.getElementById('win-feature').style.color='#ffd700';
      document.getElementById('win-depth').textContent='SCORE: '+runPts;
      btnNext.textContent='★  RETURN TO TITLE';
      btnNext.className='s-btn';
      btnNext.style.color='#ffd700'; btnNext.style.borderColor='#ffd700'; btnNext.style.textShadow='0 0 8px #ffd700';
      btnNext.onclick=()=>{ quitToTitle(); };
    } else {
      // Normal level complete
      document.getElementById('win-label').textContent='LEVEL '+S.currentLevel+' COMPLETE';
      winTitle.textContent='ESCAPED.';
      winTitle.style.color='var(--cyan)';
      winTitle.style.textShadow='0 0 24px var(--cyan),0 0 60px rgba(0,229,255,.3)';
      document.getElementById('win-flavor').textContent='Fragment recovered. Going deeper.';
      document.getElementById('win-feature').style.color='var(--magenta)';
      document.getElementById('win-depth').textContent='DEPTH: '+S.currentLevel+' — NEXT: '+(S.currentLevel+1)+' — SCORE: '+runPts;
      const nextCfg=getLevelConfig(S.currentLevel+1);
      document.getElementById('win-feature').textContent=nextCfg.featureText||'';
      btnNext.textContent='▶  GO DEEPER';
      btnNext.className='s-btn';
      btnNext.style.color=''; btnNext.style.borderColor=''; btnNext.style.textShadow='';
      btnNext.onclick=nextLevel;
    }

    // Render splits on win screen
    const winSplits=document.getElementById('win-splits');
    if(winSplits && S.splits.length){
      let sh='<div style="font-size:9px;letter-spacing:.2em;color:var(--amber);opacity:.5;margin-bottom:4px">— SPLITS —</div>';
      S.splits.forEach(sp=>{
        sh+='<div style="font-size:10px;color:var(--muted)"><span style="color:var(--amber);opacity:.5">LV'+sp.level+'</span> &nbsp; <span style="color:var(--cyan)">'+fmtTime(sp.time)+'</span> <span style="opacity:.35">(+'+fmtTime(sp.levelTime)+')</span></div>';
      });
      winSplits.innerHTML=sh;
    } else if(winSplits) winSplits.innerHTML='';

    setTimeout(async ()=>{
      showScreen(S.scrWin);
      if(isFinalLevel){
        // High score entry on victory
        const qualifies = await isHighScore(runPts);
        if(qualifies){
          winHsEntry.style.display='';
          showInitialsEntry(winHsEntry, async(initials)=>{
            await insertScore(initials, runPts);
            winHsScores.style.display='';
            renderScoreTable(winHsScores, runPts);
          });
        } else {
          winHsEntry.style.display='none';
        }
        winHsScores.style.display='';
        renderScoreTable(winHsScores);
      } else {
        winHsEntry.style.display='none';
        winHsScores.style.display='none';
      }
    },700);
  }
}

// ── Invincibility flash ───────────────────────────────────
export function iframeFlash(){
  const theme=getTheme(S.currentLevel);
  if(S.player.iframes>0){
    S.canvas.style.opacity=Math.floor(Date.now()/70)%2===0?'0.6':'1';
    S.scene.fog.color.setHex(Math.floor(Date.now()/70)%2===0?((S.ACC>>2)&0x3f3f3f):theme.fog);
  } else {
    S.canvas.style.opacity='1';
    S.scene.fog.color.setHex(theme.fog);
  }
}

// ── Atmosphere ────────────────────────────────────────────
export function updateAtmosphere(){
  let minDist=999;
  S.enemies.forEach(e=>{
    const dx=S.player.x-e.mesh.position.x, dz=S.player.z-e.mesh.position.z;
    minDist=Math.min(minDist,Math.sqrt(dx*dx+dz*dz));
  });
  if(S.player.iframes<=0&&minDist<8){
    const t=Math.max(0,1-minDist/8);
    const r=Math.floor(0x04+t*0x10);
    const g=Math.floor(0x1a+t*0x06);
    const b=Math.floor(0x04-t*0x02);
    S.scene.fog.color.setRGB(r/255,g/255,b/255);
  }
}

