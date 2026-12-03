export type IconName =
  | 'play'
  | 'home'
  | 'back'
  | 'gear'
  | 'star'
  | 'lock'
  | 'bulb'
  | 'sound'
  | 'soundOff'
  | 'replay'
  | 'next'
  | 'grid'
  | 'check'
  | 'sparkle'
  | 'chat'
  | 'heart'
  | 'book'
  | 'search'
  | 'image'
  | 'sort'
  | 'expand'
  | 'compress'
  | 'flag'
  | 'shuffle'
  | 'returnTile';

const PATHS: Record<IconName, string> = {
  play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  gear:
    '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2.5 12h3M18.5 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  star:
    '<path d="m12 2.8 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2L3 9.4l6.2-.9z" fill="currentColor" stroke="none"/>',
  lock:
    '<rect x="4.5" y="10" width="15" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  bulb:
    '<path d="M9.5 18h5"/><path d="M10.5 21h3"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1.3 1.5 1.5 2.5h5c.2-1 .7-1.7 1.5-2.5A6 6 0 0 0 12 3z"/>',
  sound:
    '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  soundOff:
    '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 6 6M22 9l-6 6"/>',
  replay: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  next: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  grid:
    '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  sparkle:
    '<path d="M12 2.5c.3 4.8 2.2 6.7 7 7-4.8.3-6.7 2.2-7 7-.3-4.8-2.2-6.7-7-7 4.8-.3 6.7-2.2 7-7z" fill="currentColor" stroke="none"/>',
  chat:
    '<path d="M4 5.5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/>',
  heart:
    '<path d="M12 20.5S3.5 15.2 3.5 9.6A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.8c0 5.6-8.5 10.9-8.5 10.9z"/>',
  book:
    '<path d="M4 4.5h6.5A2.5 2.5 0 0 1 13 7v13a3 3 0 0 0-3-2.5H4z"/><path d="M20 4.5h-4.5A2.5 2.5 0 0 0 13 7v13a3 3 0 0 1 3-2.5h4z"/>',
  search:
    '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 17 5-5 4 4 2-2 5 5"/>',
  sort:
    '<path d="M4 7h12M4 12h8M4 17h4"/><path d="M19 5v14"/><path d="m16 16 3 3 3-3"/>',
  expand:
    '<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/>',
  compress:
    '<path d="M9 4v5H4"/><path d="M15 4v5h5"/><path d="M9 20v-5H4"/><path d="M15 20v-5h5"/>',
  flag:
    '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  shuffle:
    '<path d="M4 7h3c4 0 5 10 9 10h4"/><path d="m17 14 3 3-3 3"/><path d="M4 17h3c1.2 0 2.2-1 3.1-2.4"/><path d="M14 7h6"/><path d="m17 4 3 3-3 3"/>',
  returnTile:
    '<path d="M9 14 4 9l5-5"/><path d="M4 9h9a7 7 0 0 1 0 14h-2"/>',
};

export function icon(name: IconName, className = 'icon'): string {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
}
