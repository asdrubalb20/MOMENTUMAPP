const P = {
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20v-3l3-3h6l3 3v3M16 5l3 3-3 3M18 14l3 3v3',
  plus: 'M12 4v16M4 12h16',
  search: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L21 21',
  bell: 'M6 17V10l3-5h6l3 5v7zM4 17h16M10 21h4',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  check: 'M4 12l5 6L20 6',
  back: 'M19 12H5M11 5l-7 7 7 7',
  next: 'M5 12h14M13 5l7 7-7 7',
  msg: 'M4 4h16v12H9l-5 4zM8 9h8M8 12h5',
  mic: 'M9 3h6v10H9zM5 11v2l4 4h6l4-4v-2M12 17v4',
  rep: 'M4 9h14l-4-4M20 15H6l4 4',
  play: 'M7 4l12 8-12 8z',
  pause: 'M8 5v14M16 5v14',
  clip: 'M6 4h12v17H6zM9 8h6M9 12h6M9 16h4',
  bars: 'M5 20v-6M10 20V9M15 20v-8M20 20V4',
  x: 'M5 5l14 14M19 5L5 19',
  sliders: 'M4 7h16M4 17h16M9 4v6M15 14v6',
  down: 'M5 9l7 7 7-7',
  out: 'M14 4h6v16h-6M4 12h11M10 7l-5 5 5 5',
};

export default function Icon({ n, size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d={P[n]} />
    </svg>
  );
}
