import React from 'react';

/**
 * QejaniLink illustration kit. Everything is inline SVG drawn with the brand tokens (ink outlines, flat solid fills,
 * a hard offset "print" shadow), so it stays tiny, themeable, and sits naturally next to the tactile UI.
 * Decorative by default: every graphic is aria-hidden; meaning is always carried by adjacent text.
 */
const I = 'var(--color-ink)'; const A = 'var(--color-action)'; const L = 'var(--color-accent)';
const W = 'var(--color-white)'; const AS = 'var(--color-action-soft)'; const LS = 'var(--color-accent-soft)';
const ink = { stroke: I, strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' };

/** Draws `d` once as a hard ink offset (the print shadow), then on top with its fill. */
const Solid = ({ d, fill, dx = 2.5, dy = 2.5, ...rest }) => (
  <>
    <path d={d} fill={I} stroke={I} strokeWidth="2.5" strokeLinejoin="round" transform={`translate(${dx} ${dy})`} />
    <path d={d} fill={fill} {...ink} {...rest} />
  </>
);

const ART = {
  hair: (
    <>
      <Solid d="M9 12h46a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4z" fill={L} />
      <path d="M12 28v17M19 28v19M26 28v17M33 28v19M40 28v17M47 28v19M54 28v17" fill="none" {...ink} />
      <path d="M8 57c4-5 8 4 12 0s8 4 12 0 8 4 12 0 8 4 12 0" fill="none" {...ink} stroke={A} strokeWidth="3" />
    </>
  ),
  nails: (
    <>
      <Solid d="M17 36a9 9 0 0 1 9-9h12a9 9 0 0 1 9 9v12a9 9 0 0 1-9 9H26a9 9 0 0 1-9-9z" fill={A} />
      <path d="M28 22h8v5h-8z" fill={W} {...ink} />
      <path d="M26 6h12a2 2 0 0 1 2 2v12H24V8a2 2 0 0 1 2-2z" fill={I} {...ink} />
      <path d="M24 35v11" fill="none" stroke={W} strokeWidth="3" strokeLinecap="round" />
      <path d="M52 9v10M47 14h10" fill="none" {...ink} strokeWidth="2" />
    </>
  ),
  laundry: (
    <>
      <Solid d="M14 8h36a4 4 0 0 1 4 4v40a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z" fill={W} />
      <path d="M10 20h44" fill="none" {...ink} />
      <circle cx="17" cy="14" r="1.6" fill={I} /><circle cx="23" cy="14" r="1.6" fill={A} />
      <circle cx="32" cy="38" r="13" fill={LS} {...ink} />
      <path d="M24 38c2.5-3 5 3 8 0s5 3 8 0" fill="none" {...ink} stroke={A} strokeWidth="2.5" />
      <circle cx="46" cy="14" r="2.5" fill={L} {...ink} strokeWidth="1.8" />
    </>
  ),
  design: (
    <>
      <Solid d="M10 54l4-13L43 12l9 9-29 29z" fill={L} />
      <path d="M10 54l4-13 9 9z" fill={W} {...ink} />
      <path d="M43 12l4-4a3 3 0 0 1 4 0l5 5a3 3 0 0 1 0 4l-4 4z" fill={A} {...ink} />
      <circle cx="49" cy="49" r="8" fill={AS} {...ink} /><path d="M45 47a5 5 0 0 1 4-3" fill="none" stroke={W} strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  tech: (
    <>
      <Solid d="M22 6h20a5 5 0 0 1 5 5v42a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5V11a5 5 0 0 1 5-5z" fill={W} />
      <rect x="21.5" y="12" width="21" height="32" rx="2" fill={L} {...ink} strokeWidth="2" />
      <path d="M27 17l7 9-4 4 7 10" fill="none" {...ink} strokeWidth="2" />
      <circle cx="32" cy="51" r="2.2" fill={I} />
      <path d="M52 10l3-4M54 20h5M50 4v3" fill="none" {...ink} strokeWidth="2" />
    </>
  ),
  tutor: (
    <>
      <Solid d="M6 18c9-3 18-2 26 3v34c-8-5-17-6-26-3z" fill={W} />
      <Solid d="M58 18c-9-3-18-2-26 3v34c8-5 17-6 26-3z" fill={L} />
      <path d="M12 27h13M12 34h13M12 41h10" fill="none" {...ink} strokeWidth="2" />
      <path d="M32 3l2.4 4.8 5.3.8-3.8 3.7.9 5.3L32 15l-4.8 2.6.9-5.3-3.8-3.7 5.3-.8z" fill={A} {...ink} strokeWidth="2" />
    </>
  ),
  fashion: (
    <>
      <path d="M32 15v-2.5a4.5 4.5 0 1 0-4.5-4.5" fill="none" {...ink} />
      <Solid d="M32 15 9 26l6 11 6-3v22h22V34l6 3 6-11z" fill={A} />
      <path d="M26 15c1 4 3 6 6 6s5-2 6-6" fill="none" {...ink} strokeWidth="2" />
      <path d="M21 44h22" fill="none" stroke={L} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  beauty: (
    <>
      <Solid d="M25 24h14a7 7 0 0 1 7 7v20a7 7 0 0 1-7 7H25a7 7 0 0 1-7-7V31a7 7 0 0 1 7-7z" fill={AS} />
      <rect x="22" y="37" width="20" height="13" rx="2" fill={W} {...ink} strokeWidth="2" />
      <rect x="28" y="17" width="8" height="7" fill={W} {...ink} />
      <rect x="25" y="9" width="15" height="8" rx="2.5" fill={I} {...ink} />
      <path d="M40 13h9" fill="none" {...ink} strokeWidth="3" />
    </>
  ),
  food: (
    <>
      <path d="M25 5c-3 3 3 4 0 8M33 4c-3 3 3 5 0 9M41 5c-3 3 3 4 0 8" fill="none" {...ink} strokeWidth="2" />
      <Solid d="M5 55 32 17l27 38z" fill={AS} />
      <path d="M16 40c5 3 10 3 16 0s11-3 16 0M23 29c3 2 6 2 9 0s6-2 9 0" fill="none" {...ink} strokeWidth="2" />
      <path d="M5 55h54" fill="none" {...ink} stroke={A} strokeWidth="3" />
    </>
  ),
  accessories: (
    <>
      <Solid d="M17 21h22a5 5 0 0 1 5 5v22a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5V26a5 5 0 0 1 5-5z" fill={L} />
      <rect x="4" y="28" width="8" height="4.5" rx="1" fill={I} /><rect x="4" y="42" width="8" height="4.5" rx="1" fill={I} />
      <path d="M29 30l-5 8h6l-4 9" fill="none" {...ink} strokeWidth="2.2" />
      <path d="M44 37c9 0 8-13 16-13" fill="none" {...ink} stroke={A} strokeWidth="3" />
    </>
  ),
  craft: (
    <>
      <Solid d="M32 7C17 7 6 17 6 31c0 12 9 21 20 21 6 0 6-5 3-8-3-4 0-8 5-8h8c8 0 15-4 15-11C57 16 47 7 32 7z" fill={AS} />
      <circle cx="19" cy="27" r="4.5" fill={A} {...ink} strokeWidth="2" /><circle cx="31" cy="17" r="4.5" fill={L} {...ink} strokeWidth="2" />
      <circle cx="45" cy="22" r="4.5" fill={I} {...ink} strokeWidth="2" /><circle cx="21" cy="41" r="4.5" fill={W} {...ink} strokeWidth="2" />
    </>
  ),
  bag: (
    <>
      <path d="M23 22v-4a9 9 0 0 1 18 0v4" fill="none" {...ink} />
      <Solid d="M12 22h40l3 33H9z" fill={L} />
      <circle cx="24" cy="32" r="1.8" fill={I} /><circle cx="40" cy="32" r="1.8" fill={I} />
      <path d="M25 43c4 3 10 3 14 0" fill="none" {...ink} strokeWidth="2" />
    </>
  ),
  spark: (
    <>
      <Solid d="M32 5l6 14 15-1-11 10 6 14-14-7-14 7 6-14L11 18l15 1z" fill={L} />
      <circle cx="32" cy="29" r="5" fill={A} {...ink} strokeWidth="2" />
      <path d="M52 48v10M47 53h10" fill="none" {...ink} strokeWidth="2" />
    </>
  ),
};

const RULES = [
  ['hair', /hair|braid|barber|salon|wig/], ['nails', /nail|lash|brow|makeup/], ['laundry', /laund|clean/],
  ['design', /design|creative|photo|video/], ['tech', /tech|repair|print|laptop/], ['tutor', /tutor|academ|research|proofread|study/],
  ['fashion', /fashion|thrift|cloth|shoe|sneaker|jewel/], ['beauty', /beauty|skin|fragrance|cosmetic/], ['food', /food|snack|bak|drink|meal/],
  ['accessories', /phone|accessor|charger/], ['craft', /hand ?made|craft|gift/],
];
/** Categories are admin-managed, so artwork is matched by name and falls back by kind. */
export const categoryArtKey = (name = '', kind) => {
  const n = String(name).toLowerCase();
  const hit = RULES.find(([, re]) => re.test(n));
  return hit ? hit[0] : kind === 'PRODUCT' ? 'bag' : 'spark';
};
export function CategoryArt({ name, kind, size = 64, className = '' }) {
  return <svg className={`art ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">{ART[categoryArtKey(name, kind)]}</svg>;
}

/* ---------- doodles ---------- */
export const Scribble = ({ className = '', width = 120 }) => (
  <svg className={`scribble ${className}`} width={width} height="10" viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M2 6c14-6 24 4 38-1s26 4 40-1 26 3 38-2" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
export const Sparkle = ({ size = 22, className = '' }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2c.8 5.4 4.6 9.2 10 10-5.4.8-9.2 4.6-10 10-.8-5.4-4.6-9.2-10-10 5.4-.8 9.2-4.6 10-10z" fill={L} {...ink} strokeWidth="1.8" /></svg>
);
export const CurlArrow = ({ className = '', flip }) => (
  <svg className={className} width="46" height="38" viewBox="0 0 46 38" aria-hidden="true" focusable="false" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M4 5c14-3 28 2 31 14 1 5-1 10-5 13M30 32l1-8M30 32l8-3" fill="none" {...ink} strokeWidth="2.2" />
  </svg>
);
const DOODLES = {
  calendar: <><rect x="8" y="12" width="48" height="42" rx="7" fill={W} {...ink} /><path d="M8 25h48M21 6v11M43 6v11" fill="none" {...ink} /><path d="M18 35h6M29 35h6M40 35h6M18 44h6M29 44h6" fill="none" {...ink} stroke={A} strokeWidth="3.5" /></>,
  coin: <><circle cx="30" cy="34" r="22" fill={L} {...ink} /><path d="M30 22v24M37 27c-2-3-12-3-12 2 0 6 13 2 13 8 0 5-10 5-13 1" fill="none" {...ink} strokeWidth="2.2" /></>,
  star: <><path d="M32 6l7.5 16 17.5 2-13 12 3.6 17L32 44l-15.6 9 3.6-17L7 24l17.5-2z" fill={L} {...ink} /></>,
  fresh: <><path d="M10 54c0-24 14-40 44-44-1 30-16 44-40 44" fill={L} {...ink} /><path d="M10 54c10-14 20-24 34-34" fill="none" {...ink} strokeWidth="2.2" /></>,
  drop: <><path d="M6 26h38v22a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill={AS} {...ink} /><path d="M44 32h8l6 8v8a4 4 0 0 1-4 4h-10" fill={W} {...ink} /><circle cx="18" cy="52" r="6" fill={I} stroke={I} /><circle cx="46" cy="52" r="6" fill={I} stroke={I} /><path d="M12 33h20" fill="none" {...ink} stroke={A} strokeWidth="3" /></>,
};
export const Doodle = ({ name, size = 56, className = '' }) => (
  <svg className={`art ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">{DOODLES[name]}</svg>
);

/* ---------- hero scene: three campus stalls, one per way to transact (book / request / order) ---------- */
function Awning({ x, y, w = 140, c1, c2 }) {
  const n = 5; const sw = w / n;
  return (
    <g {...ink} strokeWidth="2.5">
      {Array.from({ length: n }, (_, i) => (
        <g key={i}>
          <rect x={x + sw * i} y={y} width={sw} height="30" fill={i % 2 ? c2 : c1} />
          <path d={`M${x + sw * i} ${y + 30}a${sw / 2} ${sw / 2} 0 0 0 ${sw} 0z`} fill={i % 2 ? c2 : c1} />
        </g>
      ))}
    </g>
  );
}
function Stall({ x, top, c1, c2, body, children }) {
  const w = 140; const ground = 326;
  return (
    <g>
      <rect x={x + 6} y={top + 6} width={w} height={ground - top - 6} fill={I} />
      <rect x={x} y={top} width={w} height={ground - top} fill={body} {...ink} />
      <Awning x={x} y={top} c1={c1} c2={c2} />
      <path d={`M${x + 8} ${top + 78}h${w - 16}`} fill="none" {...ink} strokeWidth="2" strokeDasharray="1 7" />
      <rect x={x - 6} y={ground - 54} width={w + 12} height="14" rx="4" fill={W} {...ink} />
      {children}
    </g>
  );
}
export function HeroScene({ className = '', compact }) {
  const hand = { fontFamily: 'var(--font-hand)', fontWeight: 700, fill: I };
  return (
    <svg className={`hero-scene ${className}`} viewBox={compact ? '0 58 540 296' : '0 0 540 400'} role="presentation" aria-hidden="true" focusable="false">
      <circle cx="450" cy="62" r="40" fill={L} {...ink} />
      <path d="M450 4v10M450 110v10M392 62h10M498 62h10M409 21l7 7M484 96l7 7M491 21l-7 7M416 96l-7 7" fill="none" {...ink} strokeWidth="2.5" />
      <path d="M30 70c10-14 28-14 36-2 14-8 28 0 28 12H26c-6-2-6-8 4-10z" fill={W} {...ink} />
      <path d="M0 326h540" {...ink} strokeWidth="3" /><path d="M10 342h60M110 342h40M200 342h80M330 342h50M430 342h90" {...ink} strokeWidth="2" opacity=".35" />

      <Stall x={22} top={150} c1={A} c2={W} body={AS}>
        <rect x="52" y="202" width="68" height="54" rx="6" fill={W} {...ink} /><path d="M52 218h68M70 196v12M102 196v12" fill="none" {...ink} />
        <path d="M63 232h8M81 232h8M99 232h8M63 245h8M81 245h8" fill="none" {...ink} stroke={A} strokeWidth="4" />
      </Stall>
      <Stall x={192} top={118} c1={I} c2={L} body={LS}>
        <path d="M206 168c26 0 40 0 70 0" fill="none" {...ink} strokeWidth="2" />
        <path d="M222 172l-9 8 5 9 5-2v17h18v-17l5 2 5-9-9-8c-2 3-4 4-8 4s-6-1-8-4z" fill={A} {...ink} strokeWidth="2" transform="translate(4 8)" />
        <path d="M262 176l-9 8 5 9 5-2v17h18v-17l5 2 5-9-9-8c-2 3-4 4-8 4s-6-1-8-4z" fill={W} {...ink} strokeWidth="2" transform="translate(6 8)" />
        <rect x="224" y="246" width="78" height="26" rx="5" fill={W} {...ink} /><path d="M232 259h62" {...ink} strokeWidth="2" stroke={A} />
      </Stall>
      <Stall x={362} top={166} c1={L} c2={W} body={W}>
        <path d="M392 214h44l4 42h-52z" fill={A} {...ink} /><path d="M403 214v-4a11 11 0 0 1 22 0v4" fill="none" {...ink} />
        <path d="M448 232h30v24h-30z" fill={L} {...ink} /><path d="M448 240h30" {...ink} strokeWidth="2" />
      </Stall>

      <text x="22" y="134" style={{ ...hand, fontSize: 26 }}>book a slot</text>
      <path d="M92 140c6 2 12 6 16 14" fill="none" {...ink} strokeWidth="2.2" /><path d="M104 148l6 7 3-9" fill="none" {...ink} strokeWidth="2.2" />
      <text x="196" y="96" style={{ ...hand, fontSize: 26 }}>send a request</text>
      <path d="M306 100c8 3 14 8 16 16" fill="none" {...ink} strokeWidth="2.2" /><path d="M317 108l6 8 3-10" fill="none" {...ink} strokeWidth="2.2" />
      <text x="396" y="148" style={{ ...hand, fontSize: 26 }}>order a drop</text>

      <g transform="translate(318 236)">
        <ellipse cx="22" cy="92" rx="26" ry="5" fill={I} opacity=".18" />
        <path d="M10 84V58M34 84V58" {...ink} strokeWidth="5" />
        <path d="M2 58V40c0-10 8-16 20-16s20 6 20 16v18z" fill={L} {...ink} />
        <path d="M14 38h16" {...ink} strokeWidth="2" />
        <circle cx="22" cy="10" r="11" fill={I} />
        <path d="M10 8c0-9 24-9 24 0" fill={I} stroke={I} strokeWidth="5" strokeLinecap="round" />
        <path d="M42 44l14 4-6 22" fill="none" {...ink} />
        <path d="M44 66h24l-2 20H46z" fill={A} {...ink} /><path d="M50 66v-3a6 6 0 0 1 12 0v3" fill="none" {...ink} strokeWidth="2.2" />
      </g>
      <g><path d="M486 214l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill={I} /><path d="M18 252l1.6 4.8 4.8 1.6-4.8 1.6L18 265l-1.6-5-4.8-1.6 4.8-1.6z" fill={I} /></g>
    </svg>
  );
}

/* ---------- empty states ---------- */
const EMPTY = {
  search: (
    <>
      <circle cx="52" cy="50" r="28" fill={W} {...ink} /><path d="M74 72l22 22" fill="none" {...ink} strokeWidth="8" /><path d="M74 72l22 22" fill="none" stroke={A} strokeWidth="3" strokeLinecap="round" />
      <path d="M43 42a9 9 0 1 1 13 8c-3 2-4 4-4 7" fill="none" {...ink} /><circle cx="52" cy="66" r="2.2" fill={I} />
      <path d="M96 20l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM16 88l1.6 5 5 1.6-5 1.6L16 102l-1.6-5-5-1.6 5-1.6z" fill={I} />
      <path d="M20 112c14-6 24 4 38-1" fill="none" {...ink} strokeDasharray="2 7" />
    </>
  ),
  saved: (
    <>
      <path d="M60 100S18 72 18 44a22 22 0 0 1 42-8 22 22 0 0 1 42 8c0 28-42 56-42 56z" transform="translate(4 4)" fill={I} />
      <path d="M60 100S18 72 18 44a22 22 0 0 1 42-8 22 22 0 0 1 42 8c0 28-42 56-42 56z" fill={AS} {...ink} strokeDasharray="1 7" />
      <path d="M60 52v26M47 65h26" fill="none" {...ink} stroke={A} strokeWidth="5" />
    </>
  ),
  box: (
    <>
      <path d="M20 54h80v50H20z" transform="translate(4 4)" fill={I} />
      <path d="M20 54h80v50H20z" fill={L} {...ink} /><path d="M20 54l-8-20h40l8 20M100 54l8-20H68l-8 20" fill={W} {...ink} />
      <path d="M44 78h32" fill="none" {...ink} strokeWidth="2.2" /><path d="M60 8v16M44 14l6 10M76 14l-6 10" fill="none" {...ink} strokeWidth="2.2" />
    </>
  ),
  broken: (
    <>
      <circle cx="60" cy="62" r="40" fill={W} {...ink} /><path d="M44 54h0M76 54h0" {...ink} strokeWidth="6" /><path d="M44 82c10-8 22-8 32 0" fill="none" {...ink} />
      <path d="M60 4l-6 14 10 6-8 14" fill="none" {...ink} stroke={A} strokeWidth="3" />
    </>
  ),
};
export function EmptyArt({ variant = 'search', size = 132 }) {
  return <svg className="empty-art" width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" focusable="false">{EMPTY[variant] || EMPTY.search}</svg>;
}
