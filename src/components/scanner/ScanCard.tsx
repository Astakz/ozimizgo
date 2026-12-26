import {ChevronRight,ScanLine} from 'lucide-react';
import {Link} from 'react-router-dom';
import {useScanText} from './text';

export function ScanCard(){
  const t=useScanText();
  return <Link className="home-scan surface" to="/scanner">
    <span className="shortcut-icon"><ScanLine size={25} aria-hidden="true"/></span>
    <span><strong>{t('title')}</strong><small>{t('summary')}</small></span>
    <ChevronRight className="shortcut-chevron" size={18} aria-hidden="true"/>
  </Link>;
}
