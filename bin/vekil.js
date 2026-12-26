#!/usr/bin/env node
'use strict';
/*
 * Yerel vekil: hangi dilde yazılmış olursa olsun, uygulamanın "base URL" ayarını buraya çevirmek yeter.
 *   node bin/vekil.js --hedef https://api.openai.com --port 8787 [--kip siki]
 * Güvenlik: yalnızca bu bilgisayardan erişilir (127.0.0.1), hedef sabittir ve https olmalıdır,
 * anahtar ya da mesaj içeriği hiçbir yere yazılmaz, tarayıcı sayfalarından gelen istekler reddedilir.
 */
const http = require('node:http'), https = require('node:https'), { diyet } = require('../src/engine.js');
const MAX = 32 * 1024 * 1024;

function vekil({ hedef, kip, butce, rapor, istek = https.request }) {
  const base = new URL(hedef); if (base.protocol !== 'https:') throw new Error('Hedef https ile başlamalı.');
  return http.createServer((req, res) => {
    const stop = (code, m) => { if (!res.headersSent) res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }); res.end(m); };
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '') || req.headers.origin || req.headers['sec-fetch-site']) return stop(403, 'Yalnızca yerel uygulamalar kullanabilir.');
    if (!req.url.startsWith('/') || req.url.startsWith('//')) return stop(400, 'Geçersiz yol.');
    const parts = []; let size = 0;
    req.on('error', () => {});
    req.on('data', (c) => { size += c.length; if (size > MAX) { stop(413, 'İstek çok büyük.'); req.destroy(); } else parts.push(c); });
    req.on('end', () => {
      if (size > MAX) return;
      let body = Buffer.concat(parts);
      if (req.method === 'POST' && /json/.test(req.headers['content-type'] || '') && !req.headers['content-encoding']) try {
        const r = diyet(JSON.parse(body.toString('utf8')), { ...(kip && { kip }), ...(butce && { butce }) });
        if (r.sonra < r.once) body = Buffer.from(JSON.stringify(r.govde)); if (rapor && r.once) rapor(r);
      } catch { /* okunamayan gövde olduğu gibi gider */ }
      const headers = { ...req.headers, host: base.host }; delete headers['transfer-encoding']; delete headers.connection; delete headers['content-length'];
      if (body.length || req.method === 'POST') headers['content-length'] = body.length;
      const up = istek({ protocol: base.protocol, hostname: base.hostname, port: base.port || 443, method: req.method, path: base.pathname.replace(/\/$/, '') + req.url, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); r.on('error', () => res.destroy()); });
      up.on('error', () => stop(502, 'Hedefe ulaşılamadı.')); res.on('close', () => up.destroy()); up.end(body);
    });
  });
}
module.exports = { vekil };

if (require.main === module) {
  const { values: v } = require('node:util').parseArgs({ options: { hedef: { type: 'string' }, port: { type: 'string', default: '8787' }, kip: { type: 'string', default: 'guvenli' }, butce: { type: 'string' } } });
  if (!v.hedef || !['guvenli', 'siki'].includes(v.kip)) { console.error('Kullanım: token-diyeti --hedef https://api.openai.com [--port 8787] [--kip guvenli|siki] [--butce 1200]'); process.exit(1); }
  let once = 0, sonra = 0;
  vekil({ hedef: v.hedef, kip: v.kip, butce: Number(v.butce) || undefined, rapor: (r) => { once += r.once; sonra += r.sonra; console.log(`-%${Math.round(r.oran * 100)}  (~${r.once} → ~${r.sonra} token)  toplam kazanç ~${once - sonra}`); } })
    .listen(Number(v.port), '127.0.0.1', () => console.log(`Hazır: http://127.0.0.1:${v.port}  →  ${v.hedef}  (${v.kip} kip)`));
}
