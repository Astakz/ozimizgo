import { readResult } from './results.mjs';

const source = 'https://aisoip.adilet.gov.kz/debtors';
const portalHome = new URL('/', source).href;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const maxPages = 10;
const onForm = (page) => [source, source + '/'].includes(page.url());

// Only navigate the visible public search form. Do not access private endpoints,
// log into the portal, solve verification challenges or retry blocked searches.
export async function searchPortal(browser, { iin, language }, signal) {
  const context = await browser.newContext({
    locale: language === 'kk' ? 'kk-KZ' : 'ru-RU',
    acceptDownloads: false,
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 1080 },
  });
  const stop = () => context.close().catch(() => {});
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    // Restrict outgoing form traffic to the Ministry. No external redirects or downloads.
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      const allowed =
        url.protocol === 'https:' &&
        (url.hostname === 'adilet.gov.kz' || url.hostname.endsWith('.adilet.gov.kz'));
      return allowed ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const checking = iin === undefined;
    const unavailable = (stage) => ({ status: checking ? stage : 'unavailable' });
    const res = await page.goto(source, { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (!res) return unavailable('no_response');
    if (!onForm(page)) return unavailable('redirected');
    if (!res.ok()) {
      if (res.status() === 429) return { status: 'busy' };
      if (res.status() !== 500) return unavailable('portal_http_' + res.status());
      // The public SPA may fail on a deep link. Use its normal navigation once,
      // before entering any data. Never proceed after a challenge or denial.
      // A 500 response may itself show an access notice. Inspect the rendered
      // message without returning or logging its text, and stop on any restriction.
      await page.waitForLoadState('load', { timeout: 4000 }).catch(() => {});
      const landing = await page.evaluate(readResult);
      if (landing.status === 'challenge') return { status: 'challenge' };
      if (landing.status === 'restricted') return unavailable('portal_access_restricted');
      if (
        await page
          .getByRole('textbox', { name: /ИИН|ЖСН/i })
          .waitFor({ state: 'visible', timeout: 3000 })
          .then(
            () => true,
            () => false,
          )
      )
        return unavailable('portal_http_500_with_form');
      const home = await page.goto(portalHome, { waitUntil: 'domcontentloaded', timeout: 15000 });
      if (!home?.ok() || page.url() !== portalHome) {
        if (home?.status() === 429) return { status: 'busy' };
        return unavailable(home && !home.ok() ? 'home_http_' + home.status() : 'home_unavailable');
      }
      const link = page.getByRole('banner').getByRole('link', {
        name: /^(Борышкерлер тізілімі|Реестр должников)$/iu,
      });
      try {
        await link.waitFor({ state: 'visible' });
        const state = await page.evaluate(readResult);
        if (state.status === 'challenge') return { status: 'challenge' };
        if (state.status === 'restricted') return unavailable('portal_access_restricted');
        const href = await link.getAttribute('href');
        if (!href || new URL(href, portalHome).href !== source || page.url() !== portalHome)
          return unavailable('unexpected_link');
        let navigationFailure;
        const checkNavigation = (response) => {
          if (
            response.request().isNavigationRequest() &&
            response.frame() === page.mainFrame() &&
            response.status() >= 400
          )
            navigationFailure = response.status();
        };
        page.on('response', checkNavigation);
        try {
          await link.click();
          await page.waitForURL((url) => [source, source + '/'].includes(url.href), {
            waitUntil: 'domcontentloaded',
          });
        } finally {
          page.off('response', checkNavigation);
        }
        if (navigationFailure) return unavailable('navigation_http_' + navigationFailure);
      } catch {
        return unavailable('navigation_unavailable');
      }
      if (!onForm(page)) return unavailable('redirected');
    }
    const field = page.getByRole('textbox', { name: /ИИН|ЖСН/i });
    const submit = page.getByRole('button', { name: /^\s*(Іздеу|Найти|Поиск|Искать|Search)\s*$/iu });
    try {
      await field.waitFor({ state: 'visible', timeout: 12000 });
      await submit.waitFor({ state: 'visible', timeout: 8000 });
    } catch {
      if (!onForm(page)) return unavailable('redirected');
      const state = await page.evaluate(readResult);
      if (state.status === 'challenge') return { status: 'challenge' };
      if (state.status === 'restricted') return unavailable('portal_access_restricted');
      return unavailable(
        (await field.isVisible().catch(() => false)) ? 'button_not_found' : 'field_not_found',
      );
    }
    const baseline = await page.evaluate(readResult);
    if (baseline.status === 'restricted') return unavailable('portal_access_restricted');
    if (baseline.status !== 'baseline') return baseline;
    if (!onForm(page)) return unavailable('redirected');
    // The deployment probe stops at the empty search form. No data is entered.
    if (checking) return { status: 'form_ready' };
    // The Ministry masks the field as the user types. Preserve leading zeroes.
    await field.pressSequentially(iin);
    if ((await field.inputValue()).replace(/\s/g, '') !== iin) return { status: 'unavailable' };
    const checked = await page.evaluate(readResult, baseline);
    if (['invalid', 'challenge', 'busy', 'unavailable'].includes(checked.status)) return checked;
    if (!onForm(page) || !(await submit.isEnabled())) return { status: 'unavailable' };
    await submit.click();
    const records = [],
      notes = new Set(),
      seen = new Set();
    let previous = '',
      partial = false;
    for (let index = 0; index < maxPages; index++) {
      let current, pending;
      for (let i = 0; i < 90; i++) {
        signal.throwIfAborted();
        if (!onForm(page)) return { status: 'unavailable' };
        const result = await page.evaluate(readResult, baseline);
        if (result.status === 'records') {
          const id = JSON.stringify(result.records);
          if (id !== previous && pending === id) {
            current = result;
            previous = id;
            break;
          }
          pending = id;
        } else if (result.status !== 'waiting') {
          return index && result.status === 'empty' ? { status: 'unavailable' } : result;
        }
        await delay(250);
      }
      if (!current || seen.has(previous)) {
        if (!records.length) return { status: 'unavailable' };
        partial = true;
        break;
      }
      // Only open explicit, in-place disclosure controls in search results.
      // Never follow links, submit another form or interact with payment buttons.
      const details = page.locator(
        'main table tbody button[type="button"][aria-expanded="false"][aria-controls], ' +
          'main button.v-expansion-panel-title[type="button"][aria-expanded="false"]',
      );
      const count = await details.count();
      if (count && current.partial) {
        const candidates = await details.elementHandles();
        for (const item of candidates.slice(0, 20)) {
          if (!(await item.isVisible()) || !(await item.isEnabled())) continue;
          const safe = await item.evaluate((el, initial) => {
            const row = el.closest('tr,.v-expansion-panel');
            if (el.closest('form,a') || !row || !row.innerText.trim()) return false;
            const label = (el.getAttribute('aria-label') || el.innerText).trim();
            return (
              !initial.screen.includes(row.innerText.trim()) &&
              (/^(подробнее|детали|толығырақ|раскрыть|expand row)$/i.test(label) ||
                (el.matches('.v-expansion-panel-title') &&
                  /производств|атқару|борышкер|должник/i.test(label)))
            );
          }, baseline);
          if (safe) await item.click({ timeout: 1500 });
        }
        // Wait for the resulting layout, including async detail panels, to settle.
        let settled = '';
        for (let n = 0; n < 16; n++) {
          await delay(250);
          signal.throwIfAborted();
          if (!onForm(page)) return { status: 'unavailable' };
          const expanded = await page.evaluate(readResult, baseline);
          if (expanded.status === 'waiting') {
            settled = '';
            continue;
          }
          if (expanded.status !== 'records') return { status: 'unavailable' };
          if (settled === JSON.stringify(expanded)) {
            current = expanded;
            break;
          }
          settled = JSON.stringify(expanded);
        }
      }
      seen.add(previous);
      records.push(...current.records);
      current.notes.forEach((n) => notes.add(n));
      partial ||= current.partial;
      const next = page.getByRole('button', {
        name: /^(следующая страница|следующая|келесі бет|келесі|next page|go to next page)$/i,
      });
      const buttons = await next.count();
      if (buttons !== 1) {
        if (
          buttons > 1 ||
          (await page.locator('main .v-pagination__next button:enabled, main [rel="next"]').count())
        )
          partial = true;
        break;
      }
      if (!(await next.isEnabled())) break;
      if (index + 1 === maxPages) {
        partial = true;
        break;
      }
      await next.click();
    }
    return { status: 'records', records, notes: [...notes], partial };
  } finally {
    signal.removeEventListener('abort', stop);
    await stop();
  }
}
