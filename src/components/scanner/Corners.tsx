import {useRef,useState, type PointerEvent} from 'react';
import {Check,Maximize,ScanLine,X} from 'lucide-react';
import {clamp,full,valid,type Point,type Quad} from './vision';
import {Layer,Overlay,usePhoto} from './Frame';
import {useScanText} from './text';
import type {Scan} from './imaging';

export function Corners({page,close,save}:{page:Scan;close:()=>void;save:(q:Quad)=>void}){
  const t=useScanText();
  const url=usePhoto(page.source);
  const [quad,set]=useState(page.quad);
  const [active,select]=useState<number>();
  const box=useRef<HTMLDivElement>(null);
  const drag=useRef<{id:number;index:number;dx:number;dy:number}>();
  const update=(i:number,x:number,y:number)=>{
    set(old=>{
      const q=[...old] as Quad;
      q[i]={x:clamp(x),y:clamp(y)};
      return valid(q)?q:old;
    });
  };
  const point=(e:PointerEvent)=>{
    const rect=box.current!.getBoundingClientRect();
    return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
  };
  function begin(e:PointerEvent<HTMLButtonElement>, i:number, p:Point){
    if(drag.current)return;
    const a=point(e);
    drag.current={index:i,id:e.pointerId,dx:p.x-a.x,dy:p.y-a.y};
    e.currentTarget.setPointerCapture(e.pointerId);
    select(i);
  }
  function move(e:PointerEvent){
    const d=drag.current;
    if(!d || e.pointerId!==d.id)return;
    const a=point(e);
    update(d.index,a.x+d.dx,a.y+d.dy);
  }
  function end(e:PointerEvent){
    if(drag.current?.id===e.pointerId){drag.current=undefined;select(undefined);}
  }
  const focus=active===undefined?null:quad[active];
  return <Layer label={t('corners')} close={close}>
    <section className="os-edit">
      <div className="os-bar">
        <button aria-label={t('cancel')} onClick={close}><X/></button>
        <strong>{t('corners')}</strong>
        <button aria-label={t('apply')} onClick={()=>save(quad)}><Check/></button>
      </div>
      <p>{page.detected?t('adjust'):t('check')}</p>
      <div className="os-stage">
        <div className="os-source" ref={box}>
          <img draggable={false} src={url||undefined} alt={t('original')}/>
          <Overlay quad={quad} editing/>
          {quad.map((p,i)=><button className="os-handle" key={i}
            aria-label={t('corner')+' '+(i+1)} style={{left:p.x*100+'%',top:p.y*100+'%'}}
            onPointerDown={e=>begin(e,i,p)} onPointerMove={move} onLostPointerCapture={end}
            onPointerUp={end} onPointerCancel={end}
            onKeyDown={e=>{
              const step=e.shiftKey?.012:.002;
              const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
              const y=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
              if(x||y){e.preventDefault();update(i,p.x+x*step,p.y+y*step);}
            }}/>)}
          {focus&&box.current&&<span className="os-loupe" style={{
            [focus.x>.5?'left':'right']:0,top:0,
            backgroundImage:'url('+url+')',
            backgroundSize:box.current.clientWidth*2.4+'px '+box.current.clientHeight*2.4+'px',
            backgroundPosition:(52-focus.x*box.current.clientWidth*2.4)+'px '+(52-focus.y*box.current.clientHeight*2.4)+'px'
          }}/>}
        </div>
      </div>
      <footer>
        <button onClick={()=>set(full)}><Maximize/>{t('reset')}</button>
        {page.detected&&<button onClick={()=>set(page.detected!)}><ScanLine/>{t('detect')}</button>}
        <button className="os-primary" onClick={()=>save(quad)}><Check/>{t('apply')}</button>
      </footer>
    </section>
  </Layer>;
}
