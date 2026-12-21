// This function runs in the page. Only rendered text from the public result is returned.
// Never return the portal's markup, links, session state or form values.
export function readResult(before, doc = document) {
  const text = (el) => (el?.innerText ?? el?.textContent ?? '').replace(/\u00a0/g, ' ').trim();
  const visible = (el) =>
    !el.closest('[hidden],[aria-hidden="true"]') && (!el.getClientRects || el.getClientRects().length > 0);
  const find = (root, selector) => [...root.querySelectorAll(selector)].filter(visible);
  const normal = (s) => s.replace(/\s+/g, ' ').trim();
  const split = (s) => s.split(/\r?\n/).map(normal).filter(Boolean);
  const main = doc.querySelector('main') || doc.body;
  const screen = split(text(main));
  const messages = find(doc, '[role="status"],[role="alert"],[role="dialog"],.v-snackbar__content').flatMap(
    (el) => split(text(el)),
  );
  if (
    find(doc, 'iframe[src*="captcha" i],[id*="captcha" i],[class*="captcha" i]').length ||
    [...messages, ...screen].some((t) =>
      /captcha|я не робот|робот емес|код с картинки|подтвердите, что вы человек/i.test(t),
    )
  ) {
    return { status: 'challenge' };
  }
  if (
    [...messages, ...screen].some((line) =>
      /access (denied|forbidden)|request (was )?(blocked|rejected)|доступ (запрещ[её]н|ограничен)|қол жеткізуге тыйым салынған|кіруге тыйым салынған/i.test(
        line,
      ),
    )
  )
    return { status: before ? 'unavailable' : 'restricted' };
  if (!before) return { status: 'baseline', screen, messages };
  const extra = screen.filter((line) => !before.screen.includes(line));
  const alerts = messages.filter((line) => !before.messages.includes(line));
  const changed = [...alerts, ...extra];
  if (changed.some((t) => /^(Қате ЖСН|Неверный ИИН|Некорректный ИИН|ИИН неверный|ЖСН қате)[.!]?$/i.test(t))) {
    return { status: 'invalid' };
  }
  if (changed.some((t) => /слишком много запросов|too many requests|лимит запросов|тым көп сұра/i.test(t))) {
    return { status: 'busy' };
  }
  if (
    changed.some((t) =>
      /ошибка (сервера|запроса)|сервис недоступен|сервер қатесі|қате орын алды|временно недоступен/i.test(t),
    )
  ) {
    return { status: 'unavailable' };
  }
  const empty = changed.some((t) =>
    /^(сұрату бойынша табылған жоқ|сұрау бойынша (ештеңе )?табылмады|по (вашему |данному )?запросу (ничего |данных )?не найдено|по запросу (данные |записи )?не найдены)[.!]?$/i.test(
      t,
    ),
  );
  if (find(main, '[role="progressbar"],[aria-busy="true"]').length) return { status: 'waiting' };

  // Keep all columns, including ones added by the registry after deployment.
  const records = [];
  let uncertain = false;
  const covered = new Set();
  const unique = new Set();
  const substantive =
    /исполнител|производств|взыскател|взыскани|сумма долга|запрет на выезд|должник|орындаушы|өндіріп алу|атқару|борышкер|берешек|шығуға шектеу/i;
  function include(el, fields) {
    const parts = split(text(el));
    if (!fields.length || !parts.some((v) => !before.screen.includes(v))) return;
    for (const v of parts) covered.add(v);
    for (const { label, value } of fields) {
      for (const v of [...split(label), ...split(value)]) covered.add(v);
    }
    records.push(fields);
  }
  const tables = find(main, 'table,[role="table"],[role="grid"]').filter(
    (t) => !t.parentElement?.closest('table,[role="table"],[role="grid"]'),
  );
  for (const table of tables) {
    const own = (el) => el.closest('table,[role="table"],[role="grid"]') === table;
    const headers = find(table, 'thead th,[role="columnheader"]')
      .filter(own)
      .map((el) => normal(text(el)));
    const rows = find(table, 'tbody > tr,[role="row"]').filter((el) => own(el) && !el.closest('thead,tfoot'));
    if (!substantive.test(headers.join(' ') + ' ' + text(table))) continue;
    const kv = !headers.length && rows.length > 1 && rows.every((r) => r.children.length === 2);
    const pairs = [];
    const start = records.length;
    for (const row of rows) {
      const cells = [...row.children].filter((c) => c.matches('td,th,[role="cell"],[role="gridcell"]'));
      if (!cells.length || row.querySelector('[role="columnheader"]')) continue;
      if (cells.length === 1 && Number(cells[0].getAttribute('colspan')) > 1) {
        // An expanded row belongs to the preceding case. Never count it as another case.
        const value = text(cells[0]);
        if (records.length > start && value) {
          records.at(-1).push({ label: '', value });
          for (const v of split(value)) covered.add(v);
        } else if (value && !empty) uncertain = true;
        continue;
      }
      if (kv && cells.length === 2) {
        pairs.push({ label: normal(text(cells[0])), value: text(cells[1]) });
        continue;
      }
      const fields = cells
        .map((c, i) => ({ label: headers[i] || c.getAttribute('data-label') || '', value: text(c) }))
        .filter((f) => f.value && !/^(подробнее|толығырақ)$/i.test(f.value));
      if (fields.length >= 2 || substantive.test(text(row))) include(row, fields);
      else if (fields.length && !empty) uncertain = true;
    }
    if (pairs.length) include(table, pairs);
    if (records.length > start) {
      for (const h of headers) covered.add(h);
      for (const h of find(table, 'thead')) for (const line of split(text(h))) covered.add(line);
    }
  }
  if (!records.length) {
    for (const card of find(main, 'dl,.v-expansion-panel,.v-card,article')) {
      if (card.querySelector('input,table,dl,.v-expansion-panel,article') || !substantive.test(text(card)))
        continue;
      const terms = find(card, 'dt');
      const fields = terms.length
        ? terms.map((t) => ({ label: text(t), value: text(t.nextElementSibling) }))
        : split(text(card)).map((v) => ({ label: '', value: v }));
      if (fields.length >= 2) include(card, fields);
    }
  }
  if (empty && !records.length) return { status: 'empty' };
  const notes = [...extra, ...alerts].filter((t) => {
    if (covered.has(t) || unique.has(t)) return false;
    if (
      tables.some(
        (el) =>
          normal(text(el)) &&
          t.endsWith(normal(text(el))) &&
          before.screen.includes(t.slice(0, -normal(text(el)).length).trim()),
      )
    )
      return false;
    unique.add(t);
    return true;
  });
  // A portal layout change must never look like a negative search.
  if (
    !records.length &&
    !empty &&
    notes.some((t) => substantive.test(t)) &&
    notes.length > 1 &&
    notes.some((t) => /(?:№|номер|нөмірі|сумма|сомасы|теңге|₸)/i.test(t)) &&
    notes.some((t) => /[0-9]/.test(t)) &&
    !alerts.length
  ) {
    return {
      status: 'records',
      records: [notes.map((value) => ({ label: '', value }))],
      notes: [],
      partial: true,
    };
  }
  if (!records.length || empty) return { status: empty ? 'unavailable' : 'waiting' };
  const more =
    find(main, '.v-expansion-panel-title[aria-expanded="false"],tbody [aria-expanded="false"]').length > 0 ||
    find(main, 'button,a').some((el) =>
      /^(подробнее|толығырақ|детали|раскрыть)$/i.test(
        normal(text(el) || el.getAttribute('aria-label') || ''),
      ),
    );
  return { status: 'records', records, notes, partial: more || uncertain };
}
