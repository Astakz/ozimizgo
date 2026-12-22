import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {Leaf, PartyPopper, Pause, Play, Snowflake, Sun} from 'lucide-react';
import {useCopy} from '@/components/admin/control';
import {scene, type Appearance} from './model';

import { cue } from './audio';

// Fixed pseudorandom samples keep particles stationary across React renders.
function sample(n:number) {
  const x=Math.sin(n*231.93+37)*14382;
  return x-Math.floor(x);
}
export function Weather({settings:a,preview=false}:{settings:Appearance;preview?:boolean}) {
  if(a.effect==='none') return null;
  const N=(a.effect==='snow'?32:12)*a.density;
  return <div aria-hidden className={'oz-weather oz-'+a.effect+(preview?' oz-weather-mini':'')}>
    {Array.from({length:N},(_,i)=>{
      const speed=9+sample(i+21)*14;
      return <i key={i} style={{
        left:sample(i)*100+'%', animationDuration:speed+'s', animationDelay:-sample(i+7)*speed+'s',
        '--drift':(sample(i+39)-.48)*11+'vw', '--size':.48+sample(i+2)*.8,
        '--tint':i%3===0?'#ffc44c':i%3===1?'#e06b23':'#a84212',
      } as CSSProperties}>{a.effect==='leaves'&&<Leaf size={16} fill="currentColor"/>}</i>;
    })}
  </div>;
}

function Fireworks({sound}:{sound:boolean}) {
  const t=useCopy();
  const [turn,set]=useState(0);
  const title=t('Отшашу','Салют','Fireworks');
  return <>
    {!!turn && <div className="oz-salutes" key={turn} aria-hidden onAnimationEnd={event=>{
      if(event.target===event.currentTarget)set(0);
    }}>
      {[0,1,2].map(n=><div key={n}>{Array.from({length:60},(_,i)=><i key={i}
        style={{'--angle':(i*137.5)+'deg','--range':(32+sample(i)*67)+'%'} as CSSProperties}/>)}</div>)}
    </div>}
    <button type="button" className="oz-salute" aria-label={title} title={title}
      onClick={()=>{set(v=>v+1); if(sound)cue('celebrate')}}><PartyPopper size={19}/></button>
  </>;
}

export function SceneArt({settings:a, quiet=false}:{settings:Appearance;quiet?:boolean}) {
  const asset=scene(a);
  if(!asset)return <div className="home-hero__art" aria-hidden="true" />;
  return <div className={'oz-art oz-art-'+asset}>
    <img src={'/appearance/'+asset+'.webp'} alt="" draggable={false}/>
    {a.holiday && <>
      <div className="oz-stars" aria-hidden>
        {[[78,10],[76,28],[81,36],[73,46],[80,53],[76,60],[86,69],[72,72],[79,82],[83,76]].map(([x,y],i)=>
          <i key={i} style={{left:x+'%',top:y+'%',animationDelay:-i*.71+'s'}}/>)}
      </div>
      <Fireworks sound={a.sounds && !quiet}/>
    </>}
  </div>;
}

export function Greeting({settings:a}:{settings:Appearance}) {
  const t=useCopy();
  if(a.season==='none')return null;
  const Icon=a.season==='winter'?Snowflake:a.season==='summer'?Sun:Leaf;
  return <div className="oz-greeting"><Icon size={16}/>{a.holiday?t('Жаңа жылыңызбен!','С Новым годом!','Happy New Year!'):
    a.season==='winter'?t('Қысқы Астана','Зимняя Астана','Winter in Astana'):
    a.season==='summer'?t('Жазғы Астана','Летняя Астана','Summer in Astana'):
    t('Алтын күз','Золотая осень','Golden autumn')}</div>;
}

function Track({season}:{season:Appearance['season']}) {
  const t=useCopy();
  const [playing,setPlaying]=useState(false);
  const [failed,setFailed]=useState(false);
  const audio=useRef<HTMLAudioElement>(null);
  useEffect(()=>{
    const player=audio.current;
    player.volume=.42;
    const stop=()=>{if(document.hidden)player.pause()};
    document.addEventListener('visibilitychange',stop);
    return ()=>{player.pause();document.removeEventListener('visibilitychange',stop)};
  },[]);
  const title=season==='winter'?t('Қысқы әуен','Зимняя мелодия','Winter melody'):season==='summer'?
    t('Жазғы әуен','Летняя мелодия','Summer melody'):t('Күзгі әуен','Осенняя мелодия','Autumn melody');
  return <div className="oz-player">
    <audio preload="none" ref={audio} loop src={'/appearance/'+season+'.mp3'}
      onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onError={()=>setFailed(true)} />
    <button type="button" aria-pressed={playing} onClick={()=>{
      const p=audio.current;
      if(!p.paused){p.pause();return}
      if(failed)p.load();
      setFailed(false);
      void p.play().catch(()=>setFailed(true));
    }}><span>{playing?<Pause size={13} fill="currentColor"/>:<Play size={13} fill="currentColor"/>}</span>
      {failed?t('Қайталау','Повторить','Retry'):title}
      <b aria-hidden>{[6,11,17,8,12,5].map((h,i)=><i key={i} style={{height:h,animationDelay:-.17*i+'s'}}/>)}</b>
    </button>
    {playing && <input aria-label={t('Дыбыс деңгейі','Громкость','Volume')} type="range" min="0" max="100" defaultValue="42"
      onChange={e=>{audio.current.volume=Number(e.target.value)/100}}/>}
  </div>;
}

export function Music({settings:a}:{settings:Appearance}) {
  return a.music && a.season!=='none'?<Track key={a.season} season={a.season}/>:null;
}

export function Decorations({settings:a}:{settings:Appearance}) {
  if(!a.holiday)return null;
  return <div className="oz-ornaments" aria-hidden>{[0,1,2,3].map(i=><i key={i}><Snowflake/></i>)}</div>;
}
