import {useState, useEffect, useLayoutEffect, type ReactNode} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useLocation} from 'react-router-dom';
import {appearanceKey, readAppearance} from './api';
import {appearanceAttrs, original} from './model';
import {cue} from './audio';
import {Weather} from './Effects';
import {StyleContext} from './context';
import './style.css';
import './atlas/atlas.css';

export function AppearanceProvider({children}:{children:ReactNode}){
  const {pathname}=useLocation();
  const {data,error,refetch}=useQuery({queryKey:appearanceKey,queryFn:readAppearance,
    retry:1,refetchInterval:15000,refetchOnWindowFocus:'always'});
  const [quiet,setQuiet]=useState(()=>{
    try{return localStorage.getItem('oz-quiet')==='1'}catch{return false}
  });
  const admin=pathname.startsWith('/admin');
  const protectedPage=admin || pathname.startsWith('/sign/') || pathname.startsWith('/bankruptcy/upload');
  const a=protectedPage?original:data?.settings??original;
  // Leave the existing root and dark/light choice alone until a style is saved.
  useLayoutEffect(()=>{
    const root=document.documentElement;
    const attrs=appearanceAttrs(a);
    for(const [k,v] of Object.entries(attrs)) if(v)root.setAttribute(k,v);
    if(quiet&&!protectedPage)root.setAttribute('data-oz-quiet','true');
    return ()=>{
      for(const k of Object.keys(attrs))root.removeAttribute(k);
      root.removeAttribute('data-oz-quiet');
    };
  },[a,quiet,protectedPage]);
  useEffect(()=>{
    if(quiet || !a.sounds)return;
    const onClick=(e:MouseEvent)=>{
      if(e.isTrusted && e.target instanceof Element && e.target.closest('.site-nav a,.home-shortcuts a,.atlas-grid a,.atlas-extra a,.home-upload'))
        cue('touch',.24);
    };
    document.addEventListener('click',onClick);
    return ()=>document.removeEventListener('click',onClick);
  },[quiet,a.sounds]);
  const allowWeather=!quiet && !['/documents','/sign-builder','/ai-lawyer','/terms'].includes(pathname);
  return <StyleContext.Provider value={{live:data,error,refresh:()=>void refetch(),quiet,setQuiet:(q)=>{
    setQuiet(q);
    try{localStorage.setItem('oz-quiet',q?'1':'0')}catch{/* Session-only preference. */}
  }}}>
    {children}
    {allowWeather && <Weather settings={a}/>}
  </StyleContext.Provider>;
}
