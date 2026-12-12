import type { ReactNode } from 'react';
import { tNode } from '../i18n';

/*
 * Soft two-tone icons on a 24 × 24 grid: a rounded 2px line drawing, plus a light tint
 * of the same colour inside the main shape (the `t` class, styled in base.css).
 * The tint follows the text colour, so it works on light, dark and solid blue
 * backgrounds, and it is switched off in high contrast.
 */

/** A tinted area with no outline. */
function Tint({ d }: { d: string }) {
  return <path className="t" d={d} />;
}

/** The same shape as a tinted area and an outline. */
function Both({ d }: { d: string }) {
  return (
    <>
      <Tint d={d} />
      <path d={d} />
    </>
  );
}

function TintCircle({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return <circle className="t" cx={cx} cy={cy} r={r} />;
}

function BothCircle({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <>
      <TintCircle cx={cx} cy={cy} r={r} />
      <circle cx={cx} cy={cy} r={r} />
    </>
  );
}

function BothRect({
  x,
  y,
  w,
  h,
  rx = 2,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
}) {
  return (
    <>
      <rect className="t" x={x} y={y} width={w} height={h} rx={rx} />
      <rect x={x} y={y} width={w} height={h} rx={rx} />
    </>
  );
}

const SHIELD =
  'M12 3 5.5 5.6a1 1 0 0 0-.5.9V11c0 4.4 2.9 8.2 7 10 4.1-1.8 7-5.6 7-10V6.5a1 1 0 0 0-.5-.9z';
const PIN = 'M12 21.5s-7-6-7-11.8a7 7 0 0 1 14 0C19 15.5 12 21.5 12 21.5z';
const HEART =
  'M12 20s-7.6-4.6-9.3-9.4C1.6 7.4 3.8 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.2 0 5.4 2.9 4.3 6.1C19.6 15.4 12 20 12 20z';
const EYE = 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z';

const ICONS: Record<IconName, ReactNode> = {
  alert: (
    <>
      <Both d="M10.3 4.3 2.7 17.4a2 2 0 0 0 1.7 3.1h15.2a2 2 0 0 0 1.7-3.1L13.7 4.3a2 2 0 0 0-3.4 0z" />
      <path d="M12 9.5v4M12 17h.01" />
    </>
  ),
  arrowR: <path d="M5 12h14M13 6l6 6-6 6" />,
  bath: (
    <>
      <Both d="M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5z" />
      <path d="M6 12V6.5a2.5 2.5 0 0 1 5 0M3 12h18M7.5 19l-1 2M16.5 19l1 2" />
    </>
  ),
  bed: (
    <>
      <Tint d="M11 10h7a3 3 0 0 1 3 3v2H11z" />
      <TintCircle cx={7} cy={11.5} r={2} />
      <path d="M3 6v13M3 15h18M21 19v-6a3 3 0 0 0-3-3h-7v5" />
      <circle cx="7" cy="11.5" r="2" />
    </>
  ),
  bell: (
    <>
      <Both d="M6 10.5a6 6 0 0 1 12 0V16l1.6 2.2a.5.5 0 0 1-.4.8H4.8a.5.5 0 0 1-.4-.8L6 16z" />
      <path d="M10 21.5h4" />
    </>
  ),
  bolt: <Both d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z" />,
  building: (
    <>
      <Tint d="M4 21V5.8a1 1 0 0 1 .8-1L12 3v18z" />
      <path d="M4 21V5.8a1 1 0 0 1 .8-1L12 3v18M12 8l7.2 1.8a1 1 0 0 1 .8 1V21M2.5 21h19M7.5 8H9M7.5 12H9M7.5 16H9M15 13h2M15 17h2" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  chevD: <path d="m6 9 6 6 6-6" />,
  chevL: <path d="m15 18-6-6 6-6" />,
  chevR: <path d="m9 6 6 6-6 6" />,
  clock: (
    <>
      <BothCircle cx={12} cy={12} r={9} />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  coins: (
    <>
      <ellipse className="t" cx="9" cy="7" rx="6" ry="3" />
      <ellipse className="t" cx="17" cy="15" rx="4" ry="2" />
      <ellipse cx="9" cy="7" rx="6" ry="3" />
      <path d="M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7M3 11v4c0 1.7 2.7 3 6 3 1 0 2-.1 2.8-.4" />
      <ellipse cx="17" cy="15" rx="4" ry="2" />
      <path d="M13 15v3c0 1.1 1.8 2 4 2s4-.9 4-2v-3" />
    </>
  ),
  compare: (
    <>
      <BothRect x={3} y={4} w={7} h={16} />
      <rect x="14" y="4" width="7" height="16" rx="2" />
    </>
  ),
  contrast: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor" />
    </>
  ),
  copy: (
    <>
      <BothRect x={8} y={8} w={12} h={12} />
      <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </>
  ),
  dash: (
    <>
      <BothRect x={3} y={3} w={8} h={8} rx={1.5} />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <BothRect x={13} y={10} w={8} h={11} rx={1.5} />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  doc: (
    <>
      <Both d="M7 3h7.5L19 7.5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M14 3v4.5h5M9 13h6M9 17h4" />
    </>
  ),
  door: (
    <>
      <Tint d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21z" />
      <path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3 21h18M14.5 12h.01" />
    </>
  ),
  edit: (
    <>
      <Tint d="M4 20h4L18.5 9.5l-4-4L4 16z" />
      <path d="M4 20h4L18.5 9.5a2.8 2.8 0 0 0-4-4L4 16v4zM13.5 6.5l4 4" />
    </>
  ),
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  eye: (
    <>
      <Both d={EYE} />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeoff: (
    <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  ),
  filter: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
      <BothCircle cx={16} cy={6} r={2} />
      <BothCircle cx={10} cy={12} r={2} />
      <BothCircle cx={18} cy={18} r={2} />
    </>
  ),
  flag: (
    <>
      <Tint d="M5 4h11.4a.6.6 0 0 1 .5.9L15 8l1.9 3.1a.6.6 0 0 1-.5.9H5z" />
      <path d="M5 21V4h11.4a.6.6 0 0 1 .5.9L15 8l1.9 3.1a.6.6 0 0 1-.5.9H5" />
    </>
  ),
  globe: (
    <>
      <BothCircle cx={12} cy={12} r={9} />
      <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
    </>
  ),
  grid: (
    <>
      <BothRect x={4} y={4} w={7} h={7} rx={1.5} />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <BothRect x={13} y={13} w={7} h={7} rx={1.5} />
    </>
  ),
  hand: (
    <Both d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5v-6a1.5 1.5 0 0 1 3 0v6M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 4 15.5L3 12a1.5 1.5 0 0 1 2.7-1.2L8 13" />
  ),
  heart: <Both d={HEART} />,
  help: (
    <>
      <BothCircle cx={12} cy={12} r={9} />
      <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01" />
    </>
  ),
  home: (
    <>
      <Tint d="M5 9.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5L12 4z" />
      <path d="M3 11 12 4l9 7M5 9.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5M10 20v-5h4v5" />
    </>
  ),
  image: (
    <>
      <BothRect x={3} y={4} w={18} h={16} />
      <circle cx="9" cy="10" r="2" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  info: (
    <>
      <BothCircle cx={12} cy={12} r={9} />
      <path d="M12 11v5.5M12 7.5h.01" />
    </>
  ),
  kitchen: (
    <>
      <Tint d="M4 10V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5z" />
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M4 10h16M8 6v1M8 13.5v3" />
    </>
  ),
  layers: (
    <>
      <Both d="m12 3 8.6 4.6a.5.5 0 0 1 0 .8L12 13 3.4 8.4a.5.5 0 0 1 0-.8z" />
      <path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" />
    </>
  ),
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  lock: (
    <>
      <BothRect x={5} y={11} w={14} h={10} />
      <path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2" />
    </>
  ),
  logoHouse: (
    <>
      <Tint d="M5 9.5V21h14V9.5L12 3.5z" />
      <path d="M3 11 12 3l9 8" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M12 19s-3.2-2.9-3.2-5.4a3.2 3.2 0 0 1 6.4 0C15.2 16.1 12 19 12 19z" />
      <circle cx="12" cy="13.6" r="1.1" />
    </>
  ),
  logout: (
    <>
      <Tint d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4z" />
      <path d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9" />
    </>
  ),
  mail: (
    <>
      <BothRect x={3} y={5} w={18} h={14} />
      <path d="m3.5 7 8.5 6 8.5-6" />
    </>
  ),
  map: (
    <>
      <Tint d="M9 4l6 2v14l-6-2z" />
      <path d="M9 4 3.7 5.8a1 1 0 0 0-.7.9v12.6a.5.5 0 0 0 .7.5L9 18l6 2 5.3-1.8a1 1 0 0 0 .7-.9V4.7a.5.5 0 0 0-.7-.5L15 6zM9 4v14M15 6v14" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  message: (
    <>
      <Both d="M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V5a1 1 0 0 1 1-1z" />
      <path d="M8.5 10h.01M12 10h.01M15.5 10h.01" />
    </>
  ),
  moon: <Both d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  palette: (
    <>
      <Both d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.2-1.8-.5-1.1.2-2.2 1.4-2.2H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7" r="1" />
      <circle cx="15" cy="7" r="1" />
    </>
  ),
  pause: (
    <>
      <BothRect x={6} y={5} w={4} h={14} rx={1} />
      <BothRect x={14} y={5} w={4} h={14} rx={1} />
    </>
  ),
  // The classic telephone handset.
  phone: (
    <Both d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
  ),
  pin: (
    <>
      <Both d={PIN} />
      <circle cx="12" cy="9.7" r="2.5" />
    </>
  ),
  play: (
    <Both d="M7.5 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z" />
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  route: (
    <>
      <BothCircle cx={6} cy={18} r={2.2} />
      <BothCircle cx={18} cy={6} r={2.2} />
      <path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8" />
    </>
  ),
  search: (
    <>
      <BothCircle cx={11} cy={11} r={7} />
      <path d="m20 20-3.9-3.9" />
    </>
  ),
  send: (
    <>
      <Both d="M20.6 3.4 3.8 10a.5.5 0 0 0 0 .9l6.7 2.6 2.6 6.7a.5.5 0 0 0 .9 0z" />
      <path d="M20.5 3.5 10.5 13.5" />
    </>
  ),
  shield: <Both d={SHIELD} />,
  shieldcheck: (
    <>
      <Both d={SHIELD} />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  skipB: (
    <>
      <Both d="M18 5.9v12.2a.6.6 0 0 1-1 .5L9 12l8-6.6a.6.6 0 0 1 1 .5z" />
      <path d="M6 5v14" />
    </>
  ),
  skipF: (
    <>
      <Both d="M6 5.9v12.2a.6.6 0 0 0 1 .5L15 12 7 5.4a.6.6 0 0 0-1 .5z" />
      <path d="M18 5v14" />
    </>
  ),
  spacing: <path d="M8 6h12M8 12h12M8 18h12M2.5 8.5 4 6l1.5 2.5M2.5 15.5 4 18l1.5-2.5M4 6v12" />,
  star: <Both d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z" />,
  stop: <BothRect x={6} y={6} w={12} h={12} />,
  sun: (
    <>
      <BothCircle cx={12} cy={12} r={4} />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <BothCircle cx={12} cy={12} r={5} />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  text: <path d="M4 7V5h16v2M12 5v14M9 19h6" />,
  trash: (
    <>
      <Tint d="M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7z" />
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M10 11v6M14 11v6" />
    </>
  ),
  undo: <path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />,
  upload: (
    <>
      <Tint d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3z" />
      <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </>
  ),
  user: (
    <>
      <BothCircle cx={12} cy={8} r={4} />
      <Both d="M4.5 21a7.5 7.5 0 0 1 15 0z" />
    </>
  ),
  users: (
    <>
      <BothCircle cx={9} cy={8} r={3.5} />
      <Both d="M2.5 20a6.5 6.5 0 0 1 13 0z" />
      <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
    </>
  ),
  volume: (
    <>
      <Both d="M4 9.5v5a.5.5 0 0 0 .5.5H8l4.2 3.4a.5.5 0 0 0 .8-.4V6a.5.5 0 0 0-.8-.4L8 9H4.5a.5.5 0 0 0-.5.5z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  water: <Both d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z" />,
  // The WhatsApp mark: a round speech bubble with its tail at the bottom left and a handset inside.
  whatsapp: (
    <>
      <Both d="M3 21l1.4-4.7A9 9 0 1 1 7.8 19.7z" />
      <path
        d="M9.1 7.6c.3-.3.8-.3 1 .1l.9 1.7c.2.3.1.7-.1 1l-.6.6a6.3 6.3 0 0 0 2.8 2.8l.6-.6c.3-.2.7-.3 1-.1l1.7.9c.4.2.4.7.1 1l-.7.8c-.5.5-1.3.7-2 .4a9.6 9.6 0 0 1-5.2-5.2c-.3-.7-.1-1.5.4-2z"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  wifi: <path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
};

export type IconName =
  | 'alert'
  | 'arrowR'
  | 'bath'
  | 'bed'
  | 'bell'
  | 'bolt'
  | 'building'
  | 'check'
  | 'chevD'
  | 'chevL'
  | 'chevR'
  | 'clock'
  | 'coins'
  | 'compare'
  | 'contrast'
  | 'copy'
  | 'dash'
  | 'doc'
  | 'door'
  | 'edit'
  | 'expand'
  | 'eye'
  | 'eyeoff'
  | 'filter'
  | 'flag'
  | 'globe'
  | 'grid'
  | 'hand'
  | 'heart'
  | 'help'
  | 'home'
  | 'image'
  | 'info'
  | 'kitchen'
  | 'layers'
  | 'list'
  | 'lock'
  | 'logoHouse'
  | 'logout'
  | 'mail'
  | 'map'
  | 'menu'
  | 'message'
  | 'moon'
  | 'palette'
  | 'pause'
  | 'phone'
  | 'pin'
  | 'play'
  | 'plus'
  | 'refresh'
  | 'route'
  | 'search'
  | 'send'
  | 'shield'
  | 'shieldcheck'
  | 'skipB'
  | 'skipF'
  | 'spacing'
  | 'star'
  | 'stop'
  | 'sun'
  | 'target'
  | 'text'
  | 'trash'
  | 'undo'
  | 'upload'
  | 'user'
  | 'users'
  | 'volume'
  | 'water'
  | 'whatsapp'
  | 'wifi'
  | 'x';

export type IconTone = 'blue' | 'green' | 'amber' | 'red' | 'slate';

/**
 * Each icon's colour comes from what it means, so the app is not one shade of blue: warnings,
 * reports, saving and deleting are red; done, safe and contact are green; time, ratings, power and
 * alerts are amber; pure controls (close, arrows, play) are grey; everything else is blue.
 * Buttons, badges, notices, menus and selected states still set their own colour (base.css).
 */
const ICON_TONES: Partial<Record<IconName, IconTone>> = {
  alert: 'red',
  flag: 'red',
  heart: 'red',
  pin: 'red',
  stop: 'red',
  trash: 'red',
  check: 'green',
  coins: 'green',
  lock: 'green',
  phone: 'green',
  shield: 'green',
  shieldcheck: 'green',
  whatsapp: 'green',
  bell: 'amber',
  bolt: 'amber',
  clock: 'amber',
  hand: 'amber',
  star: 'amber',
  sun: 'amber',
  chevD: 'slate',
  chevL: 'slate',
  chevR: 'slate',
  copy: 'slate',
  dash: 'slate',
  expand: 'slate',
  eye: 'slate',
  eyeoff: 'slate',
  logout: 'slate',
  menu: 'slate',
  pause: 'slate',
  play: 'slate',
  refresh: 'slate',
  skipB: 'slate',
  skipF: 'slate',
  undo: 'slate',
  x: 'slate',
};

export function Icon({ name, tone }: { name: IconName; tone?: IconTone }) {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-tone={tone ?? ICON_TONES[name] ?? 'blue'}
    >
      {tNode(ICONS[name])}
    </svg>
  );
}
