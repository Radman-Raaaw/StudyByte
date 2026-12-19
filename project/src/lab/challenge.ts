/* Challenge rules: how much time a chapter gets.
   1. Reading + practice time = words / 150 words per minute + 6 minutes for the game.
   2. A harder-to-read chapter (long sentences, long words) adds up to 40% more time.
   3. The chosen difficulty then multiplies the time:
        Easy x2.0 (lots of time), Medium x1.5 (average), Hard x1.15 (less than average),
        Extreme x0.85 (very little time, but still manageable). */
import type { Difficulty } from './store';

export const DIFFICULTIES: Array<{ id: Difficulty; label: string; note: string; multiplier: number; base: number }> = [
  { id: 'easy', label: 'Easy', note: 'Lots of time', multiplier: 2.0, base: 50 },
  { id: 'medium', label: 'Medium', note: 'Average time', multiplier: 1.5, base: 100 },
  { id: 'hard', label: 'Hard', note: 'Less than average', multiplier: 1.15, base: 200 },
  { id: 'extreme', label: 'Extreme', note: 'Very little time, still doable', multiplier: 0.85, base: 400 },
];

export const countWords = (text: string): number => {
  const clean = text.trim();
  if (!clean) return 0;

  // SegmentScript-like international text when the browser supports it (including CJK).
  const Segmenter = (Intl as typeof Intl & {
    Segmenter?: new (locales?: string | string[], options?: { granularity: 'word' }) => {
      segment(value: string): Iterable<{ isWordLike?: boolean }>;
    };
  }).Segmenter;
  if (Segmenter) {
    const segmenter = new Segmenter(undefined, { granularity: 'word' });
    return Array.from(segmenter.segment(clean)).filter((part) => part.isWordLike).length;
  }

  return clean.split(/\s+/u).filter(Boolean).length;
};

/** 0 (easy to read) to 1 (dense), from sentence length and long-word share. */
export function complexity(text: string): number {
  const words = text.match(/[\p{L}\p{M}'’]+/gu) ?? [];
  if (!words.length) return 0;
  const sentenceCount = Math.max(1, (text.match(/[.!?！？。]+/gu) ?? []).length);
  const avgSentence = words.length / sentenceCount;
  const longShare = words.filter((w) => w.length >= 8).length / words.length;
  const score = Math.min(1, avgSentence / 30) * 0.5 + Math.min(1, longShare / 0.25) * 0.5;
  return Math.round(score * 100) / 100;
}

export function challengeSeconds(text: string, level: Difficulty): { seconds: number; minutes: number; baseMinutes: number; complexity: number } {
  const c = complexity(text);
  const baseMinutes = countWords(text) / 150 + 6;
  const factor = 1 + c * 0.4;
  const mult = DIFFICULTIES.find((d) => d.id === level)?.multiplier ?? 1.5;
  const minutes = Math.max(5, Math.round(baseMinutes * factor * mult));
  return { seconds: minutes * 60, minutes, baseMinutes: Math.round(baseMinutes * 10) / 10, complexity: c };
}

/** Points for finishing: the difficulty's base, plus up to 50% extra for time left over. */
export function challengePoints(level: Difficulty, limitSeconds: number, usedSeconds: number): number {
  const base = DIFFICULTIES.find((d) => d.id === level)?.base ?? 100;
  const left = Math.max(0, limitSeconds - usedSeconds) / Math.max(1, limitSeconds);
  return Math.round(base + base * 0.5 * left);
}
