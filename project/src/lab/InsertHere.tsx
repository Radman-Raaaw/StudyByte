import { useState } from 'react';

/* Every picture slot in the site is this one component.
   IMAGES below says which picture file (in public/images, without ".png") each slot uses.
   To change a picture: change the file name next to the slot name. To add a new slot,
   add a line here and use <InsertHere name="your-slot-name" /> in the page.
   A slot with no picture (or a missing file) still shows the dashed "insert here" box. */
export const IMAGES: Record<string, string> = {
  logo: 'knight_shield_badge',
  level: 'star_coin',
  hero: 'friendly_pixel_dragon',
  'hero-1': 'pixel_knight',
  'hero-2': 'friendly_pixel_dragon',
  'hero-3': 'knight_shield_badge',
  'nav-dashboard': 'pixel_castle',
  'nav-work': 'quest_scroll',
  'nav-learn': 'magic_open_book',
  'nav-materials': 'stack_of_books',
  'nav-challenges': 'pixel_forest_map',
  'nav-arcade': 'grassy_path_tile',
  'nav-leaderboard': 'treasure_chest',
  'nav-buddy': 'friendly_pixel_dragon',
  'nav-grades': 'star_coin',
  'stat-orange': 'quest_scroll',
  'stat-teal': 'star_coin',
  'stat-coral': 'blue_potion',
  'stat-blue': 'treasure_chest',
  'subject-default': 'stack_of_books',
  'subject-math': 'magic_open_book',
  'subject-bio': 'pixel_forest_map',
  'subject-hist': 'pixel_castle',
  'subject-art': 'blue_potion',
  player: 'pixel_knight',
  empty: 'quest_scroll',
  'work-summary': 'quest_scroll',
  'materials-add': 'stack_of_books',
  'game-ready': 'pixel_knight',
  'difficulty-easy': 'grassy_path_tile',
  'difficulty-medium': 'pixel_forest_map',
  'difficulty-hard': 'pixel_castle',
  'difficulty-extreme': 'friendly_pixel_dragon',
  'preview-games': 'pixel_knight',
  'preview-scan': 'stack_of_books',
  'preview-challenge': 'quest_scroll',
  'preview-board': 'treasure_chest',
  'preview-bot': 'friendly_pixel_dragon',
  'preview-grades': 'star_coin',
};

export function InsertHere({ size = 20, label = 'insert here', name, className = '' }: { size?: number; label?: string; name?: string; className?: string }) {
  const [missing, setMissing] = useState(false);
  const file = name ? IMAGES[name] ?? (name.startsWith('subject-') ? IMAGES['subject-default'] : undefined) : undefined;
  if (file && !missing) {
    return <img className={`slot-img ${className}`} src={`/Images/${file}.png`} alt="" width={size} height={size} style={{ objectFit: 'contain', flex: 'none' }} onError={() => setMissing(true)} />;
  }
  return <span className={`insert-here ${className}`} style={{ minWidth: size, minHeight: size }} role="img" aria-label={label}>{label}</span>;
}
