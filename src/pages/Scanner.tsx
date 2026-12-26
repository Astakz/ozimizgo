import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {
  ArrowLeft,ArrowRight,Camera as CameraIcon,Check,ChevronLeft,Crop,Download,FileCheck2,
  ImagePlus,LoaderCircle,Maximize2,Plus,RefreshCw,RotateCw,Share2,ShieldCheck,Trash2,X,
} from 'lucide-react';
import {Header} from '@/components/Header';
import {Camera} from '@/components/scanner/Camera';
import {Corners} from '@/components/scanner/Corners';
import {Layer,usePhoto} from '@/components/scanner/Frame';
import {makePDF,renderScan,type Scan,type Settings} from '@/components/scanner/imaging';
import {useScanText} from '@/components/scanner/text';
import type {Quad} from '@/components/scanner/vision';
import './Scanner.css';

type Warning = 'denied'|'unavailable'|'invalid'|'failed'|'noShare';
function Thumb({page,index,active,choose}:{page:Scan;index:number;active:boolean;choose:()=>void}){
  const src=usePhoto(page.thumb);
  const t=useScanText();
  const ref=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const el=ref.current;
    if(active&&el&&el.parentElement){
      const strip=el.parentElement;
      strip.scrollLeft=el.offsetLeft-(strip.clientWidth-el.offsetWidth)/2;
    }
  },[active,index]);
  return <button ref={ref} aria-label={t('page')+' '+(index+1)} aria-pressed={active} onClick={choose}>
    <img src={src||undefined} alt=""/><b>{index+1}</b>
  </button>;
}

function Illustration(){
  return <div className="os-art" aria-hidden="true">
    <svg viewBox="0 0 320 310" fill="none">
      <g transform="translate(66 28) rotate(-8 95 125)">
        <rect x="2" y="4" width="188" height="246" rx="10" fill="#8db3fb" opacity=".54"/>
        <rect width="188" height="246" rx="10" fill="#d8e7ff" stroke="#aac7f9"/>
      </g>
      <g className="os-sheet">
        <path d="M82 34H218L251 67V267Q251 277 241 277H82Q72 277 72 267V44Q72 34 82 34Z" fill="white"/>
        <path d="M218 34V59Q218 67 226 67H251" fill="#dbeafe"/>
        <path d="M95 75H148" stroke="#2563eb" strokeWidth="12" strokeLinecap="round"/>
        <path d="M95 106H213M95 122H227M95 138H194M95 175H213M95 191H199M95 207H166" stroke="#d4e1f3" strokeWidth="6" strokeLinecap="round"/>
        <path d="M159 248Q205 192 175 245C171 253 200 224 196 238S207 225 215 236L225 233" stroke="#2457cc" strokeWidth="2.6" strokeLinecap="round"/>
      </g>
      <path d="M42 60V35Q42 17 60 17H85M236 17H261Q279 17 279 35V60M42 251V276Q42 294 60 294H85M236 294H261Q279 294 279 276V251"
        stroke="#3779f8" strokeWidth="5" strokeLinecap="round"/>
      <g className="os-beam">
        <path d="M32 153H289" stroke="#38bdf8" strokeWidth="12" opacity=".25" strokeLinecap="round"/>
        <path d="M32 153H289" stroke="#2274fc" strokeWidth="3" strokeLinecap="round"/>
      </g>
    </svg>
  </div>;
}

function supportsShare(file:File) {
  try { return !!navigator.share && !!navigator.canShare?.({files:[file]}); }
  catch { return false; }
}

export default function Scanner(){
  const t=useScanText();
  const [pages,setPages]=useState<Scan[]>([]);
  const [index,select]=useState(0);
  const [mode,show]=useState<'camera'|'crop'|'zoom'>();
  const [auto,toggle]=useState(true);
  const [busy,loading]=useState('');
  const [error,warn]=useState<Warning>();
  const [name,rename]=useState(()=> 'Scan-'+new Date().toLocaleDateString('sv-SE'));
  const [pdf,ready]=useState<File>();
  const input=useRef<HTMLInputElement>(null);
  const replace=useRef(false);
  const locked=useRef(false);
  const alive=useRef(true);
  const page=pages[index];
  const image=usePhoto(page?.photo);
  const download=usePhoto(pdf);
  const [drag,highlight]=useState(false);
  useEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false;};
  },[]);
  useEffect(()=>{
    if(!pages.length || pdf)return;
    const unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener('beforeunload',unload);
    return ()=>window.removeEventListener('beforeunload',unload);
  },[pages.length,pdf]);
  const close=()=>show(undefined);
  const fromCamera=(again=false)=>{
    replace.current=again;
    warn(undefined);
    show('camera');
  };
  const choose=(again=false)=>{
    if(!input.current)return;
    replace.current=again;
    input.current.multiple=!again;
    input.current.value='';
    input.current.click();
  };
  const run=async(job:()=>Promise<void>)=>{
    if(locked.current)return;
    locked.current=true;
    close();
    loading(t('processing'));
    warn(undefined);
    try { await job(); }
    catch {warn('failed');}
    finally{locked.current=false;loading('');}
  };
  const receive=(files:Blob[],hint?:Quad)=>{
    if(!files.length)return;
    const again=replace.current;
    replace.current=false;
    void run(async()=>{
      const added:Scan[]=[];
      for(const blob of files){
        if(!alive.current)return;
        if(files.length>1)loading(t('processing')+' · '+(files.indexOf(blob)+1)+' / '+files.length);
        try{
          if(blob.type && !/^image\/(jpe?g|png|webp|heic|heif|avif|bmp)$/i.test(blob.type))throw Error('format');
          added.push(await renderScan(blob,undefined,hint));
        }catch{warn('invalid');}
        if(again)break;
      }
      if(!added.length||!alive.current)return;
      setPages(again ? pages.map((p,i)=>i===index?added[0]:p) : [...pages,...added]);
      select(again ? index : pages.length);
      if(added.length===1)show('crop');
    });
  };
  const change=(patch:Partial<Settings>)=>void run(async()=>{
    const next=await renderScan(page.source,{...page,...patch},page.detected??undefined);
    setPages(pages.map((p,i)=>i===index?next:p));
  });
  const move=(by:number)=>{
    const list=pages.slice();
    list.splice(index,1);
    list.splice(index+by,0,page);
    setPages(list);
    select(index+by);
  };
  const remove=()=>{
    if(!window.confirm(t('confirm')))return;
    setPages(pages.filter((_,i)=>i!==index));
    select(Math.max(0,Math.min(pages.length-2,index)));
    warn(undefined);
  };
  const share=async()=>{
    if(!pdf)return;
    try{await navigator.share({files:[pdf],title:pdf.name});}
    catch(e){if(!(e instanceof DOMException && e.name==='AbortError'))warn('noShare');}
  };
  const sources=<div className="os-actions">
    <button className="os-primary" onClick={()=>fromCamera()}><CameraIcon/>{t('camera')}</button>
    <button onClick={()=>choose()}><ImagePlus/>{t('gallery')}</button>
  </div>;

  return <>
    <Header/>
    <main className="oz-scan" onDragOver={e=>{e.preventDefault();if(!pdf&&!mode&&!busy)highlight(true);}}
      onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))highlight(false);}}
      onDrop={e=>{
        e.preventDefault();highlight(false);
        if(!mode&&!busy&&!pdf){replace.current=false;receive(Array.from(e.dataTransfer.files));}
      }}>
      <input ref={input} type="file" accept="image/*" multiple hidden
        onChange={e=>{receive(Array.from(e.target.files??[]));e.target.value='';}}/>
      <div className="os-head">
        <Link to="/" onClick={e=>{if(pages.length&&!pdf&&!window.confirm(t('leave')))e.preventDefault();}}>
          <ChevronLeft/>{t('home')}
        </Link>
        <span><ShieldCheck/>{t('private')}</span>
      </div>
      {error&&<div className="os-alert" role="alert">{t(error)}
        <button aria-label={t('close')} onClick={()=>warn(undefined)}><X/></button></div>}
      {pdf ? <section className="os-done os-card">
        <FileCheck2/>
        <h1>{t('ready')}</h1>
        <p>{pdf.name}</p>
        <small>{t('pages')} · {pages.length} &nbsp; / &nbsp; {(pdf.size/1048576).toFixed(2)} MB</small>
        <div className="os-actions">
          {download&&<a href={download} download={pdf.name} className="os-primary"><Download/>{t('download')}</a>}
          {supportsShare(pdf)&&<button onClick={()=>void share()}><Share2/>{t('share')}</button>}
        </div>
        <button className="os-plain" onClick={()=>{ready(undefined);warn(undefined);}}><ArrowLeft/>{t('back')}</button>
      </section> : !page ? <section className="os-start os-card">
        <Illustration/>
        <div>
          <h1>{t('title')}</h1>
          <p>{t('intro')}</p>
          {sources}
          <small>{t('drop')}</small>
        </div>
      </section> : <>
        <h1>{t('title')}</h1>
        <div className="os-work">
          <div className="os-paper os-card">
            <button className="os-preview" aria-label={t('zoom')} onClick={()=>show('zoom')}>
              <img src={image||undefined} alt={t('page')+' '+(index+1)}/>
              <span><Maximize2/></span>
            </button>
            <div className="os-tools">
              <button onClick={()=>show('crop')}><Crop/>{t('crop')}</button>
              <button onClick={()=>change({rotation:(page.rotation+1)%4})}><RotateCw/>{t('rotate')}</button>
              <button onClick={()=>fromCamera(true)}><RefreshCw/>{t('retake')}</button>
              <button aria-label={t('replace')} title={t('replace')} onClick={()=>choose(true)}><ImagePlus/></button>
              <button aria-label={t('remove')} title={t('remove')} className="os-danger" onClick={remove}><Trash2/></button>
            </div>
          </div>
          <div className="os-panel os-card">
            <div className="os-order">
              <h2>{t('pages')} <span>{index+1} / {pages.length}</span></h2>
              <button disabled={!index} onClick={()=>move(-1)} aria-label={t('prev')} title={t('prev')}><ArrowLeft/></button>
              <button disabled={index===pages.length-1} onClick={()=>move(1)} aria-label={t('next')} title={t('next')}><ArrowRight/></button>
            </div>
            <div className="os-strip">
              {pages.map((p,i)=><Thumb key={i} page={p} index={i} active={index===i} choose={()=>select(i)}/>)}
              <button aria-label={t('add')} onClick={()=>fromCamera()}><Plus/></button>
            </div>
            <div className="os-filters" role="group" aria-label={t('filter')}>
              {(['original','color','mono'] as const).map(filter=>
                <button key={filter} aria-pressed={page.filter===filter} onClick={()=>page.filter!==filter&&change({filter})}>
                  <i className={'os-'+filter}/>{t(filter)}
                </button>)}
            </div>
            <div className="os-more"><h2>{t('add')}</h2>{sources}</div>
            <label className="os-name">{t('filename')}
              <span><input type="text" maxLength={110} value={name} onChange={e=>rename(e.target.value)}
                onBlur={()=>rename(n=>n.trim().replace(/(\.pdf)+$/i,''))} placeholder="Scan"/><b>.pdf</b></span>
            </label>
            <button className="os-primary" onClick={()=>void run(async()=>ready(await makePDF(pages,name)))}>
              <Check/>{t('create')}
            </button>
            <small>{t('notice')}</small>
          </div>
        </div>
      </>}
      {busy&&<Layer label={busy} close={()=>{}}><div className="os-loading" role="status"><LoaderCircle/>{busy}</div></Layer>}
      {drag&&<div className="os-drop">{t('drop')}</div>}
      {mode==='camera'&&<Camera auto={auto} toggle={toggle} close={close}
        gallery={()=>{close();choose(replace.current);}} fail={denied=>{close();warn(denied?'denied':'unavailable');}}
        receive={(source,hint)=>receive([source],hint)}/>}
      {mode==='crop'&&page&&<Corners page={page} close={close} save={quad=>{
        if(quad===page.quad)close();else change({quad});
      }}/>}
      {mode==='zoom'&&<Layer label={t('zoom')} close={close}>
        <div className="os-zoom"><button aria-label={t('close')} onClick={close}><X/></button>
          <img src={image||undefined} alt={t('page')+' '+(index+1)}/></div>
      </Layer>}
    </main>
  </>;
}
