import type { Language, Statute } from './schema.ts';

export const acts: Record<string, [string, string]> = {
  K940001000_: ['ҚР Азаматтық кодексі (Жалпы бөлім)', 'ГК РК (Общая часть)'],
  K990000409_: ['ҚР Азаматтық кодексі (Ерекше бөлім)', 'ГК РК (Особенная часть)'],
  K1500000377: ['ҚР Азаматтық процестік кодексі', 'ГПК РК'],
  K1400000226: ['ҚР Қылмыстық кодексі', 'УК РК'],
  K1400000231: ['ҚР Қылмыстық-процестік кодексі', 'УПК РК'],
  K1400000235: ['ҚР ӘҚБтК', 'КоАП РК'],
  K2000000350: ['ҚР ӘРПК', 'АППК РК'],
  K1500000414: ['ҚР Еңбек кодексі', 'Трудовой кодекс РК'],
  K1100000518: ['Неке (ерлі-зайыптылық) және отбасы туралы кодекс', 'Кодекс РК о браке (супружестве) и семье'],
  Z100000261_: [
    'Атқарушылық іс жүргізу және сот орындаушыларының мәртебесі туралы',
    'Об исполнительном производстве и статусе судебных исполнителей',
  ],
  Z100000274_: ['Тұтынушылардың құқықтарын қорғау туралы', 'О защите прав потребителей'],
};
type Key = Pick<Statute, 'code' | 'article'>;
const norm = (s: string) => s.replace(/\s+/gu, ' ').trim();
function plain(html: string) {
  return html.replace(/<(script|style|noscript|svg|nav|footer|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(?:br|\/?(?:p|li|h[1-6]|div|tr|section|article))\b[^>]*>/gi, '\n')
    .replace(/<\/(?:span|b|strong)>\s*<(?:span|b|strong)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '').replace(
      /&(?:nbsp|#160|#xa0);/gi,
      ' ',
    )
    .replace(/&quot;/gi, '"').replace(/&amp;/gi, '&').replace(/&(?:ndash|mdash);/gi, '–')
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, s: string) => {
      const n = s[0].toLowerCase() === 'x' ? parseInt(s.slice(1), 16) : Number(s);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    }).split('\n').map(norm).filter(Boolean);
}

const numberPattern = /^(?:Статья\s+(\d{1,4}(?:[-.]\d+)?)|(\d{1,4}(?:[-.]\d+)?)\s*[-–]?\s*бап)(?=[.\s:]|$)/iu;
const editorial = /^(?:Сноска\.|Ескерту\.|Примечание (?:ИЗПИ|РЦПИ)|(?:ЗҚАИ|РҚАО)[- ]|Глава \d|[\d-]+-тарау)/iu;
const change =
  /утратил[аио]? силу|прекратил[ао]? действие|не введ[её]н|не вступил|исключен[ао]?[\s.]|приостановлен|күші[н]? жой|алып тастал|қолданысы тоқтаты|күшіне енбеген|предусматривается|көзделген өзгеріс|енгізу көздел|вступает в силу|вводится в действие|қолданысқа енгізіледі/iu;

export function parseAct(html: string) {
  const lines = plain(html);
  const title = norm(plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '').join(' '));
  const head = lines.slice(0, 90).join('\n').split(/\n(?:Статья 1\.|1-бап\.)/iu)[0];
  const active =
    /(?:^|\n)(?:(?:Кодекс|Закон|Заң|Қаулы|Постановление|Приказ|Бұйрық|Конституция|Статус|Мәртебесі)[: ]*)?(?:Обновл[её]нный|Действующий|Жаңартылған|Қолданыстағы|Действует|Қолданыста)(?:\n|$)/iu
      .test(head) &&
    !/(?:^|\n)(?:(?:Кодекс|Закон|Заң|Қаулы|Постановление|Приказ|Бұйрық|Конституция|Статус|Мәртебесі)[: ]*)?(?:Утративший силу|Утратил[ао]? силу|Күші жойылған|Не введен в действие|Недействующий|Приостановлен|Архивная редакция|Прекративший действие)/iu
      .test(head);
  const revision = head.match(
    /(?:Дата изменения акта|Дата последнего изменения|Актіні өзгерту күні|Редакция от|Соңғы өзгеріс)[^\d]{0,20}(\d{2}\.\d{2}\.\d{4})/iu,
  )?.[1] ?? '';
  const headings = lines.flatMap((line, i) => {
    const m = line.match(numberPattern);
    return m ? [{ i, number: m[1] || m[2] }] : [];
  });
  return {
    title,
    active,
    revision,
    article(n: string) {
      // A table of contents with matching numbers is not article text.
      const matches = headings.flatMap(({ i, number }, j) => {
        if (number !== n) return [];
        const block = lines.slice(i + 1, headings[j + 1]?.i ?? lines.length);
        const stop = block.findIndex((l) => editorial.test(l));
        const body = block.slice(0, stop < 0 ? block.length : stop).join('\n');
        if (body.length < 25 || !/\p{L}/u.test(body)) return [];
        const note = stop < 0 ? '' : block.slice(stop).join(' ');
        const amendmentDates = [...note.matchAll(/(\d{2})\.(\d{2})\.(\d{4})/g)];
        const today = new Date().toISOString().slice(0, 10);
        const future = amendmentDates.some(([, d, m, y]) => y + '-' + m + '-' + d > today);
        const warning = future || change.test(lines[i] + ' ' + body) ||
          /предусматривается|көздел|Приостанов|тоқтатыла|қолданылуы тоқта/iu.test(note) ||
          /предусматривается|көздел/iu.test(lines[i - 1] ?? '');
        return [{ heading: lines[i], body, warning }];
      });
      if (matches.length !== 1) return null;
      return matches[0];
    },
  };
}

async function fetchAct(url: string, signal: AbortSignal) {
  const res = await fetch(url, {
    redirect: 'error',
    signal,
    // A manual lookup from the web app must not send credentials, its URL
    // or a custom cache header that would require a CORS preflight.
    ...(!('document' in globalThis)
      ? { headers: { Accept: 'text/html', 'Cache-Control': 'no-cache' } }
      : { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache', headers: { Accept: 'text/html' } }),
  });
  if (!res.ok || !res.body || !res.headers.get('content-type')?.includes('text/html')) throw Error('source');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let html = '', size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > 14_000_000) {
      await reader.cancel();
      throw Error('large');
    }
    html += decoder.decode(chunk.value, { stream: true });
  }
  return parseAct(html + decoder.decode());
}

export async function lookup(
  keys: Key[],
  language: Language,
  signal: AbortSignal,
  read = fetchAct,
): Promise<Statute[]> {
  const checkedAt = new Date().toISOString();
  const kk = language === 'kk';
  const unique = [...new Map(keys.map((k) => [k.code + '#' + k.article, k])).values()];
  const codes = [...new Set(unique.map((k) => k.code))];
  const output = new Map<string, Statute>();
  // Only public act identifiers are sent. Never forward document contents or model-provided URLs.
  async function load(code: string) {
    if (!/^[A-Z][0-9A-Z_]{7,15}$/.test(code)) throw Error('invalid');
    const url = 'https://adilet.zan.kz/' + (kk ? 'kaz' : 'rus') + '/docs/' + code;
    let act: ReturnType<typeof parseAct> | null = null;
    if (codes.indexOf(code) < 8 && !signal.aborted) {
      try {
        act = await read(url, AbortSignal.any([signal, AbortSignal.timeout(9000)]));
      } catch { /* A network failure must not become a citation. */ }
    }
    const name = act?.title || acts[code]?.[kk ? 0 : 1] || code;
    for (const key of unique.filter((k) => k.code === code)) {
      const a = act?.article(key.article);
      const revision = act?.revision || '';
      const future = revision && revision.split('.').reverse().join('-') > checkedAt.slice(0, 10);
      const status = !act
        ? 'unavailable'
        : !a
        ? 'missing'
        : !act.active || !act.title || future || a.warning || a.body.length > 12000
        ? 'uncertain'
        : 'found';
      output.set(code + '#' + key.article, {
        ...key,
        checkedAt,
        url,
        revision,
        status,
        label: name + (kk ? ', ' + key.article + '-бап' : ', ст. ' + key.article),
        heading: a?.heading || '',
        excerpt: status === 'found' ? a!.body : '',
      });
    }
  }
  // Bound memory when checking several large codes in the same case.
  for (let i = 0; i < codes.length; i += 2) await Promise.all(codes.slice(i, i + 2).map(load));
  return unique.map((k) => output.get(k.code + '#' + k.article)!);
}
