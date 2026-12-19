import { useState } from 'react';
import { InsertHere } from './InsertHere';
import { HEROES, LEVELS, THEMES, TOPIC_CHOICES } from './store';
import type { Profile } from './store';

type FieldsProps = { draft: Profile; onChange: (changes: Partial<Profile>) => void; showTopics: boolean };

/** The personalisation controls. Used on the welcome screen and in Settings. */
export function PersonaliseFields({ draft, onChange, showTopics }: FieldsProps) {
  const [custom, setCustom] = useState('');
  const topics = [...new Set([...TOPIC_CHOICES, ...draft.topics])];
  function toggleTopic(topic: string): void {
    onChange({ topics: draft.topics.includes(topic) ? draft.topics.filter((t) => t !== topic) : [...draft.topics, topic] });
  }
  function addCustom(): void {
    const name = custom.trim().slice(0, 30);
    if (name && !draft.topics.includes(name)) onChange({ topics: [...draft.topics, name] });
    setCustom('');
  }
  return (
    <div className="lab-fields">
      <div className="lab-field"><p className="eyebrow">1 · Pick your look</p>
        <div className="chip-row">{THEMES.map((theme) => (
          <button key={theme.id} type="button" className={`chip ${draft.theme === theme.id ? 'chip-on' : ''}`} onClick={() => onChange({ theme: theme.id })}>
            <span className="swatch" style={{ background: theme.swatch }} /> {theme.label}
          </button>
        ))}</div>
      </div>
      <div className="lab-field"><p className="eyebrow">2 · Your level</p>
        <select value={draft.level} onChange={(event) => onChange({ level: event.target.value })}>{LEVELS.map((level) => <option key={level}>{level}</option>)}</select>
      </div>
      {showTopics && (
        <div className="lab-field"><p className="eyebrow">3 · What are you studying?</p>
          <div className="chip-row">{topics.map((topic) => <button key={topic} type="button" className={`chip ${draft.topics.includes(topic) ? 'chip-on' : ''}`} onClick={() => toggleTopic(topic)}>{topic}</button>)}</div>
          <div className="inline-form"><input value={custom} onChange={(event) => setCustom(event.target.value)} placeholder="Add your own topic" maxLength={30} /><button className="outline-button" type="button" onClick={addCustom}>Add</button></div>
        </div>
      )}
      <div className="lab-field"><p className="eyebrow">{showTopics ? '4' : '3'} · StudyBot and comfort</p>
        <label className="toggle-row"><input type="checkbox" checked={draft.aiCheckins} onChange={(event) => onChange({ aiCheckins: event.target.checked })} /> StudyBot checks in on me from time to time</label>
        <label className="toggle-row"><input type="checkbox" checked={draft.large} onChange={(event) => onChange({ large: event.target.checked })} /> Larger text</label>
        <label className="toggle-row"><input type="checkbox" checked={draft.contrast} onChange={(event) => onChange({ contrast: event.target.checked })} /> High contrast</label>
      </div>
    </div>
  );
}

const previews = [
  { name: 'preview-games', title: 'Game maker', text: 'StudyBot builds 2D games from your own books.' },
  { name: 'preview-scan', title: 'Scan your books', text: 'Photo, QR code or barcode becomes a chapter.' },
  { name: 'preview-challenge', title: 'Timed challenges', text: 'A random chapter against the clock.' },
  { name: 'preview-board', title: 'Leaderboard', text: 'Earn points and climb the board.' },
  { name: 'preview-bot', title: 'StudyBot chat', text: 'Summaries, plans and answers, built in.' },
  { name: 'preview-grades', title: 'Grade predictor', text: 'See where your marks are heading.' },
];

export function Welcome({ initial, onFinish }: { initial: Profile; onFinish: (profile: Profile) => void }) {
  const [step, setStep] = useState<0 | 1>(0);
  const [draft, setDraft] = useState<Profile>(initial);
  const change = (changes: Partial<Profile>): void => {
    setDraft((current) => ({ ...current, ...changes }));
    if (changes.theme) document.documentElement.dataset.theme = changes.theme;
    if (changes.large !== undefined) document.documentElement.dataset.large = changes.large ? '1' : '0';
    if (changes.contrast !== undefined) document.documentElement.dataset.contrast = changes.contrast ? '1' : '0';
  };
  return (
    <div className="welcome">
      <div className="welcome-card">
        <div className="brand-lockup welcome-brand"><InsertHere size={34} name="logo" /><div><p className="brand-name">Study<span>byte</span></p><p className="brand-subtitle">your smart study space</p></div></div>
        {step === 0 ? (
          <>
            <h1>Level up your homework.</h1>
            <p className="page-intro">Scan your books, play games StudyBot builds for you and beat timed challenges. Here is a peek at what is inside.</p>
            <div className="preview-grid">{previews.map(({ name, title, text }) => <div key={title} className="preview-card"><InsertHere size={34} name={name} /><strong>{title}</strong><span>{text}</span></div>)}</div>
            <p className="eyebrow">Choose your hero</p>
            <div className="chip-row">{HEROES.map((hero, i) => <button key={hero} type="button" className={`chip hero-chip ${draft.avatar === hero ? 'chip-on' : ''}`} onClick={() => change({ avatar: hero })} aria-label={`Hero ${i + 1}`}><InsertHere size={40} name={hero} /><span>Hero {i + 1}</span></button>)}</div>
            <label className="welcome-name">Nickname (no real names, please)<input value={draft.name} onChange={(event) => change({ name: event.target.value.slice(0, 16) })} placeholder="e.g. PixelPanda" /></label>
            <button className="primary-button full-button" type="button" onClick={() => { if (!draft.name.trim()) change({ name: 'Player 1' }); setStep(1); }}>Press start</button>
            <p className="form-helper">No password needed. This demo uses sample data only.</p>
          </>
        ) : (
          <>
            <h1>Set up your space, {draft.name.trim() || 'Player 1'}.</h1>
            <PersonaliseFields draft={draft} onChange={change} showTopics />
            <div className="welcome-actions"><button className="outline-button" type="button" onClick={() => setStep(0)}>Back</button>
              <button className="primary-button" type="button" disabled={draft.topics.length === 0} onClick={() => onFinish({ ...draft, name: draft.name.trim() || 'Player 1', loggedIn: true })}>Start my adventure</button></div>
          </>
        )}
      </div>
    </div>
  );
}
