'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const D = require('../src/engine.js'), { parse, print, encode, segments, remember, newPast } = D._;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const canon = (v) => v instanceof Map ? new Map([...v].sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, canon(x)])) : Array.isArray(v) ? v.map(canon) : v;
const same = (a, b) => assert.equal(print(canon(parse(a))), print(canon(parse(b))));

test('JSON tablo olur ve birebir geri döner: 3000 rastgele belge', () => {
  const r = rng(7), pick = (a) => a[Math.floor(r() * a.length)];
  const S = ['Migros', 'a,b', '"tırnak"', '', ' boşluk', 'true', 'null', '12', '-3x', '-', '@T1x', '[x', '{', 'satır\nsonu', 'ığüşöç', '€', 'a=b', 'x"y', '\\', '\t', '1e5', 'table 3 rows', '😀', 'a\u2028b'];
  const N = ['0', '-0', '1.50', '12345678901234567890', '1E+3', '0.10', '-7'];
  const scalar = () => { const k = r(); return k < 0.5 ? JSON.stringify(pick(S)) : k < 0.8 ? pick(N) : pick(['true', 'false', 'null']); };
  const K = ['id', 'ad', 'tutar', 'a.b', 'a b', 'true', 'k=v', 'x,y', '__proto__', 'constructor', 'İl', '""'];
  const obj = (d, keys) => '{' + keys.filter(() => r() < 0.93).map((k) => JSON.stringify(k) + ':' + val(d + 1)).join(',') + '}';
  const val = (d) => { const k = r(); if (d > 3 || k < 0.6) return scalar(); if (k < 0.75) return '[' + Array.from({ length: Math.floor(r() * 4) }, () => val(d + 1)).join(',') + ']'; const ks = K.filter(() => r() < 0.4); if (k < 0.85) return obj(d, ks); return '[' + Array.from({ length: 2 + Math.floor(r() * 6) }, () => obj(d, ks)).join(',') + ']'; };
  let tables = 0;
  for (let i = 0; i < 3000; i++) {
    const src = val(0); let e; try { e = encode(parse(src)); } catch { continue; }
    if (/^table|\n@T1 /.test(e)) tables++;
    same(D.coz(e), src);
  }
  assert.ok(tables > 400, 'yeterince tablo denenmeli: ' + tables);
});

test('para ve uzun numaraların yazılışı değişmez', () => {
  const rows = JSON.stringify(Array.from({ length: 9 }, (_, i) => ({ no: 'X' + i, tutar: '~' }))).replace(/"~"/g, '100.10').replace(/"X(\d)"/g, '9007199254740993$1');
  const t = D.metin(rows); assert.match(t, /^table 9 rows/); assert.match(t, /100\.10/); assert.match(t, /90071992547409933/);
  same(D.coz(t), rows);
});

const file = (n, tag) => Array.from({ length: n }, (_, i) => `  const ${tag}${i} = hesapla(${i}, "${tag}-${(i * 7919) % 997}");`).join('\n');
test('aynı dosya ikinci kez gelirse gönderme yapılır, birleştirince asıl metin çıkar', () => {
  const a = file(120, 'x'), b = a.replace('x60 = hesapla(60', 'x60 = yeni(60');
  const r = D.diyet([{ role: 'user', content: 'düzelt' }, { role: 'tool', content: a }, { role: 'tool', content: b }]);
  assert.equal(r.govde[1].content, a);
  assert.match(r.govde[2].content, /lines identical to block #1 above/); assert.match(r.govde[2].content, /x60 = yeni\(60/);
  assert.ok(r.govde[2].content.length < b.length / 8);
  const p = newPast(); remember(a.split('\n'), p);
  assert.equal(segments(b.split('\n'), p).flatMap((s) => s.n ? p.docs[s.d].slice(s.at, s.at + s.n) : s.lines).join('\n'), b);
});

test('sohbet uzayınca eski kısım değişmez: önbellek indirimi korunur', () => {
  const rows = (n, s) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ id: i + s, durum: i % 3 ? 'OK' : 'HATA', tutar: i * 1.5 })), null, 2);
  const log = Array.from({ length: 80 }, (_, i) => `2026-12-26 08:${String(i % 60).padStart(2, '0')}:00 INFO istek ${i} tamam`).join('\n');
  const chat = [{ role: 'system', content: 'kural' }, { role: 'user', content: '8 numaralı işlem neden hata verdi?' }, { role: 'tool', content: rows(60, 0) }, { role: 'assistant', content: 'bakıyorum' }, { role: 'tool', content: log }, { role: 'user', content: 'peki istek 44?' }, { role: 'tool', content: log + '\nson' }, { role: 'tool', content: rows(60, 0) }, { role: 'user', content: file(90, 'y') }];
  for (const kip of ['guvenli', 'siki']) {
    const all = D.diyet(chat, { kip }).govde;
    for (let n = 1; n < chat.length; n++) assert.deepEqual(D.diyet(chat.slice(0, n), { kip }).govde, all.slice(0, n));
  }
});

test('sistem, asistan ve kullanıcının yazdığı düz metin aynen kalır; girdi değişmez', () => {
  const uzun = Array.from({ length: 60 }, (_, i) => `Cümle ${i}:   iki  boşluk ve hata mesajı ${i * 31}.  `).join('\n');
  const chat = [{ role: 'system', content: uzun }, { role: 'assistant', content: uzun }, { role: 'user', content: uzun }], copy = structuredClone(chat);
  assert.deepEqual(D.diyet(chat, { kip: 'siki', butce: 50 }).govde, copy); assert.deepEqual(chat, copy);
});

test('bilinen dört istek biçimi de küçülür, diğer alanlar korunur', () => {
  const J = JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ id: i, kullanici_adi: 'k' + i, durum: 'aktif' })));
  const forms = {
    openai: { model: 'm', temperature: 0, messages: [{ role: 'tool', tool_call_id: 'c1', content: J }] },
    responses: { model: 'm', input: [{ type: 'function_call_output', call_id: 'c1', output: J }, { role: 'user', content: [{ type: 'input_text', text: J.replaceAll('k1', 'z') }] }] },
    anthropic: { model: 'm', max_tokens: 9, system: 's', messages: [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: [{ type: 'text', text: J, cache_control: { type: 'ephemeral' } }] }, { type: 'image', source: { data: 'x' } }] }] },
    gemini: { contents: [{ role: 'user', parts: [{ functionResponse: { name: 'f', response: { rows: JSON.parse(J) } } }] }] },
  };
  for (const [ad, b] of Object.entries(forms)) { const r = D.diyet(b); assert.ok(r.oran > 0.4, ad + ' ' + r.oran); assert.equal(r.govde.model, b.model); }
  const a = D.diyet(forms.anthropic).govde; assert.equal(a.system, 's'); assert.deepEqual(a.messages[0].content[0].content[0].cache_control, { type: 'ephemeral' }); assert.equal(a.messages[0].content[0].tool_use_id, 't'); assert.deepEqual(a.messages[0].content[1], forms.anthropic.messages[0].content[1]);
  assert.equal(D.diyet(forms.openai).govde.messages[0].tool_call_id, 'c1');
});

test('fetch sarmalayıcı: gövdeyi küçültür, başlıkları korur, bozuk gövdeyi olduğu gibi yollar', async () => {
  const seen = []; const f = D.diyetliFetch({}, async (u, i) => { seen.push(i); return 'ok'; });
  const body = JSON.stringify({ messages: [{ role: 'tool', content: JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ sira: i, sehir: 'İzmir' }))) }] });
  assert.equal(await f('https://x', { method: 'POST', headers: { authorization: 'Bearer A', 'content-length': '5' }, body }), 'ok');
  assert.ok(seen[0].body.length < body.length); assert.equal(seen[0].headers.get('authorization'), 'Bearer A'); assert.equal(seen[0].headers.get('content-length'), null);
  const bad = { body: '{"messages": bozuk' }; await f('https://x', bad); assert.equal(seen[1], bad);
  await f('https://x'); assert.equal(seen[2], undefined);
});

test('sıkı kip: sorulan satır ve hatalar kalır, kesilen yer yazılır, bütünü isteyen soruda kesilmez', () => {
  const L = Array.from({ length: 900 }, (_, i) => `Madde ${i}: ${['kargo', 'iade', 'garanti', 'fatura'][i % 4]} koşulu ${i * 13} gün`); L[507] = 'Madde 507: yurt dışı gümrük vergisi alıcıya aittir'; L[700] = 'ERROR: disk dolu';
  const t = L.join('\n'), k = D.metin(t, { kip: 'siki', butce: 300, soru: 'Gümrük vergisini kim öder?' });
  assert.match(k, /gümrük vergisi alıcıya aittir/); assert.match(k, /ERROR: disk dolu/); assert.match(k, /lines cut/); assert.ok(D.estimate(k) < 700);
  assert.equal(D.metin(t, { kip: 'siki', butce: 300, soru: 'Toplam kaç gümrük maddesi var?' }), t);
  assert.equal(D.metin(t, { kip: 'siki', butce: 300, soru: 'zürafa nerede yaşar' }), t);
  assert.equal(D.metin(t, { kip: 'guvenli', soru: 'Gümrük vergisini kim öder?' }), t);
});

test('sıkı kip kaynak kodunu kesmez, tablonun başlığını atmaz', () => {
  const kod = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/engine.js'), 'utf8');
  const k = D.metin(kod, { kip: 'siki', butce: 200, soru: 'estimate fonksiyonu nerede' }); assert.ok(k.split('\n').length >= kod.split('\n').length - 2);
  const py = Array.from({ length: 80 }, (_, i) => `def islem_${i}(x):\n    y = x + ${i}\n    return y`).join('\n'); assert.equal(D.metin(py, { kip: 'siki', butce: 50, soru: 'islem_4 nedir' }), py);
  const rows = (o) => Array.from({ length: 90 }, (_, i) => ({ kod: 'K' + (o + i), sehir: ['Van', 'Bursa', 'Rize'][(i * i) % 3], adet: i * 7 }));
  const t = D.metin(JSON.stringify({ a: rows(0), b: rows(500) }), { kip: 'siki', butce: 200, soru: 'K540 hangi şehirde' });
  assert.match(t, /@T1 table 90 rows\nkod,sehir,adet/); assert.match(t, /@T2 table 90 rows\nkod,sehir,adet/); assert.match(t, /K540,/); assert.match(t, /lines cut/);
});

test('ölçüm senaryolarında cevabı veren bilgi iki kipte de kaybolmaz', () => {
  for (const s of require('../olcum/senaryolar.js')()) for (const kip of ['guvenli', 'siki']) { const t = D.diyet(s.mesajlar, { kip }).govde.map((m) => m.content).join('\n'); for (const k of s.kanit) assert.ok(t.includes(k), `${s.ad} (${kip}): ${k}`); }
});

test('rastgele ve kötü niyetli metinler çökertmez, uzatmaz, takılmaz', () => {
  const r = rng(3), A = ['[', '{', '"', ',', '\n', ' ', 'a', '1', '<div>', '</div>', '<script>', '@T1 ', 'table 2 rows', '\u001b[31m', '\\', ':', '😀', '\u0000'];
  for (let i = 0; i < 1500; i++) { const s = Array.from({ length: Math.floor(r() * 400) }, () => A[Math.floor(r() * A.length)]).join(''); for (const kip of ['guvenli', 'siki']) { const t = D.metin(s, { kip, soru: 'a 1 nedir' }); assert.ok(D.estimate(t) <= D.estimate(s)); } }
  const t0 = performance.now();
  for (const s of ['['.repeat(2e5), '<script>'.repeat(4e4), '<a '.repeat(6e4), '<!--'.repeat(5e4), 'aynı satır\n'.repeat(5e4), '"' + '\\u'.repeat(1e5), '&'.repeat(2e5), ' '.repeat(3e5) + 'x']) D.metin(s, { kip: 'siki', soru: 'satır' });
  assert.ok(performance.now() - t0 < 8000, 'süre ' + (performance.now() - t0));
});
