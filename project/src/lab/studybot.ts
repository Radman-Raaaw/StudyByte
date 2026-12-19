/**
 * StudyBot: the built-in AI of Studybyte. It runs in the browser with no internet,
 * no API key and no outside AI service. It is a RULES-BASED AI that reads the
 * student's own text and decides what to do with simple, explainable steps:
 *   1. Word counting     -> finds the important words (keywords)
 *   2. Sentence scoring  -> picks the best sentences (summaries)
 *   3. Fill-in-the-blank -> turns sentences into quiz questions
 *   4. Priority scoring  -> orders homework by how urgent it is (study plan)
 *   5. Intent matching   -> works out what the student is asking in chat
 * Limits: it only knows what is in the student's notes, flashcards and library,
 * and it can make mistakes.
 */
export type Q = { q: string; options: string[]; answer: number; why: string };
export type Card = { front: string; back: string };
export type BotTask = { title: string; due: string; done: boolean };
export type BotContext = { name: string; corpus: string; tasks: BotTask[]; xp: number; quizzes: number };

const STOP = new Set(
  'a an the and or but if is are was were be been to of in on at for with as by it its this that these those from into than then so such can will would should may might have has had do does did not no yes you your we our they them he she his her i me my what which who how why when where about also more most some any each'.split(' '),
);
const TOKEN = /[A-Za-z0-9²³π']+/g;
const DAY = 86400000;

function shuffle<T>(items: T[]): T[] {
  return items.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
}

export function sentences(text: string): string[] {
  return text
    .split('\n')
    .flatMap((line) => line.match(/[^.!?]+[.!?]*/g) ?? [])
    .map((s) => s.replace(/^[\s•\-*]+/, '').trim())
    .filter((s) => s.split(/\s+/).length >= 4);
}

export function words(text: string): string[] {
  return (text.toLowerCase().match(TOKEN) ?? []).filter((w) => !STOP.has(w) && w.length > 2);
}

export function keywords(text: string, k = 6): string[] {
  const count = new Map<string, number>();
  words(text).forEach((w) => count.set(w, (count.get(w) ?? 0) + 1));
  return [...count.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, k).map((e) => e[0]);
}

/** Score each sentence by how many frequent words it contains, keep the best n. */
export function summarize(text: string, n = 3): string[] {
  const sents = sentences(text);
  if (!sents.length) return [];
  const freq = new Map<string, number>();
  words(text).forEach((w) => freq.set(w, (freq.get(w) ?? 0) + 1));
  const score = sents.map((s) => words(s).reduce((sum, w) => sum + (freq.get(w) ?? 0), 0) / Math.sqrt(s.split(/\s+/).length));
  const best = sents.map((_, i) => i).sort((a, b) => score[b] - score[a]).slice(0, n).sort((a, b) => a - b);
  return best.map((i) => sents[i]);
}

/** Fill-in-the-blank questions from sentences, plus question/answer questions from flashcards. */
export function makeQuiz(text: string, cards: Card[], n = 5, hard = false, extraCards: Card[] = []): Q[] {
  const qs: Q[] = [];
  const pool = keywords(text, 30);
  for (const s of sentences(text)) {
    const ws = (s.match(TOKEN) ?? []).filter((w) => !STOP.has(w.toLowerCase()) && w.length > 3);
    if (!ws.length) continue;
    const weight = (w: string): number => (pool.includes(w.toLowerCase()) ? 1000 : 0) + w.length;
    const target = ws.reduce((best, w) => (weight(w) > weight(best) ? w : best));
    const lower = target.toLowerCase();
    const options = shuffle([...shuffle(pool.filter((w) => w !== lower)).slice(0, 3), lower]);
    if (options.length < 3) continue;
    qs.push({ q: `Fill the gap: ${s.replace(target, '_____')}`, options, answer: options.indexOf(lower), why: `From your material: ${s}` });
  }
  const backs = [...cards, ...extraCards].map((c) => c.back);
  for (const c of cards) {
    const wrong = shuffle([...new Set(backs.filter((b) => b !== c.back))]).slice(0, 3);
    if (!wrong.length) continue;
    const options = shuffle([c.back, ...wrong]);
    qs.push({ q: c.front, options, answer: options.indexOf(c.back), why: `Flashcard answer: ${c.back}` });
  }
  return shuffle(qs).slice(0, hard ? n + 2 : n);
}

/** Build a learning resource from the student's own text (pasted text, notes or library). */
export function makeResource(topic: string, text: string, kind: string): string | null {
  const topicWords = new Set(words(topic));
  const sents = sentences(text);
  const hits = sents.filter((s) => words(s).some((w) => topicWords.has(w)));
  const use = hits.length ? hits : sents;
  if (!use.length) return null;
  const joined = use.join(' ');
  const terms = keywords(joined, 6).join(', ');
  if (kind === 'Cheat sheet') return [`KEY TERMS: ${terms}`, ...summarize(joined, 4).map((s) => `• ${s}`)].join('\n');
  return [`BIG IDEA: ${summarize(joined, 1)[0] ?? use[0]}`, '', 'DETAILS:', ...use.slice(0, 5).map((s) => `• ${s}`), '', `KEY TERMS: ${terms}`, '', 'TRY IT: explain this topic out loud in your own words.'].join('\n');
}

export function daysLeft(due: string, today: Date = new Date()): number {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((new Date(`${due}T00:00:00`).getTime() - start) / DAY);
}

/** Priority = days left (overdue first). Each day gets the most urgent unfinished tasks. */
export function plan(tasks: BotTask[], today: Date = new Date()): string[] {
  const todo = tasks.filter((t) => !t.done).map((t) => ({ ...t, left: daysLeft(t.due, today) })).sort((a, b) => a.left - b.left);
  const lines = todo.slice(0, 8).map((t, i) => {
    const offset = t.left > 0 ? Math.min(Math.floor(i / 2), t.left) : 0;
    const day = new Date(today.getTime() + offset * DAY).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    const tag = t.left < 0 ? 'OVERDUE - do first!' : t.left === 0 ? 'due today' : `due in ${t.left} days`;
    return `${day}: ${t.title} (${tag}) - 25 min focus + 5 min break`;
  });
  return lines.length ? lines : ['Nothing left to do. Free time! Try a quiz to keep sharp.'];
}

/** Intent matching: look for words in the message to decide the answer. */
export function chat(message: string, ctx: BotContext): string {
  const m = message.toLowerCase();
  const left = ctx.tasks.filter((t) => !t.done);
  if (/\b(hi|hello|hey)\b/.test(m)) return `Hey ${ctx.name}! Ask me to explain a topic, make a plan, or tell you what is due.`;
  if (/plan|schedule/.test(m)) return `Here is your plan:\n${plan(ctx.tasks).join('\n')}`;
  if (/\bdue\b|homework|deadline|missions?/.test(m)) return left.length ? `Unfinished: ${left.map((t) => `${t.title} (${t.due})`).join('; ')}` : 'No tasks left. Nice work!';
  if (/progress|\bxp\b|score/.test(m)) return `You have ${ctx.xp} XP and ${ctx.quizzes} quizzes taken, with ${ctx.tasks.filter((t) => t.done).length} tasks done.`;
  if (/tired|stress|overwhelm|anxious|sad/.test(m)) return 'That sounds like a lot. Take a short break, drink some water, and pick just ONE small task. If you feel really bad, talk to a trusted adult. (I am not a doctor.)';
  if (/summar/.test(m)) {
    const s = summarize(ctx.corpus, 3);
    return s.length ? `Summary of your notes:\n${s.map((x) => `• ${x}`).join('\n')}` : 'Add some notes first.';
  }
  const q = new Set(words(message));
  const scored = sentences(ctx.corpus).map((s) => ({ s, n: words(s).filter((w) => q.has(w)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 2);
  if (scored.length) return `From your notes: ${scored.map((x) => x.s).join(' ')}`;
  return 'I could not find that in your notes or library yet. Add notes in Learn lab or create a resource, then ask again!';
}

export function checkin(ctx: BotContext): string {
  const left = ctx.tasks.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due));
  const late = left.filter((t) => daysLeft(t.due) < 0);
  if (late.length) return `Hey ${ctx.name}, "${late[0].title}" is overdue. Want to knock it out in a 25-minute focus round?`;
  if (left.length) return `Hey ${ctx.name}, next up is "${left[0].title}". How are you feeling about it? Small steps count!`;
  return `Hey ${ctx.name}, all tasks are done! Try a surprise quiz to lock in what you learned.`;
}
