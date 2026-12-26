import {useEffect, useRef, useState, type ReactNode} from 'react';
import type {Quad} from './vision';

export function Overlay({quad,editing=false}:{quad:Quad;editing?:boolean}){
  const points=quad.map(p=>[p.x*100,p.y*100].join(',')).join(' ');
  return <svg className="os-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path fill="rgba(4,13,30,.53)" fillRule="evenodd" d={'M0 0H100V100H0Z M'+points+'Z'}/>
    <polygon points={points} vectorEffect="non-scaling-stroke" strokeWidth={2.5}
      stroke={editing?'#4c9dff':'#52ffb6'} fill={editing?'transparent':'rgba(36,235,155,.09)'}/>
  </svg>;
}

export function usePhoto(blob?:Blob) {
  const [url,set]=useState('');
  useEffect(()=>{
    if(!blob){set('');return;}
    const url=URL.createObjectURL(blob);
    set(url);
    return ()=>URL.revokeObjectURL(url);
  },[blob]);
  return url;
}

export function Layer({label,close,children}:{label:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=ref.current!;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    if(el.showModal) el.showModal();
    else el.setAttribute('open','');
    return ()=>{document.body.style.overflow=previous;el.close?.();};
  },[]);
  return <dialog aria-label={label} className="os-layer" ref={ref} onCancel={e=>{e.preventDefault();close();}}>
    {children}
  </dialog>;
}
