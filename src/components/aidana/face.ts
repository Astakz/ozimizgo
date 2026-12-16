import { mouthAt, type Cue } from './speech';

// Rest-space landmarks in the 1536 × 1024 portrait. The eye and mouth rims
// are shared vertices, so closing the lids and jaw never tears the surface.
function curve(x: number, values: number[]) {
  const p = Math.min(values.length - 1, Math.max(0, x) * (values.length - 1));
  const a = Math.floor(p);
  return values[a] + ((values[a + 1] ?? values[a]) - values[a]) * (p - a);
}
function headMesh() {
  const vertices: number[] = [];
  const faces: number[] = [];
  let col = 0;
  for (let x = 0; x <= 1536; x += x < 640 || x >= 896 ? 16 : 2) {
    const left = x < 770;
    const ex = (x - (left ? 661 : 811)) / (left ? 71 : 70);
    const lid = left
      ? curve(ex, [324,318.5,313,310.5,309.5,310.5,314,320,329])
      : curve(ex, [327,317,310,307.5,306,307,309,314,319]);
    const lower = left
      ? curve(ex, [324,327,330,331.7,332,331,330,329,329])
      : curve(ex, [327,326,326.5,327,327,326,324,321.5,319]);
    const mx = (x - 717) / 119;
    const upperLip = curve(mx, [475,478,477,475,474,473.6,473,472.4,472,473.7,472]);
    const lowerLip = curve(mx, [475,481,485,487.4,489.4,490,489,486.8,482.8,478,472]);
    const gap = lowerLip - upperLip;
    // Anatomical rows: forehead, upper lid, eyeball, cheek, oral cavity, chin, chest.
    const levels = [0, 235, lid-9, lid, lower, 407, upperLip-15, upperLip, lowerLip, lowerLip+17, 620, 1024];
    const steps = [9, 10, 2, 6, 11, 6, 4, 1, 4, 13, 14];
    const stride = 1 + steps.reduce((a, b) => a+b);
    let row = 0;
    for (let band=0; band<steps.length; band++) {
      for (let i = band ? 1 : 0; i <= steps[band]; i++, row++) {
        const t = i / steps[band];
        const y = levels[band] + (levels[band+1]-levels[band])*t;
        const blink = band === 3 ? .89-t : y < lid
          ? .89 * Math.exp(-Math.pow(Math.max(0, lid-y-6)/23, 2))
          : -.11 * Math.exp(-Math.pow((y-lower)/15, 2));
        const globe = band === 3 && ex > 0 && ex < 1 ? Math.sin(t*Math.PI)*Math.sin(ex*Math.PI) : 0;
        vertices.push(x, y, blink*(lower-lid), globe, upperLip, gap);
        if (col && row) {
          const n = col * stride + row;
          faces.push(n-stride-1, n-stride, n, n-stride-1, n, n-1);
        }
      }
    }
    col++;
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(faces) };
}

const vertex = `
attribute vec2 pos;
attribute vec4 rig;
uniform vec3 lips; // jaw opening, lip protrusion, smile
uniform vec4 expression; // eyelids, gaze, brow, breathing
uniform vec3 rotation;
varying vec2 uv;
varying vec3 oral;
varying float light;
float sq(float v){ return v*v; }
float hill(vec2 d,vec2 scale){ vec2 r=d/scale; return exp(-dot(r,r)); }
void main(){
  vec2 d=pos-vec2(773.,321.);
  float skull=1.-smoothstep(.92,1.24,length(d/vec2(227.,298.)));
  float depth=185.*sqrt(max(0.,1.-sq(d.x/215.)-sq(d.y/295.)));
  depth+=hill(d-vec2(0.,75.),vec2(33.,50.))*44.;
  depth-=hill(vec2(abs(d.x)-75.,d.y),vec2(47.,30.))*14.;
  vec3 p=vec3(d,depth);
  float jaw=lips.x, purse=lips.y, spread=lips.z;
  float x=pos.x-776.;
  float below=pos.y-rig.z;
  float dist=abs(below);
  float opening=rig.w*(jaw*1.95-.975);
  float bottom=step(0.,below-.2);
  float jawWeight=bottom*hill(vec2(x,below-61.),vec2(146.,86.))*smoothstep(0.,48.,below);
  float hinge=.094*(jaw-.5)*jawWeight;
  // Rotate the mandible about the jaw hinge. Keep the maxilla fixed.
  p.y+=sin(hinge)*depth;
  p.z-=sin(hinge)*(d.y-45.);
  float muscle=hill(vec2(x,below),vec2(89.,48.));
  float lower=bottom*exp(-sq(max(0.,below-rig.w)/43.));
  float upper=(1.-bottom)*exp(-sq(dist/23.));
  p.y+=opening*(lower*.75-upper*.25);
  p.x+=x*muscle*(spread*.17-purse*.46);
  p.z+=muscle*purse*13.;
  p.y-=spread*hill(vec2(abs(x)-55.,below),vec2(30.,37.))*3.;
  float brow=hill(vec2(abs(d.x)-78.,d.y+49.),vec2(53.,24.));
  p.y+=expression.x*rig.x-expression.z*brow*3.1;
  p.z+=expression.x*rig.x*.12;
  float breath=expression.w*smoothstep(200.,415.,d.y)*(1.-smoothstep(335.,530.,abs(d.x)));
  p.y-=breath*3.;
  p.x+=breath*d.x*.0026;
  // Small yaw, pitch and roll about the cervical joint with perspective.
  vec3 pivot=vec3(0.,164.,5.);
  vec3 v=p-pivot;
  vec3 a=rotation*skull;
  v.xz=mat2(cos(a.y),-sin(a.y),sin(a.y),cos(a.y))*v.xz;
  v.yz=mat2(cos(a.x),-sin(a.x),sin(a.x),cos(a.x))*v.yz;
  v.xy=mat2(cos(a.z),sin(a.z),-sin(a.z),cos(a.z))*v.xy;
  vec2 screen=pivot.xy+v.xy*(1950.-depth)/(1945.-v.z)+vec2(773.,321.);
  gl_Position=vec4(screen.x/768.-1.,1.-screen.y/512.,-v.z/500.,1.);
  uv=pos+vec2(expression.y*rig.y,0.);
  oral=vec3(below,rig.w,opening);
  light=1.+skull*(rotation.y*d.x*.005-rotation.x*d.y*.002)-purse*muscle*.035;
}`;
const fragment = `
precision highp float;
uniform sampler2D portrait;
varying vec2 uv;
varying vec3 oral;
varying float light;
vec3 photo(vec2 pixel){return texture2D(portrait,pixel/vec2(1536.,1024.)).rgb;}
void main(){
  vec3 c=photo(uv);
  if(oral.y>0. && oral.x>0. && oral.x<oral.y){
    // Two independently occluded tooth rows. The dark gap behind the
    // teeth widens as the jaw opens, instead of stretching the incisors.
    float top=uv.y-oral.x;
    float height=oral.y+oral.z;
    float y=oral.x*height/oral.y;
    float crown=oral.y*.62+oral.z*.25;
    float upper=min(oral.y*.61,y-oral.z*.25);
    float lower=oral.y-(height-y);
    c=vec3(.13,.034,.045)+vec3(.11,.032,.024)*smoothstep(crown,height,y);
    vec3 teeth=photo(vec2(uv.x,top+clamp(upper,.5,oral.y*.62)));
    vec3 base=photo(vec2(uv.x,top+max(oral.y*.68,lower)));
    c=mix(c,base,smoothstep(oral.y*.66,oral.y*.82,lower));
    c=mix(c,teeth,1.-smoothstep(crown-1.,crown+.2,y));
    c*=smoothstep(0.,5.,height)*(.72+.28*smoothstep(0.,2.,min(y,height-y)));
  }
  gl_FragColor=vec4(c*light,1.);
}`;

export function animateFace(canvas: HTMLCanvasElement, image: HTMLImageElement,
  read: () => { cue: Cue | null; listening: boolean }) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const { vertices, indices } = headMesh();
  const geometry = gl.createBuffer();
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  for (const [key, size, offset] of [['pos',2,0],['rig',4,8]] as const) {
    const index = gl.getAttribLocation(program, key);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 24, offset);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  const lips = gl.getUniformLocation(program, 'lips');
  const expression = gl.getUniformLocation(program, 'expression');
  const rotation = gl.getUniformLocation(program, 'rotation');
  let frame = 0;
  let last = -100;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const {cue, listening} = read();
    if (now - last < (cue ? 30 : 47)) return;
    last = now;
    const t = now / 1000;
    const {open, round, wide} = mouthAt(cue, now);
    const blink = Math.exp(-Math.pow(((t+.23*Math.sin(t*1.45))%3.83-2.15)/.079,2));
    const nod = listening ? Math.pow(Math.max(0, Math.sin(t*2.8)), 5) : 0;
    const speech = cue ? open : 0;
    gl.uniform3f(lips, open, round, wide);
    gl.uniform4f(expression, blink, 1.4*Math.tanh(4*Math.sin(t*1.4))*Math.sin(t*.74),
      .3*Math.sin(t*1.1)+speech*.7+nod*.65, Math.sin(t*1.48));
    gl.uniform3f(rotation, .011*Math.sin(1.68*t)+nod*.034+speech*.009,
      .027*Math.sin(.85*t)+.009*Math.sin(2.1*t), .014*Math.sin(.71*t));
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  };
  draw(performance.now());
  return () => {
    cancelAnimationFrame(frame);
    gl.deleteBuffer(geometry);
    gl.deleteBuffer(elements);
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
  };
}
