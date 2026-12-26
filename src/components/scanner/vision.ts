// All corners use image coordinates (0..1), clockwise, starting at the top left.
export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point];
export const full: Quad = [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
const cross = (a: Point, b: Point, c: Point) =>
  (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x);
const area = (q: Quad) => (cross(q[0],q[1],q[2]) + cross(q[0],q[2],q[3])) / 2;
export function valid(q: Quad) {
  return q.length === 4 && area(q) > .009 && q.every((p,i) =>
    p.x >= 0 && p.y >= 0 && p.x <= 1 && p.y <= 1 &&
    cross(p,q[(i+1)%4],q[(i+2)%4]) > .003 &&
    Math.hypot(p.x-q[(i+1)%4].x,p.y-q[(i+1)%4].y) > .025);
}

function quadrilateral(points: Point[]): Quad | null {
  // Monotone chain, then remove the least significant triangle until four sides remain.
  points.sort((a,b) => a.x-b.x || a.y-b.y);
  const chain = (points: Point[]) => {
    const stack: Point[] = [];
    for (const p of points) {
      while (stack.length > 1 && cross(stack[stack.length-2], stack[stack.length-1], p) <= 0) stack.pop();
      stack.push(p);
    }
    stack.pop();
    return stack;
  };
  const hull = chain(points).concat(chain(points.reverse()));
  if (hull.length < 4) return null;
  while (hull.length > 4) {
    let least = Infinity, index = 0;
    hull.forEach((p,i) => {
      const impact = cross(hull[(i+hull.length-1)%hull.length],p,hull[(i+1)%hull.length]);
      if (impact < least) { least = impact; index = i; }
    });
    hull.splice(index,1);
  }
  const start = hull.reduce((k,p,i) => p.x+p.y < hull[k].x+hull[k].y ? i : k,0);
  return [...hull.slice(start), ...hull.slice(0,start)] as Quad;
}

export type Detection = { quad: Quad; stableCandidate: boolean; score: number };
export function detect(data: Uint8ClampedArray, w: number, h: number): Detection | null {
  if (Math.min(w,h) < 45) return null;
  const size = w*h, raw = new Uint8Array(size), gray = new Uint8Array(size);
  const histogram = new Uint32Array(256);
  let sum = 0;
  for (let i=0; i<size; i++) {
    raw[i] = (data[4*i]*77 + data[4*i+1]*150 + data[4*i+2]*29) >> 8;
    histogram[raw[i]]++;
    sum += raw[i];
  }
  let count = 0, subtotal = 0, variance = 0, threshold = 127;
  for (let t=0;t<255;t++) {
    count += histogram[t];
    subtotal += t*histogram[t];
    if (!count || count===size) continue;
    const v = (sum*count-subtotal*size)**2/(count*(size-count));
    if (v>variance) { variance = v; threshold = t; }
  }
  if (variance < size*size*8) return null;
  gray.set(raw);
  for (let i=w+1; i<size-w-1; i++) {
    gray[i] = (4*raw[i]+2*(raw[i-1]+raw[i+1]+raw[i-w]+raw[i+w])+
      raw[i-w-1]+raw[i-w+1]+raw[i+w-1]+raw[i+w+1]) >> 4;
  }
  const at = (x:number,y:number) => gray[Math.max(0,Math.min(h-1,Math.round(y)))*w+
    Math.max(0,Math.min(w-1,Math.round(x)))];
  // The outline includes blurred edge pixels. Fit a line to the strongest
  // brightness step at many positions on each side, then intersect adjacent
  // lines. A second, trimmed fit rejects shadows and text near the margins.
  function refine(corners:Quad) {
    const lines=corners.map((a,i)=>{
      const b=corners[(i+1)%4], dx=b.x-a.x, dy=b.y-a.y;
      const len=Math.hypot(dx,dy), nx=-dy/len, ny=dx/len;
      const radius=Math.max(4,Math.round(Math.min(w,h)*.022));
      const samples:Point[]=[];
      for(let j=3;j<=57;j++){
        const t=j/60, x=a.x+dx*t, y=a.y+dy*t;
        const gradient=(s:number)=>at(x+nx*(s+1),y+ny*(s+1))-at(x+nx*(s-1),y+ny*(s-1));
        let peak=0, k=0;
        for(let offset=-radius;offset<=radius;offset++){
          const step=gradient(offset);
          if(step>peak){peak=step;k=offset;}
        }
        if(peak<10)continue;
        const left=gradient(k-1), right=gradient(k+1);
        const norm=2*peak-left-right;
        samples.push({x:t,y:k+(norm>0?(right-left)/norm*.5:0)});
      }
      const fit=(values:Point[])=>{
        let x=0,y=0,xx=0,xy=0;
        for(const p of values){x+=p.x;y+=p.y;xx+=p.x*p.x;xy+=p.x*p.y;}
        const n=values.length;
        const slope=(n*xy-x*y)/(n*xx-x*x);
        return {slope,offset:(y-slope*x)/n};
      };
      if(samples.length<20)return {a,dx,dy};
      const first=fit(samples);
      const keep=samples.filter(p=>Math.abs(p.y-first.offset-first.slope*p.x)<1.8);
      if(keep.length<20)return {a,dx,dy};
      const {slope,offset}=fit(keep);
      return {a:{x:a.x+nx*(offset+.4),y:a.y+ny*(offset+.4)},dx:dx+nx*slope,dy:dy+ny*slope};
    });
    const result=lines.map((l,i)=>{
      const r=lines[(i+3)%4];
      const t=((r.a.x-l.a.x)*r.dy-(r.a.y-l.a.y)*r.dx)/(l.dx*r.dy-l.dy*r.dx);
      return {x:clamp((l.a.x+t*l.dx+.5)/w),y:clamp((l.a.y+t*l.dy+.5)/h)};
    }) as Quad;
    return result;
  }
  let best: Detection | null = null;
  function score(corners: Quad) {
    const q = corners.map(p=>({x:(p.x+.5)/w,y:(p.y+.5)/h})) as Quad;
    const coverage = area(q);
    if (coverage < .09 || coverage > .98 || !valid(q)) return;
    const fitted = refine(corners);
    const quad = valid(fitted) && movement(fitted,q)<.042 ? fitted : q;
    const edgesAt = quad.map(p=>({x:p.x*w-.5,y:p.y*h-.5}));
    let edges = 0, strength = 0, weakest = 1;
    for (let i=0;i<4;i++) {
      const a=edgesAt[i], b=edgesAt[(i+1)%4], c=edgesAt[(i+2)%4];
      const dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy);
      if (len < Math.min(w,h)*.14 || cross(a,b,c)/(len*Math.hypot(c.x-b.x,c.y-b.y)) < .42) return;
      const nx=-dy/len, ny=dx/len;
      let hits = 0;
      for (let j=1;j<=28;j++) {
        const x=a.x+dx*j/29, y=a.y+dy*j/29;
        // A real sheet has a consistent intensity step, even on a textured desk.
        const delta = at(x+nx*3,y+ny*3)-at(x-nx*3,y-ny*3);
        if (delta>12) hits++;
        strength += Math.min(90, Math.max(0,delta));
      }
      edges += hits/28;
      weakest = Math.min(weakest,hits/28);
    }
    if (weakest < .32 || edges < 2.42) return;
    const confidence = (edges/4 + strength/10080 + Math.sqrt(coverage)) / 3;
    if (!best || confidence>best.score) {
      const clear = quad.every(p=>Math.min(p.x,1-p.x,p.y,1-p.y) > .02);
      best = {quad, score:confidence, stableCandidate:clear && weakest>.69 &&
        edges>3.35 && coverage>.2 && strength>2400};
    }
  }

  // Search both bright connected regions and gradient contours. The latter work
  // when a shadow splits the sheet into two regions at the global threshold.
  const mask = new Uint8Array(size), queue = new Int32Array(size);
  for (let pass=0;pass<2;pass++) {
    mask.fill(0);
    for (let y=2;y<h-2;y++) for(let x=2;x<w-2;x++) {
      const i=y*w+x;
      mask[i] = +(pass===0 ? gray[i]>threshold :
        Math.abs(gray[i+1]-gray[i-1])+Math.abs(gray[i+w]-gray[i-w]) > 21);
    }
    const steps=[1,-1,w,-w,w+1,w-1,-w+1,-w-1];
    for (let start=0;start<size;start++) {
      if (!mask[start]) continue;
      let n=1, left=w, right=0, top=h, bottom=0;
      mask[start]=0;
      queue[0]=start;
      for (let j=0;j<n;j++) {
        const i=queue[j], x=i%w, y=(i/w)|0;
        if(x<left)left=x; if(x>right)right=x; if(y<top)top=y; if(y>bottom)bottom=y;
        for (const offset of steps) {
          if (mask[i+offset]) { mask[i+offset]=0; queue[n++]=i+offset; }
        }
      }
      if (n < (pass===0 ? .045*size : .55*(w+h)) || (right-left)*(bottom-top)<.1*size) continue;
      const lo=new Int32Array(h).fill(w), hi=new Int32Array(h).fill(-1);
      for (let j=0;j<n;j++) {
        const x=queue[j]%w, y=(queue[j]/w)|0;
        if (x<lo[y]) lo[y]=x;
        if (x>hi[y]) hi[y]=x;
      }
      const outline: Point[]=[];
      for (let y=top;y<=bottom;y++) if (hi[y]>=0) {
        outline.push({x:lo[y],y},{x:hi[y],y});
      }
      const q=quadrilateral(outline);
      if (q) score(q);
    }
  }
  return best;
}

export function movement(a: Quad, b: Quad) {
  return Math.max(...a.map((p,i)=>Math.hypot(p.x-b[i].x,p.y-b[i].y)));
}

// Map the unit square back into the source quadrilateral, not an affine stretch.
export function homography(q: Quad, width: number, height: number) {
  if (!valid(q)) throw Error('crop');
  const [a,b,c,d]=q;
  const x1=b.x-c.x, x2=d.x-c.x, y1=b.y-c.y, y2=d.y-c.y;
  const sx=a.x-b.x+c.x-d.x, sy=a.y-b.y+c.y-d.y;
  const det=x1*y2-x2*y1;
  const g=(sx*y2-sy*x2)/det, h=(x1*sy-y1*sx)/det;
  return [(b.x-a.x+g*b.x)*width,(d.x-a.x+h*d.x)*width,a.x*width,
    (b.y-a.y+g*b.y)*height,(d.y-a.y+h*d.y)*height,a.y*height,g,h];
}
