import { useId } from 'react';
import { Wrench } from 'lucide-react';

const gear = 'M43 8 Q43 5 46 5 H54 Q57 5 57 8 L59 15 Q64 16 68 19 L75 15 Q77 14 79 16 L84 21 Q86 23 85 25 L81 32 Q84 36 85 41 L92 43 Q95 43 95 46 V54 Q95 57 92 57 L85 59 Q84 64 81 68 L85 75 Q86 77 84 79 L79 84 Q77 86 75 85 L68 81 Q64 84 59 85 L57 92 Q57 95 54 95 H46 Q43 95 43 92 L41 85 Q36 84 32 81 L25 85 Q23 86 21 84 L16 79 Q14 77 15 75 L19 68 Q16 64 15 59 L8 57 Q5 57 5 54 V46 Q5 43 8 43 L15 41 Q16 36 19 32 L15 25 Q14 23 16 21 L21 16 Q23 14 25 15 L32 19 Q36 16 41 15 Z';

export function StatusIcon({ blocked }: { blocked: boolean }) {
  const id = useId();
  const paint = (name: string) => 'url(#' + id + name + ')';
  return (
    <div className="oz-emblem" aria-hidden="true">
      <svg viewBox="0 0 100 100" fill="none" width="96" height="96">
        <defs>
          <linearGradient id={id + 'body'} x1=".18" x2=".82" y2="1">
            <stop stopColor={blocked ? '#ff9791' : '#85d4ff'} />
            <stop offset=".45" stopColor={blocked ? '#ff4c60' : '#4482ff'} />
            <stop offset="1" stopColor={blocked ? '#c41941' : '#2445ce'} />
          </linearGradient>
          <linearGradient id={id + 'metal'} x1="0" x2="1" y2=".5">
            <stop stopColor="#99a8c2" />
            <stop offset=".23" stopColor="#f7fbff" />
            <stop offset=".58" stopColor="#e4edf9" />
            <stop offset="1" stopColor="#899ab5" />
          </linearGradient>
          <linearGradient id={id + 'edge'} x2="0" y2="1">
            <stop stopColor="#fff" stopOpacity=".75" />
            <stop offset="1" stopColor="#fff" stopOpacity=".08" />
          </linearGradient>
        </defs>
        {blocked ? (
          <>
            <g className="oz-shackle" strokeWidth="10">
              <path d="M28 49V32a22 22 0 0 1 44 0v17" stroke={paint('metal')} />
              <path d="M25 40V32a25 25 0 0 1 50 0" stroke="#fff" strokeWidth="1.5" opacity=".7" />
            </g>
            <rect x="13" y="41" width="74" height="54" rx="14" fill="#961434" />
            <rect x="13" y="37" width="74" height="55" rx="14" fill={paint('body')} stroke={paint('edge')} strokeWidth="2" />
            <path d="M20 52q0-8 9-8h24" stroke="white" strokeOpacity=".28" strokeWidth="3" strokeLinecap="round" />
            <path d="M46 66a8 8 0 1 1 8 0l2 10q0 3-3 3h-6q-3 0-3-3Z" fill="#fff" />
          </>
        ) : (
          <>
            <g className="oz-gear">
              <path d={gear} fill="#183ba9" transform="translate(0 3)" />
              <path d={gear} fill={paint('body')} stroke={paint('edge')} strokeWidth="1.6" />
            </g>
            <circle cx="50" cy="50" r="27" fill="#133bb4" fillOpacity=".46" stroke="#d6f0ff" strokeOpacity=".44" />
            <Wrench x="32" y="32" width="36" height="36" strokeWidth="2" stroke="white" />
          </>
        )}
      </svg>
    </div>
  );
}
