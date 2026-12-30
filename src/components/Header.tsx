import { useAppearance } from '@/appearance/context';
import { AtlasNavigation } from '@/appearance/atlas/Navigation';
import { QuietButton } from '@/appearance/QuietButton';
import { useAccess } from './admin/context';
import { showService } from './admin/services';
import { useLayoutEffect } from 'react';
import {
  Calculator,
  HeartHandshake,
  ChevronDown,
  Files,
  FileSearch,
  FileText,
  Landmark,
  History,
  House,
  LogOut,
  PenLine,
  Settings,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import './Header.css';

const navigation = [
  { to: '/', label: 'nav.home', icon: House },
  { to: '/documents', label: 'nav.documents', icon: Files },
  { to: '/sign-requests', label: 'nav.sign', icon: PenLine },
  { to: '/ai-lawyer', label: 'nav.aiLawyer', icon: Sparkles },
  { to: '/history', label: 'nav.history', icon: History },
];

export function Header() {
  const { t } = useTranslation();
  const { user, isAdmin, signOut } = useAuth();
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const rules = useAccess()?.access.services;
  const visible = (to: string) => showService(to, rules);

  useLayoutEffect(() => {
    if (navigationType === 'PUSH' && !hash) window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);

  const activeSection = pathname === '/sign-builder' ? '/sign-requests' : pathname;

  const atlas =
    useAppearance().design === 'atlas' &&
    !!user &&
    !pathname.startsWith('/admin') &&
    !pathname.startsWith('/sign/') &&
    !pathname.startsWith('/bankruptcy/upload');
  const brand = (
    <Link to="/" className="site-brand" aria-label={`OzimizGO · ${t('nav.home')}`}>
      <span className="site-brand__mark">
        <img src="/ozimiz.svg" alt="" width="42" height="38" />
      </span>
      <span>
        Ozimiz<span className="site-brand__go">GO</span>
      </span>
    </Link>
  );
  const menu = (
    <nav aria-label={t('nav.menu')} className="site-nav">
      {navigation
        .filter(({ to }) => to === '/' || visible(to))
        .map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            aria-current={pathname === to ? 'page' : activeSection === to ? 'location' : undefined}
          >
            <Icon aria-hidden="true" size={17} />
            {t(label)}
          </Link>
        ))}
    </nav>
  );
  return (
    <header data-atlas={atlas || undefined} className="site-header">
      <div className="site-header__inner layout-width">
        {!atlas && brand}
        {user && (
          <>
            {atlas ? (
              <AtlasNavigation
                brand={brand}
                menu={menu}
                primary={navigation}
                visible={visible}
                admin={isAdmin}
              />
            ) : (
              menu
            )}
            <div className="site-controls">
              <LanguageSwitcher />
              <ThemeToggle />
              <QuietButton />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="account-trigger"
                    aria-label={t('nav.account')}
                    data-active={
                      pathname === '/profile' ||
                      pathname === '/debtors' ||
                      pathname === '/alimony' ||
                      pathname === '/credit-request' ||
                      pathname === '/calculator' ||
                      undefined
                    }
                  >
                    <UserRound aria-hidden="true" size={18} />
                    <ChevronDown aria-hidden="true" size={14} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={10} className="w-52 rounded-xl p-1.5">
                  {visible('/debtors') && (
                    <DropdownMenuItem asChild className="min-h-11 cursor-pointer gap-3 rounded-lg">
                      <Link to="/debtors" aria-current={pathname === '/debtors' ? 'page' : undefined}>
                        <FileSearch size={17} aria-hidden="true" />
                        {t('nav.debtors')}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {visible('/alimony') && (
                    <DropdownMenuItem asChild className="min-h-11 cursor-pointer gap-3 rounded-lg">
                      <Link to="/alimony" aria-current={pathname === '/alimony' ? 'page' : undefined}>
                        <HeartHandshake size={17} aria-hidden="true" />
                        {t('nav.alimony')}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {visible('/credit-request') && (
                    <DropdownMenuItem asChild className="min-h-11 cursor-pointer gap-3 rounded-lg">
                      <Link
                        to="/credit-request"
                        aria-current={pathname === '/credit-request' ? 'page' : undefined}
                      >
                        <FileText size={17} aria-hidden="true" />
                        {t('nav.creditRequest')}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild className="min-h-11 cursor-pointer gap-3 rounded-lg">
                    <Link to="/calculator" aria-current={pathname === '/calculator' ? 'page' : undefined}>
                      <Calculator size={17} aria-hidden="true" />
                      {t('nav.calculator')}
                    </Link>
                  </DropdownMenuItem>
                  {visible('/bankruptcy') && (
                    <DropdownMenuItem asChild className="min-h-11 cursor-pointer gap-3 rounded-lg">
                      <Link to="/bankruptcy">
                        <Landmark size={17} />
                        {t('nav.bankruptcy')}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild className="min-h-11 cursor-pointer gap-3 rounded-lg">
                    <Link to="/profile" aria-current={pathname === '/profile' ? 'page' : undefined}>
                      <UserRound size={17} />
                      {t('nav.profile')}
                    </Link>
                  </DropdownMenuItem>
                  {isAdmin && (
                    <DropdownMenuItem asChild className="min-h-11 cursor-pointer gap-3 rounded-lg">
                      <Link to="/admin">
                        <Settings size={17} />
                        {t('nav.admin')}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => void signOut()}
                    className="min-h-11 cursor-pointer gap-3 rounded-lg text-red-700 dark:text-red-300"
                  >
                    <LogOut size={17} />
                    {t('nav.logout')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
