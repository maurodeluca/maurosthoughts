// DEAD_PIXEL.EXE — Procedural maze generation.
import { S } from './state.js';

// ── Procedural maze generation (improved) ─────────────────
export function generateMaze(rows, cols) {
  if (rows % 2 === 0) rows++;
  if (cols % 2 === 0) cols++;
  S.MH = rows; S.MW = cols;

  const grid = [];
  for (let r = 0; r < S.MH; r++) {
    grid[r] = [];
    for (let c = 0; c < S.MW; c++) grid[r][c] = 1;
  }

  // Step 1: Carve base maze with recursive backtracker
  const stack = [];
  const sr = 1, sc = 1;
  grid[sr][sc] = 0;
  stack.push([sr, sc]);
  const dirs = [[0,2],[0,-2],[2,0],[-2,0]];

  while (stack.length > 0) {
    const [cr, cc] = stack[stack.length - 1];
    const neighbors = [];
    for (const [dr, dc] of dirs) {
      const nr = cr+dr, nc = cc+dc;
      if (nr > 0 && nr < S.MH-1 && nc > 0 && nc < S.MW-1 && grid[nr][nc] === 1) {
        neighbors.push([nr, nc, cr+dr/2, cc+dc/2]);
      }
    }
    if (neighbors.length === 0) { stack.pop(); }
    else {
      const [nr, nc, wr, wc] = neighbors[Math.floor(Math.random()*neighbors.length)];
      grid[wr][wc] = 0; grid[nr][nc] = 0;
      stack.push([nr, nc]);
    }
  }

  // Step 2: Carve rooms — small arenas scattered through the maze
  const roomCount = Math.floor(rows * cols * 0.003) + 1 + Math.min(S.currentLevel, 4);
  const rooms = [];
  for (let attempt = 0; attempt < roomCount * 8; attempt++) {
    if (rooms.length >= roomCount) break;
    const rw = 3 + Math.floor(Math.random() * 2) * 2; // 3 or 5 wide
    const rh = 3 + Math.floor(Math.random() * 2) * 2;
    const rr = 2 + Math.floor(Math.random() * (S.MH - rh - 3));
    const rc = 2 + Math.floor(Math.random() * (S.MW - rw - 3));
    // Check no overlap with other rooms (with 1-cell buffer)
    let overlap = false;
    for (const rm of rooms) {
      if (rr-1 < rm.r+rm.h+1 && rr+rh+1 > rm.r-1 && rc-1 < rm.c+rm.w+1 && rc+rw+1 > rm.c-1) {
        overlap = true; break;
      }
    }
    if (overlap) continue;
    // Carve
    for (let dr = 0; dr < rh; dr++) for (let dc = 0; dc < rw; dc++) {
      const cr = rr + dr, cc = rc + dc;
      if (cr > 0 && cr < S.MH-1 && cc > 0 && cc < S.MW-1) grid[cr][cc] = 0;
    }
    rooms.push({ r: rr, c: rc, h: rh, w: rw, centerR: rr + Math.floor(rh/2), centerC: rc + Math.floor(rw/2) });
  }

  // Step 3: Ensure rooms connect to corridor network — carve a passage from each room edge to nearest corridor
  rooms.forEach(rm => {
    const exits = [
      [rm.r - 1, rm.centerC], [rm.r + rm.h, rm.centerC],
      [rm.centerR, rm.c - 1], [rm.centerR, rm.c + rm.w],
    ];
    let connected = false;
    for (const [er, ec] of exits) {
      if (er > 0 && er < S.MH-1 && ec > 0 && ec < S.MW-1 && grid[er][ec] === 0) { connected = true; break; }
    }
    if (!connected) {
      // Carve outward from a random room edge until we hit open space
      const [er, ec] = exits[Math.floor(Math.random() * exits.length)];
      const ddr = er < rm.centerR ? -1 : er > rm.centerR ? 1 : 0;
      const ddc = ec < rm.centerC ? -1 : ec > rm.centerC ? 1 : 0;
      let cr = er, cc = ec;
      for (let s = 0; s < 8; s++) {
        if (cr <= 0 || cr >= S.MH-1 || cc <= 0 || cc >= S.MW-1) break;
        grid[cr][cc] = 0;
        if (s > 0 && grid[cr + ddr]?.[cc + ddc] === 0) break;
        cr += ddr; cc += ddc;
      }
    }
  });

  // Step 4: Open extra passages for playability (loop creation)
  const extra = Math.floor((rows * cols) * 0.035);
  for (let i = 0; i < extra; i++) {
    const r = 2 + Math.floor(Math.random()*(S.MH-4));
    const c = 2 + Math.floor(Math.random()*(S.MW-4));
    if (grid[r][c] === 1) {
      let fn = 0;
      if (grid[r-1]?.[c] === 0) fn++;
      if (grid[r+1]?.[c] === 0) fn++;
      if (grid[r]?.[c-1] === 0) fn++;
      if (grid[r]?.[c+1] === 0) fn++;
      if (fn >= 2) grid[r][c] = 0;
    }
  }

  // Step 5: BFS from start to find distances — place exit at furthest reachable cell
  const dist = Array.from({length:S.MH}, () => new Int32Array(S.MW).fill(-1));
  const bfsQ = [[1, 1]];
  dist[1][1] = 0;
  let head = 0;
  const bfsDirs = [[0,1],[0,-1],[1,0],[-1,0]];
  while (head < bfsQ.length) {
    const [br, bc] = bfsQ[head++];
    for (const [dr, dc] of bfsDirs) {
      const nr = br+dr, nc = bc+dc;
      if (nr > 0 && nr < S.MH-1 && nc > 0 && nc < S.MW-1 && grid[nr][nc] !== 1 && dist[nr][nc] < 0) {
        dist[nr][nc] = dist[br][bc] + 1;
        bfsQ.push([nr, nc]);
      }
    }
  }

  // Exit = furthest reachable floor cell
  let exitR = -1, exitC = -1, maxDist = 0;
  for (let r = 1; r < S.MH-1; r++) for (let c = 1; c < S.MW-1; c++) {
    if (grid[r][c] === 0 && dist[r][c] > maxDist) {
      maxDist = dist[r][c]; exitR = r; exitC = c;
    }
  }
  if (exitR < 0) { exitR = S.MH-2; exitC = S.MW-2; grid[exitR][exitC] = 0; }
  grid[exitR][exitC] = 2;

  // Step 6: Find dead ends (cells with exactly 1 open neighbor)
  const deadEnds = [];
  const floorCells = [];
  for (let r = 1; r < S.MH-1; r++) for (let c = 1; c < S.MW-1; c++) {
    if (grid[r][c] !== 0) continue;
    if (r === 1 && c === 1) continue; // skip start
    floorCells.push([r, c]);
    let openN = 0;
    if (grid[r-1]?.[c] !== 1) openN++;
    if (grid[r+1]?.[c] !== 1) openN++;
    if (grid[r]?.[c-1] !== 1) openN++;
    if (grid[r]?.[c+1] !== 1) openN++;
    if (openN === 1) deadEnds.push([r, c]);
  }

  // Step 6b: Reserve terminal cell FIRST — pick furthest dead-end from start
  S.TERMINAL_CELL = null;
  const usedCells = new Set();
  usedCells.add('1,1'); usedCells.add(`${exitR},${exitC}`);
  {
    let bestDE = null, bestDist = 0;
    // Try dead-ends first
    deadEnds.forEach(([r,c]) => {
      if (grid[r][c]===2) return;
      if (dist[r][c] > bestDist) { bestDist=dist[r][c]; bestDE=[r,c]; }
    });
    // Fallback to any floor cell (for boss levels with few dead-ends)
    if (!bestDE) {
      floorCells.forEach(([r,c]) => {
        if (grid[r][c]===2 || (r===1&&c===1)) return;
        if (dist[r][c] > bestDist) { bestDist=dist[r][c]; bestDE=[r,c]; }
      });
    }
    if (bestDE) {
      S.TERMINAL_CELL = bestDE;
      usedCells.add(`${bestDE[0]},${bestDE[1]}`);
    }
  }

  // Step 7: Place fragments — prioritize dead ends and rooms, then spread remaining
  // ONLY use BFS-reachable cells (dist >= 0) to prevent unreachable fragments
  S.THOUGHT_CELLS = [];
  // Shuffle dead ends and rooms
  const shuffDE = [...deadEnds].filter(([r,c]) => dist[r][c] > 0).sort(() => Math.random() - 0.5);
  const roomCenters = rooms.map(rm => [rm.centerR, rm.centerC]).filter(([r,c]) => grid[r][c] === 0 && !(r===exitR && c===exitC) && dist[r][c] > 0);
  const shuffRC = roomCenters.sort(() => Math.random() - 0.5);
  // Fill from dead ends first, then room centers, then random floor
  const fragSources = [...shuffDE, ...shuffRC];
  for (const [r, c] of fragSources) {
    if (S.THOUGHT_CELLS.length >= S.numFragments) break;
    const key = `${r},${c}`;
    if (usedCells.has(key)) continue;
    usedCells.add(key);
    S.THOUGHT_CELLS.push([r, c]);
  }
  // Fill remaining with spread floor cells (only reachable ones)
  if (S.THOUGHT_CELLS.length < S.numFragments) {
    const shuffFloor = [...floorCells].filter(([r,c]) => dist[r][c] > 0).sort(() => Math.random() - 0.5);
    const step = Math.max(1, Math.floor(shuffFloor.length / (S.numFragments - S.THOUGHT_CELLS.length)));
    for (let i = 0; S.THOUGHT_CELLS.length < S.numFragments && i < shuffFloor.length; i += step) {
      const [r, c] = shuffFloor[i];
      const key = `${r},${c}`;
      if (!usedCells.has(key)) { usedCells.add(key); S.THOUGHT_CELLS.push([r, c]); }
    }
  }

  // Step 8: Place enemies — near fragments (guarding) + some roamers far from start
  S.ENEMY_STARTS = [];
  const guardCandidates = [];
  S.THOUGHT_CELLS.forEach(([fr, fc]) => {
    // Find floor cells 2-4 away from fragment
    for (const [r, c] of floorCells) {
      const md = Math.abs(r - fr) + Math.abs(c - fc);
      if (md >= 2 && md <= 5 && !usedCells.has(`${r},${c}`)) guardCandidates.push([r, c]);
    }
  });
  const SAFE_DIST = 6; // min Manhattan distance from player start (1,1)
  const shuffGuard = [...new Set(guardCandidates.map(JSON.stringify))].map(JSON.parse)
    .filter(([r,c]) => Math.abs(r-1)+Math.abs(c-1) >= SAFE_DIST)
    .sort(() => Math.random() - 0.5);
  const farCandidates = floorCells.filter(([r,c]) => dist[r][c] > maxDist * 0.4 && Math.abs(r-1)+Math.abs(c-1) >= SAFE_DIST).sort(() => Math.random() - 0.5);

  // Half guards, half roamers
  const guardCount = Math.ceil(S.numEnemies / 2);
  for (let i = 0; i < guardCount && i < shuffGuard.length && S.ENEMY_STARTS.length < S.numEnemies; i++) {
    S.ENEMY_STARTS.push(shuffGuard[i]);
  }
  for (let i = 0; S.ENEMY_STARTS.length < S.numEnemies && i < farCandidates.length; i++) {
    const [r, c] = farCandidates[i];
    const already = S.ENEMY_STARTS.some(([er,ec]) => er===r && ec===c);
    if (!already) S.ENEMY_STARTS.push(farCandidates[i]);
  }

  // Step 9: Place portal pairs — available from level 3+, more in bigger maps
  S.PORTAL_PAIRS = [];
  if (S.currentLevel >= 3) {
    const numPortals = Math.min(Math.floor((S.currentLevel - 2) / 2) + 1, 4);
    // Cells occupied by fragments — portals must not overlap
    const fragmentSet = new Set(S.THOUGHT_CELLS.map(([r,c]) => `${r},${c}`));
    // Find rooms far apart
    const roomCenters = rooms.map(rm => [rm.centerR, rm.centerC]);
    // Also include distant dead-ends as portal candidates
    const portalCandidates = [...roomCenters, ...deadEnds.filter(([r,c]) => dist[r][c] > maxDist * 0.3)]
      .filter(([r,c]) => !fragmentSet.has(`${r},${c}`));
    const shuffPortal = portalCandidates.sort(() => Math.random() - 0.5);
    const usedPortal = new Set();
    for (let i = 0; S.PORTAL_PAIRS.length < numPortals && i < shuffPortal.length - 1; i++) {
      const [r1, c1] = shuffPortal[i];
      // Find another candidate far enough away
      for (let j = i + 1; j < shuffPortal.length; j++) {
        const [r2, c2] = shuffPortal[j];
        const md = Math.abs(r1 - r2) + Math.abs(c1 - c2);
        const k1 = `${r1},${c1}`, k2 = `${r2},${c2}`;
        if (md >= Math.floor(rows * 0.4) && !usedPortal.has(k1) && !usedPortal.has(k2)) {
          usedPortal.add(k1); usedPortal.add(k2);
          S.PORTAL_PAIRS.push([r1, c1, r2, c2]);
          break;
        }
      }
    }
  }

  // Step 10: Place trap tiles (~5% of floor cells, not near start, not on fragments/exit)
  S.TRAP_CELLS = [];
  if (!S.isBossLevel) {
    const trapCount = Math.max(3, Math.floor(floorCells.length * 0.05));
    const trapCandidates = floorCells.filter(([r,c]) => {
      if (dist[r][c] < 4) return false; // not near start
      if (usedCells.has(`${r},${c}`)) return false;
      if (grid[r][c] === 2) return false;
      return true;
    }).sort(() => Math.random()-0.5);
    for (let i = 0; i < trapCount && i < trapCandidates.length; i++) {
      S.TRAP_CELLS.push(trapCandidates[i]);
    }
  }

  // Step 11: Place bonus fragment near highest enemy density
  S.BONUS_CELL = null;
  if (!S.isBossLevel && S.ENEMY_STARTS.length > 0) {
    let bestCell = null, bestScore = -1;
    const enemySet = new Set(S.ENEMY_STARTS.map(([r,c])=>`${r},${c}`));
    floorCells.forEach(([r,c]) => {
      if (usedCells.has(`${r},${c}`) || grid[r][c]===2) return;
      let sc = 0;
      S.ENEMY_STARTS.forEach(([er,ec]) => {
        const md = Math.abs(r-er)+Math.abs(c-ec);
        if (md < 6) sc += (6-md);
      });
      if (sc > bestScore) { bestScore = sc; bestCell = [r,c]; }
    });
    if (bestCell && bestScore > 3) S.BONUS_CELL = bestCell;
  }

  // Step 12: Place 1-2 pickup items in dead-ends without fragments
  S.PICKUP_CELLS = [];
  if (!S.isBossLevel) {
    const pickupTypes = [S.PICKUP_EMP, S.PICKUP_SCANNER, S.PICKUP_OVERCLOCK, S.PICKUP_REPAIR, S.PICKUP_INVINCIBLE];
    const pickupNames = ['EMP','SCANNER','OVERCLOCK','REPAIR','INVINCIBLE'];
    const availDE = deadEnds.filter(([r,c]) => !usedCells.has(`${r},${c}`) && grid[r][c]===0)
      .sort(() => Math.random()-0.5);
    const numPickups = Math.min(1 + Math.floor(S.currentLevel/3), 2, availDE.length);
    for (let i = 0; i < numPickups; i++) {
      const [r,c] = availDE[i];
      const type = pickupTypes[Math.floor(Math.random()*pickupTypes.length)];
      S.PICKUP_CELLS.push({r,c,type});
      usedCells.add(`${r},${c}`);
    }
  }

  // Step 13: Identify toggle walls (4-6 walls that border two floor cells)
  // Never place toggle walls adjacent to fragment dead-ends (would block only path)
  S.TOGGLE_WALLS = [];
  if (!S.isBossLevel && S.currentLevel >= 2) {
    const fragNeighborSet = new Set();
    S.THOUGHT_CELLS.forEach(([fr,fc]) => {
      [[0,1],[0,-1],[1,0],[-1,0]].forEach(([dr,dc]) => {
        const nr=fr+dr, nc=fc+dc;
        if(nr>=0 && nr<S.MH && nc>=0 && nc<S.MW && grid[nr][nc]===1) fragNeighborSet.add(`${nr},${nc}`);
      });
    });
    const toggleCandidates = [];
    for (let r=2; r<S.MH-2; r++) for (let c=2; c<S.MW-2; c++) {
      if (grid[r][c] !== 1) continue;
      if (fragNeighborSet.has(`${r},${c}`)) continue; // skip walls adjacent to fragments
      // Check N-S passage or E-W passage
      const ns = grid[r-1]?.[c]===0 && grid[r+1]?.[c]===0;
      const ew = grid[r]?.[c-1]===0 && grid[r]?.[c+1]===0;
      if ((ns && !ew) || (ew && !ns)) {
        toggleCandidates.push({r,c});
      }
    }
    const shuffToggle = toggleCandidates.sort(() => Math.random()-0.5);
    const numToggle = Math.min(4 + Math.floor(S.currentLevel/2), 6, shuffToggle.length);
    for (let i = 0; i < numToggle; i++) S.TOGGLE_WALLS.push(shuffToggle[i]);
  }

  S.MAZE = grid;
  S.MAZE._rooms = rooms;
  S.MAZE._deadEnds = deadEnds;
  S.MAZE._dist = dist;
}

