import { strict as assert } from 'node:assert';
import test from 'node:test';
import { extract, review } from '../src/components/bankruptcy/intake/extract.ts';
import {
  chunkSize,
  exchange,
  invitation,
  keypair,
  lifetime,
  openPacket,
  pack,
  seal,
  topic,
  unpack,
  validate,
} from '../src/components/bankruptcy/intake/packet.ts';

const day = '2026-12-18';
const parse = (...pages: string[]) =>
  extract(pages.map((text, i) => ({ file: 0, page: i + 1, text, ocr: false })), day);
test('Russian credit blocks preserve evidence and do not assert qualifying payments or completeness', () => {
  const found = parse(`Ф.И.О. заемщика: Тестов Павел Сергеевич
ИИН: 0000 0012 3456
Кредитор: АО Банк Тест
Остаток задолженности: 1 200 000,50 тенге
Дата заключения договора: 05.03.2024
Дата начала просрочки: 05.01.2025
Дата последнего платежа: 04.01.2025
Дата последнего удержания: 19.05.2025
Кредитор: МФО Пример
Сумма долга: 300 000 ₸
Общая сумма задолженности: 1 500 000,50`);
  const { result, conflicts, mismatch } = review(found, 'Author', day);
  assert.equal(result.client, 'Тестов Павел Сергеевич');
  assert.equal(result.iin, '000000123456');
  assert.equal(result.author, 'Author');
  assert.deepEqual(conflicts, []);
  assert.equal(mismatch, false);
  assert.equal(result.complete, false);
  assert.equal(result.loans.length, 2);
  assert.deepEqual(result.loans.map((x) => x.kind), ['bank', 'mfo']);
  assert.equal(result.loans[0].contract, '2024-03-05');
  assert.equal(result.loans[0].overdue, '2025-01-05');
  assert.equal(result.loans[0].since, '');
  assert.equal(result.loans[0].deduction, '');
  assert.equal(result.loans[1].neverPaid, false);
  const item = found.find((x) => x.field === 'loan')!;
  assert.equal(item.payment, '2025-01-04');
  assert.equal(item.deduction, '2025-05-19');
  assert.match(item.quote, /1 200 000,50/);
});
test('Kazakh markdown table and certificates use page provenance, only explicit social conditions', () => {
  const found = parse(
    `Аты-жөні: Сынақ Дана
ЖСН: 000000123456
| № | Кредитор атауы | Берешек сомасы (₸) | Шарт күні | Соңғы төлем күні |
|---|---|---|---|---|
| 1 | Демо Банк | 400 000 | 24.01.2023 | 2024-01-01 |
| 2 | МҚҰ Үлгі | 200 000 | 30.02.2025 | — |
| 3 | Барлығы | 600 000 | | |`,
    `Айлық табыс: 260 000 теңге
Жұмыс орны: Үлгі ЖШС
Жылжымайтын мүлік объектісі: Пәтер
Соңғы 6 айда АӘК алды: Иә
Халықтың әлеуметтік осал тобына жатады: Жоқ`,
  );
  const { result } = review(found, '', day);
  assert.equal(result.client, 'Сынақ Дана');
  assert.equal(result.loans.length, 2);
  assert.equal(result.loans[1].contract, '');
  assert.equal(result.income, '260000');
  assert.equal(result.holdings[0].item, 'Пәтер');
  assert.equal(result.aid, 'yes');
  assert.equal(result.vulnerable, 'no');
  assert.equal(result.stable, 'unknown');
  assert.equal(result.recordedTotal, '600000');
  assert.equal(found.find((x) => x.field === 'income')?.page, 2);
});
test('No balance from original principal, no property inference from absence, no cross-page joins', () => {
  const facts = parse(
    'БИН: 000000000111\nИИН представителя: 000000000123\nКредитор: Тест Банк\nСумма кредита: 500000',
    'Задолженность: 300 000\nОбъект недвижимости: не зарегистрировано\nПолучатель АСП: да\nКредитор: XYZ\nСумма долга: 200 USD\nКредитор: Test Bank\nСтатус договора: закрыт\nСумма долга: 2000',
  );
  assert.deepEqual(facts, []);
});
test('identity, duplicate loans, date order and inconsistent totals are surfaced', () => {
  const loan =
    'Кредитор: Тест Банк\nСумма долга: 20000\nДата договора: 01.01.2024\nДата начала просрочки: 01.01.2023';
  const x = review(
    parse('ИИН: 000000000123\n' + loan, 'ЖСН: 000000000124\n' + loan + '\nЖалпы берешек: 100000'),
    '',
    day,
  );
  assert.deepEqual(x.conflicts, ['iin', 'loan']);
  assert.ok(x.dates && x.mismatch);
});
const pdf = new File(['%PDF-1.7\nTest-only'], 'example.pdf');
test('only bounded, consented PDF/JPG/PNG packets with matching signatures decode', async () => {
  await assert.rejects(pack([pdf], false));
  await assert.rejects(validate([new File(['%PDF-1.7'], 'key.p12')]));
  await assert.rejects(validate([new File(['bad'], 'fake.pdf')]));
  await assert.rejects(validate(Array(7).fill(pdf)));
  await assert.rejects(validate([new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'big.jpg')]));
  const packet = await pack([pdf, new File([new Uint8Array([255, 216, 255, 1])], 'test.jpg')], true);
  const result = await unpack(packet);
  assert.equal(await result[0].text(), await pdf.text());
  assert.equal(result[1].type, 'image/jpeg');
  await assert.rejects(unpack(packet.slice(0, -2)));
  await assert.rejects(unpack(await new Blob([packet, '!']).arrayBuffer()));
});
test('invite is time bound and does not identify an account or expose receiver key to relay', async () => {
  const receiver = await keypair();
  assert.equal(receiver.secret.extractable, false);
  const now = Date.now(), expires = now + lifetime;
  const link = '#bk1.kk.' + expires + '.' + receiver.id;
  assert.deepEqual(invitation(link, now), { expires, id: receiver.id, lang: 'kk' });
  assert.equal(invitation(link, expires), null);
  assert.equal(invitation(link + 'x', now), null);
  assert.equal((await topic(receiver.id)).includes(receiver.id), false);
});
test('encrypted transport binds direction, offset, count and endpoint. Tampering or link alone cannot read data', async () => {
  const sender = await keypair(), receiver = await keypair(), other = await keypair();
  const key = await exchange(sender.secret, receiver.id, receiver.id);
  const pair = await exchange(receiver.secret, sender.id, receiver.id);
  const stranger = await exchange(other.secret, sender.id, receiver.id);
  const bytes = crypto.getRandomValues(new Uint8Array(64));
  const message = await seal(key, 'data/0/2', bytes.buffer);
  assert.deepEqual(new Uint8Array(await openPacket(pair, 'data/0/2', message)), bytes);
  await assert.rejects(openPacket(stranger, 'data/0/2', message));
  await assert.rejects(openPacket(pair, 'data/1/2', message));
  await assert.rejects(openPacket(pair, 'ack/0/2', message));
  await assert.rejects(
    openPacket(
      pair,
      'data/0/2',
      message.slice(0, 40) + (message[40] === 'A' ? 'B' : 'A') + message.slice(41),
    ),
  );
  const ack = await seal(pair, 'ack/0/2', new ArrayBuffer(0));
  assert.equal((await openPacket(key, 'ack/0/2', ack)).byteLength, 0);
  const full = await seal(key, 'data/0/2', new ArrayBuffer(chunkSize));
  assert.ok(full.length < 175000);
  assert.equal((await openPacket(pair, 'data/0/2', full)).byteLength, chunkSize);
});
test('inline identity and labelled two-column tables stop before closed agreements', () => {
  const r = review(
    parse(`ФИО: Тестова Дана, ИИН: 000000123456
Поставщик информации | АО Банк Тест
Сумма задолженности, тенге | 394 000
Закрытые договоры
Кредитор: МФО Демо
Сумма задолженности: 5000`),
    '',
    day,
  ).result;
  assert.equal(r.iin, '000000123456');
  assert.equal(r.loans.length, 1);
  assert.equal(r.loans[0].amount, '394000');
});
