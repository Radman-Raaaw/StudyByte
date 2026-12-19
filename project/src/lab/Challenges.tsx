import { useState } from 'react';
import { InsertHere } from './InsertHere';
import { DIFFICULTIES, challengeSeconds } from './challenge';
import { GAME_INFO, makeGame } from './gamegen';
import type { GameKind, GameSpec } from './gamegen';
import { Heading } from './Materials';
import type { LabSubject } from './Materials';
import type { Chapter, Difficulty, Lab } from './store';

const clock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/* ---------- Challenges: a random chapter, a time limit, four difficulties ---------- */
export function ChallengesView({ subjects, lab, now, onPlayChapter, onFinish, onGiveUp, goMaterials }: {
  subjects: LabSubject[]; lab: Lab; now: number; onPlayChapter: (chapter: Chapter, level: Difficulty) => void;
  onFinish: () => void; onGiveUp: () => void; goMaterials: () => void;
}) {
  const [code, setCode] = useState('any');
  const [level, setLevel] = useState<Difficulty>('medium');
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  const { chapters, challenge, history } = lab.state;
  const chapter = challenge ? chapters.find((c) => c.id === challenge.chapterId) ?? null : null;
  const subjectName = (c: string): string => subjects.find((s) => s.code === c)?.name ?? 'General';

  function assign(): void {
    const inTopic = chapters.filter((c) => code === 'any' || c.code === code);
    if (!inTopic.length) { setMessage('There are no chapters for that topic yet. Add one in Materials first.'); return; }
    const fresh = inTopic.filter((c) => !c.done);
    const pool = fresh.length ? fresh : inTopic;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const timing = challengeSeconds(pick.text, level);
    lab.update((s) => ({ ...s, challenge: { chapterId: pick.id, difficulty: level, startedAt: Date.now(), limitSeconds: timing.seconds, won: false, status: 'running', points: 0 } }));
    setMessage(fresh.length ? '' : 'You have cleared every chapter in that topic, so StudyBot picked one to replay.');
    setReading(false);
  }
  const clear = (): void => lab.update((s) => ({ ...s, challenge: null }));

  const remaining = challenge ? challenge.limitSeconds - (now - challenge.startedAt) / 1000 : 0;
  const timing = chapter && challenge ? challengeSeconds(chapter.text, challenge.difficulty) : null;
  const diff = challenge ? DIFFICULTIES.find((d) => d.id === challenge.difficulty) : undefined;

  return (
    <div className="view-page">
      <Heading eyebrow="Challenges / beat the clock" title="Clear a chapter before time runs out." intro="StudyBot picks a random chapter from your topic and sets a time limit from its length and how dense it is. Read it, win its game and finish in time to earn points." />
      {!challenge && (
        <section className="panel lab-panel">
          {chapters.length === 0 ? (
            <div className="empty-state"><InsertHere size={48} name="empty" /><strong>You need a chapter first</strong><span>Scan a page or paste text in Materials, then come back here.</span>
              <button className="primary-button" type="button" onClick={goMaterials}>Go to Materials</button></div>
          ) : (
            <>
              <label className="lab-label">Topic<select value={code} onChange={(event) => setCode(event.target.value)}><option value="any">Any topic</option>{subjects.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}</select></label>
              <p className="eyebrow">Difficulty</p>
              <div className="difficulty-grid">{DIFFICULTIES.map((d) => (
                <button key={d.id} type="button" className={`difficulty-card ${level === d.id ? 'difficulty-on' : ''}`} onClick={() => setLevel(d.id)}>
                  <InsertHere size={34} name={`difficulty-${d.id}`} /><strong>{d.label}</strong><span>{d.note}</span><span>{d.base} base points</span>
                </button>
              ))}</div>
              <button className="primary-button" type="button" onClick={assign}>Assign me a random chapter</button>
              {message && <p className="form-helper">{message}</p>}
            </>
          )}
        </section>
      )}
      {challenge && chapter && timing && diff && (
        <section className="panel lab-panel challenge-live">
          <p className="eyebrow">{diff.label} challenge · {subjectName(chapter.code)}</p>
          <h2>{chapter.title}</h2>
          {challenge.status === 'running' && (
            <>
              <div className={`countdown ${remaining < 60 ? 'countdown-low' : ''}`} aria-live="polite">{clock(remaining)}</div>
              <p className="muted-copy">{chapter.words} words, density {Math.round(timing.complexity * 100)}%. Base time {timing.baseMinutes} min × {diff.multiplier} for {diff.label} = {timing.minutes} min.</p>
              <div className="lab-actions">
                <button className="outline-button" type="button" onClick={() => setReading((v) => !v)}>{reading ? 'Hide chapter' : 'Read the chapter'}</button>
                <button className="primary-button" type="button" onClick={() => onPlayChapter(chapter, challenge.difficulty)}>{challenge.won ? 'Play again' : 'Play the chapter game'}</button>
                <button className="primary-button" type="button" disabled={!challenge.won} onClick={onFinish}>Finish challenge</button>
                <button className="outline-button" type="button" onClick={onGiveUp}>Give up</button>
              </div>
              <p className="form-helper">{challenge.won ? 'You cleared the game. Finish now to bank your points; faster means more.' : 'Win the chapter game to unlock Finish.'}</p>
              {reading && <p className="reader-body">{chapter.text}</p>}
            </>
          )}
          {challenge.status === 'done' && (
            <div className="activity-complete"><h3>Challenge cleared</h3><div className="xp-result">+{challenge.points} points</div><button className="primary-button" type="button" onClick={clear}>New challenge</button></div>
          )}
          {challenge.status === 'failed' && (
            <div className="activity-complete"><h3>Time ran out</h3><p>No points this time. Try an easier level or study the chapter again.</p><button className="primary-button" type="button" onClick={clear}>New challenge</button></div>
          )}
        </section>
      )}
      <section className="panel lab-panel">
        <p className="eyebrow">Recent challenges</p>
        {history.length === 0 && <p className="muted-copy">Nothing yet. Your finished challenges show up here.</p>}
        {history.slice(0, 6).map((h, i) => <div key={i} className="history-row"><strong>{h.title}</strong><span>{h.difficulty} · {h.result} · {h.points} points · {h.date}</span></div>)}
      </section>
    </div>
  );
}

/* ---------- Arcade: StudyBot builds a 2D game from your material ---------- */
export function ArcadeView({ subjects, lab, onPlay, onNotice }: { subjects: LabSubject[]; lab: Lab; onPlay: (spec: GameSpec, title: string, code: string) => void; onNotice: (text: string) => void }) {
  const { chapters, notes, cards, lastKind } = lab.state;
  const sources = [
    ...chapters.map((c) => ({ value: `chapter:${c.id}`, label: c.title })),
    ...subjects.filter((s) => (notes[s.code] ?? '').trim() || (cards[s.code] ?? []).length).map((s) => ({ value: `notes:${s.code}`, label: `${s.name} notes and flashcards` })),
  ];
  const [source, setSource] = useState('');
  const [level, setLevel] = useState<Difficulty>('medium');
  const [force, setForce] = useState<GameKind | 'auto'>('auto');
  const [spec, setSpec] = useState<GameSpec | null>(null);
  const [code, setCode] = useState('');
  const chosen = source || sources[0]?.value || '';

  function create(): void {
    const [type, id] = chosen.split(':');
    let text = ''; let deck: Array<{ front: string; back: string }> = []; let subjectCode = '';
    if (type === 'chapter') { const c = chapters.find((x) => x.id === id); text = c?.text ?? ''; subjectCode = c?.code ?? ''; }
    else { text = notes[id] ?? ''; deck = cards[id] ?? []; subjectCode = id; }
    const made = makeGame(text, deck, level, lastKind, force === 'auto' ? undefined : force);
    if (!made) { onNotice('StudyBot needs more text to build a game. Add a longer chapter or more notes.'); return; }
    setSpec(made); setCode(subjectCode);
  }
  return (
    <div className="view-page">
      <Heading eyebrow="Arcade / game maker" title="StudyBot builds a game from your material." intro="Pick something you have added, choose how hard it should be, and StudyBot decides which 2D game to make and sets the rules." />
      <section className="panel lab-panel">
        {sources.length === 0 ? (
          <div className="empty-state"><InsertHere size={48} name="empty" /><strong>Nothing to play with yet</strong><span>Add a chapter in Materials or write notes in the Learn lab, then StudyBot can build a game.</span></div>
        ) : (
          <>
            <label className="lab-label">Material<select value={chosen} onChange={(event) => setSource(event.target.value)}>{sources.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
            <p className="eyebrow">Difficulty</p>
            <div className="chip-row">{DIFFICULTIES.map((d) => <button key={d.id} type="button" className={`chip ${level === d.id ? 'chip-on' : ''}`} onClick={() => setLevel(d.id)}>{d.label}</button>)}</div>
            <p className="eyebrow">Game</p>
            <div className="chip-row">
              <button type="button" className={`chip ${force === 'auto' ? 'chip-on' : ''}`} onClick={() => setForce('auto')}>Let StudyBot choose</button>
              {(Object.keys(GAME_INFO) as GameKind[]).map((k) => <button key={k} type="button" className={`chip ${force === k ? 'chip-on' : ''}`} onClick={() => setForce(k)}>{GAME_INFO[k].title}</button>)}
            </div>
            <button className="primary-button" type="button" onClick={create}>Build my game</button>
          </>
        )}
      </section>
      {spec && (
        <section className="panel lab-panel">
          <div className="slot-row"><InsertHere size={64} name="game-ready" /><div><p className="eyebrow">Your game is ready</p><h2>{spec.title}</h2></div></div>
          <p className="reader-body">{GAME_INFO[spec.kind].how}</p>
          <p className="form-helper">Why this game: {spec.why}</p>
          <div className="lab-actions"><button className="primary-button" type="button" onClick={() => onPlay(spec, spec.title, code)}>Play</button><button className="outline-button" type="button" onClick={create}>Build another</button></div>
        </section>
      )}
    </div>
  );
}

/* ---------- Leaderboard ---------- */
export type Row = { nickname: string; points: number };
export function LeaderboardView({ rows, me, online, loading, onRefresh }: { rows: Row[]; me: Row; online: boolean; loading: boolean; onRefresh: () => void }) {
  const merged = rows.some((r) => r.nickname === me.nickname)
    ? rows.map((r) => (r.nickname === me.nickname ? { ...r, points: Math.max(r.points, me.points) } : r))
    : [...rows, me];
  const sorted = [...merged].sort((a, b) => b.points - a.points).slice(0, 20);
  return (
    <div className="view-page">
      <Heading eyebrow="Leaderboard / points" title="See who is leading." intro="Earn points from games, challenges, finished tasks and focus time." />
      <section className="panel lab-panel">
        <div className="lab-actions"><button className="outline-button" type="button" onClick={onRefresh} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</button>
          <span className="muted-copy">{online ? 'Live board shared with everyone using this site.' : 'Offline sample board. Run the leaderboard SQL in Supabase to make it live.'}</span></div>
        <ol className="board">{sorted.map((r, i) => (
          <li key={r.nickname} className={`board-row ${r.nickname === me.nickname ? 'board-me' : ''}`}>
            <span className="board-rank">{i + 1}</span><InsertHere size={32} name="player" /><strong>{r.nickname}{r.nickname === me.nickname ? ' (you)' : ''}</strong><span className="board-points">{r.points} pts</span>
          </li>
        ))}</ol>
      </section>
    </div>
  );
}
