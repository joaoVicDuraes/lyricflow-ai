import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLessonService} from './analysis.js';

const demo = {title:'Demo Song', artist:'Demo Artist', album:'Demo Album', duration:120};

test('envia contexto, rejeita JSON incompleto e reutiliza a explicação após reiniciar', async t => {
  const cacheDir = await mkdtemp(join(tmpdir(),'lyricflow-'));
  t.after(() => rm(cacheDir,{recursive:true,force:true}));
  const card = {sentido:'Um convite.',escuta:'Ouça a sílaba forte.',registro:'Conversa informal.',nivel:'cotidiano',exemplos:['Come along. — Venha junto.','Join us. — Junte-se a nós.']};
  let calls = 0;
  const request = async (url, options) => {
    if (url.includes('lrclib.net')) {
      assert.ok(url.includes('track_name=Demo+Song'));
      return Response.json({syncedLyrics:'[00:00]Before\n[00:02]Come along\n[00:04]After'});
    }
    calls++;
    const context = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
    assert.deepEqual([context.anterior,context.alvo,context.seguinte],['Before','Come along','After']);
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(calls === 1 ? {} : card)}]}}]});
  };
  const service = createLessonService({request,key:'fixture',cacheDir});
  await assert.rejects(service.analyze({track:demo, index:1}), /incompleta/);
  assert.deepEqual(await Promise.all([service.analyze({track:demo, index:1}),service.analyze({track:demo, index:1})]),[card,card]);
  const restarted = createLessonService({request,key:'',cacheDir});
  assert.deepEqual(await restarted.analyze({track:demo, index:1}),card);
  await assert.rejects(restarted.analyze({track:demo, index:0}),/GEMINI_API_KEY/);
  await assert.rejects(service.analyze({track:demo, index:5}),/indisponível/);
  await assert.rejects(service.analyze({track:{title:'', artist:''}, index:0}),/música válida/);
  assert.equal(calls,2);
});
test('usa os textos enviados pelo cliente e não consulta a LRCLIB', async t => {
  const cacheDir = await mkdtemp(join(tmpdir(),'lyricflow-'));
  t.after(() => rm(cacheDir,{recursive:true,force:true}));
  const card = {sentido:'S',escuta:'E',registro:'R',nivel:'cotidiano',exemplos:['A — a','B — b']};
  let lrclibCalls = 0;
  const request = async (url, options) => {
    if (url.includes('lrclib.net')) { lrclibCalls++; return Response.json({syncedLyrics:''}); }
    const ctx = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
    assert.equal(ctx.alvo, 'Come along');
    assert.equal(ctx.anterior, 'Before');
    assert.equal(ctx.seguinte, 'After');
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(card)}]}}]});
  };
  const service = createLessonService({request,key:'fixture',cacheDir});
  // índice alto de propósito: não precisa casar com nenhuma linha do servidor.
  const result = await service.analyze({track:demo, index:999, byStanza:false, target:'Come along', before:'Before', after:'After'});
  assert.deepEqual(result, card);
  assert.equal(lrclibCalls, 0);
});
test('estrofes repetidas reutilizam o mesmo card em disco', async t => {
  const cacheDir = await mkdtemp(join(tmpdir(),'lyricflow-'));
  t.after(() => rm(cacheDir,{recursive:true,force:true}));
  let calls = 0;
  const request = async (url,options) => {
    if (url.includes('lrclib.net')) return Response.json({syncedLyrics:'[00:01]One\n[00:03]Two\n[00:10]One\n[00:12]Two',plainLyrics:'One\nTwo\n\nOne\nTwo'});
    calls++;
    assert.deepEqual(JSON.parse(JSON.parse(options.body).contents[0].parts[0].text).estrofe,['One','Two']);
    const card = {sentido:'A',escuta:'B',registro:'C',nivel:'informal',exemplos:['D','E'],linhas:[{numero:1,sentido:'Um',dica:'Primeiro número.'},{numero:2,sentido:'Dois',dica:'Continua a contagem.'}]};
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(card)}]}}]});
  };
  const service = createLessonService({request,key:'fixture',cacheDir});
  const first = await service.analyze({track:demo, index:0, byStanza:true});
  assert.deepEqual(await service.analyze({track:demo, index:1, byStanza:true}),first);
  assert.equal(calls,1);
});
test('usa fallback /api/search da LRCLIB quando /api/get falha em faixa remasterizada', async t => {
  const cacheDir = await mkdtemp(join(tmpdir(),'lyricflow-'));
  t.after(() => rm(cacheDir,{recursive:true,force:true}));
  const urls = [];
  const request = async url => {
    urls.push(url);
    if (url.includes('/api/get?')) return new Response(null, {status:404});
    if (url.includes('/api/search?')) {
      assert.ok(url.includes('track_name=Demo+Song'));
      assert.ok(url.includes('artist_name=Demo+Artist'));
      return Response.json([
        {trackName:'Demo Song', artistName:'Demo Artist', duration:240, syncedLyrics:'[00:01]Wrong version'},
        {trackName:'Demo Song', artistName:'Demo Artist', duration:121, syncedLyrics:'[00:01]Right version\n[00:04]Second line'}
      ]);
    }
    throw Error('URL inesperada: ' + url);
  };
  const service = createLessonService({request,key:'fixture',cacheDir});
  const rows = await service.getRows({title:'Demo Song (2011 Remaster)', artist:'Demo Artist, Guest', album:'Deluxe', duration:120});
  assert.equal(urls.length, 2);
  assert.deepEqual(rows.map(r => r.text), ['Right version', 'Second line']);
});
test('usa fallbackModel configurável quando o modelo principal retorna 503', async t => {
  const cacheDir = await mkdtemp(join(tmpdir(),'lyricflow-'));
  t.after(() => rm(cacheDir,{recursive:true,force:true}));
  const calledModels = [];
  const card = {sentido:'S',escuta:'E',registro:'R',nivel:'cotidiano',exemplos:['A — a','B — b']};
  const request = async url => {
    calledModels.push(url);
    if (calledModels.length === 1) return new Response(null, {status:503});
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(card)}]}}]});
  };
  const service = createLessonService({request,key:'fixture',model:'primary-model',fallbackModel:'custom-fallback',cacheDir});
  const res = await service.analyze({track:demo, index:0, byStanza:false, target:'Hello world'});
  assert.deepEqual(res, card);
  assert.ok(calledModels[0].includes('primary-model'));
  assert.ok(calledModels[1].includes('custom-fallback'));
});
