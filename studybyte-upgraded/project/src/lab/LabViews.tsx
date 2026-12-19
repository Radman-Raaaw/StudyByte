import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import * as bot from './studybot';
import type { BotContext, Card } from './studybot';
import { cardsFromText } from './gamegen';
import { PersonaliseFields } from './Welcome';
import { AI_NOTE, Heading } from './Materials';
import type { LabSubject } from './Materials';
import { uid } from './store';
import type { Lab } from './store';

/* ---------- StudyBot chat ---------- */
type Message = { from: 'you' | 'bot'; text: string };
const quickPrompts = ['What is due?', 'Make my study plan', 'Summarise my notes', 'I feel stressed'];

export function BuddyView({ ctx, onUsed }: { ctx: BotContext; onUsed: () => void }) {
  const [messages, setMessages] = useState<Message[]>([{ from: 'bot', text: `Hi ${ctx.name}! I am StudyBot. Ask me about your notes, your homework or your plan.` }]);
  const [text, setText] = useState('');
  function send(raw: string): void {
    const clean = raw.trim().slice(0, 300);
    if (!clean) return;
    setMessages((current) => [...current, { from: 'you', text: clean }, { from: 'bot', text: bot.chat(clean, ctx) }]);
    setText('');
    onUsed();
  }
  return (
    <div className="view-page">
      <Heading eyebrow="StudyBot / built-in AI" title="Ask StudyBot anything in your notes." intro="It answers from your own chapters, notes and tasks, with no internet needed." />
      <section className="panel lab-panel">
        <p className="form-helper">{AI_NOTE}</p>
        <div className="chat-log" aria-live="polite">{messages.map((m, i) => <div key={i} className={`bubble bubble-${m.from}`}><strong>{m.from === 'bot' ? 'StudyBot' : 'You'}</strong><pre>{m.text}</pre></div>)}</div>
        <div className="chip-row">{quickPrompts.map((p) => <button key={p} className="chip" type="button" onClick={() => send(p)}>{p}</button>)}</div>
        <form className="inline-form" onSubmit={(event) => { event.preventDefault(); send(text); }}>
          <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Ask StudyBot" maxLength={300} />
          <button className="primary-button" type="submit">Send</button>
        </form>
      </section>
    </div>
  );
}

/* ---------- Learn lab toolkit: notes, summary, cards, game ---------- */
export function Toolkit({ subject, lab, cards, onGame, onNotice }: { subject: LabSubject; lab: Lab; cards: Card[]; onGame: (text: string, cards: Card[], code: string) => void; onNotice: (text: string) => void }) {
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [summary, setSummary] = useState('');
  const notes = lab.state.notes[subject.code] ?? '';
  function addCard(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!front.trim() || !back.trim()) return;
    lab.update((s) => ({ ...s, cards: { ...s.cards, [subject.code]: [...(s.cards[subject.code] ?? []), { front: front.trim(), back: back.trim() }] }, points: s.points + 2 }));
    setFront(''); setBack('');
  }
  function autoCards(): void {
    const made = cardsFromText(notes, 8);
    if (!made.length) { onNotice('Write a few full sentences in your notes first, then StudyBot can make cards.'); return; }
    lab.update((s) => ({ ...s, cards: { ...s.cards, [subject.code]: [...(s.cards[subject.code] ?? []), ...made] }, points: s.points + 2 }));
    onNotice(`${made.length} flashcards made from your notes.`);
  }
  return (
    <section className="panel lab-panel">
      <p className="eyebrow">{subject.name} toolkit</p>
      <label className="lab-label">Your notes (saved automatically)
        <textarea value={notes} rows={5} onChange={(event) => lab.update((s) => ({ ...s, notes: { ...s.notes, [subject.code]: event.target.value } }))} placeholder="Type or paste your notes. StudyBot builds summaries, flashcards and games from them." /></label>
      <div className="lab-actions">
        <button className="outline-button" type="button" onClick={() => setSummary(bot.summarize(notes, 3).map((s) => `• ${s}`).join('\n') || 'Write some notes first.')}>Summarise my notes</button>
        <button className="outline-button" type="button" onClick={autoCards}>Make flashcards from notes</button>
        <button className="primary-button" type="button" onClick={() => onGame(notes, cards, subject.code)}>Build a game from my notes</button>
      </div>
      {summary && <pre className="lab-output">{summary}</pre>}
      <form className="inline-form" onSubmit={addCard}>
        <input value={front} onChange={(event) => setFront(event.target.value)} placeholder="New flashcard question" />
        <input value={back} onChange={(event) => setBack(event.target.value)} placeholder="Answer" />
        <button className="outline-button" type="submit">Add card</button>
      </form>
      <p className="form-helper">{cards.length} flashcards for this subject. {AI_NOTE}</p>
    </section>
  );
}

/* ---------- Progress, grades and parent/teacher view ---------- */
export function GradesView({ subjects, lab, level }: { subjects: LabSubject[]; lab: Lab; level: number }) {
  const { grades, targets, plays, focusSeconds, streak, points, chapters } = lab.state;
  const [code, setCode] = useState(subjects[0]?.code ?? '');
  const [name, setName] = useState('');
  const [pct, setPct] = useState('');
  const cleared = chapters.filter((c) => c.done).length;
  function addGrade(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value = Number(pct);
    if (!Number.isFinite(value) || value < 0 || value > 100 || !code) return;
    lab.update((s) => ({ ...s, grades: [...s.grades, { id: uid(), code, name: name.trim() || 'Test', pct: value }], points: s.points + 3 }));
    setName(''); setPct('');
  }
  const rows = subjects.map((subject) => {
    const marks = grades.filter((g) => g.code === subject.code).map((g) => g.pct);
    if (!marks.length) return null;
    const current = marks.reduce((a, b) => a + b, 0) / marks.length;
    const slope = marks.length > 1 ? (marks[marks.length - 1] - marks[0]) / (marks.length - 1) : 0;
    const predicted = Math.round(Math.max(0, Math.min(100, current + slope * 2)));
    const goal = targets[subject.code] ?? 80;
    return { subject, current: Math.round(current), predicted, goal, marks };
  });
  return (
    <div className="view-page">
      <Heading eyebrow="Progress / grades" title="See how you are doing." intro="Your points, study time and marks in one place, plus a predicted grade and a summary for parents and teachers." />
      <section className="lab-stats">
        <div className="lab-stat"><span>Points</span><strong>{points}</strong></div>
        <div className="lab-stat"><span>Focus time</span><strong>{Math.round(focusSeconds / 60)} min</strong></div>
        <div className="lab-stat"><span>Games played</span><strong>{plays.length}</strong></div>
        <div className="lab-stat"><span>Chapters cleared</span><strong>{cleared}</strong></div>
      </section>
      <section className="panel lab-panel">
        <p className="eyebrow">Grade tracker</p>
        <form className="inline-form" onSubmit={addGrade}>
          <select value={code} onChange={(event) => setCode(event.target.value)}>{subjects.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}</select>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Test name" />
          <input value={pct} onChange={(event) => setPct(event.target.value)} placeholder="Mark %" inputMode="numeric" required />
          <button className="primary-button" type="submit">Add grade</button>
        </form>
        {rows.map((row) => row && (
          <div key={row.subject.id} className="grade-row">
            <div><strong>{row.subject.name}</strong><span className="muted-copy"> now {row.current}% · predicted {row.predicted}%</span></div>
            <div className="grade-bar"><i style={{ width: `${row.current}%` }} /><b style={{ left: `${row.goal}%` }} title={`Goal ${row.goal}%`} /></div>
            <label className="grade-goal">Goal %<input type="number" min={0} max={100} value={row.goal} onChange={(event) => lab.update((s) => ({ ...s, targets: { ...s.targets, [row.subject.code]: Math.max(0, Math.min(100, Number(event.target.value) || 0)) } }))} /></label>
            <p className="muted-copy">{row.predicted >= row.goal ? 'On track for your goal.' : `Aim for about ${Math.min(100, Math.round(row.goal + (row.goal - row.predicted)))}% on the next tests to reach ${row.goal}%.`} Marks: {row.marks.join('%, ')}%</p>
          </div>
        ))}
        {!rows.some(Boolean) && <p className="muted-copy">Add a grade to see your prediction.</p>}
        <p className="form-helper">Prediction = current average plus your recent trend. It is a simple estimate, not a guarantee.</p>
      </section>
      <section className="panel lab-panel">
        <p className="eyebrow">Parent and teacher view</p>
        <p className="reader-body">Level {level} · {points} points · {Math.round(focusSeconds / 60)} minutes of focused study · {plays.length} games played · {cleared} chapters cleared · {streak} day streak.</p>
        <button className="outline-button" type="button" onClick={() => window.print()}>Print this summary</button>
      </section>
    </div>
  );
}

/* ---------- Settings ---------- */
export function SettingsView({ lab, onLogout }: { lab: Lab; onLogout: () => void }) {
  const { profile } = lab.state;
  return (
    <div className="view-page">
      <Heading eyebrow="Settings / you" title="Make Studybyte yours." intro="Change your look, your level and how much StudyBot checks in." />
      <section className="panel lab-panel">
        <label className="lab-label">Nickname<input value={profile.name} maxLength={16} onChange={(event) => lab.update((s) => ({ ...s, profile: { ...s.profile, name: event.target.value } }))} /></label>
        <PersonaliseFields draft={profile} showTopics={false} onChange={(changes) => lab.update((s) => ({ ...s, profile: { ...s.profile, ...changes } }))} />
        <div className="lab-actions"><button className="outline-button" type="button" onClick={onLogout}>Log out</button>
          <button className="outline-button" type="button" onClick={() => { if (window.confirm('Reset your chapters, notes, points and settings?')) lab.reset(); }}>Reset all my data</button></div>
      </section>
    </div>
  );
}

/* ---------- Focus mode ---------- */
export function FocusPill({ onSave, onActive }: { onSave: (seconds: number) => void; onActive: (active: boolean) => void }) {
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (start === null) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [start]);
  function toggle(): void {
    if (start === null) { setStart(Date.now()); setNow(Date.now()); onActive(true); return; }
    onSave(Math.round((Date.now() - start) / 1000));
    setStart(null);
    onActive(false);
  }
  const seconds = start === null ? 0 : Math.max(0, Math.round((now - start) / 1000));
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  return <button className={`focus-pill ${start !== null ? 'focus-pill-on' : ''}`} type="button" onClick={toggle}>{start === null ? 'Focus mode' : `Stop · ${clock}`}</button>;
}

/* ---------- StudyBot check-in ---------- */
export function CheckinToast({ text, onChallenge, onClose }: { text: string; onChallenge: () => void; onClose: () => void }) {
  return (
    <div className="lab-toast" role="status">
      <div className="lab-toast-head"><strong>StudyBot check-in</strong><button className="outline-button" type="button" onClick={onClose}>Dismiss</button></div>
      <p>{text}</p>
      <div className="lab-actions"><button className="primary-button" type="button" onClick={onChallenge}>Start a challenge</button><button className="outline-button" type="button" onClick={onClose}>I am on it</button></div>
      <p className="form-helper">StudyBot can make mistakes.</p>
    </div>
  );
}
