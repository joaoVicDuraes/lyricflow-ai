import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assignStanzas, activeIndex, splitLongStanzas} from './dist/lesson.js';
test('respeita estrofes, pausas instrumentais e retorno no tempo', () => {
  const rows = ['One','Two','Three','','Four'].map((text,start)=>({text,start}));
  const marked = assignStanzas(rows,'One\n\nTwo\nThree\n\nFour');
  assert.deepEqual(marked.map(r=>r.stanza),[0,1,1,null,2]);
  assert.deepEqual([0.9,3.5,2.5,-1].map(s=>activeIndex(marked,s)),[0,3,2,-1]);
  assert.deepEqual(assignStanzas(rows).map(r=>r.stanza),[0,0,0,null,1]);
});
test('divide estrofes longas em sub-blocos e renumera em sequência', () => {
  // estrofe 0 com 7 versos, uma pausa, estrofe 1 com 2 versos.
  const rows = [];
  for (let i = 0; i < 7; i++) rows.push({text:'A'+i, start:i, stanza:0});
  rows.push({text:'', start:7, stanza:null});
  rows.push({text:'B0', start:8, stanza:1});
  rows.push({text:'B1', start:9, stanza:1});
  const split = splitLongStanzas(rows, 4);
  // 7 versos → blocos de 4+3 (estrofes 0 e 1); pausa mantém null; estrofe final vira 2.
  assert.deepEqual(split.filter(r=>r.text).map(r=>r.stanza), [0,0,0,0,1,1,1,2,2]);
  assert.equal(split[7].stanza, null);
  assert.deepEqual(split.map(r=>r.start), [0,1,2,3,4,5,6,7,8,9]);
  // nada a dividir quando tudo cabe no limite.
  assert.deepEqual(splitLongStanzas(rows, 10).filter(r=>r.text).map(r=>r.stanza), [0,0,0,0,0,0,0,1,1]);
});
