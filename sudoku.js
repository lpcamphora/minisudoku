// Lógica do Mini Sudoku 6x6 (blocos de 2 linhas x 3 colunas)
export const SIZE = 6;
const BOX_R = 2;
const BOX_C = 3;

// ---- Progressão de dificuldade ----
// Cada dificuldade tem a sua própria contagem de níveis.
// A cada 25 níveis, o puzzle começa com 1 número a menos, até o mínimo da dificuldade.
// Ao concluir o nível 100 do Fácil ou do Médio, o jogo avança automaticamente para a próxima.
export const LEVELS_PER_STEP = 25;
export const TIER_LEVELS = 100;
export const TIERS = {
  easy: { start: 22, floor: 19 },
  medium: { start: 18, floor: 15 },
  hard: { start: 14, floor: 10 }, // abaixo de 10 o gerador quase nunca acha puzzle de solução única
};

export function cluesFor(tier, level) {
  const { start, floor } = TIERS[tier];
  const step = Math.floor((Math.max(level, 1) - 1) / LEVELS_PER_STEP);
  return Math.max(floor, start - step);
}

// Quantos níveis faltam para avançar de dificuldade (null no Difícil; 0 se já passou)
export function levelsUntilNextTier(tier, level) {
  if (tier === "hard") return null;
  return Math.max(0, TIER_LEVELS - level + 1);
}

export function peersOf(idx) {
  const r = Math.floor(idx / SIZE);
  const c = idx % SIZE;
  const br = r - (r % BOX_R);
  const bc = c - (c % BOX_C);
  const set = new Set();
  for (let i = 0; i < SIZE; i++) {
    set.add(r * SIZE + i);
    set.add(i * SIZE + c);
  }
  for (let rr = 0; rr < BOX_R; rr++) {
    for (let cc = 0; cc < BOX_C; cc++) set.add((br + rr) * SIZE + bc + cc);
  }
  set.delete(idx);
  return set;
}

function canPlace(grid, idx, v) {
  for (const j of peersOf(idx)) if (grid[j] === v) return false;
  return true;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fill(grid) {
  const idx = grid.indexOf(0);
  if (idx === -1) return true;
  for (const v of shuffle([1, 2, 3, 4, 5, 6])) {
    if (canPlace(grid, idx, v)) {
      grid[idx] = v;
      if (fill(grid)) return true;
      grid[idx] = 0;
    }
  }
  return false;
}

function countSolutions(grid, limit = 2) {
  const idx = grid.indexOf(0);
  if (idx === -1) return 1;
  let count = 0;
  for (let v = 1; v <= 6; v++) {
    if (canPlace(grid, idx, v)) {
      grid[idx] = v;
      count += countSolutions(grid, limit - count);
      grid[idx] = 0;
      if (count >= limit) break;
    }
  }
  return count;
}

// Uma tentativa: remove números um a um, mantendo solução única
function attempt(targetClues) {
  const solution = Array(SIZE * SIZE).fill(0);
  fill(solution);
  const puzzle = [...solution];
  let clues = SIZE * SIZE;
  for (const idx of shuffle([...Array(SIZE * SIZE).keys()])) {
    if (clues <= targetClues) break;
    const backup = puzzle[idx];
    puzzle[idx] = 0;
    if (countSolutions([...puzzle]) !== 1) puzzle[idx] = backup;
    else clues--;
  }
  return { puzzle, solution, clues };
}

// Gera o puzzle do nível. Em níveis com poucos números, repete até acertar a meta.
export function generatePuzzleFor(tier, level) {
  const target = cluesFor(tier, level);
  let best = null;
  for (let i = 0; i < 40; i++) {
    const res = attempt(target);
    if (!best || res.clues < best.clues) best = res;
    if (res.clues <= target) break;
  }
  return { puzzle: best.puzzle, solution: best.solution, clues: best.clues };
}
