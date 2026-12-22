import { Sparkles, EyeOff } from 'lucide-react';
import {useCopy} from '@/components/admin/control';
import {useStyle} from './context';

export function QuietButton(){
  const {live,quiet,setQuiet}=useStyle();
  const t=useCopy(),a=live?.settings;
  if(!a || !(a.effect!=='none'||a.sounds||a.holiday))return null;
  const label=quiet?t('Әсерлерді қосу','Включить эффекты','Enable effects'):
    t('Анимация мен батырма дыбысын өшіру','Выключить анимацию и звуки кнопок','Disable animation and button sounds');
  return <button type="button" title={label} aria-label={label} aria-pressed={quiet} className="oz-quiet"
    onClick={()=>setQuiet(!quiet)}>{quiet?<EyeOff size={17}/>:<Sparkles size={17}/>}</button>;
}
