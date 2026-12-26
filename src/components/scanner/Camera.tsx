import {useEffect, useRef, useState} from 'react';
import {ImagePlus, X} from 'lucide-react';
import {movement, type Quad} from './vision';
import {findPaper,frame,jpeg} from './imaging';
import {Layer,Overlay} from './Frame';
import {useScanText} from './text';

type Props={
  auto:boolean;
  toggle:(next:boolean)=>void;
  close:()=>void;
  gallery:()=>void;
  fail:(denied:boolean)=>void;
  receive:(source:Blob,quad?:Quad)=>void;
};

export function Camera({auto,toggle,close,gallery,fail,receive}:Props){
  const t=useScanText();
  const video=useRef<HTMLVideoElement>(null);
  const [ratio,setRatio]=useState(0);
  const [quad,setQuad]=useState<Quad>();
  const [steady,setSteady]=useState(false);
  const [busy,setBusy]=useState(false);
  const shoot=useRef<()=>void>(()=>{});
  const automatic=useRef(auto);
  const handlers=useRef({fail,receive,close});
  useEffect(()=>{ handlers.current={fail,receive,close}; });
  useEffect(()=>{ automatic.current=auto; },[auto]);

  useEffect(()=>{
    let gone=false, taking=false;
    let stream:MediaStream|undefined, timer:number|undefined;
    let previous:Quad|undefined, last:Quad|undefined, stableAt=0, frames=0;
    const el=video.current!;
    const stop=()=>{
      window.clearInterval(timer);
      stream?.getTracks().forEach(track=>track.stop());
      el.srcObject=null;
    };
    const error=(e:unknown)=>{
      if(gone)return;
      stop();
      handlers.current.fail(e instanceof DOMException && ['NotAllowedError','SecurityError'].includes(e.name));
    };
    const readSize=()=>{ if(el.videoWidth && el.videoHeight) setRatio(el.videoWidth/el.videoHeight); };
    const capture=async()=>{
      if(gone||taking||!el.videoWidth||el.readyState<2)return;
      taking=true;
      setBusy(true);
      try {
        const canvas=frame(el,2800);
        stop();
        const blob=await jpeg(canvas,.98);
        canvas.width=canvas.height=1;
        if(!gone)handlers.current.receive(blob,last);
      } catch(e){error(e);}
    };
    shoot.current=()=>void capture();
    const tick=()=>{
      if(gone||taking||el.readyState<2)return;
      readSize();
      try {
        const paper=findPaper(el);
        last=paper?.quad;
        setQuad(last);
        if(!automatic.current || !paper?.stableCandidate || !last){
          previous=undefined; frames=0; setSteady(false); return;
        }
        if(!previous || movement(previous,last)>.015){
          previous=last; stableAt=performance.now(); frames=0;
        }
        setSteady(++frames>1);
        if(frames>=6 && performance.now()-stableAt>1100) void capture();
      }catch { previous=last=undefined;setQuad(undefined);setSteady(false); }
    };
    const start=async()=>{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('camera');
      const request=(video:MediaTrackConstraints|boolean)=>
        navigator.mediaDevices.getUserMedia({audio:false,video});
      try{
        stream=await request({facingMode:{ideal:'environment'},width:{ideal:2560},height:{ideal:1920}});
      }catch(e){
        if(gone || !(e instanceof DOMException) || e.name!=='OverconstrainedError') throw e;
        stream=await request(true);
      }
      if(gone){ stop(); return; }
      stream.getVideoTracks()[0]?.addEventListener('ended',()=>{
        if(!gone&&!taking)error(Error('ended'));
      },{once:true});
      el.srcObject=stream;
      el.muted=true;
      await el.play();
      if(gone){stop();return;}
      readSize();
      timer=window.setInterval(tick,155);
    };
    const hide=()=>{
      if(!gone && !taking){ gone=true;stop();handlers.current.close(); }
    };
    const visibility=()=>{if(document.hidden)hide();};
    el.addEventListener('resize',readSize);
    window.addEventListener('pagehide',hide);
    document.addEventListener('visibilitychange',visibility);
    void start().catch(error);
    return ()=>{
      gone=true;stop();
      el.removeEventListener('resize',readSize);
      window.removeEventListener('pagehide',hide);
      document.removeEventListener('visibilitychange',visibility);
    };
  },[]);

  return <Layer label={t('camera')} close={close}>
    <div className="os-live">
      <div className="os-bar">
        <button aria-label={t('close')} onClick={close}><X/></button>
        <div className="os-toggle">
          <button aria-pressed={auto} onClick={()=>toggle(true)}>{t('auto')}</button>
          <button aria-pressed={!auto} onClick={()=>toggle(false)}>{t('manual')}</button>
        </div>
        <button aria-label={t('gallery')} disabled={busy} onClick={gallery}><ImagePlus/></button>
      </div>
      <div className="os-view">
        <div className="os-sensor" style={{aspectRatio:ratio||1,width:'min(100%, calc(var(--feed) * '+(ratio||1)+'))'}}>
          <video muted autoPlay playsInline ref={video}/>
          {quad ? <Overlay quad={quad}/> : !!ratio && <span className="os-guide"/>}
        </div>
      </div>
      <div className="os-shoot">
        <p role="status">{busy?t('processing'):!ratio?t('open'):steady&&auto?t('steady'):!auto||quad?t('tap'):t('guide')}</p>
        <button aria-label={t('capture')} disabled={!ratio||busy} onClick={()=>shoot.current()}/>
      </div>
    </div>
  </Layer>;
}
