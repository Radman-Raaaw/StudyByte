import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import * as bot from '@/lab/studybot';
import { useLab } from '@/lab/store';
import type { Chapter, Difficulty, Profile } from '@/lab/store';
import { InsertHere } from '@/lab/InsertHere';
import { Welcome } from '@/lab/Welcome';
import { BuddyView, CheckinToast, FocusPill, GradesView, SettingsView, Toolkit } from '@/lab/LabViews';
import { MaterialsView } from '@/lab/Materials';
import { ArcadeView, ChallengesView, LeaderboardView } from '@/lab/Challenges';
import type { Row } from '@/lab/Challenges';
import { GameModal } from '@/lab/Games';
import type { GameResult } from '@/lab/Games';
import { makeGame } from '@/lab/gamegen';
import type { GameSpec } from '@/lab/gamegen';
import { challengePoints } from '@/lab/challenge';

type View = 'dashboard' | 'work' | 'learn' | 'materials' | 'challenges' | 'arcade' | 'leaderboard' | 'buddy' | 'grades' | 'settings';
type SubjectColor = 'orange' | 'teal' | 'blue' | 'coral' | 'sage';
type Priority = 'high' | 'medium' | 'low';
type TaskKind = 'Homework' | 'Revision' | 'Project' | 'Quiz';
type Modal = 'task' | 'subject' | null;

type Subject = { id: string; name: string; code: string; icon: string; color: SubjectColor; created_at: string };
type Task = { id: string; subject_id: string; title: string; kind: TaskKind; due_date: string; priority: Priority; completed: boolean; created_at: string };
type GameRun = { spec: GameSpec; title: string; code: string; context: 'free' | 'challenge' };

const POPUP_MS = 3 * 60 * 1000; // how often StudyBot may check in (edit me)
const topicColors: SubjectColor[] = ['orange', 'teal', 'blue', 'coral', 'sage'];
const sampleBoard: Row[] = [
  { nickname: 'Pixel Panda', points: 420 }, { nickname: 'Byte Fox', points: 310 }, { nickname: 'Nova', points: 260 },
  { nickname: 'Mango', points: 180 }, { nickname: 'Zed', points: 90 },
];

function offsetDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}
const getDateKey = (): string => new Date().toISOString().slice(0, 10);

const fallbackSubjects: Subject[] = [
  { id: 'math', name: 'Mathematics', code: 'MATH', icon: '', color: 'orange', created_at: '' },
  { id: 'bio', name: 'Biology', code: 'BIO', icon: '', color: 'teal', created_at: '' },
  { id: 'hist', name: 'History', code: 'HIST', icon: '', color: 'blue', created_at: '' },
  { id: 'art', name: 'Creative Arts', code: 'ART', icon: '', color: 'coral', created_at: '' },
];
const fallbackTasks: Task[] = [
  { id: 'task-1', subject_id: 'math', title: 'Finish algebra practice set', kind: 'Homework', due_date: offsetDate(1), priority: 'high', completed: false, created_at: '' },
  { id: 'task-2', subject_id: 'bio', title: 'Review cell structure notes', kind: 'Revision', due_date: offsetDate(2), priority: 'medium', completed: false, created_at: '' },
  { id: 'task-3', subject_id: 'hist', title: 'Draft industrial revolution timeline', kind: 'Project', due_date: offsetDate(4), priority: 'low', completed: false, created_at: '' },
];

const navItems: Array<{ id: View; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'work', label: 'My work' },
  { id: 'learn', label: 'Learn lab' },
  { id: 'materials', label: 'Materials' },
  { id: 'challenges', label: 'Challenges' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'buddy', label: 'StudyBot' },
  { id: 'grades', label: 'Progress' },
];

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const formatDueDate = (value: string): string => dateFormatter.format(new Date(`${value}T12:00:00`));
function getDaysUntil(value: string): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${value}T00:00:00`).getTime() - start.getTime()) / 86400000);
}
const clock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function App() {
  const [view, setView] = useState<View>('dashboard');
  const [subjects, setSubjects] = useState<Subject[]>(fallbackSubjects);
  const [tasks, setTasks] = useState<Task[]>(fallbackTasks);
  const [modal, setModal] = useState<Modal>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [flippedCard, setFlippedCard] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [checkin, setCheckin] = useState<string | null>(null);
  const [focusing, setFocusing] = useState(false);
  const [game, setGame] = useState<GameRun | null>(null);
  const [now, setNow] = useState(Date.now());
  const [board, setBoard] = useState<Row[]>(sampleBoard);
  const [boardOnline, setBoardOnline] = useState(false);
  const [boardLoading, setBoardLoading] = useState(false);
  const lab = useLab();
  const popupRef = useRef<() => void>(() => undefined);

  /* Load subjects and tasks from Supabase (the sample data is used if it cannot connect). */
  useEffect(() => {
    let active = true;
    async function loadWorkspace(): Promise<void> {
      const [subjectResult, taskResult] = await Promise.all([
        supabase.from('subjects').select('*').order('created_at', { ascending: true }),
        supabase.from('tasks').select('*').order('due_date', { ascending: true }),
      ]);
      if (!active) return;
      if (subjectResult.error || taskResult.error) {
        setNotice('Sample mode is active while the study vault reconnects.');
      } else {
        setSubjects((subjectResult.data as Subject[]) ?? []);
        setTasks((taskResult.data as Task[]) ?? []);
      }
      setLoading(false);
    }
    void loadWorkspace();
    return () => { active = false; };
  }, []);

  /* Challenge clock: ticks every second and ends the challenge when the time is up. */
  const challengeRunning = lab.state.challenge?.status === 'running';
  useEffect(() => {
    if (!challengeRunning) return undefined;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      lab.update((s) => {
        const c = s.challenge;
        if (!c || c.status !== 'running' || Date.now() - c.startedAt < c.limitSeconds * 1000) return s;
        const title = s.chapters.find((x) => x.id === c.chapterId)?.title ?? 'Chapter';
        return { ...s, challenge: { ...c, status: 'failed' }, history: [{ title, difficulty: c.difficulty, result: 'failed', points: 0, date: getDateKey() }, ...s.history] };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challengeRunning, lab]);

  /* StudyBot check-ins (only if switched on). */
  popupRef.current = (): void => {
    if (!lab.state.profile.aiCheckins || document.hidden || focusing || game || checkin) return;
    setCheckin(bot.checkin(botContext));
  };
  useEffect(() => {
    if (!lab.state.profile.loggedIn) return undefined;
    const timer = window.setInterval(() => popupRef.current(), POPUP_MS);
    return () => window.clearInterval(timer);
  }, [lab.state.profile.loggedIn]);

  /* Leaderboard: share my points (a moment after they change) and read the top players. */
  useEffect(() => {
    const { loggedIn, name } = lab.state.profile;
    if (!loggedIn || !name) return undefined;
    const timer = window.setTimeout(() => {
      const send = async (): Promise<void> => {
        await supabase.from('leaderboard').upsert({ nickname: name, points: lab.state.points, updated_at: new Date().toISOString() }, { onConflict: 'nickname' });
      };
      void send();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [lab.state.points, lab.state.profile.name, lab.state.profile.loggedIn]);

  async function loadBoard(): Promise<void> {
    setBoardLoading(true);
    const { data, error } = await supabase.from('leaderboard').select('nickname, points').order('points', { ascending: false }).limit(20);
    if (error || !data) { setBoard(sampleBoard); setBoardOnline(false); } else { setBoard(data as Row[]); setBoardOnline(true); }
    setBoardLoading(false);
  }
  useEffect(() => {
    if (view !== 'leaderboard' && view !== 'dashboard') return undefined;
    void loadBoard();
    const timer = window.setInterval(() => void loadBoard(), 30000);
    return () => window.clearInterval(timer);
  }, [view]);

  const subjectById = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject])), [subjects]);
  const completedTasks = tasks.filter((task) => task.completed).length;
  const pendingTasks = tasks.filter((task) => !task.completed);
  const overallProgress = Math.min(100, Math.round((completedTasks / Math.max(tasks.length, 1)) * 100));
  const points = lab.state.points;
  const level = Math.floor(points / 100) + 1;
  const levelTitle = ['Rookie', 'Focused explorer', 'Quest hunter', 'Brain boss'][Math.min(3, Math.floor((level - 1) / 3))];
  const cardsFor = (code: string) => lab.state.cards[code] ?? [];
  const botContext: bot.BotContext = {
    name: lab.state.profile.name || 'Player',
    corpus: [...Object.values(lab.state.notes), ...lab.state.chapters.map((c) => c.text), ...Object.values(lab.state.cards).flat().map((c) => `${c.front} ${c.back}.`)].join('\n'),
    tasks: tasks.map((task) => ({ title: task.title, due: task.due_date, done: task.completed })),
    xp: points,
    quizzes: lab.state.plays.length,
  };
  const addPoints = (n: number): void => lab.update((s) => ({ ...s, points: Math.max(0, s.points + n) }));

  function selectView(next: View): void { setView(next); setMobileMenuOpen(false); }

  async function toggleTask(task: Task): Promise<void> {
    const nextCompleted = !task.completed;
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, completed: nextCompleted } : item)));
    addPoints(nextCompleted ? 10 : -10);
    const { error } = await supabase.from('tasks').update({ completed: nextCompleted }).eq('id', task.id);
    if (error) {
      setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, completed: task.completed } : item)));
      addPoints(nextCompleted ? -10 : 10);
      setNotice('That update did not save. Please try again.');
    }
  }

  async function addTask(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const subjectId = String(form.get('subject') ?? '');
    const title = String(form.get('title') ?? '').trim();
    const dueDate = String(form.get('dueDate') ?? '');
    const kind = String(form.get('kind') ?? 'Homework') as TaskKind;
    const priority = String(form.get('priority') ?? 'medium') as Priority;
    if (!subjectId || !title || !dueDate) return;
    const { data, error } = await supabase.from('tasks').insert({ subject_id: subjectId, title, kind, due_date: dueDate, priority }).select().maybeSingle();
    if (error || !data) { setNotice('Could not add that task yet. Please try again.'); return; }
    setTasks((current) => [...current, data as Task].sort((a, b) => a.due_date.localeCompare(b.due_date)));
    setModal(null);
    setNotice('New task added to your queue.');
  }

  async function addSubject(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    const code = String(form.get('code') ?? '').trim().toUpperCase().replace(/\s+/g, '-');
    if (!name || !code) return;
    const { data, error } = await supabase.from('subjects').insert({ name, code, icon: 'book-open', color: 'sage' }).select().maybeSingle();
    if (error || !data) { setNotice('Could not add that subject. Try a different code.'); return; }
    setSubjects((current) => [...current, data as Subject]);
    setModal(null);
    setNotice(`${name} is ready for a new study run.`);
  }

  async function finishWelcome(profile: Profile): Promise<void> {
    lab.update((current) => ({ ...current, profile }));
    const taken = new Set(subjects.map((subject) => subject.code));
    const known = new Set(subjects.map((subject) => subject.name.toLowerCase()));
    const created: Subject[] = [];
    for (const topic of profile.topics) {
      if (known.has(topic.toLowerCase())) continue;
      let code = topic.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'SUBJ';
      while (taken.has(code)) code = `${code.slice(0, 3)}${Math.floor(Math.random() * 10)}`;
      taken.add(code);
      const color = topicColors[(subjects.length + created.length) % topicColors.length];
      const { data, error } = await supabase.from('subjects').insert({ name: topic, code, icon: 'book-open', color }).select().maybeSingle();
      created.push(!error && data ? (data as Subject) : { id: `local-${code}`, name: topic, code, icon: '', color, created_at: '' });
    }
    if (created.length) setSubjects((current) => [...current, ...created]);
    setNotice(`Welcome, ${profile.name}! Your study space is ready. Add your first chapter in Materials.`);
  }

  function saveFocus(seconds: number): void {
    lab.update((current) => ({ ...current, focusSeconds: current.focusSeconds + seconds, points: current.points + Math.min(20, Math.floor(seconds / 60) * 2) }));
    setNotice(`Focus session saved: ${Math.max(1, Math.round(seconds / 60))} min.`);
  }

  function startLearning(subject: Subject): void {
    setSelectedSubject(subject); setCardIndex(0); setFlippedCard(false); selectView('learn');
  }
  function showNextCard(): void {
    const code = (selectedSubject ?? subjects[0])?.code ?? '';
    setCardIndex((current) => (current + 1) % Math.max(cardsFor(code).length, 1));
    setFlippedCard(false);
  }

  /* Games and challenges */
  function playSpec(spec: GameSpec, title: string, code: string, context: 'free' | 'challenge' = 'free'): void { setGame({ spec, title, code, context }); }
  function gameFrom(text: string, cards: Array<{ front: string; back: string }>, code: string, level: Difficulty = 'medium'): void {
    const spec = makeGame(text, cards, level, lab.state.lastKind);
    if (!spec) { setNotice('StudyBot needs more text to build a game. Add a longer chapter or more notes first.'); return; }
    playSpec(spec, spec.title, code);
  }
  function playSubject(subject: Subject): void {
    gameFrom(lab.state.notes[subject.code] ?? '', cardsFor(subject.code), subject.code);
  }
  function playChapter(chapter: Chapter, level: Difficulty = 'medium'): void {
    const spec = makeGame(chapter.text, [], level, lab.state.lastKind);
    if (!spec) { setNotice('This chapter is too short for a game. Add more text.'); return; }
    playSpec(spec, `${spec.title}: ${chapter.title}`, chapter.code, 'free');
  }
  function playChallengeGame(chapter: Chapter, level: Difficulty): void {
    const spec = makeGame(chapter.text, [], level, lab.state.lastKind);
    if (!spec) { setNotice('This chapter is too short for a game. Add more text.'); return; }
    playSpec(spec, `${spec.title}: ${chapter.title}`, chapter.code, 'challenge');
  }
  function onGameFinish(result: GameResult): void {
    const earned = result.score + (result.won ? 20 : 0);
    const context = game?.context;
    const code = game?.code ?? '';
    lab.update((s) => ({
      ...s, points: s.points + earned, lastKind: result.kind,
      plays: [{ kind: result.kind, code, score: result.score, won: result.won, date: getDateKey() }, ...s.plays].slice(0, 100),
      challenge: context === 'challenge' && result.won && s.challenge?.status === 'running' ? { ...s.challenge, won: true } : s.challenge,
    }));
  }
  function finishChallenge(): void {
    lab.update((s) => {
      const c = s.challenge;
      if (!c || c.status !== 'running' || !c.won) return s;
      const used = (Date.now() - c.startedAt) / 1000;
      const earned = challengePoints(c.difficulty, c.limitSeconds, used);
      const title = s.chapters.find((x) => x.id === c.chapterId)?.title ?? 'Chapter';
      return {
        ...s, points: s.points + earned,
        chapters: s.chapters.map((x) => (x.id === c.chapterId ? { ...x, done: true } : x)),
        challenge: { ...c, status: 'done', points: earned },
        history: [{ title, difficulty: c.difficulty, result: 'done', points: earned, date: getDateKey() }, ...s.history],
      };
    });
    setNotice('Challenge cleared. Points added.');
  }
  function giveUp(): void {
    lab.update((s) => {
      const c = s.challenge;
      if (!c) return s;
      const title = s.chapters.find((x) => x.id === c.chapterId)?.title ?? 'Chapter';
      return { ...s, challenge: null, history: [{ title, difficulty: c.difficulty, result: 'gave up', points: 0, date: getDateKey() }, ...s.history] };
    });
  }

  if (!lab.state.profile.loggedIn) {
    return <Welcome initial={lab.state.profile} onFinish={(profile) => void finishWelcome(profile)} />;
  }

  const learnSubject = selectedSubject ?? subjects[0] ?? null;
  const learnCards = learnSubject ? cardsFor(learnSubject.code) : [];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><InsertHere size={34} name="logo" /></div>
          <div><p className="brand-name">Study<span>byte</span></p><p className="brand-subtitle">your smart study space</p></div>
        </div>
        <div className="level-card">
          <div className="level-icon"><InsertHere size={22} name="level" /></div>
          <div><p className="eyebrow">Current level</p><p className="level-title">{levelTitle} <span>{String(level).padStart(2, '0')}</span></p></div>
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          <p className="nav-label">Study console</p>
          {navItems.map(({ id, label }) => (
            <button key={id} className={`nav-item ${view === id ? 'nav-item-active' : ''}`} onClick={() => selectView(id)} type="button">
              <InsertHere size={22} name={`nav-${id}`} />
              <span>{label}</span>
              {id === 'work' && pendingTasks.length > 0 && <span className="nav-count">{pendingTasks.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="profile-avatar"><InsertHere size={34} name={lab.state.profile.avatar} /></div>
          <div><strong>{lab.state.profile.name}</strong><span>{lab.state.profile.level} · {points} points</span></div>
          <button className="outline-button sm-button" type="button" onClick={() => selectView('settings')}>Settings</button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="outline-button mobile-menu-button" type="button" onClick={() => setMobileMenuOpen((current) => !current)}>Menu</button>
          <div className="breadcrumb"><span className="breadcrumb-dot" /> <span>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
          <div className="topbar-actions">
            <FocusPill onSave={saveFocus} onActive={setFocusing} />
            <div className="streak-pill"><span>{points} pts · {lab.state.streak} day streak</span></div>
          </div>
        </header>

        <div className="page-wrap">
          {notice && <button className="notice-bar" onClick={() => setNotice(null)} type="button">{notice} <span>dismiss</span></button>}
          {loading && <div className="loading-line"><span /> Syncing your study vault</div>}

          {view === 'dashboard' && (
            <DashboardView
              subjects={subjects} tasks={tasks} pendingTasks={pendingTasks} completedTasks={completedTasks} overallProgress={overallProgress}
              subjectById={subjectById} points={points} streak={lab.state.streak} chapters={lab.state.chapters.length}
              challenge={lab.state.challenge} challengeTitle={lab.state.chapters.find((c) => c.id === lab.state.challenge?.chapterId)?.title ?? ''} now={now}
              board={board} meName={lab.state.profile.name}
              onView={selectView} onAddTask={() => setModal('task')} onAddSubject={() => setModal('subject')} onToggleTask={toggleTask}
              onStartLearning={startLearning} onPlaySubject={playSubject}
            />
          )}
          {view === 'work' && <WorkView tasks={tasks} subjectById={subjectById} onAddTask={() => setModal('task')} onToggleTask={toggleTask} />}
          {view === 'learn' && (
            <div className="view-page">
              <section className="page-heading"><p className="eyebrow accent-eyebrow">Learn lab / your material</p><h1>Study what you actually brought in.</h1><p className="page-intro">Flip your own flashcards, edit your notes, and let StudyBot build summaries, cards and games from them.</p></section>
              <section className="panel flashcard-panel">
                <div className="learn-panel-top"><div><p className="eyebrow">Flashcard deck</p><h2>{learnSubject?.name ?? 'Add a subject to begin'}</h2></div><div className="deck-count">{learnCards.length ? cardIndex + 1 : 0} / {learnCards.length}</div></div>
                <div className="subject-pills">{subjects.map((subject) => <button key={subject.id} className={`subject-pill ${learnSubject?.id === subject.id ? 'subject-pill-active' : ''}`} type="button" onClick={() => startLearning(subject)}><span className={`pill-dot dot-${subject.color}`} /><span>{subject.name}</span></button>)}</div>
                {learnCards.length === 0 ? (
                  <div className="empty-state"><InsertHere size={48} name="empty" /><strong>No flashcards yet</strong><span>Make flashcards from your notes below, or from a chapter in Materials.</span></div>
                ) : (
                  <>
                    <button className={`flashcard ${flippedCard ? 'flashcard-flipped' : ''}`} type="button" onClick={() => setFlippedCard((v) => !v)}>
                      <div className="flashcard-front"><div className="flashcard-tag">{learnSubject?.code ?? 'STUDY'}</div><p>{learnCards[Math.min(cardIndex, learnCards.length - 1)].front}</p><span>Tap to reveal answer</span></div>
                      <div className="flashcard-back"><div className="flashcard-tag">Recall check</div><p>{learnCards[Math.min(cardIndex, learnCards.length - 1)].back}</p><span>Tap to return</span></div>
                    </button>
                    <div className="card-actions"><button className="text-button" type="button" onClick={() => setFlippedCard((v) => !v)}>{flippedCard ? 'Show question' : 'Show answer'}</button><button className="outline-button" type="button" onClick={showNextCard}>Next card</button></div>
                  </>
                )}
              </section>
              {learnSubject && <Toolkit subject={learnSubject} lab={lab} cards={learnCards} onGame={(text, cards, code) => gameFrom(text, cards, code)} onNotice={setNotice} />}
            </div>
          )}
          {view === 'materials' && <MaterialsView subjects={subjects} lab={lab} onGame={(chapter) => playChapter(chapter)} onNotice={setNotice} />}
          {view === 'challenges' && <ChallengesView subjects={subjects} lab={lab} now={now} onPlayChapter={playChallengeGame} onFinish={finishChallenge} onGiveUp={giveUp} goMaterials={() => selectView('materials')} />}
          {view === 'arcade' && <ArcadeView subjects={subjects} lab={lab} onPlay={(spec, title, code) => playSpec(spec, title, code)} onNotice={setNotice} />}
          {view === 'leaderboard' && <LeaderboardView rows={board} me={{ nickname: lab.state.profile.name, points }} online={boardOnline} loading={boardLoading} onRefresh={() => void loadBoard()} />}
          {view === 'buddy' && <BuddyView ctx={botContext} onUsed={() => undefined} />}
          {view === 'grades' && <GradesView subjects={subjects} lab={lab} level={level} />}
          {view === 'settings' && <SettingsView lab={lab} onLogout={() => lab.update((current) => ({ ...current, profile: { ...current.profile, loggedIn: false } }))} />}
        </div>
      </main>

      {modal === 'task' && <TaskModal subjects={subjects} onClose={() => setModal(null)} onSubmit={addTask} />}
      {modal === 'subject' && <SubjectModal onClose={() => setModal(null)} onSubmit={addSubject} />}
      {game && <GameModal spec={game.spec} title={game.title} onClose={() => setGame(null)} onFinish={onGameFinish} />}
      {checkin && <CheckinToast text={checkin} onChallenge={() => { setCheckin(null); selectView('challenges'); }} onClose={() => setCheckin(null)} />}
    </div>
  );
}

type DashboardProps = {
  subjects: Subject[]; tasks: Task[]; pendingTasks: Task[]; completedTasks: number; overallProgress: number; subjectById: Map<string, Subject>;
  points: number; streak: number; chapters: number; challenge: { status: string; startedAt: number; limitSeconds: number; difficulty: string } | null; challengeTitle: string; now: number;
  board: Row[]; meName: string;
  onView: (view: View) => void; onAddTask: () => void; onAddSubject: () => void; onToggleTask: (task: Task) => Promise<void>;
  onStartLearning: (subject: Subject) => void; onPlaySubject: (subject: Subject) => void;
};

function DashboardView({ subjects, tasks, pendingTasks, completedTasks, overallProgress, subjectById, points, streak, chapters, challenge, challengeTitle, now, board, meName, onView, onAddTask, onAddSubject, onToggleTask, onStartLearning, onPlaySubject }: DashboardProps) {
  const top = [...board.filter((r) => r.nickname !== meName), { nickname: meName, points }].sort((a, b) => b.points - a.points).slice(0, 3);
  const remaining = challenge ? challenge.limitSeconds - (now - challenge.startedAt) / 1000 : 0;
  return (
    <div className="dashboard-view">
      <section className="page-heading heading-row">
        <div><p className="eyebrow accent-eyebrow">Dashboard / home base</p><h1>Ready for your next <span>small win?</span></h1><p className="page-intro">Everything you need to plan, learn and keep moving is right here.</p></div>
        <button className="primary-button" type="button" onClick={onAddTask}>Add a task</button>
      </section>

      <section className="hero-card">
        <div className="hero-copy"><div className="hero-kicker">Your focus run</div><h2>Make today count,<br /><em>one chapter at a time.</em></h2><p>You have <strong>{pendingTasks.length} tasks</strong> in your queue and <strong>{chapters} chapters</strong> ready to play.</p><div className="hero-buttons"><button className="light-button" type="button" onClick={() => onView('challenges')}>Start a challenge</button><button className="text-button light-text" type="button" onClick={() => onView('arcade')}>Open the arcade</button></div></div>
        <div className="hero-progress"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="progress-ring"><span>{overallProgress}<small>%</small></span></div><div className="progress-caption"><span className="status-dot" /> Task progress</div></div>
        <div className="hero-slot"><InsertHere size={110} name="hero" /></div>
      </section>

      <section className="stat-grid">
        <StatCard label="Open tasks" value={String(pendingTasks.length).padStart(2, '0')} detail={pendingTasks.length ? 'Keep your queue clear' : 'All clear for now'} tone="orange" />
        <StatCard label="Points" value={String(points)} detail="From games, challenges and tasks" tone="teal" />
        <StatCard label="Study streak" value={String(streak).padStart(2, '0')} detail="Days in a row" tone="coral" />
        <StatCard label="Tasks cleared" value={String(completedTasks).padStart(2, '0')} detail={`of ${tasks.length} total tasks`} tone="blue" />
      </section>

      <section className="panel lab-panel challenge-strip">
        <PanelHeading eyebrow="Challenge" title={challenge && challenge.status === 'running' ? challengeTitle : 'Beat the clock on a random chapter'} action={<button className="link-action" type="button" onClick={() => onView('challenges')}>Open challenges</button>} />
        {challenge && challenge.status === 'running'
          ? <div className={`countdown ${remaining < 60 ? 'countdown-low' : ''}`}>{clock(remaining)}</div>
          : <p className="muted-copy">Pick Easy, Medium, Hard or Extreme. StudyBot sets the time from the chapter's length and density.</p>}
      </section>

      <div className="content-grid">
        <section className="panel subjects-panel"><PanelHeading eyebrow="My subjects" title="Choose your next zone" action={<button className="small-action" type="button" onClick={onAddSubject}>Add subject</button>} /><div className="subject-grid">{subjects.map((subject) => <SubjectCard key={subject.id} subject={subject} onClick={() => onStartLearning(subject)} onPlay={() => onPlaySubject(subject)} />)}</div></section>
        <section className="panel queue-panel"><PanelHeading eyebrow="Priority queue" title="What needs you next" action={<button className="link-action" type="button" onClick={() => onView('work')}>View all</button>} /><div className="task-list compact-list">{pendingTasks.slice(0, 3).map((task) => <TaskRow key={task.id} task={task} subject={subjectById.get(task.subject_id)} onToggle={onToggleTask} />)}{pendingTasks.length === 0 && <EmptyState label="All tasks complete" detail="Nice work. Add another when you are ready." />}</div></section>
      </div>

      <section className="panel lab-panel">
        <PanelHeading eyebrow="Leaderboard" title="Top players" action={<button className="link-action" type="button" onClick={() => onView('leaderboard')}>Full board</button>} />
        <ol className="board">{top.map((r, i) => <li key={r.nickname} className={`board-row ${r.nickname === meName ? 'board-me' : ''}`}><span className="board-rank">{i + 1}</span><InsertHere size={32} name="player" /><strong>{r.nickname}</strong><span className="board-points">{r.points} pts</span></li>)}</ol>
      </section>
    </div>
  );
}

function StatCard({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: string }) {
  return <div className={`stat-card stat-${tone}`}><div className="stat-icon"><InsertHere size={30} name={`stat-${tone}`} /></div><div><p className="stat-label">{label}</p><p className="stat-value">{value}</p><p className="stat-detail">{detail}</p></div></div>;
}

function PanelHeading({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <div className="panel-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>{action}</div>;
}

function SubjectCard({ subject, onClick, onPlay }: { subject: Subject; onClick: () => void; onPlay: () => void }) {
  return (
    <div className="subject-wrap">
      <button className={`subject-card subject-${subject.color}`} type="button" onClick={onClick}>
        <div className="subject-top"><div className="subject-icon"><InsertHere size={32} name={`subject-${subject.code.toLowerCase()}`} /></div></div>
        <p className="subject-code">{subject.code}</p><h3>{subject.name}</h3>
        <div className="subject-footer"><span>Open learn lab</span></div>
      </button>
      <div className="subject-quick"><button type="button" onClick={onPlay}>Play a game</button></div>
    </div>
  );
}

function TaskRow({ task, subject, onToggle }: { task: Task; subject?: Subject; onToggle: (task: Task) => Promise<void> }) {
  const days = getDaysUntil(task.due_date);
  return (
    <div className={`task-row ${task.completed ? 'task-done' : ''}`}>
      <button className="task-check" type="button" onClick={() => void onToggle(task)} aria-label={task.completed ? 'Mark task as incomplete' : 'Mark task as complete'}>{task.completed ? 'ok' : ''}</button>
      <div className="task-main">
        <div className="task-title-line"><strong>{task.title}</strong><span className={`priority priority-${task.priority}`}>{task.priority}</span></div>
        <div className="task-meta"><span>{subject?.name ?? 'Study zone'}</span><span className="meta-separator">•</span><span>{task.kind}</span><span className="meta-separator">•</span><span className={days <= 1 ? 'due-soon' : ''}>{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 0 ? `Overdue (${formatDueDate(task.due_date)})` : formatDueDate(task.due_date)}</span></div>
      </div>
    </div>
  );
}

function EmptyState({ label, detail }: { label: string; detail: string }) {
  return <div className="empty-state"><InsertHere size={44} name="empty" /><strong>{label}</strong><span>{detail}</span></div>;
}

function WorkView({ tasks, subjectById, onAddTask, onToggleTask }: { tasks: Task[]; subjectById: Map<string, Subject>; onAddTask: () => void; onToggleTask: (task: Task) => Promise<void> }) {
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');
  const filtered = tasks.filter((task) => filter === 'all' || (filter === 'done' ? task.completed : !task.completed));
  const pct = tasks.length ? Math.round((tasks.filter((task) => task.completed).length / tasks.length) * 100) : 0;
  return (
    <div className="view-page">
      <section className="page-heading heading-row"><div><p className="eyebrow accent-eyebrow">My work / task control</p><h1>Your work, <span>sorted.</span></h1><p className="page-intro">One calm queue for homework, revision, projects and tests. Each finished task earns 10 points.</p></div><button className="primary-button" type="button" onClick={onAddTask}>Add a task</button></section>
      <section className="work-summary"><div className="work-summary-copy"><div className="summary-icon"><InsertHere size={34} name="work-summary" /></div><div><p className="eyebrow">Queue</p><h2>Small steps create big momentum.</h2><p>Clear one task and your progress bar moves with you.</p></div></div><div className="summary-progress"><div className="summary-progress-top"><span>Queue progress</span><strong>{pct}%</strong></div><div className="progress-track"><span style={{ width: `${pct}%` }} /></div></div></section>
      <section className="panel full-panel">
        <div className="panel-heading"><div><p className="eyebrow">Your tasks</p><h2>{filtered.length} {filter === 'done' ? 'completed' : filter === 'open' ? 'open' : 'total'} tasks</h2></div>
          <div className="filter-tabs">{(['all', 'open', 'done'] as const).map((item) => <button key={item} className={filter === item ? 'filter-active' : ''} type="button" onClick={() => setFilter(item)}>{item === 'all' ? 'All tasks' : item === 'open' ? 'Open' : 'Completed'}</button>)}</div></div>
        <div className="task-list">{filtered.map((task) => <TaskRow key={task.id} task={task} subject={subjectById.get(task.subject_id)} onToggle={onToggleTask} />)}{filtered.length === 0 && <EmptyState label="Nothing here yet" detail="That view is clear. Try a different filter or add a new task." />}</div>
      </section>
    </div>
  );
}

function ModalShell({ title, eyebrow, children, onClose }: { title: string; eyebrow: string; children: ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}><div className="modal-card" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><div className="modal-header"><div><p className="eyebrow accent-eyebrow">{eyebrow}</p><h2>{title}</h2></div><button className="outline-button" type="button" onClick={onClose}>Close</button></div>{children}</div></div>;
}

function TaskModal({ subjects, onClose, onSubmit }: { subjects: Subject[]; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> }) {
  return <ModalShell eyebrow="New task" title="Add to your queue" onClose={onClose}><form className="modal-form" onSubmit={(event) => void onSubmit(event)}><label>What needs doing?<input name="title" required placeholder="e.g. Revise photosynthesis" /></label><div className="form-grid"><label>Subject<select name="subject" required defaultValue={subjects[0]?.id}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label><label>Due date<input name="dueDate" type="date" required defaultValue={offsetDate(2)} /></label></div><div className="form-grid"><label>Type<select name="kind" defaultValue="Homework"><option>Homework</option><option>Revision</option><option>Project</option><option>Quiz</option></select></label><label>Priority<select name="priority" defaultValue="medium"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label></div><button className="primary-button full-button" type="submit">Add task</button></form></ModalShell>;
}

function SubjectModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> }) {
  return <ModalShell eyebrow="New zone" title="Add a subject" onClose={onClose}><form className="modal-form" onSubmit={(event) => void onSubmit(event)}><label>Subject name<input name="name" required placeholder="e.g. Geography" /></label><label>Short code<input name="code" required maxLength={6} placeholder="e.g. GEO" /></label><p className="form-helper">A short code keeps your study map quick to scan.</p><button className="primary-button full-button" type="submit">Create subject</button></form></ModalShell>;
}

export default App;
