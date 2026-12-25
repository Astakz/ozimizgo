import { test } from 'node:test';
import assert from 'node:assert/strict';
import { email, laws, sections } from '../src/terms/agreement.ts';

test('the public agreement keeps incoming links and consistent translations', () => {
  const ids = new Set(sections.map((section) => section.id));
  assert.equal(ids.size, sections.length);
  for (const id of ['contact', 'signing', 'ai', 'data']) assert.ok(ids.has(id));
  for (const { title, clauses } of sections) {
    assert.ok(clauses.length);
    for (const value of [title, ...clauses]) {
      assert.ok(value.kk.trim() && value.ru.trim() && value.en.trim());
      assert.notEqual(value.kk, value.ru);
    }
  }
  assert.equal(sections.find((s) => s.id === 'contact')?.title.ru, 'Контактная информация');
  assert.equal(email, 'ozimizgo.support@gmail.com');
  assert.equal(new Set(laws.map((law) => law.id)).size, laws.length);
});
