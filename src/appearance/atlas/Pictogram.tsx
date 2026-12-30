import { useId, type CSSProperties } from 'react';

// Small illustrations share a light source, view box and baseline. Local paint
// IDs let a tile, the command palette and the admin preview coexist.
const inks: Record<string, [string, string]> = {
  '/documents': ['#68caff', '#2754e9'],
  '/sign-builder': ['#55efd0', '#008c89'],
  '/ai-lawyer': ['#d796ff', '#7036e8'],
  '/debtors': ['#55e6ff', '#0368c7'],
  '/alimony': ['#ff99bc', '#e62362'],
  '/credit-request': ['#a5abff', '#4642df'],
  '/calculator': ['#59ddbd', '#047983'],
  '/bankruptcy': ['#ffc678', '#ea6812'],
  '/history': ['#73caff', '#4752da'],
  '/scanner': ['#61dbff', '#1766d9'],
  pdf: ['#ff987e', '#e3334b'],
  signed: ['#5be2b5', '#08836a'],
  waiting: ['#ffd174', '#e37b0a'],
};
export function Pictogram({ name }: { name: string }) {
  const id = 'atlas' + useId().replace(/:/g, '');
  const [lit, ink] = inks[name] ?? inks['/documents'];
  const paint = 'url(#' + id + ')',
    paper = 'url(#' + id + 'p)';
  const page = (
    <g>
      <rect x="12" y="10" width="34" height="43" rx="6" transform="rotate(-10 29 31)" fill={paint} />
      <path
        d="M22 7H40L51 18V49Q51 55 45 55H22Q16 55 16 49V13Q16 7 22 7Z"
        fill={paper}
        stroke="#fff"
        strokeWidth="1.3"
      />
      <path d="M40 7V14Q40 18 44 18H51" fill={lit} />
      <path d="M23 21h10M23 28h18M23 35h10" stroke={ink} opacity=".72" strokeWidth="3" />
    </g>
  );
  const pen = (
    <g transform="rotate(39 45 40)">
      <rect x="39" y="16" width="12" height="33" rx="3" fill={paint} stroke="#fff" strokeWidth="1.2" />
      <path d="M39 23h12M43 27v16" stroke="white" strokeWidth="2" opacity=".8" />
      <path d="M39 49h12l-6 11Z" fill={ink} />
      <path d="M42 54h6l-3 6Z" fill="#263968" />
    </g>
  );
  const drawings: Record<string, React.ReactNode> = {
    '/documents': (
      <>
        {page}
        {pen}
      </>
    ),
    '/sign-builder': (
      <>
        <path
          d="M7 48C-1 28 29 33 24 13C20 1 2 50 15 52C22 54 27 38 31 41S26 55 36 49L46 43M9 58H55"
          fill="none"
          stroke={paint}
          strokeWidth="4"
        />
        <g transform="rotate(39 43 22)">
          <rect x="35" y="3" width="16" height="25" rx="5" fill={paint} />
          <path d="M35 23h16l3 12-11 15-11-15Z" fill={paper} stroke={ink} strokeWidth="1.6" />
          <path d="M43 35v13" stroke={ink} strokeWidth="2.3" />
          <circle cx="43" cy="34" r="3.5" fill={ink} />
        </g>
      </>
    ),
    '/ai-lawyer': (
      <>
        <path
          d="M29 6C35 24 37 27 54 32Q58 34 54 36C38 40 35 44 30 60Q28 64 26 59C22 44 19 40 4 36Q-1 34 4 32C20 28 23 23 26 6Q27 2 29 6"
          fill={paint}
        />
        <path d="M27 8Q28 34 51 34Q30 34 28 58Q28 36 6 34Q27 32 27 8" fill={paper} opacity=".91" />
        <path d="M51 1Q52 12 63 13Q52 14 51 25Q49 14 39 13Q49 11 51 1" fill={paint} />
        <circle cx="9" cy="14" r="3" fill={lit} />
        <circle cx="51" cy="51" r="4" fill={lit} />
      </>
    ),
    '/debtors': (
      <>
        <rect x="4" y="11" width="49" height="37" rx="7" transform="rotate(-9 28 30)" fill={paint} />
        <rect x="5" y="16" width="50" height="35" rx="6" fill={paper} stroke="#fff" />
        <circle cx="19" cy="28" r="5" fill={paint} />
        <path d="M10 42q1-14 18 0" fill={ink} />
        <path d="M33 26h14M33 32h10" stroke={ink} strokeWidth="3" />
        <path d="m50 49 9 9" stroke={ink} strokeWidth="6" />
        <circle cx="43" cy="42" r="11" fill={lit} fillOpacity=".8" stroke={ink} strokeWidth="4" />
        <path d="M38 42q1-5 6-5" stroke="white" strokeWidth="2.5" fill="none" />
      </>
    ),
    '/alimony': (
      <>
        <path d="M32 40C-12 13 22 -5 32 13C43 -5 73 12 32 40" fill={paint} />
        <path d="M17 19q0-7 7-7" stroke="white" strokeWidth="3" fill="none" opacity=".82" />
        <path
          d="M5 37Q18 30 27 40L39 41Q44 42 41 47L54 40Q63 38 59 46L37 59Q32 61 26 58L5 53Z"
          fill={paper}
          stroke={ink}
          strokeWidth="1.6"
        />
        <path d="M24 47h15" stroke={ink} strokeWidth="2.6" />
        <rect x="3" y="34" width="13" height="24" rx="4" fill={paint} />
      </>
    ),
    '/credit-request': (
      <>
        {page}
        <g transform="rotate(-9 42 45)">
          <rect x="24" y="32" width="38" height="26" rx="5" fill={paint} stroke="white" />
          <path d="M25 39h36" stroke={ink} strokeWidth="5" />
          <path d="M31 49h8" stroke="white" strokeWidth="3" />
          <circle cx="54" cy="50" r="3" fill="#ffda77" />
        </g>
      </>
    ),
    '/calculator': (
      <g transform="rotate(-8 32 32)">
        <rect x="10" y="5" width="44" height="56" rx="9" fill={ink} />
        <rect x="10" y="2" width="44" height="55" rx="9" fill={paint} />
        <rect x="16" y="8" width="32" height="13" rx="4" fill={paper} />
        <path d="M38 16h5" stroke={ink} strokeWidth="3" />
        {[0, 1, 2, 3, 4, 6, 7].map((i) => (
          <rect
            key={i}
            x={16 + 12 * (i % 3)}
            y={26 + 9 * Math.floor(i / 3)}
            width="8"
            height="6"
            rx="2"
            fill="white"
          />
        ))}
        <rect x="40" y="35" width="8" height="15" rx="2" fill="#ffd576" />
      </g>
    ),
    '/bankruptcy': (
      <>
        <path d="M9 22H55V52H9Z" fill={ink} opacity=".24" />
        {[10, 23, 36, 49].map((x) => (
          <rect key={x} x={x} y="20" width="7" height="33" fill={paint} rx="2" />
        ))}
        <path d="M4 17 30 3Q32 2 34 3L60 17V23H4Z" fill={paint} />
        <circle cx="32" cy="14" r="4" fill="#fff6dc" />
        <path d="M9 25h46M9 51h46" stroke="#fff2cb" strokeWidth="3" />
        <path d="M7 54h50M4 59h56" stroke={ink} strokeWidth="5" />
      </>
    ),
    '/history': (
      <>
        <circle cx="32" cy="33" r="26" fill={paper} />
        <path
          d="M9 25a24 24 0 1 1 1 19M5 12l3 14 14-3M32 19v15l10 7"
          stroke={paint}
          strokeWidth="6"
          fill="none"
        />
      </>
    ),
    '/scanner': (
      <>
        {page}
        <path
          d="M4 18V5h13M47 5h13v13M60 46v13H47M17 59H4V46M2 32h60"
          stroke={ink}
          strokeWidth="4"
          fill="none"
        />
      </>
    ),
  };
  return (
    <span className="atlas-pic" style={{ '--tint': lit, '--pigment': ink } as CSSProperties} aria-hidden>
      <svg viewBox="0 0 64 64" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <linearGradient id={id} x2=".38" y2="1">
            <stop stopColor={lit} />
            <stop offset="1" stopColor={ink} />
          </linearGradient>
          <linearGradient id={id + 'p'} x2=".35" y2="1">
            <stop stopColor="#fff" />
            <stop offset="1" stopColor={lit} stopOpacity=".74" />
          </linearGradient>
        </defs>
        {drawings[name] ?? (
          <>
            {page}
            <rect x="23" y="37" width="36" height="19" rx="5" fill={paint} />
            <text x="41" y="51" fontSize="13" fontWeight="800" textAnchor="middle" fill="#fff">
              PDF
            </text>
          </>
        )}
      </svg>
    </span>
  );
}
