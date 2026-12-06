const paths: Record<string, string> = {
  select: 'M5 3l14 8-6 2-3 6z',
  wall: 'M3 5h18v14H3zM3 12h18M9 5v7M15 12v7',
  door: 'M5 21V4a1 1 0 0 1 1-1h9v18M15 3l4 2v14l-4 2M3 21h18M12 12h.01',
  cliff: 'M3 18c3-1 4-6 8-7s5-5 10-6M5 17.5l1 3M8 15l1.5 3M11 12.5l1.5 3M14.5 10.5l1 3M18 8l1 3',
  path: 'M4 20c3-4 8-3 9-8s5-6 7-8M7 21c3-3 7-2 9-7s3-6 5-7',
  scatter: 'M7 10l3-6 3 6zM15 14l3-6 3 6zM3 20l3-6 3 6zM12 21l2.5-5 2.5 5z',
  label: 'M5 6V4h14v2M12 4v16M9 20h6',
  terrain: 'M4 20c2-6 6-9 10-10l5-5 2 2-5 5c-1 4-4 8-10 10zM13 11l-2 2',
  object: 'M4 8l8-4 8 4-8 4zM4 8v8l8 4 8-4V8M12 12v8',
  light: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  note: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 7v4M12 13.5h.01',
  roof: 'M2 12L12 4l10 8M5 10v10h14V10M9 20v-5h6v5M16 6V3h2v4.5',
  trap: 'M3 16h18M4 16l2-6 2 6 2-6 2 6 2-6 2 6 2-6 2 6M12 16v5M8 21h8',
  pan: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11.5v-2a1.5 1.5 0 0 1 3 0V12M14 10.5a1.5 1.5 0 0 1 3 0V12M17 11.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L4.5 15a1.5 1.5 0 0 1 2.5-1.6L8 15',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.5 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  check: 'M5 12l5 5L20 7',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  rotate: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
  mirror: 'M12 3v18M8 7l-5 5 5 5zM16 7l5 5-5 5z',
  map: 'M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z M9 4v13M15 7v13',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  prefab: 'M3 10l6-5 6 5v10H3zM7 20v-5h4v5M15 8l3-2.5L21 8v12h-6',
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name] ?? ''} />
    </svg>
  );
}
