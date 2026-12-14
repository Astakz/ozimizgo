import { Scale } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="site-footer">
      <div className="layout-width">
        <span title={t('footer.legal')}>© {new Date().getFullYear()} OzimizGO</span>
        <Link to="/terms" className="hover:underline underline-offset-4">{t('terms.link')}</Link>
        <div className="footer-law">
          <Scale size={16} aria-hidden="true" />
          {t('footer.law')}
        </div>
      </div>
    </footer>
  );
}
