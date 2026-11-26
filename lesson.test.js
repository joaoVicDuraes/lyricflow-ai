import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLrc, activeIndex} from './dist/lesson.js';
test('ordena carimbos repetidos e preserva pausas instrumentais', () => {
  const rows = parseLrc('[ar:Teste]\n[00:08.50][00:02.00]Example\n[00:05.25]');
  assert.deepEqual(rows.map(row => row.start), [2,5.25,8.5]);
  assert.equal(activeIndex(rows, 1), -1);
  assert.equal(rows[activeIndex(rows, 6)].text, '');
  assert.equal(activeIndex(rows, 8.5), 2);
});
