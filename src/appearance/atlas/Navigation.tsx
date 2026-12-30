import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Calculator,
  FileText,
  FileSearch,
  HeartHandshake,
  Landmark,
  Palette,
  ScanLine,
  Search,
  Settings2,
  Signature,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useCopy } from '@/components/admin/control';
import { useScanText } from '@/components/scanner/text';

type Entry = { to: string; label: string; icon: LucideIcon };
export function AtlasNavigation({
  brand,
  menu,
  primary,
  visible,
  admin,
}: {
  brand: ReactNode;
  menu: ReactNode;
  primary: Entry[];
  visible: (path: string) => boolean;
  admin: boolean;
}) {
  const { t } = useTranslation(),
    word = useCopy(),
    scan = useScanText();
  const { pathname } = useLocation(),
    navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK' && !e.defaultPrevented && !e.isComposing) {
        if (document.querySelector('[role="dialog"][data-state="open"]') && !open) return;
        e.preventDefault();
        setOpen(!open);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const tools: Entry[] = [
    { to: '/scanner', label: word('Сканер', 'Сканер', 'Scanner'), icon: ScanLine },
    { to: '/debtors', label: t('nav.debtors'), icon: FileSearch },
    { to: '/alimony', label: t('nav.alimony'), icon: HeartHandshake },
    { to: '/credit-request', label: t('nav.creditRequest'), icon: FileText },
    { to: '/bankruptcy', label: t('nav.bankruptcy'), icon: Landmark },
    { to: '/calculator', label: t('nav.calculator'), icon: Calculator },
  ].filter((item) => visible(item.to));
  const more: Entry[] = admin
    ? [
        { to: '/admin', label: t('nav.admin'), icon: Settings2 },
        { to: '/admin#appearance', label: word('Безендіру', 'Оформление', 'Appearance'), icon: Palette },
      ]
    : [{ to: '/profile', label: t('nav.profile'), icon: UserRound }];
  const all = [
    ...primary.map((e) => ({ ...e, label: t(e.label) })),
    ...tools,
    { to: '/sign-builder', label: t('documents.action.sendToSigner'), icon: Signature },
    ...more,
  ].filter((e) => e.to === '/' || visible(e.to));
  const search = word('Қызметті іздеу', 'Найти сервис', 'Find a service');
  const toolTitle = word('Құралдар', 'Инструменты', 'Tools');
  function links(items: Entry[]) {
    return items.map(({ to, icon: Icon, label }) => (
      <Link key={to} to={to} aria-current={to === pathname ? 'page' : undefined}>
        <Icon size={19} aria-hidden />
        {label}
      </Link>
    ));
  }
  return (
    <>
      <div className="atlas-rail">
        {brand}
        <div className="atlas-group">{word('Жұмыс кеңістігі', 'Рабочее пространство', 'Workspace')}</div>
        {menu}
        <div className="atlas-group">{toolTitle}</div>
        <nav aria-label={toolTitle} className="atlas-extra">
          {links(tools)}
        </nav>
        <div className="atlas-bottom">{links(more)}</div>
      </div>
      <button
        type="button"
        className="atlas-find"
        aria-haspopup="dialog"
        aria-label={search}
        onClick={() => setOpen(true)}
      >
        <Search size={19} />
        <span>{search}</span>
        <kbd>{navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} K</kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="p-0 gap-0 overflow-hidden rounded-2xl w-[94vw]"
        >
          <DialogTitle className="sr-only">{search}</DialogTitle>
          <Command label={search}>
            <CommandInput placeholder={search} className="h-14 pr-8" />
            <CommandList className="p-2 max-h-[min(54dvh,460px)]">
              <CommandEmpty>
                {word('Ештеңе табылмады', 'Ничего не найдено', 'No services found')}
              </CommandEmpty>
              {all.map(({ label, icon: Icon, to }) => (
                <CommandItem
                  key={to}
                  className="gap-3 cursor-pointer rounded-lg p-3"
                  value={label + ' ' + to}
                  keywords={
                    to === '/'
                      ? [t('header.title')]
                      : to === '/scanner'
                        ? [scan('title')]
                        : to === '/documents'
                          ? [t('index.editPdf'), 'DOCX']
                          : []
                  }
                  onSelect={() => {
                    setOpen(false);
                    navigate(to);
                  }}
                >
                  <Icon size={18} />
                  {label}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
