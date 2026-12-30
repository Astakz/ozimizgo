import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, CircleOff, CloudUpload, FilePenLine, Leaf, Moon, Palette, RotateCcw,
  Snowflake, Sun, Sparkles, Volume2, Loader2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useCopy } from '@/components/admin/control';
import { appearanceAttrs, designs, effects, original, sameLook, seasons, withSeason, type Appearance, type Revision } from './model';
import { appearanceKey, saveAppearance } from './api';
import { useStyle } from './context';
import { cue } from './audio';
import { Decorations, Greeting, Music, SceneArt, Weather } from './Effects';
import { AtlasHero } from './atlas/Workspace';
import { Pictogram } from './atlas/Pictogram';
import './panel.css';

function useLabels() {
  const t=useCopy();
  return {
    original:'OzimizGO', atlas:'Atlas', liquid:'Liquid Glass', crystal:'Winter Glass', classic:t('Классика','Классика','Classic'),
    none:t('Жоқ','Нет','None'), winter:t('Қыс','Зима','Winter'), summer:t('Жаз','Лето','Summer'), autumn:t('Күз','Осень','Autumn'),
    snow:t('Қар','Снег','Snow'), lights:t('Шұғыла','Сияние','Sunlight'), leaves:t('Жапырақ','Листья','Leaves'),
  };
}
const icons: Record<string,LucideIcon>={none:CircleOff,winter:Snowflake,summer:Sun,autumn:Leaf,snow:Snowflake,lights:Sparkles,leaves:Leaf};
const photos={atlas:'appearance/scales.webp',original:'astana-panorama.webp',liquid:'appearance/scales.webp',crystal:'appearance/globe.webp',classic:'ozimiz.svg'};

function Preview({draft:a}:{draft:Appearance}){
  const {t}=useTranslation();
  const word=useCopy();
  const [dark,setDark]=useState(()=>document.documentElement.classList.contains('dark'));
  return <div className="oz-ap-preview">
    <div className="oz-ap-row">
      <h3>{word('Алдын ала қарау','Предпросмотр','Preview')}</h3>
      <Button variant="outline" size="sm" type="button" onClick={()=>setDark(!dark)}>
        {dark?<Sun size={16}/>:<Moon size={16}/>}
        {dark?word('Ашық режим','Светлая тема','Light mode'):word('Күңгірт режим','Тёмная тема','Dark mode')}
      </Button>
    </div>
    <div className={'oz-sample '+(dark?'dark':'oz-day')} {...appearanceAttrs(a)}>
      {a.design==='atlas'?<div className="atlas-mini">
        <div className="atlas-mini-head"><img src="/ozimiz.svg" width="23" alt=""/>OzimizGO</div>
        <AtlasHero settings={a}/>
        <strong>{t('index.shortcuts')}</strong>
        <div className="atlas-mini-grid">{['/documents','/sign-builder','/ai-lawyer','/debtors','/alimony','/credit-request','/calculator','/bankruptcy'].map(name=><Pictogram key={name} name={name}/>)}</div>
      </div>:<div className="home">
        <div className="site-header"><span className="site-brand">
          <img src="/ozimiz.svg" width={22} height={22} alt=""/>Ozimiz<span className="site-brand__go">GO</span></span>
          <span>{t('nav.home')}</span><span>{t('nav.documents')}</span></div>
        <div className="home-main" data-step="0">
          <div className="home-hero">
            <SceneArt settings={a}/>
            <div className="home-hero__text">
              <Greeting settings={a}/><h1>{t('header.title')}</h1>
              <p>{t('index.shortIntro')}</p>
              <Music settings={a}/>
            </div>
          </div>
          <div className="oz-ap-grid">
            <div className="surface"><div className="home-upload">
              <Decorations settings={a}/>
              <img src="/folder.svg" width="67" height="54" alt=""/>
              <span className="home-upload__button"><CloudUpload size={15}/>{t('uploader.choose')}</span>
            </div></div>
            <div className="surface"><strong>{t('index.shortcuts')}</strong>
              <div><FilePenLine size={16}/>{t('index.editPdf')}<ChevronRight size={12}/></div>
              <div><Sparkles size={16}/>{t('nav.aiLawyer')}<ChevronRight size={12}/></div>
            </div>
          </div>
        </div>
      </div>}
      <Weather settings={a} preview/>
    </div>
    <p>{word('Бұл көріністі қазір тек сіз көресіз.','Сейчас этот вариант видите только вы.','Only you see this preview.')}</p>
  </div>;
}

export function AppearancePanel() {
  const {live,error,refresh}=useStyle();
  const client=useQueryClient();
  const t=useCopy(),names=useLabels();
  const [edit,setEdit]=useState<Revision|null>(null);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState('');
  const [confirm,setConfirm]=useState(false);
  const draft=edit?.settings??live?.settings??original;
  const conflict=!!edit && !!live && edit.revision!==live.revision;
  const dirty=!!live && !sameLook(draft,live.settings);
  const change=(patch:Partial<Appearance>)=>{
    if(!live||saving)return;
    const settings={...draft,...patch};
    setEdit(sameLook(settings,live.settings)?null:{revision:edit?.revision??live.revision,settings});
    setNotice('');
  };
  const summary=(a:Appearance)=>[names[a.design], a.season==='none'?t('Маусымсыз','Без сезона','No season'):
    a.holiday?t('Жаңа жыл','Новый год','New Year'):names[a.season], a.effect!=='none'?names[a.effect]:null].filter(Boolean).join(' · ');
  const save=async()=>{
    if(!edit || saving || conflict || error)return;
    setSaving(true);
    setNotice('');
    try{
      const result=await saveAppearance(edit);
      await client.cancelQueries({queryKey:appearanceKey});
      client.setQueryData(appearanceKey,result);
      setEdit(null);
      setNotice(t('Сайт көрінісі жаңартылды.','Оформление сайта обновлено.','Appearance updated.'));
      if(result.settings.sounds)cue('done');
    }catch(e){
      const code=e instanceof Error?e.message:'';
      setNotice(code==='40001'?t('Баптау өзгерді. Қазіргі нұсқаны жүктеңіз.','Настройки изменились. Загрузите текущую версию.','Settings changed. Reload the current version.'):
        code==='42501'?t('Тек әкімші өзгерте алады.','Нужны права администратора.','Administrator access required.'):
        t('Сақталмады. Байланысты тексеріп, қайталаңыз.','Не удалось сохранить. Проверьте соединение и повторите.','Could not save. Check the connection and retry.'));
      refresh();
    }finally{setSaving(false)}
  };
  const toggle=(key:'music'|'holiday'|'sounds',label:string)=>
    <div className="oz-ap-row" key={key}><label htmlFor={'oz-enable-'+key}>{label}</label>
      <Switch id={'oz-enable-'+key} checked={draft[key]} disabled={saving}
        onCheckedChange={v=>{change({[key]:v});if(key==='sounds' && v)cue('touch')}}/>
    </div>;
  const choose=(id:'season'|'effect')=><div className="oz-choice">
    {(id==='season'?seasons:effects).map(k=>{
      const Icon=icons[k];
      return <button key={k} type="button" aria-pressed={k===draft[id]} onClick={()=>{
        if(k===draft[id])return;
        if(id==='season')change(withSeason(draft,k as Appearance['season']));
        else change({effect:k as Appearance['effect']});
      }}>{id==='season' && k!=='none'?<img src={'/appearance/'+k+'.webp'} alt=""/>:<Icon size={18}/>}
        {names[k]}</button>;
    })}
  </div>;
  if(!live&&!error)return <div className="p-8" role="status"><Loader2 className="animate-spin mx-auto"/></div>;
  return <section className="oz-ap">
    <div className="oz-ap-top"><span><Palette/></span>
      <div><h2>{t('Сайттың көрінісі','Оформление сайта','Site appearance')}</h2>
        {live && <p>{t('Қазір сайтта','Сейчас на сайте','Live now')} · {summary(live.settings)}</p>}
      </div>
      <Button variant="outline" disabled={!live||saving||sameLook(draft,original)} onClick={()=>change(original)}>
        <RotateCcw size={15}/>{t('Бастапқы көрініс','Исходный вид','Restore original')}</Button>
    </div>
    {(error||conflict)&&<div className="oz-ap-warning" role="alert">
      {conflict?t('Басқа әкімші баптауды жаңартты.','Другой администратор обновил настройки.','Another administrator changed the settings.'):
      t('Сайттың баптауын жүктеу мүмкін болмады.','Не удалось загрузить настройки сайта.','Unable to load site settings.')}
      <Button variant="outline" onClick={()=>{if(conflict)setEdit(null);setNotice('');refresh()}}>
        {t('Қайта жүктеу','Загрузить заново','Reload')}</Button>
    </div>}
    {live && <div className="oz-ap-layout">
      <fieldset disabled={saving||conflict} className="oz-ap-choices">
        <fieldset><legend>{t('Дизайн','Дизайн','Design')}</legend>
          <div className="oz-designs">
            {designs.map(k=><button type="button" key={k} data-design={k} aria-pressed={k===draft.design} onClick={()=>change({design:k})}>
              {k==='atlas'?<Pictogram name="/ai-lawyer"/>:<img alt="" src={'/'+photos[k]}/>}<span>{names[k]}</span>{draft.design===k&&<Check size={16}/>}
            </button>)}
          </div>
        </fieldset>
        <fieldset><legend>{t('Маусым','Сезон','Season')}</legend>{choose('season')}
          {draft.season==='winter'&&toggle('holiday',t('Жаңа жыл · Шырша мен отшашу','Новый год · Ёлка и салют','New Year · Tree and fireworks'))}
        </fieldset>
        <fieldset><legend>{t('Анимация','Анимация','Animation')}</legend>{choose('effect')}
          {draft.effect!=='none'&&<div className="oz-ap-row">
            <label htmlFor="oz-density">{t('Қарқындылығы','Интенсивность','Intensity')}</label>
            <select id="oz-density" value={draft.density} onChange={e=>change({density:Number(e.target.value) as Appearance['density']})}>
              <option value="1">{t('Баяу','Слабая','Light')}</option>
              <option value="2">{t('Орташа','Средняя','Medium')}</option>
              <option value="3">{t('Қарқынды','Сильная','Strong')}</option>
            </select></div>}
        </fieldset>
        <fieldset><legend>{t('Дыбыс','Звук','Sound')}</legend>
          {draft.season!=='none' && toggle('music',t('Басты бетте әуен ойнатқышын көрсету','Плеер на главной странице','Music player on home page'))}
          {toggle('sounds',t('Батырмалар мен отшашу дыбысы','Звуки кнопок и салюта','Button and fireworks sounds'))}
          <p>{t('Әуенді келуші өзі қосады.','Посетитель сам включает музыку.','Music starts only on request.')}</p>
          {draft.sounds&&<div className="oz-ap-listen">{(['touch','done','celebrate'] as const).map((k,i)=>
            <button type="button" key={k} onClick={()=>cue(k)}><Volume2 size={14}/>{[t('Таңдау','Выбор','Select'),t('Дайын','Готово','Done'),t('Мереке','Праздник','Celebrate')][i]}</button>)}</div>}
        </fieldset>
      </fieldset>
      <Preview draft={draft}/>
    </div>}
    <div className="oz-ap-bottom">
      <span role="status">{notice || (dirty?t('Өзгерістер сақталмаған','Изменения не сохранены','Unsaved changes'):'')}</span>
      <Button variant="outline" disabled={!edit||saving} onClick={()=>{setEdit(null);setNotice('')}}>
        {t('Бас тарту','Отменить','Cancel')}</Button>
      <Button disabled={!!error||!dirty||conflict||saving} onClick={()=>setConfirm(true)}>
        {saving?<Loader2 className="animate-spin"/>:<Check size={16}/>}
        {t('Сайтқа қолдану','Применить на сайте','Apply to site')}</Button>
    </div>
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Барлық келушіге қолданасыз ба?','Применить для всех посетителей?','Apply for all visitors?')}</AlertDialogTitle>
          <AlertDialogDescription>{summary(draft)}<br/>{t('Ашық беттер шамамен 15 секундта жаңарады.','Открытые страницы обновятся примерно через 15 секунд.','Open pages will update in about 15 seconds.')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{t('Бас тарту','Отменить','Cancel')}</AlertDialogCancel>
          <AlertDialogAction disabled={conflict||saving||!!error} onClick={save}>{t('Қолдану','Применить','Apply')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
