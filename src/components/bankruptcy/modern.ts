import { type PDFFont, type PDFPage, rgb } from 'pdf-lib';
import { type Answer, printDate, tenge } from './assessment';
import type { Summary } from './content';

export const color = (hex: string) =>
  rgb(...[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]);
export const navy = '10284A', azure = '155ADF', quiet = '4F6580', line = 'D7E2F0';
const white = 'FFFFFF';
const tones = { yes: '00765B', no: '8F3347', unknown: '915311' };
const shades = { yes: 'D8F5E9', no: 'FCE7EC', unknown: 'FFF1D9' };

type Drawing = {
  page: PDFPage;
  serif: PDFFont;
  logo: (inverted: boolean) => void;
  measure: (value: string, size: number, bold?: boolean) => number;
  text: (
    s: string,
    x: number,
    top: number,
    size: number,
    fill: string,
    bold?: boolean,
    right?: boolean,
  ) => void;
  box: (x: number, top: number, w: number, h: number, fill: string) => void;
  wrap: (value: string, width: number, size: number, bold?: boolean) => string[];
};

function headline({ r, t }: Summary) {
  if (r.overall === 'unknown') {
    return t('Қосымша мәлімет қажет', 'Нужны дополнительные сведения', 'More information is needed');
  }
  if (r.overall === 'no') {
    return t(
      'Банкроттық талаптарына сай келмейді',
      'Условия банкротства не выполнены',
      'Bankruptcy criteria are not met',
    );
  }
  if (r.court === r.outside) {
    return t('Екі рәсімге де сай келеді', 'Подходят обе процедуры', 'Both bankruptcy routes qualify');
  }
  return r.court === 'yes'
    ? t(
      'Сот арқылы банкроттық талаптарына сай келеді',
      'Подходит судебное банкротство',
      'Meets judicial bankruptcy criteria',
    )
    : t(
      'Соттан тыс банкроттық талаптарына сай келеді',
      'Подходит внесудебное банкротство',
      'Meets out-of-court bankruptcy criteria',
    );
}

// The decorative background has no text or case data. All labels and figures are selectable.
export function modernCover(s: Summary, id: string, draw: Drawing) {
  const { page, serif, logo, measure, text, box, wrap } = draw;
  const { l, data, day, t, r } = s;
  const { width: W, height: H } = page.getSize(), L = 39, R = W - L, A = R - L;
  function fit(value: string, size: number, width: number) {
    return Math.min(size, width * size / Math.max(1, measure(value, size, true)));
  }
  function badge(x: number, y: number, radius: number, state: Answer) {
    page.drawCircle({ x, y: H - y, size: radius, color: color(shades[state]) });
    const path = state === 'yes'
      ? 'M-5 0 L-1 4 L6 -4'
      : state === 'no'
      ? 'M-4 -4 L4 4 M-4 4 L4 -4'
      : 'M0 -5 V1 M0 3 V5';
    page.drawSvgPath(path, {
      x,
      y: H - y,
      scale: radius / 12,
      borderColor: color(tones[state]),
      borderWidth: 2,
    });
  }
  function rounded(x: number, y: number, w: number, h: number, rad: number, fill: string) {
    const p = 'M' + rad + ' 0 H' + (w - rad) + ' Q' + w + ' 0 ' + w + ' ' + rad + ' V' + (h - rad) + ' Q' +
      w + ' ' + h + ' ' + (w - rad) + ' ' + h +
      ' H' + rad + ' Q0 ' + h + ' 0 ' + (h - rad) + ' V' + rad + ' Q0 0 ' + rad + ' 0Z';
    page.drawSvgPath(p, { x, y: H - y, color: color(fill) });
  }
  logo(true);
  text(printDate(day), R, 29, 10, white, true, true);
  text(t('ҚАРЖЫЛЫҚ ТАЛДАУ', 'ФИНАНСОВЫЙ АНАЛИЗ', 'FINANCIAL ASSESSMENT'), L, 69, 9.2, 'C0DDFF', true);
  const title = [
    t('Жеке тұлғаның', 'Банкротство', 'Personal'),
    t('банкроттығы', 'физического лица', 'bankruptcy'),
  ];
  const titleSize = Math.min(33, ...title.map((v) => 271 / serif.widthOfTextAtSize(v, 1)));
  title.forEach((v, i) =>
    page.drawText(v, { font: serif, size: titleSize, x: L, y: H - 121 - i * 39, color: color(white) })
  );

  rounded(L - 4, 194, A + 8, 80, 9, 'E2EBF8');
  rounded(L - 4, 191, A + 8, 80, 9, white);
  page.drawCircle({ x: L + 28, y: H - 231, size: 16, color: color('E8F1FF') });
  page.drawCircle({ x: L + 28, y: H - 227, size: 4, borderColor: color(azure), borderWidth: 1.4 });
  page.drawSvgPath('M-7 6 C-7 -1 7 -1 7 6', {
    x: L + 28,
    y: H - 231,
    borderColor: color(azure),
    borderWidth: 1.4,
  });
  const nameWidth = id ? 264 : A - 75;
  let nameSize = 15, lines = wrap(data.client, nameWidth, nameSize, true);
  while (lines.length > 2 && nameSize > 8) lines = wrap(data.client, nameWidth, --nameSize, true);
  text(t('КЛИЕНТТІҢ АТЫ-ЖӨНІ', 'ФИО КЛИЕНТА', 'CLIENT NAME'), L + 56, 206, 8.8, quiet, true);
  const step = nameSize * 1.17;
  lines.forEach((v, i) =>
    text(v, L + 56, 241 - lines.length * step / 2 + i * step - 5, nameSize, navy, true)
  );
  if (id) {
    box(371, 208, .9, 46, line);
    text(t('ЖСН', 'ИИН', 'IIN'), 393, 206, 8.8, quiet, true);
    text(id, 393, 226, fit(id, 15, 150), navy, true);
    if (id.startsWith('•')) {
      page.drawSvgPath('M2 6 V4 C2 -1 10 -1 10 4 V6 M0 6 H12 V15 H0Z M6 9 V12', {
        x: R - 30,
        y: H - 205,
        borderColor: color(azure),
        borderWidth: 1.2,
      });
    }
  }
  badge(L + 17, 315, 17, r.overall);
  text(l.preliminary.toUpperCase(), L + 46, 296, 8.8, tones[r.overall], true);
  const verdict = headline(s);
  text(verdict, L + 46, 310, fit(verdict, 19, A - 46), navy, true);

  const debt = r.debt ? tenge(r.debt) : '—';
  const diff = r.debt && r.threshold ? r.debt - r.threshold : null;
  const above = diff !== null && diff > 0;
  const extra = above ? '+' + tenge(diff) : s.limit;
  rounded(L, 355, A, 130, 10, 'F1F6FF');
  text(l.sum.toUpperCase(), L + 17, 372, 8.6, quiet, true);
  text(
    (above ? t('Шектен асқан сома', 'Сверх порога', 'Over the limit') : l.threshold).toUpperCase(),
    R - 17,
    372,
    8.6,
    quiet,
    true,
    true,
  );
  text(debt, L + 17, 389, fit(debt, 23, A / 2 - 25), navy, true);
  text(extra, R - 17, 394, fit(extra, 16, A / 2 - 24), azure, true, true);
  const width = A - 36;
  rounded(L + 18, 428, width, 9, 4, 'B9D1FE');
  if (r.debt && r.threshold) {
    const fraction = Math.min(r.threshold, r.debt) / Math.max(r.debt, r.threshold);
    const bar = width * fraction;
    if (bar > 0) rounded(L + 18, 428, bar, 9, Math.min(bar / 2, 4), azure);
  }
  text(above ? l.threshold : t('Шарттар саны', 'Количество договоров', 'Agreements'), L + 18, 452, 10, quiet);
  const value = above ? s.limit : String(data.loans.length);
  text(value, R - 18, 452, fit(value, 11, 230), navy, true, true);

  text(t('Рәсімдерді салыстыру', 'Сравнение процедур', 'Compare procedures'), L, 511, 15, navy, true);
  box(L, 539, A, 1, navy);
  const sorted = [...s.paths].sort((a, b) => Number(b[1] === 'yes') - Number(a[1] === 'yes'));
  sorted.forEach(([name, state, description], i) => {
    const y = 540 + i * 61;
    text(name, L, y + 9, fit(name, 11.3, 342), navy, true);
    const reason = wrap(description, 345, 9.3);
    // Long explanations are repeated in full with the assessment table.
    const detail = reason.length <= 2 ? reason : [
      t(
        'Толық негіздеме есепте берілген.',
        'Подробности приведены в отчёте.',
        'See the detailed assessment.',
      ),
    ];
    detail.forEach((v, j) => text(v, L, y + 26 + j * 12, 9.3, quiet));
    badge(R - 141, y + 29, 8, state);
    text(l.decision[state], R - 126, y + 22, fit(l.decision[state], 10.2, 125), tones[state], true);
    box(L, y + 60, A, .7, line);
  });
  wrap(l.warning, A, 9.6).forEach((v, j) => text(v, L, 740 + j * 13.5, 9.6, quiet));
}
