import { questionFor, resultFor, cautionFor, type Node } from '../src/components/alimony/selection';
import { narrative, expenses } from '../src/components/alimony/narrative';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { makeFonts, paper } from '../src/components/creditRequest/layout';
import {
  initial,
  kinds,
  styles,
  validate,
  makeCase,
  isMinor,
  translate,
  type Kind,
} from '../src/components/alimony/model';
import { buildDocument, requestAmount } from '../src/components/alimony/document';
import { paginate, makePDF, canPrint } from '../src/components/alimony/pdf';

const fonts = makeFonts(
  readFileSync('public/fonts/legal/Regular.ttf'),
  readFileSync('public/fonts/legal/Bold.ttf'),
  readFileSync('public/fonts/report/Regular.ttf'),
  readFileSync('public/fonts/report/Bold.ttf'),
);
const t = translate('kk');
const child = { name: 'Сынақ бала', dob: '2019-02-12' };
function sample(kind: Kind) {
  const d = initial(kind);
  Object.assign(d, {
    date: '2025-12-01',
    court: 'Үлгі соты',
    confirmed: true,
    support: 'none',
    facts: 'Мән-жайлар',
    evidence: 'Анықтама',
    files: ['birth'],
  });
  Object.assign(d.self, {
    name: 'Сынақ Тестқызы',
    dob: '1991-03-02',
    iin: '000000000000',
    address: 'Үлгі қаласы',
  });
  Object.assign(d.cases[0].other, { name: 'Тест Екінші', dob: '1991-02-01', address: 'Үлгі ауылы' });
  Object.assign(d.cases[0], {
    children: [child],
    court: 'Бірінші сот',
    ref: 'TEST-1',
    date: '2021-01-01',
    current: '1/4',
    target: '1/6',
  });
  return d;
}
test('the order uses a single total share and steps it down after each threshold', () => {
  const d = sample('order');
  assert.match(requestAmount(d, t), /1\/4/);
  d.cases[0].children.push({ ...child, name: 'Бала Б' });
  assert.match(requestAmount(d, t), /1\/3.*1\/4/);
  d.cases[0].children.push({ ...child, name: 'Бала В' });
  d.payment = 'fixed';
  d.amount = '999';
  const text = buildDocument(d, 'ru');
  assert.match(text.requests[0], /1\/2.*1\/3.*1\/4/);
  assert.doesNotMatch(text.requests[0], /999|МРП/);
  assert.match(text.basis, /134–136/);
  assert.equal(text.title, 'ЗАЯВЛЕНИЕ');
});
test('unsupported situations, invalid dates and invalid amounts stop progression', () => {
  assert.ok(isMinor('2007-12-02', '2025-12-01'));
  for (const dob of ['2007-12-01', '2030-02-01', '2020-09-31', '']) assert.ok(!isMinor(dob, '2025-12-01'));
  const d = sample('claim');
  d.payment = 'mixed';
  for (const amount of ['-10', '0', '0,00', '1.2.3', '2.125']) {
    d.amount = amount;
    assert.ok(validate(d, t, 'facts'));
  }
  d.amount = '15.5';
  assert.equal(validate(d, t, 'facts'), '');
  assert.match(buildDocument(d, 'kk').requests[0], /1\/4.*15,5 АЕК/);
  d.payment = 'fixed';
  assert.doesNotMatch(buildDocument(d, 'ru').requests[0], /1\/4/);
  d.confirmed = false;
  assert.ok(validate(d, t, 'facts'));
  d.self.iin = '123';
  assert.ok(validate(d, t, 'people'));
});
test('each change keeps the right child, court and payment with its respondent', () => {
  const d = sample('change');
  d.role = 'payer';
  d.direction = 'down';
  const second = makeCase();
  Object.assign(second, {
    children: [{ ...child, name: 'Бала Б' }],
    court: 'Екінші сот',
    ref: 'Т-2',
    date: '2023-01-02',
    current: '20 АЕК',
    target: '15 АЕК',
  });
  second.other.name = 'Қосымша';
  second.other.address = 'Ауыл';
  d.cases.push(second);
  assert.equal(validate(d, t, 'people'), '');
  const doc = buildDocument(d, 'kk');
  assert.match(doc.body[2], /Екінші сот.*Қосымша.*Бала Б.*20 АЕК/);
  assert.equal(doc.requests.length, 2);
  assert.match(doc.requests[1], /Қосымша.*Т-2.*азайтуды.*15 АЕК/);
  assert.doesNotMatch(doc.requests[0], /Қосымша|15 АЕК/);
  second.target = second.current;
  assert.ok(validate(d, t, 'people'));
});
test('paternity requests reflect only selected evidence and do not claim prior payments', () => {
  const d = sample('paternity');
  let doc = buildDocument(d, 'ru');
  assert.match(doc.requests[0], /Установить отцовство/);
  assert.doesNotMatch(doc.requests.join(' '), /экспертизу|свидетелей|прошедш/);
  assert.match(doc.requests[1], /со дня обращения/);
  d.dna = true;
  d.witnesses = 'Куә А';
  doc = buildDocument(d, 'kk');
  assert.match(doc.requests.join(' '), /сараптама.*Куә А/);
  assert.match(doc.basis, /48,.*148–149/);
});
test('blank and filled forms cover each language and design, with only selected attachments', async () => {
  for (const kind of kinds) {
    const d = sample(kind);
    assert.equal(validate(d, t, 'people'), '');
    assert.equal(validate(d, t, 'facts'), '');
    d.additionalFiles = 'A\nB';
    for (const lang of ['ru', 'kk'] as const)
      for (const blank of [false, true]) {
        const doc = buildDocument(d, lang, blank);
        if (blank) assert.doesNotMatch(JSON.stringify(doc), /Сынақ|Үлгі|000000000000|01.12.2025|Тест|2019/);
        else assert.deepEqual(doc.files.slice(1), ['A', 'B']);
        for (const style of styles) {
          const sheets = paginate(doc, style, fonts);
          assert.ok(canPrint(sheets, fonts));
          assert.ok(sheets[sheets.length - 1].signature);
          for (const page of sheets)
            for (const l of page.lines)
              assert.ok(l.x >= 0 && l.x + l.length <= paper.width && l.y > 0 && l.y < paper.height, l.text);
          if (!blank && kind === 'order') {
            const pdf = await PDFDocument.load(await makePDF(sheets, fonts, doc.title, null));
            assert.equal(pdf.getPageCount(), sheets.length);
          }
        }
      }
  }
});
test('long narratives and unbroken strings paginate, unsupported glyphs are flagged', () => {
  const d = sample('paternity');
  d.facts = 'ӘбӨң'.repeat(530) + ' TERMINUS';
  d.self.name = 'Әлия '.repeat(43);
  for (const style of styles) {
    const sheets = paginate(buildDocument(d, 'kk'), style, fonts);
    assert.ok(sheets.length > 1);
    assert.equal(sheets.filter((s) => s.signature).length, 1);
    assert.ok(sheets.flatMap((p) => p.lines).some((l) => l.text.includes('TERMINUS')));
    for (const p of sheets)
      for (const l of p.lines) assert.ok(l.x + l.length <= paper.width - 50 && l.y < paper.height);
  }
  d.facts = '🙌';
  assert.ok(!canPrint(paginate(buildDocument(d, 'kk'), 'standard', fonts), fonts));
});

test('the template picker terminates in one bilingual outcome for every path', () => {
  const reached = new Set<Node>();
  const walk = (node: Node, depth: number) => {
    assert.ok(depth < 5);
    for (const tr of [t, translate('ru')]) {
      const options = [questionFor(node, tr), resultFor(node), cautionFor(node, tr)].filter(Boolean);
      assert.equal(options.length, 1);
    }
    reached.add(node);
    const q = questionFor(node, t);
    if (q) for (const [next] of q.answers) walk(next, depth + 1);
  };
  walk('start', 0);
  for (const id of kinds) assert.ok(reached.has(id));
  for (const id of [
    'debt',
    'agreement',
    'dead',
    'record',
    'adult',
    'past',
    'review',
    'changeProof',
  ] as const) {
    assert.ok(reached.has(id));
    assert.ok(cautionFor(id, t));
    assert.equal(resultFor(id), undefined);
  }
  assert.equal(resultFor('fixed')?.payment, 'fixed');
  assert.equal(resultFor('mixed')?.payment, 'mixed');
  assert.equal(resultFor('cancelled')?.kind, 'claim');
});

test('all four documents can be generated from short answers without hand-written legal paragraphs', () => {
  const cases = { order: 'everyday', claim: 'unsteady', change: 'childCosts', paternity: 'together' };
  for (const kind of kinds) {
    const d = sample(kind);
    d.facts = '';
    d.evidence = '';
    d.reasons = [cases[kind]];
    d.proofs = ['bank'];
    for (const lang of ['kk', 'ru'] as const) {
      const tr = translate(lang);
      assert.equal(validate(d, tr, 'facts'), '');
      const auto = narrative(d, tr);
      const doc = buildDocument(d, lang);
      assert.ok(auto.facts && doc.body.includes(auto.facts));
      assert.ok(auto.proof && doc.body.includes(auto.proof));
      assert.notEqual(auto.facts, narrative(d, translate(lang === 'kk' ? 'ru' : 'kk')).facts);
      assert.doesNotMatch(doc.files.join(' '), /банковские выписки|банк үзінділері/);
      assert.doesNotMatch(buildDocument(d, lang, true).body.join(' '), /банковские выписки|банк үзінділері/);
      for (const s of styles) assert.ok(canPrint(paginate(doc, s, fonts), fonts));
    }
  }
});
test('the monthly expense sum is distinct from the support request and excludes invalid entries', () => {
  const d = sample('claim');
  d.payment = 'fixed';
  d.amount = '12';
  d.costs = { food: '30 000', study: '13250', health: '2600', other: '0' };
  const calc = expenses(d, t);
  assert.equal(calc.total, 45850);
  const kk = buildDocument(d, 'kk'),
    ru = buildDocument(d, 'ru');
  assert.match(kk.body.join(' '), /Барлығы — 45 850 тг/);
  assert.match(ru.body.join(' '), /Всего — 45 850 тг/);
  assert.match(ru.requests[0], /12 МРП/);
  assert.doesNotMatch(ru.requests[0], /45 850/);
  assert.doesNotMatch(JSON.stringify(buildDocument(d, 'kk', true)), /45 850/);
  for (const s of ['-3', 'NaN', '323,44', '1e3', 'бес']) {
    d.costs.other = s;
    assert.ok(validate(d, t, 'facts'));
    assert.equal(expenses(d, t).text, '');
  }
});
test('deselected and inapplicable details never leak into a document', () => {
  const d = sample('claim');
  d.reasons = ['cancelled', 'shortfall'];
  d.cancelledOn = '2023-03-06';
  d.cancelledRef = '№ AA-9';
  assert.match(narrative(d, t).facts, /06.03.2023, № AA-9/);
  assert.doesNotMatch(narrative(d, t).facts, /жеткіліксіз/);
  d.cancelledOn = '2080-11-05';
  assert.ok(validate(d, t, 'facts'));
  d.reasons = [];
  assert.equal(validate(d, t, 'facts'), '');
  assert.equal(narrative(d, t).facts, '');
  const c = sample('change');
  c.reasons = ['orders'];
  c.role = 'recipient';
  assert.equal(narrative(c, t).facts, '');
  const p = sample('paternity');
  p.reasons = ['relationship'];
  p.relationshipFrom = '2018-05-22';
  p.relationshipUntil = '2017-03-10';
  assert.ok(validate(p, t, 'facts'));
  p.relationshipUntil = '2018-12-01';
  assert.equal(validate(p, t, 'facts'), '');
  assert.match(narrative(p, t).facts, /22.05.2018.*01.12.2018/);
  p.reasons = [];
  assert.equal(narrative(p, t).facts, '');
});
test('no case details are asserted by default and manual input is still supported', () => {
  const d = sample('change');
  d.facts = '';
  d.evidence = '';
  assert.ok(validate(d, t, 'facts'));
  d.reasons = ['less'];
  assert.ok(validate(d, t, 'facts'));
  d.evidence = 'Сот актісі';
  assert.equal(validate(d, t, 'facts'), '');
  d.facts = 'Қосымша мән-жайлар';
  d.reasons = [];
  assert.equal(validate(d, t, 'facts'), '');
  assert.deepEqual(narrative(d, t).facts, '');
  const order = sample('order');
  order.support = 'other';
  order.facts = '';
  order.reasons = ['asked'];
  assert.ok(validate(order, t, 'facts'));
});
