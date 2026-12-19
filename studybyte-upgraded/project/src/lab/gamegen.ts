/**
 * Game AI: StudyBot's game maker. It runs in the browser (no internet, no API).
 * It reads a chapter or notes, finds the key terms, then DECIDES which 2D game to build and how hard to make it:
 *   1. Find terms     -> fill-the-gap items from the text (and flashcards)
 *   2. Choose a game  -> from how many terms there are and how long the answers are, skipping the game played last
 *   3. Set the rules  -> lives, speed and number of rounds come from the difficulty
 * The games themselves are drawn in Games.tsx.
 */
import { makeQuiz } from './studybot';
import type { Card } from './studybot';
import type { Difficulty } from './store';

export type GameKind = 'catch' | 'invaders' | 'maze' | 'match';
export type Item = { prompt: string; answer: string; wrong: string[] };
export type GameSpec = { kind: GameKind; title: string; why: string; items: Item[]; rounds: number; lives: number; speed: number; gap: number; level: Difficulty };

export const GAME_INFO: Record<GameKind, { title: string; how: string }> = {
  catch: { title: 'Answer Catcher', how: 'Move the basket with the arrow keys, A and D, or drag. Catch the block with the right answer. Wrong blocks cost a life.' },
  invaders: { title: 'Term Invaders', how: 'Move the ship with the arrow keys or A and D, fire with Space, and shoot the invader that holds the right answer.' },
  maze: { title: 'Knowledge Maze', how: 'Walk through the maze with the arrow keys or WASD. Reach the lettered token that matches the right answer.' },
  match: { title: 'Memory Match', how: 'Click two cards to flip them. Match each term with its clue. Too many mismatches and you lose.' },
};

const LEVELS: Record<Difficulty, { lives: number; speed: number; gap: number; rounds: number }> = {
  easy: { lives: 5, speed: 70, gap: 90, rounds: 5 },
  medium: { lives: 4, speed: 95, gap: 70, rounds: 6 },
  hard: { lives: 3, speed: 125, gap: 55, rounds: 8 },
  extreme: { lives: 2, speed: 160, gap: 40, rounds: 10 },
};

function shuffle<T>(items: T[]): T[] {
  return items.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
}

/** Step 1: turn text and flashcards into items the games can use. */
export function buildItems(text: string, cards: Card[]): Item[] {
  return makeQuiz(text, cards, 30, false, cards)
    .map((q) => ({ prompt: q.q.replace(/^Fill the gap: /, ''), answer: q.options[q.answer], wrong: q.options.filter((_, i) => i !== q.answer) }))
    .filter((item) => item.answer && item.wrong.length >= 1);
}

/** Flashcards made automatically from text. */
export function cardsFromText(text: string, max = 8): Card[] {
  return buildItems(text, []).slice(0, max).map((item) => ({ front: item.prompt, back: item.answer }));
}

/** Step 2: choose the game. */
export function chooseGame(items: Item[], lastKind: GameKind | null): { kind: GameKind; why: string } {
  const avg = items.reduce((sum, item) => sum + item.answer.length, 0) / Math.max(1, items.length);
  const short = avg <= 16;
  const kinds: GameKind[] = short ? ['catch', 'invaders', 'maze'] : ['catch', 'invaders'];
  if (short && items.length >= 4) kinds.push('match');
  const fresh = kinds.filter((k) => k !== lastKind);
  const kind = (fresh.length ? fresh : kinds)[Math.floor(Math.random() * (fresh.length || kinds.length))];
  const skipped = lastKind && kinds.includes(lastKind) ? ` It skipped ${GAME_INFO[lastKind].title}, which you played last.` : '';
  return { kind, why: `StudyBot found ${items.length} terms with ${short ? 'short' : 'long'} answers and compared ${kinds.length} game types.${skipped}` };
}

/** Step 3: set the rules. Returns null if the text is too short to build a game. */
export function makeGame(text: string, cards: Card[], level: Difficulty, lastKind: GameKind | null, force?: GameKind): GameSpec | null {
  const items = buildItems(text, cards);
  if (items.length < 3) return null;
  let kind: GameKind;
  let why: string;
  if (force && !(force === 'match' && items.length < 4)) { kind = force; why = `You picked ${GAME_INFO[force].title}.`; }
  else ({ kind, why } = chooseGame(items, lastKind));
  const cfg = LEVELS[level];
  const rounds = Math.min(items.length, kind === 'match' ? 6 : cfg.rounds);
  return {
    kind, title: GAME_INFO[kind].title, items: shuffle(items).slice(0, rounds), rounds, lives: cfg.lives, speed: cfg.speed, gap: cfg.gap, level,
    why: `${why} Difficulty ${level}: ${cfg.lives} lives, speed ${cfg.speed}.`,
  };
}
