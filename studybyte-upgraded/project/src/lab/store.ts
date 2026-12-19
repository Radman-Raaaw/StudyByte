import { useCallback, useEffect, useState } from 'react';
import type { Card } from './studybot';
import type { GameKind } from './gamegen';

/* Everything the student creates (materials, notes, cards, grades, points, challenges) is saved
   in this browser with localStorage, so it survives a refresh. Nothing starts pre-filled. */

export type ThemeId = 'forest' | 'ocean' | 'sunset' | 'grape';
export const THEMES: Array<{ id: ThemeId; label: string; swatch: string }> = [
  { id: 'forest', label: 'Forest', swatch: '#8fd07d' },
  { id: 'ocean', label: 'Ocean', swatch: '#7fd1e8' },
  { id: 'sunset', label: 'Sunset', swatch: '#ffb270' },
  { id: 'grape', label: 'Grape', swatch: '#c9a7f5' },
];
export const HEROES = ['hero-1', 'hero-2', 'hero-3', 'hero-4', 'hero-5', 'hero-6'];
export const LEVELS = ['Grade 5', 'Grade 8', 'Grade 10', 'O Level', 'A Level', 'University'];
export const TOPIC_CHOICES = ['Mathematics', 'Biology', 'History', 'Creative Arts', 'Chemistry', 'Physics', 'English', 'Geography', 'Computer Science', 'Languages'];

export type Difficulty = 'easy' | 'medium' | 'hard' | 'extreme';
export type Chapter = { id: string; code: string; title: string; text: string; words: number; source: string; done: boolean; added: string };
export type ActiveChallenge = { chapterId: string; difficulty: Difficulty; startedAt: number; limitSeconds: number; won: boolean; status: 'running' | 'done' | 'failed'; points: number };
export type HistoryItem = { title: string; difficulty: Difficulty; result: 'done' | 'failed' | 'gave up'; points: number; date: string };
export type Play = { kind: GameKind; code: string; score: number; won: boolean; date: string };
export type Grade = { id: string; code: string; name: string; pct: number };
export type Profile = {
  loggedIn: boolean; name: string; avatar: string; theme: ThemeId; level: string; topics: string[];
  aiCheckins: boolean; large: boolean; contrast: boolean;
};
export type LabState = {
  profile: Profile; notes: Record<string, string>; cards: Record<string, Card[]>; chapters: Chapter[];
  grades: Grade[]; targets: Record<string, number>; plays: Play[]; lastKind: GameKind | null;
  challenge: ActiveChallenge | null; history: HistoryItem[];
  points: number; focusSeconds: number; streak: number; lastVisit: string;
};

export const uid = (): string => Math.random().toString(36).slice(2, 9);
export const todayKey = (): string => new Date().toISOString().slice(0, 10);

const KEY = 'studybyte_lab_v2';

function defaults(): LabState {
  return {
    profile: { loggedIn: false, name: '', avatar: HEROES[0], theme: 'forest', level: 'Grade 8', topics: ['Mathematics', 'Biology', 'History', 'Creative Arts'], aiCheckins: true, large: false, contrast: false },
    notes: {}, cards: {}, chapters: [], grades: [], targets: {}, plays: [], lastKind: null, challenge: null, history: [],
    points: 0, focusSeconds: 0, streak: 1, lastVisit: todayKey(),
  };
}

function load(): LabState {
  const base = defaults();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<LabState>;
    const merged: LabState = { ...base, ...saved, profile: { ...base.profile, ...(saved.profile ?? {}) } };
    if (!merged.profile.avatar.startsWith('hero-')) merged.profile.avatar = HEROES[0];
    const today = todayKey();
    if (merged.lastVisit !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      merged.streak = merged.lastVisit === yesterday ? merged.streak + 1 : 1;
      merged.lastVisit = today;
    }
    return merged;
  } catch {
    return base;
  }
}

export type Lab = { state: LabState; update: (change: (current: LabState) => LabState) => void; reset: () => void };

export function useLab(): Lab {
  const [state, setState] = useState<LabState>(load);
  useEffect(() => {
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage may be blocked; the app still works */ }
  }, [state]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.profile.theme;
    root.dataset.large = state.profile.large ? '1' : '0';
    root.dataset.contrast = state.profile.contrast ? '1' : '0';
  }, [state.profile.theme, state.profile.large, state.profile.contrast]);
  const update = useCallback((change: (current: LabState) => LabState) => setState(change), []);
  const reset = useCallback(() => setState(defaults()), []);
  return { state, update, reset };
}
