import { useState } from 'react';
import type { FormEvent } from 'react';
import * as bot from './studybot';
import { cardsFromText } from './gamegen';
import { fromPayload, scanFile } from './scan';
import { countWords } from './challenge';
import { InsertHere } from './InsertHere';
import { uid, todayKey } from './store';
import type { Chapter, Lab } from './store';

export type LabSubject = { id: string; name: string; code: string };
export const AI_NOTE = 'StudyBot is a rules-based AI. It only uses your own material and can make mistakes, so check answers with your teacher or textbook.';

export function Heading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return <section className="page-heading"><p className="eyebrow accent-eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-intro">{intro}</p></section>;
}

export function MaterialsView({ subjects, lab, onGame, onNotice }: { subjects: LabSubject[]; lab: Lab; onGame: (chapter: Chapter) => void; onNotice: (text: string) => void }) {
  const [code, setCode] = useState(subjects[0]?.code ?? '');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [output, setOutput] = useState('');
  const { chapters } = lab.state;
  const open = chapters.find((c) => c.id === openId) ?? null;
  const subjectName = (c: string): string => subjects.find((s) => s.code === c)?.name ?? 'General';

  async function run(job: () => Promise<{ source: string; title: string; text: string; note: string }>): Promise<void> {
    setBusy(true); setNote('');
    try {
      const scan = await job();
      setText(scan.text);
      if (!title.trim() && scan.title) setTitle(scan.title.slice(0, 60));
      setNote(`${scan.source}. ${scan.note}`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'The scan did not work. Try again or paste the text.');
    }
    setStatus(''); setBusy(false);
  }
  function onFile(event: { target: { files: FileList | null; value: string } }): void {
    const file = event.target.files?.[0];
    if (file) void run(() => scanFile(file, setStatus));
    event.target.value = '';
  }
  function save(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const clean = text.trim();
    if (!clean || !code) { setNote('Scan a photo or paste some text first, and pick a subject.'); return; }
    const chapter: Chapter = { id: uid(), code, title: title.trim() || 'Untitled chapter', text: clean, words: countWords(clean), source: note.split('.')[0] || 'Pasted text', done: false, added: todayKey() };
    lab.update((s) => ({ ...s, chapters: [chapter, ...s.chapters], points: s.points + 5 }));
    setTitle(''); setText(''); setNote(''); setLink('');
    onNotice('Chapter saved. +5 points.');
  }
  function remove(chapter: Chapter): void {
    lab.update((s) => ({ ...s, chapters: s.chapters.filter((c) => c.id !== chapter.id), challenge: s.challenge?.chapterId === chapter.id ? null : s.challenge }));
    if (openId === chapter.id) setOpenId(null);
  }
  function makeCards(chapter: Chapter): void {
    const cards = cardsFromText(chapter.text, 8);
    if (!cards.length) { onNotice('StudyBot needs a longer chapter to make flashcards.'); return; }
    lab.update((s) => ({ ...s, cards: { ...s.cards, [chapter.code]: [...(s.cards[chapter.code] ?? []), ...cards] }, points: s.points + 2 }));
    onNotice(`${cards.length} flashcards added to ${subjectName(chapter.code)}.`);
  }
  return (
    <div className="view-page">
      <Heading eyebrow="Materials / your books" title="Bring in your own books and notes." intro="Take a photo of a book page, a QR code or a barcode, or paste text. StudyBot turns it into chapters you can study, play and be challenged on." />
      <section className="panel lab-panel">
        <div className="slot-row"><InsertHere size={56} name="materials-add" /><div><p className="eyebrow">Add a chapter</p><p className="muted-copy">Photos are read in your browser. Nothing is uploaded to a server of ours.</p></div></div>
        <form className="modal-form" onSubmit={save}>
          <div className="form-grid">
            <label>Subject<select value={code} onChange={(event) => setCode(event.target.value)}>{subjects.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}</select></label>
            <label>Chapter title<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Chapter 4: Cells" maxLength={60} /></label>
          </div>
          <div className="lab-actions">
            <label className="outline-button file-button">Take a photo<input type="file" accept="image/*" capture="environment" onChange={onFile} disabled={busy} hidden /></label>
            <label className="outline-button file-button">Choose a photo<input type="file" accept="image/*" onChange={onFile} disabled={busy} hidden /></label>
          </div>
          <div className="inline-form">
            <input value={link} onChange={(event) => setLink(event.target.value)} placeholder="Or type an ISBN or paste a link from a QR code" />
            <button className="outline-button" type="button" disabled={busy || !link.trim()} onClick={() => void run(() => fromPayload(link, 'Typed code', setStatus))}>Look it up</button>
          </div>
          {status && <p className="form-helper" aria-live="polite">{status}</p>}
          <label>Chapter text (check it and fix any mistakes)<textarea value={text} onChange={(event) => setText(event.target.value)} rows={7} placeholder="Scanned text appears here. You can also paste text from your book." /></label>
          {note && <p className="form-helper">{note}</p>}
          <button className="primary-button" type="submit" disabled={busy}>Save as chapter</button>
        </form>
      </section>
      <section className="panel lab-panel">
        <p className="eyebrow">Your chapters</p>
        {chapters.length === 0 && <div className="empty-state"><InsertHere size={48} name="empty" /><strong>No materials yet</strong><span>Scan a page or paste text above. Your chapters will show up here.</span></div>}
        <div className="lab-grid">{chapters.map((c) => (
          <div key={c.id} className={`lab-card ${openId === c.id ? 'lab-card-active' : ''}`}>
            <strong>{c.title}</strong>
            <span>{subjectName(c.code)} · {c.words} words{c.done ? ' · cleared' : ''}</span>
            <div className="lab-card-actions">
              <button className="outline-button" type="button" onClick={() => { setOpenId(c.id); setOutput(''); }}>Open</button>
              <button className="primary-button" type="button" onClick={() => onGame(c)}>Play</button>
              <button className="outline-button" type="button" onClick={() => remove(c)}>Delete</button>
            </div>
          </div>
        ))}</div>
      </section>
      {open && (
        <section className="panel lab-panel reader">
          <p className="eyebrow">Now reading</p><h2>{open.title}</h2><p className="reader-body">{open.text}</p>
          <div className="lab-actions">
            <button className="outline-button" type="button" onClick={() => setOutput(bot.summarize(open.text, 3).map((s) => `• ${s}`).join('\n') || 'This chapter is too short to summarise.')}>Summary</button>
            <button className="outline-button" type="button" onClick={() => setOutput(bot.makeResource(open.title, open.text, 'Cheat sheet') ?? 'This chapter is too short.')}>Cheat sheet</button>
            <button className="outline-button" type="button" onClick={() => makeCards(open)}>Make flashcards</button>
          </div>
          {output && <pre className="lab-output">{output}</pre>}
          <p className="form-helper">{AI_NOTE}</p>
        </section>
      )}
    </div>
  );
}
