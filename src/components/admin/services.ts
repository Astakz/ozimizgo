export const services = [
  {
    key: 'objection',
    path: '/',
    labels: [
      'Атқарушылық жазбаға қарсылық',
      'Возражение на исполнительную надпись',
      'Objection to a writ of execution',
    ],
  },
  {
    key: 'documents',
    path: '/documents',
    labels: ['Құжатты өңдеу және қол қою', 'Редактируйте и подписывайте', 'Edit and sign documents'],
  },
  {
    key: 'signing',
    path: '/sign-requests',
    labels: ['Қол қоюға жіберген құжаттарым', 'Мои документы на подпись', 'My signature requests'],
  },
  { key: 'ai', path: '/ai-lawyer', labels: ['AI-заңгер', 'AI-юрист', 'AI lawyer'] },
  {
    key: 'debtors',
    path: '/debtors',
    labels: ['Борышкерлер тізілімі', 'Реестр должников', 'Debtor registry'],
  },
  { key: 'alimony', path: '/alimony', labels: ['Алимент', 'Алименты', 'Child support'] },
  {
    key: 'credit',
    path: '/credit-request',
    labels: ['Несие бойынша өтініш', 'Заявление по кредиту', 'Credit application'],
  },
  {
    key: 'bankruptcy',
    path: '/bankruptcy',
    labels: ['Банкроттықты талдау', 'Анализ банкротства', 'Bankruptcy analysis'],
  },
] as const;

export type ServiceItem = (typeof services)[number];
export type Rule = { mode: 'paused' | 'off' | 'hidden'; until?: string; reason?: string };
export type Rules = Partial<Record<ServiceItem['key'], Rule>>;

export function serviceRoute(pathname: string, signedIn: boolean) {
  let route: string;
  try {
    route = decodeURIComponent(pathname).toLowerCase().replace(/\/+$/, '') || '/';
  } catch {
    return;
  }
  const guestSign = /^\/sign\/[^/]+$/.test(route);
  const upload = route === '/bankruptcy/upload';
  if (!signedIn && !guestSign && !upload) return;
  const path = guestSign || route === '/sign-builder' ? '/sign-requests' : upload ? '/bankruptcy' : route;
  return services.find((s) => s.path === path);
}

export function recentlyActive(lastSeen: string | undefined, serverTime: string) {
  if (!lastSeen) return false;
  return Date.parse(lastSeen) > Date.parse(serverTime) - 90000;
}

export function pageDuration() {
  const navigation = performance.getEntriesByType?.('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;
  const ms = Math.round(navigation?.duration || 0);
  return ms > 0 && ms <= 180000 ? ms : null;
}

export type ServiceKey = ServiceItem['key'];

export function showService(path: string, rules?: Rules) {
  const service = serviceRoute(path, true);
  return !service || rules?.[service.key]?.mode !== 'hidden';
}

// Match oz_access: a personal hide must stay hidden even during a site-wide pause.
export function activeRule(personal?: Rule, site?: Rule) {
  return personal?.mode === 'hidden' ? personal : (site ?? personal);
}
export function sameRule(a?: Rule, b?: Rule) {
  return (
    a?.mode === b?.mode && (a?.reason || '') === (b?.reason || '') && (a?.until || '') === (b?.until || '')
  );
}
