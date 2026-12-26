import { detect, full, homography, type Point, type Quad } from './vision';

export type Filter = 'original' | 'color' | 'mono';
export type Settings = { quad: Quad; filter: Filter; rotation: number };
export type Scan = Settings & {
  source: Blob; detected: Quad | null; photo: Blob; thumb: Blob; w: number; h: number;
};

function surface(width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1,Math.round(width));
  c.height = Math.max(1,Math.round(height));
  return c;
}
const release = (c: HTMLCanvasElement) => { c.width = c.height = 1; };
function context(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d', {alpha:false,willReadFrequently:true});
  if (!ctx) throw Error('canvas');
  return ctx;
}
export function jpeg(c: HTMLCanvasElement, quality=.95): Promise<Blob> {
  return new Promise((resolve,reject)=>c.toBlob(b=>b ? resolve(b) : reject(Error('image')), 'image/jpeg', quality));
}

export function frame(input: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement, max: number) {
  const w = input instanceof HTMLVideoElement ? input.videoWidth :
    input instanceof HTMLImageElement ? input.naturalWidth : input.width;
  const h = input instanceof HTMLVideoElement ? input.videoHeight :
    input instanceof HTMLImageElement ? input.naturalHeight : input.height;
  if (!w || !h) throw Error('empty');
  const s = Math.min(1,max/Math.max(w,h));
  const c=surface(w*s,h*s);
  const ctx=context(c);
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,c.width,c.height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(input,0,0,c.width,c.height);
  return c;
}

export function findPaper(input: HTMLCanvasElement | HTMLVideoElement, limit = 384) {
  const c=frame(input,limit);
  try {
    return detect(context(c).getImageData(0,0,c.width,c.height).data,c.width,c.height);
  } finally { release(c); }
}

async function decode(source: Blob) {
  // Use the browser's image decoder, including EXIF orientation on phone photos.
  const url=URL.createObjectURL(source);
  const img=new Image();
  try {
    await new Promise<void>((ok,fail)=>{
      img.onload=()=>ok();
      img.onerror=()=>fail(Error('image'));
      img.src=url;
    });
    return frame(img,2800);
  } finally { URL.revokeObjectURL(url); img.removeAttribute('src'); }
}

function enhance(data:Uint8ClampedArray,w:number,h:number,filter:Filter) {
  if (filter==='original') return;
  const luma=new Uint8Array(w*h);
  const tile=Math.max(20,Math.round(Math.min(w,h)/19));
  const cols=Math.ceil(w/tile), rows=Math.ceil(h/tile);
  const light=new Float32Array(cols*rows);
  // Approximate paper brightness with the upper quartile per tile. Smoothly
  // interpolate across tiles, limiting the gain so faint ink is retained.
  const hist=new Uint32Array(256);
  for(let ty=0;ty<rows;ty++) for(let tx=0;tx<cols;tx++){
    hist.fill(0);
    let n=0;
    for(let y=ty*tile;y<Math.min((ty+1)*tile,h);y++){
      for(let x=tx*tile;x<Math.min((tx+1)*tile,w);x++){
        const p=y*w+x, i=p*4;
        luma[p]=(data[i]*77+data[i+1]*150+data[i+2]*29)>>8;
        hist[luma[p]]++; n++;
      }
    }
    let q=0, t=0;
    while(t<255 && (q+=hist[t])<n*.78)t++;
    light[ty*cols+tx]=Math.max(130,t);
  }
  const mono=filter==='mono';
  for(let y=0;y<h;y++) {
    const v=Math.max(0,y/tile-.5), row=Math.floor(v), fy=v-row;
    const u=row*cols, d=Math.min(row+1,rows-1)*cols;
    for(let x=0;x<w;x++) {
      const a=Math.max(0,x/tile-.5), l=Math.floor(a), r=Math.min(cols-1,l+1), fx=a-l;
      const back=(light[u+l]*(1-fx)+light[u+r]*fx)*(1-fy)+(light[d+l]*(1-fx)+light[d+r]*fx)*fy;
      const p=y*w+x, value=luma[p], i=p*4;
      const sharpen=x>0 && x<w-1 && y>0 && y<h-1 ?
        (value-(luma[p-1]+luma[p+1]+luma[p+w]+luma[p-w])*.25)*.35 : 0;
      const gain=1+Math.max(0,244/back-1)*(mono?.93:.69);
      const contrast=mono?1.31:1.085;
      const result=(value*gain-180)*contrast+180+sharpen;
      // Continuous grayscale instead of thresholding that can erase a light stamp.
      for(let c=0;c<3;c++) data[i+c]=mono?result:result+(data[i+c]-value)*gain;
    }
  }
}

function flatten(input:HTMLCanvasElement, settings:Settings) {
  const {width:sw,height:sh}=input;
  const {quad,rotation,filter}=settings;
  const [a,b,c,d]=quad;
  const length=(p:Point,q:Point)=>Math.hypot((p.x-q.x)*sw,(p.y-q.y)*sh);
  const W=Math.max(length(a,b),length(c,d)), H=Math.max(length(a,d),length(b,c));
  const scale=Math.min(1,2600/Math.max(W,H));
  const w=Math.max(1,Math.round(W*scale)), h=Math.max(1,Math.round(H*scale));
  const out=surface(rotation%2?h:w,rotation%2?w:h);
  const ctx=context(out), dst=ctx.createImageData(out.width,out.height);
  const src=context(input).getImageData(0,0,sw,sh).data;
  const [xx,xy,x0,yx,yy,y0,g,k]=homography(quad,sw,sh);
  for(let y=0;y<h;y++) {
    const t=(y+.5)/h;
    for(let x=0;x<w;x++) {
      const s=(x+.5)/w, z=1/(g*s+k*t+1);
      const px=Math.max(0,Math.min(sw-1,(xx*s+xy*t+x0)*z-.5));
      const py=Math.max(0,Math.min(sh-1,(yx*s+yy*t+y0)*z-.5));
      const ix=px|0, iy=py|0, fx=px-ix, fy=py-iy;
      const i=(iy*sw+ix)*4, right=ix<sw-1?4:0, down=iy<sh-1?4*sw:0;
      const dest=4*(rotation===1 ? x*h+(h-1-y) : rotation===2 ? w*h-1-(y*w+x) :
        rotation===3 ? (w-1-x)*h+y : y*w+x);
      for(let j=0;j<3;j++){
        const pos=i+j;
        dst.data[dest+j]=(src[pos]*(1-fx)+src[pos+right]*fx)*(1-fy)
          +(src[pos+down]*(1-fx)+src[pos+right+down]*fx)*fy;
      }
      dst.data[dest+3]=255;
    }
  }
  enhance(dst.data,out.width,out.height,filter);
  ctx.putImageData(dst,0,0);
  return out;
}

export async function renderScan(source:Blob, settings?:Settings, hint?:Quad):Promise<Scan>{
  const raw=await decode(source);
  let out:HTMLCanvasElement|undefined, mini:HTMLCanvasElement|undefined;
  try {
    const detected=findPaper(raw,510)?.quad ?? hint ?? null;
    const options:Settings = settings ?? { quad:detected??full, filter:'color', rotation:0 };
    out=flatten(raw,options);
    release(raw);
    mini=frame(out,176);
    const photo=await jpeg(out,.94), thumb=await jpeg(mini,.82);
    return {source,detected,photo,thumb,w:out.width,h:out.height,
      quad:options.quad,filter:options.filter,rotation:options.rotation};
  } finally {
    release(raw);
    if(out) release(out);
    if(mini) release(mini);
  }
}

export function pdfName(name:string) {
  return (name.replace(/[\\/:*?"<>|]/g,'-').trim().replace(/(\.pdf)+$/i,'').trim().slice(0,110)||'Scan')+'.pdf';
}
export async function makePDF(pages:Scan[], name:string) {
  const {PDFDocument}=await import('pdf-lib');
  const doc=await PDFDocument.create();
  doc.setTitle(pdfName(name).slice(0,-4));
  doc.setCreator('OzimizGO');
  for(const page of pages) {
    const image=await doc.embedJpg(await page.photo.arrayBuffer());
    const scale=841.89/Math.max(page.w,page.h);
    const width=page.w*scale,height=page.h*scale;
    doc.addPage([width,height]).drawImage(image,{x:0,y:0,width,height});
  }
  const bytes=await doc.save();
  return new File([new Uint8Array(bytes)],pdfName(name),{type:'application/pdf'});
}
