import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { speechPulse, type Cue, type VoicePhase } from './speech';

type Props = {
  phase: VoicePhase;
  paused: boolean;
  cue: RefObject<Cue>;
  partial: string;
};

const { sin, cos, PI } = Math;
const tau = 2 * PI;

// Draw in a fixed 600-unit space. Both ribbons are closed surfaces projected
// from slightly different depths. The tighter folds catch more light.
function ribbons(ctx: CanvasRenderingContext2D, time: number, spin: number, energy: number, thinking: number) {
  const samples = 180;
  const strands = 30;
  const width = (27 + energy * 23) * (1 - .43 * thinking);
  const radius = 193 + energy * 8;
  const angle = .45 * sin(time * 2);
  const gradient = ctx.createLinearGradient(-200, -160 + angle * 100, 170, 160 + angle * 100);
  gradient.addColorStop(0, '#16c8ff');
  gradient.addColorStop(.32, '#1689ff');
  gradient.addColorStop(.66, '#355bff');
  gradient.addColorStop(1, '#745bff');
  ctx.strokeStyle = gradient;
  ctx.lineJoin = 'round';

  for (let layer = 0; layer < 2; layer++) {
    // Each cross-section is shared by all strands in a ribbon.
    const sections = [];
    for (let i = 0; i < samples; i++) {
      const a = i * tau / samples;
      const roll = sin(5*a - 3*time + 1.3*layer);
      const ripple = sin(9*a - 7*time) + .55*sin(14*a + 10*time) + .42*cos(18*a - 17*time);
      sections.push({
        x: cos(a), y: sin(a),
        twist: 3*a - 2*time + .37*sin(4*a + 3*time) + 2.24*layer,
        depth: 11 * roll,
        r: radius + (14 + 8*energy)*sin(3*a - 2*spin + 2.42*layer)
          + (7 + 5*energy)*roll + (5 + 11*energy)*sin(2*a + 2*spin + .37)
          + ripple * energy * 9,
      });
    }
    for (let j = 0; j <= strands; j++) {
      const u = 2*j/strands - 1;
      ctx.beginPath();
      for (const s of sections) {
        const phi = s.twist + 1.23 * u;
        const r = s.r + width*(.67*u + .87*sin(phi));
        const depth = 840 / (840 - s.depth - 26*cos(phi) - 8*u);
        ctx.lineTo((r*s.x + 12*sin(phi)*u)*depth, (r*s.y + 9*cos(phi)*u)*depth);
      }
      ctx.closePath();
      const light = (1 - .35*layer) * (1 + .4*energy);
      ctx.globalAlpha = light * (j === 0 || j === strands ? .62 : .14 + .20*(1-u*u));
      ctx.lineWidth = 1.05;
      ctx.stroke();
      if (j % 5 === 0) {
        ctx.globalAlpha = .039 * light;
        ctx.lineWidth = 10;
        ctx.stroke();
      }
    }
  }

  // Travelling highlights accelerate while the answer is being prepared.
  for (let i = 0; i < 2; i++) {
    const a = spin*2 + i*PI;
    const r = 166 + i*10 + 6*sin(3*a - 2*time);
    const x = r*cos(a), y = r*sin(a);
    const trail = ctx.createLinearGradient(r*cos(a-1.4), r*sin(a-1.4), x, y);
    trail.addColorStop(0, '#154bff00');
    trail.addColorStop(.76, '#267fff80');
    trail.addColorStop(1, '#99ecff');
    ctx.strokeStyle = trail;
    ctx.globalAlpha = .15 + .85*thinking;
    ctx.lineWidth = 1 + thinking;
    ctx.beginPath();
    ctx.arc(0, 0, r, a-1.4, a);
    ctx.stroke();
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 23);
    glow.addColorStop(0, '#c2faff');
    glow.addColorStop(.17, '#228fffaa');
    glow.addColorStop(1, '#235aff00');
    ctx.fillStyle = glow;
    ctx.fillRect(x-23, y-23, 46, 46);
  }
}

export function VoiceLogo(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  const redraw = useRef<() => void>();
  useLayoutEffect(() => { current.current = props; });

  useEffect(() => {
    const surface = canvas.current!;
    const logo = mark.current!;
    const ctx = surface.getContext('2d');
    if (!ctx) return; // The vector mark is independent of the canvas.
    const dust = Array.from({ length: 460 }, () => ({
      a: Math.random()*tau, r: 105 + Math.random()*191, size: .7 + Math.random()*1.7,
    }));
    let frame = 0;
    let last = 0;
    let time = .32;
    let spin = .32;
    let energy = .12;
    let thinking = 0;
    let priorText = '';
    let lastInput = -Infinity;

    function draw(now: number) {
      const { paused, phase, cue, partial } = current.current;
      if (!paused && !document.hidden) frame = requestAnimationFrame(draw);
      if (last && now - last < (phase === 'idle' ? 48 : 30)) return;
      const dt = last ? Math.min((now - last) / 1000, .08) : 0;
      last = now;
      if (partial !== priorText) {
        priorText = partial;
        if (partial) lastInput = now;
      }
      const target = phase === 'speaking' ? .18 + .82*speechPulse(cue.current, now)
        : phase === 'listening' ? .24 + .13*sin(time*6) + .5*Math.exp((lastInput-now)/280) : .1;
      energy += (target - energy) * (1 - Math.exp(-dt*17));
      thinking += (Number(phase === 'thinking') - thinking) * (1 - Math.exp(-dt*6));
      time += dt * (phase === 'idle' ? .32 : .62);
      spin += dt * ((phase === 'idle' ? .32 : .62) + 1.35*thinking);

      const scale = surface.width / 600;
      ctx.setTransform(scale, 0, 0, scale, surface.width/2, surface.height/2);
      ctx.clearRect(-300, -300, 600, 600);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#61baff';
      for (const star of dust) {
        const a = star.a + .09*sin(time+star.r);
        ctx.globalAlpha = (.25 + .22*sin(star.a*107 + time*3)) * Math.min(1, (300-star.r)/48);
        ctx.fillRect(cos(a)*star.r, sin(a)*star.r, star.size, star.size);
      }
      ribbons(ctx, time, spin, energy, thinking);
      logo.style.transform = 'rotate(' + (2.5*sin(time*2) + 4*thinking*sin(2*spin)) +
        'deg) scale(' + (1 + .022*sin(time*3) + .075*energy) + ')';
    }

    function reset() {
      cancelAnimationFrame(frame);
      last = 0;
      if (document.hidden) return;
      const size = Math.min(1000, Math.ceil(surface.clientWidth * window.devicePixelRatio));
      if (!size) return;
      if (surface.width !== size) surface.width = surface.height = size;
      draw(performance.now());
    }
    redraw.current = reset;
    const observer = new ResizeObserver(reset);
    observer.observe(surface);
    document.addEventListener('visibilitychange', reset);
    return () => {
      redraw.current = undefined;
      observer.disconnect();
      document.removeEventListener('visibilitychange', reset);
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => { redraw.current?.(); }, [props.paused]);

  return (
    <div className='av-visual' aria-hidden='true'>
      <div className='av-orbit'>
        <canvas ref={canvas} width='600' height='600' />
        <div className='av-logo' ref={mark}><img src='/ozimiz.svg' alt='' /></div>
      </div>
    </div>
  );
}
