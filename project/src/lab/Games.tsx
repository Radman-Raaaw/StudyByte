import { useEffect, useRef, useState } from 'react';
import { GAME_INFO } from './gamegen';
import type { GameKind, GameSpec, Item } from './gamegen';

/* The four 2D games, drawn on a canvas. Each game is a small "engine" with the same shape:
   update(dt, input) moves things, draw(ctx) paints them, pointer() and step() handle taps and steps. */
export const W = 480;
export const H = 640;
const TOP = 130; // the question panel sits above this line

export type Input = { left: boolean; right: boolean; fire: boolean };
export type GameState = { score: number; lives: number; round: number; total: number; over: boolean; won: boolean };
export type Game = {
  update: (dt: number, input: Input) => void;
  draw: (ctx: CanvasRenderingContext2D) => void;
  pointer: (x: number, y: number, phase: 'down' | 'move') => void;
  step: (dx: number, dy: number) => void;
  state: () => GameState;
};
export type GameResult = { score: number; won: boolean; kind: GameKind; lives: number };

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
function shuffle<T>(items: T[]): T[] {
  return items.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
}
const opts = (item: Item): Array<{ text: string; ok: boolean }> => shuffle([{ text: item.answer, ok: true }, ...item.wrong.slice(0, 3).map((text) => ({ text, ok: false }))]);
const clip = (text: string, n: number): string => (text.length > n ? `${text.slice(0, n - 3)}...` : text);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function palette() {
  const get = (name: string, fallback: string): string => (typeof document === 'undefined' ? fallback : getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback);
  return { bg: get('--forest-dark', '#10352d'), panel: get('--forest', '#183f35'), accent: get('--green', '#8fd07d'), warm: get('--orange', '#ed9561'), bad: get('--coral', '#ea7d76'), ink: '#f6f4e8' };
}
type Pal = ReturnType<typeof palette>;

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines: number): void {
  let line = '';
  let n = 0;
  for (const word of text.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + n * lh);
      n += 1;
      line = word;
      if (n >= maxLines) return;
    } else line = test;
  }
  if (line && n < maxLines) ctx.fillText(line, x, y + n * lh);
}

function backdrop(ctx: CanvasRenderingContext2D, P: Pal): void {
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}

function header(ctx: CanvasRenderingContext2D, P: Pal, s: GameState, prompt: string): void {
  ctx.fillStyle = P.panel;
  ctx.fillRect(0, 0, W, TOP);
  ctx.fillStyle = P.accent;
  ctx.fillRect(0, TOP - 3, W, 3);
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px monospace';
  ctx.fillStyle = P.warm;
  ctx.fillText(`SCORE ${s.score}`, 12, 22);
  ctx.fillStyle = P.bad;
  ctx.fillText(`LIVES ${s.lives}`, 170, 22);
  ctx.fillStyle = P.accent;
  ctx.fillText(`ROUND ${Math.min(s.round + 1, s.total)}/${s.total}`, 330, 22);
  ctx.fillStyle = P.ink;
  ctx.font = '15px monospace';
  wrap(ctx, prompt, 12, 52, W - 24, 20, 4);
}

function box(ctx: CanvasRenderingContext2D, P: Pal, x: number, y: number, w: number, h: number, text: string, size = 12): void {
  ctx.fillStyle = P.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = P.accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = P.ink;
  ctx.font = `${size}px monospace`;
  ctx.textAlign = 'center';
  wrap(ctx, text, x + w / 2, y + 18, w - 12, size + 3, 3);
  ctx.textAlign = 'left';
}

const newState = (spec: GameSpec, total: number): GameState => ({ score: 0, lives: spec.lives, round: 0, total, over: false, won: false });

/* ---- Game 1: Answer Catcher ---- */
function makeCatch(spec: GameSpec): Game {
  const P = palette();
  const s = newState(spec, spec.items.length);
  const BW = 108, BH = 52, PW = 110, PY = H - 56;
  let px = W / 2;
  let combo = 0;
  let blocks: Array<{ x: number; y: number; text: string; ok: boolean }> = [];
  const spawn = (): void => {
    const o = opts(spec.items[s.round]);
    const lane = W / o.length;
    blocks = o.map((c, k) => ({ x: lane * k + lane / 2, y: TOP - BH / 2 - rnd(0, spec.gap * 2.2), text: c.text, ok: c.ok }));
  };
  spawn();
  return {
    state: () => s,
    step: () => undefined,
    pointer: (x) => { px = clamp(x, PW / 2, W - PW / 2); },
    update(dt, input) {
      if (s.over) return;
      px = clamp(px + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 380 * dt, PW / 2, W - PW / 2);
      for (const b of [...blocks]) {
        b.y += spec.speed * dt;
        const hit = b.y + BH / 2 >= PY && b.y - BH / 2 <= PY + 22 && Math.abs(b.x - px) < (BW + PW) / 2 - 10;
        if (hit) {
          blocks = blocks.filter((o) => o !== b);
          if (b.ok) {
            combo += 1; s.score += 10 + combo * 2; s.round += 1;
            if (s.round >= s.total) { s.over = true; s.won = true; return; }
            spawn(); return;
          }
          combo = 0; s.lives -= 1;
          if (s.lives <= 0) { s.over = true; return; }
        } else if (b.y - BH / 2 > H) {
          blocks = blocks.filter((o) => o !== b);
          if (b.ok) { combo = 0; s.lives -= 1; if (s.lives <= 0) { s.over = true; return; } spawn(); return; }
        }
      }
    },
    draw(ctx) {
      backdrop(ctx, P);
      for (const b of blocks) box(ctx, P, b.x - BW / 2, b.y - BH / 2, BW, BH, clip(b.text, 40));
      ctx.fillStyle = P.warm;
      ctx.fillRect(px - PW / 2, PY, PW, 22);
      header(ctx, P, s, spec.items[Math.min(s.round, spec.items.length - 1)].prompt);
    },
  };
}

/* ---- Game 2: Term Invaders ---- */
function makeInvaders(spec: GameSpec): Game {
  const P = palette();
  const s = newState(spec, spec.items.length);
  const FW = 104, FH = 50, SY = H - 50;
  let sx = W / 2;
  let dir = 1;
  let bullet: { x: number; y: number } | null = null;
  let cooldown = 0;
  let foes: Array<{ x: number; y: number; text: string; ok: boolean }> = [];
  const spawn = (): void => {
    const o = opts(spec.items[s.round]);
    const lane = (W - 20) / o.length;
    foes = o.map((c, k) => ({ x: 10 + lane * k + lane / 2, y: TOP + FH / 2 + 10, text: c.text, ok: c.ok }));
    dir = 1;
  };
  spawn();
  return {
    state: () => s,
    step: () => undefined,
    pointer: (x) => { sx = clamp(x, 24, W - 24); },
    update(dt, input) {
      if (s.over) return;
      sx = clamp(sx + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 360 * dt, 24, W - 24);
      cooldown -= dt;
      if (input.fire && !bullet && cooldown <= 0) { bullet = { x: sx, y: SY - 12 }; cooldown = 0.25; }
      if (bullet) { bullet.y -= 560 * dt; if (bullet.y < TOP) bullet = null; }
      for (const f of foes) { f.x += dir * spec.speed * 0.6 * dt; f.y += spec.speed * 0.07 * dt; }
      if (foes.some((f) => f.x + FW / 2 > W - 4) || foes.some((f) => f.x - FW / 2 < 4)) { dir = -dir; foes.forEach((f) => { f.y += 14; f.x += dir * 2; }); }
      if (bullet) {
        const b = bullet;
        const f = foes.find((o) => Math.abs(b.x - o.x) < FW / 2 && Math.abs(b.y - o.y) < FH / 2);
        if (f) {
          bullet = null;
          if (f.ok) {
            s.score += 15; s.round += 1;
            if (s.round >= s.total) { s.over = true; s.won = true; return; }
            spawn(); return;
          }
          foes = foes.filter((o) => o !== f); s.lives -= 1;
          if (s.lives <= 0) { s.over = true; return; }
        }
      }
      if (foes.some((f) => f.y + FH / 2 >= SY - 16)) { s.lives -= 1; if (s.lives <= 0) { s.over = true; return; } spawn(); }
    },
    draw(ctx) {
      backdrop(ctx, P);
      for (const f of foes) box(ctx, P, f.x - FW / 2, f.y - FH / 2, FW, FH, clip(f.text, 36), 11);
      if (bullet) { ctx.fillStyle = P.warm; ctx.fillRect(bullet.x - 3, bullet.y - 10, 6, 14); }
      ctx.fillStyle = P.accent;
      ctx.fillRect(sx - 22, SY, 44, 16);
      ctx.fillRect(sx - 6, SY - 10, 12, 12);
      header(ctx, P, s, spec.items[Math.min(s.round, spec.items.length - 1)].prompt);
    },
  };
}

/* ---- Game 3: Knowledge Maze ---- */
function makeMaze(spec: GameSpec): Game {
  const P = palette();
  const s = newState(spec, spec.items.length);
  const N = 11, T = 40, OX = 20, OY = 176;
  const grid: number[][] = Array.from({ length: N }, () => Array<number>(N).fill(1));
  const stack: Array<[number, number]> = [[1, 1]];
  grid[1][1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const dirs = shuffle<[number, number]>([[2, 0], [-2, 0], [0, 2], [0, -2]]).filter(([dx, dy]) => cx + dx > 0 && cy + dy > 0 && cx + dx < N - 1 && cy + dy < N - 1 && grid[cy + dy][cx + dx] === 1);
    if (!dirs.length) { stack.pop(); continue; }
    const [dx, dy] = dirs[0];
    grid[cy + dy / 2][cx + dx / 2] = 0;
    grid[cy + dy][cx + dx] = 0;
    stack.push([cx + dx, cy + dy]);
  }
  for (let i = 0; i < 10; i += 1) { // knock out a few walls so the maze has loops
    const x = 1 + Math.floor(Math.random() * (N - 2));
    const y = 1 + Math.floor(Math.random() * (N - 2));
    if (grid[y][x] === 1 && ((grid[y][x - 1] === 0 && grid[y][x + 1] === 0) || (grid[y - 1][x] === 0 && grid[y + 1][x] === 0))) grid[y][x] = 0;
  }
  let px = 1, py = 1;
  let tokens: Array<{ x: number; y: number; text: string; ok: boolean; letter: string }> = [];
  const place = (): void => {
    const o = opts(spec.items[s.round]);
    const free: Array<[number, number]> = [];
    for (let y = 1; y < N - 1; y += 1) for (let x = 1; x < N - 1; x += 1) if (grid[y][x] === 0 && Math.abs(x - px) + Math.abs(y - py) >= 3) free.push([x, y]);
    const spots = shuffle(free);
    tokens = o.map((c, k) => ({ x: spots[k][0], y: spots[k][1], text: c.text, ok: c.ok, letter: 'ABCD'[k] }));
  };
  place();
  return {
    state: () => s,
    update: () => undefined,
    pointer: () => undefined,
    step(dx, dy) {
      if (s.over) return;
      const nx = px + dx, ny = py + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || grid[ny][nx] === 1) return;
      px = nx; py = ny;
      const t = tokens.find((k) => k.x === px && k.y === py);
      if (!t) return;
      if (t.ok) {
        s.score += 15; s.round += 1;
        if (s.round >= s.total) { s.over = true; s.won = true; return; }
        place();
      } else {
        tokens = tokens.filter((k) => k !== t); s.lives -= 1;
        if (s.lives <= 0) s.over = true;
      }
    },
    draw(ctx) {
      backdrop(ctx, P);
      for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
        ctx.fillStyle = grid[y][x] === 1 ? P.panel : 'rgba(255,255,255,0.06)';
        ctx.fillRect(OX + x * T, OY + y * T, T - 1, T - 1);
      }
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      for (const t of tokens) {
        ctx.fillStyle = P.accent;
        ctx.fillRect(OX + t.x * T + 4, OY + t.y * T + 4, T - 9, T - 9);
        ctx.fillStyle = P.bg;
        ctx.fillText(t.letter, OX + t.x * T + T / 2 - 1, OY + t.y * T + T / 2 + 6);
      }
      ctx.fillStyle = P.warm;
      ctx.fillRect(OX + px * T + 6, OY + py * T + 6, T - 13, T - 13);
      header(ctx, P, s, spec.items[Math.min(s.round, spec.items.length - 1)].prompt);
      ctx.font = '12px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = P.ink;
      tokens.forEach((t, k) => ctx.fillText(`${t.letter}: ${clip(t.text, 26)}`, 12 + (k % 2) * 236, TOP + 18 + Math.floor(k / 2) * 18));
    },
  };
}

/* ---- Game 4: Memory Match ---- */
function makeMatch(spec: GameSpec): Game {
  const P = palette();
  const pairs = spec.items.slice(0, 6);
  const s = newState(spec, pairs.length);
  s.lives += 4; // memory games always have some wrong guesses, so give a few extra lives
  const cards = shuffle(pairs.flatMap((it, i) => [{ id: i, text: it.answer, term: true, up: false, done: false }, { id: i, text: it.prompt, term: false, up: false, done: false }]));
  const CW = 144, CH = 100;
  const pos = (i: number): { x: number; y: number } => ({ x: 14 + (i % 3) * 154, y: TOP + 14 + Math.floor(i / 3) * 118 });
  let hold = 0;
  return {
    state: () => s,
    step: () => undefined,
    update(dt) {
      if (hold > 0) { hold -= dt; if (hold <= 0) cards.forEach((c) => { if (!c.done) c.up = false; }); }
    },
    pointer(x, y, phase) {
      if (phase !== 'down' || s.over || hold > 0) return;
      const i = cards.findIndex((_, k) => { const p = pos(k); return x >= p.x && x <= p.x + CW && y >= p.y && y <= p.y + CH; });
      if (i < 0 || cards[i].up || cards[i].done) return;
      cards[i].up = true;
      const open = cards.filter((c) => c.up && !c.done);
      if (open.length < 2) return;
      if (open[0].id === open[1].id) {
        open.forEach((c) => { c.done = true; });
        s.score += 20; s.round += 1;
        if (s.round >= s.total) { s.over = true; s.won = true; }
      } else {
        s.lives -= 1; hold = 0.9;
        if (s.lives <= 0) s.over = true;
      }
    },
    draw(ctx) {
      backdrop(ctx, P);
      cards.forEach((c, i) => {
        const p = pos(i);
        if (c.up || c.done) box(ctx, P, p.x, p.y, CW, CH, clip(c.text, c.term ? 40 : 90), 11);
        else { ctx.fillStyle = P.warm; ctx.fillRect(p.x, p.y, CW, CH); ctx.fillStyle = P.bg; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'center'; ctx.fillText('?', p.x + CW / 2, p.y + CH / 2 + 10); ctx.textAlign = 'left'; }
        if (c.done) { ctx.strokeStyle = P.accent; ctx.lineWidth = 5; ctx.strokeRect(p.x, p.y, CW, CH); }
      });
      header(ctx, P, s, 'Flip two cards. Match each term with its clue.');
    },
  };
}

export function createEngine(spec: GameSpec): Game {
  if (spec.kind === 'invaders') return makeInvaders(spec);
  if (spec.kind === 'maze') return makeMaze(spec);
  if (spec.kind === 'match') return makeMatch(spec);
  return makeCatch(spec);
}

/* ---- The pop-up window that runs a game ---- */
export function GameModal({ spec, title, onClose, onFinish }: { spec: GameSpec; title: string; onClose: () => void; onFinish: (result: GameResult) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const input = useRef<Input>({ left: false, right: false, fire: false });
  const reported = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<GameResult | null>(null);

  useEffect(() => {
    const game = createEngine(spec);
    gameRef.current = game;
    reported.current = false;
    setResult(null);
    let last = performance.now();
    let raf = 0;
    const loop = (now: number): void => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      game.update(dt, input.current);
      const ctx = canvas.getContext('2d');
      if (ctx) game.draw(ctx);
      const st = game.state();
      if (st.over) {
        if (!reported.current) {
          reported.current = true;
          const r: GameResult = { score: st.score, won: st.won, kind: spec.kind, lives: st.lives };
          setResult(r);
          onFinish(r);
        }
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, attempt]);

  useEffect(() => {
    const set = (key: string, down: boolean): boolean => {
      const inp = input.current;
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') inp.left = down;
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') inp.right = down;
      else if (key === ' ') inp.fire = down;
      else return false;
      return true;
    };
    const onDown = (e: KeyboardEvent): void => {
      if (spec.kind === 'maze') {
        const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0], ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1] };
        const m = moves[e.key];
        if (m) { e.preventDefault(); gameRef.current?.step(m[0], m[1]); }
        return;
      }
      if (set(e.key, true) || e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
    };
    const onUp = (e: KeyboardEvent): void => { set(e.key, false); };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); };
  }, [spec.kind]);

  function toGame(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: ((e.clientX - rect.left) * W) / rect.width, y: ((e.clientY - rect.top) * H) / rect.height };
  }
  const hold = (key: 'left' | 'right' | 'fire', down: boolean): void => { input.current[key] = down; };
  const holdProps = (key: 'left' | 'right' | 'fire') => ({
    onPointerDown: () => hold(key, true), onPointerUp: () => hold(key, false), onPointerLeave: () => hold(key, false), onPointerCancel: () => hold(key, false),
  });

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card game-card" role="dialog" aria-modal="true">
        <div className="modal-header"><div><p className="eyebrow accent-eyebrow">{spec.level} · made by StudyBot</p><h2>{title}</h2></div>
          <button className="outline-button" type="button" onClick={onClose}>Close</button></div>
        <p className="form-helper">{GAME_INFO[spec.kind].how}</p>
        <canvas ref={canvasRef} className="game-canvas" width={W} height={H}
          onPointerDown={(e) => { const p = toGame(e); gameRef.current?.pointer(p.x, p.y, 'down'); }}
          onPointerMove={(e) => { if (e.buttons > 0) { const p = toGame(e); gameRef.current?.pointer(p.x, p.y, 'move'); } }} />
        <div className="game-controls">
          {spec.kind === 'maze' ? (
            <div className="dpad">
              <button type="button" className="outline-button" onClick={() => gameRef.current?.step(0, -1)}>Up</button>
              <button type="button" className="outline-button" onClick={() => gameRef.current?.step(-1, 0)}>Left</button>
              <button type="button" className="outline-button" onClick={() => gameRef.current?.step(1, 0)}>Right</button>
              <button type="button" className="outline-button" onClick={() => gameRef.current?.step(0, 1)}>Down</button>
            </div>
          ) : spec.kind === 'match' ? null : (
            <div className="dpad">
              <button type="button" className="outline-button" {...holdProps('left')}>Left</button>
              {spec.kind === 'invaders' && <button type="button" className="primary-button" {...holdProps('fire')}>Fire</button>}
              <button type="button" className="outline-button" {...holdProps('right')}>Right</button>
            </div>
          )}
        </div>
        {result && (
          <div className="game-result">
            <h3>{result.won ? 'You cleared it.' : 'Game over.'}</h3>
            <p>Score {result.score}. {result.won ? 'Great run. Points added.' : 'Points added for what you scored. Try again.'}</p>
            <div className="lab-actions">
              <button className="primary-button" type="button" onClick={() => setAttempt((n) => n + 1)}>Play again</button>
              <button className="outline-button" type="button" onClick={onClose}>Done</button>
            </div>
          </div>
        )}
        <p className="form-helper">Questions are built from your own material by StudyBot and can contain mistakes.</p>
      </div>
    </div>
  );
}
