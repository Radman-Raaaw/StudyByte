import { useState } from 'react';

/* One slot for every picture.
   Put your images in the folder public/images and give the slot a name:
     <InsertHere name="logo" />   shows   public/images/logo.png
   If that file does not exist yet, the dashed "insert here" box shows instead. */
export function InsertHere({ size = 20, label = 'insert here', name, className = '' }: { size?: number; label?: string; name?: string; className?: string }) {
  const [missing, setMissing] = useState(false);
  if (name && !missing) {
    return <img className={`slot-img ${className}`} src={`/images/${name}.png`} alt="" width={size} height={size} onError={() => setMissing(true)} />;
  }
  return <span className={`insert-here ${className}`} style={{ minWidth: size, minHeight: size }} role="img" aria-label={label}>{label}</span>;
}

export function InsertHereDemo() {
  return (
    <>
      <InsertHere name="pixel-knight-pixel-art-knight-in-shining-armor-e6PTmhWu_t" />
      <button type="button" className="chip hero-chip chip-on" aria-label="Hero 1">
        <InsertHere name="Hero_1" label="insert here" size={34} className="hero-chip-slot" />
        <span>Hero 1</span>
      </button>
    </>
  );
}


