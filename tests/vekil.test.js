'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const { vekil } = require('../bin/vekil.js');
const listen = (s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
const call = (port, o, body) => new Promise((ok, no) => { const q = http.request({ host: '127.0.0.1', port, method: 'POST', ...o }, (r) => { let t = ''; r.on('data', (c) => { t += c; }); r.on('end', () => ok({ kod: r.statusCode, t })); }); q.on('error', no); q.end(body); });

test('vekil gövdeyi küçültür, anahtarı ve akışı korur, dışarıya kapalıdır', async () => {
  const got = [];
  const up = http.createServer((q, s) => { let t = ''; q.on('data', (c) => { t += c; }); q.on('end', () => { got.push({ url: q.url, h: q.headers, t }); s.writeHead(200, { 'content-type': 'text/event-stream' }); s.write('data: 1\n\n'); setTimeout(() => s.end('data: 2\n\n'), 20); }); });
  const upPort = await listen(up);
  const seen = []; const p = vekil({ hedef: 'https://api.ornek.test/v1', istek: (o, cb) => { seen.push(o.hostname); return http.request({ ...o, protocol: 'http:', hostname: '127.0.0.1', port: upPort }, cb); } });
  const port = await listen(p), H = { 'content-type': 'application/json', authorization: 'Bearer gizli' };
  try {
    const body = JSON.stringify({ model: 'm', messages: [{ role: 'tool', content: JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ musteri: 'ığ' + i, durum: 'aktif' }))) }] });
    const r = await call(port, { path: '/chat/completions?x=1', headers: H }, body);
    assert.deepEqual([r.kod, r.t], [200, 'data: 1\n\ndata: 2\n\n']); assert.equal(got[0].url, '/v1/chat/completions?x=1'); assert.equal(got[0].h.authorization, 'Bearer gizli'); assert.equal(got[0].h.host, 'api.ornek.test'); assert.equal(seen[0], 'api.ornek.test');
    assert.ok(got[0].t.length < body.length / 2); assert.equal(JSON.parse(got[0].t).model, 'm'); assert.equal(Number(got[0].h['content-length']), Buffer.byteLength(got[0].t));
    await call(port, { path: '/a', headers: H }, '{bozuk'); assert.equal(got[1].t, '{bozuk');
    assert.equal((await call(port, { path: '/a', headers: { ...H, origin: 'https://kotu.site' } }, '{}')).kod, 403);
    assert.equal((await call(port, { path: '/a', headers: { ...H, host: 'kotu.site' } }, '{}')).kod, 403);
    assert.equal((await call(port, { path: '//kotu.site/a', headers: H }, '{}')).kod, 400);
    assert.equal(got.length, 2); assert.throws(() => vekil({ hedef: 'http://x' }));
  } finally { p.close(); up.close(); p.closeAllConnections(); up.closeAllConnections(); }
});
