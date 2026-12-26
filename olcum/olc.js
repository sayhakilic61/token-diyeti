'use strict';
/* Gerçek bir tokenlaştırıcıyla ölçer:  npm i --no-save gpt-tokenizer && node olcum/olc.js */
const D = require('../src/engine.js'), senaryolar = require('./senaryolar.js');
const { encode } = require('gpt-tokenizer/encoding/o200k_base');
const all = (m) => m.map((x) => x.content).join('\n'), n = (m) => m.reduce((s, x) => s + encode(x.content).length + 4, 0);
const tr = (x) => x.toLocaleString('tr'), yuz = (x) => '%' + Math.round(x * 100);
const S = [0, 0, 0]; let kaybolan = 0, sapma = [];
console.log('| Kullanım | Önce | Güvenli kip | Sıkı kip | Kanıt duruyor mu? |\n|---|--:|--:|--:|:-:|');
for (const s of senaryolar()) {
  const o = [s.mesajlar, ...['guvenli', 'siki'].map((kip) => D.diyet(s.mesajlar, { kip }).govde)], t = o.map(n);
  const ok = o.slice(1).map((m) => s.kanit.every((k) => all(m).includes(k))); if (ok.includes(false)) kaybolan++;
  t.forEach((x, i) => { S[i] += x; }); for (const m of o) sapma.push(Math.abs(D.estimate(all(m)) / encode(all(m)).length - 1));
  console.log(`| ${s.ad} | ${tr(t[0])} | ${tr(t[1])} (${yuz(1 - t[1] / t[0])}) | ${tr(t[2])} (${yuz(1 - t[2] / t[0])}) | ${ok.every(Boolean) ? 'Evet' : 'HAYIR'} |`);
}
console.log(`| **Toplam** | ${tr(S[0])} | ${tr(S[1])} (**${yuz(1 - S[1] / S[0])}**) | ${tr(S[2])} (**${yuz(1 - S[2] / S[0])}**) | |`);
console.log(`\nYaklaşık sayacın gerçek sayaçtan sapması: ortalama ${yuz(sapma.reduce((a, b) => a + b) / sapma.length)}, en çok ${yuz(Math.max(...sapma))}`);
process.exitCode = kaybolan ? 1 : 0;
