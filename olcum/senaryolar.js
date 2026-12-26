'use strict';
/* Ölçüm senaryoları. Veriler uydurmadır, tohumlu üretilir; kod asistanı senaryosu bu deponun kendi dosyalarını okur.
   Her senaryoda "kanit": cevabı vermek için gereken bilgi. Küçültmeden sonra hâlâ metinde olmalı. */
const fs = require('node:fs'), path = require('node:path');
let a = 42; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (x) => x[Math.floor(r() * x.length)], hex = (n) => Array.from({ length: n }, () => pick('0123456789abcdef')).join(''), two = (n) => String(n).padStart(2, '0');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sys = (s) => ({ role: 'system', content: s }), user = (s) => ({ role: 'user', content: s }), bot = (s) => ({ role: 'assistant', content: s }), tool = (s) => ({ role: 'tool', tool_call_id: 'c', content: s });

function api() {
  const rows = (n, o) => Array.from({ length: n }, (_, i) => ({ id: `ORD-${10482 + o + i}`, customer: { id: 4000 + Math.floor(r() * 900), name: pick(['Ayşe Demir', 'Mehmet Kaya', 'Elif Şahin', 'Can Yıldız', 'Zeynep Arslan']), segment: pick(['bireysel', 'kurumsal']) }, status: pick(['shipped', 'pending', 'delivered', 'cancelled']), currency: 'TRY', amount: (r() * 4000).toFixed(2), item_count: 1 + Math.floor(r() * 7), created_at: `2026-12-${two(1 + (i % 24))}T${two(i % 24)}:15:00Z`, warehouse: 'IST-02', is_test: false }));
  const s = (n, o) => JSON.stringify({ page: 1 + o / n, per_page: n, data: rows(n, o) }, null, 2), one = s(60, 0), two_ = s(60, 60);
  const c = JSON.parse(two_).data[17];
  return { ad: 'Veritabanı / API ajanı', kanit: [c.id, c.amount, c.customer.name], mesajlar: [sys('Sipariş destek asistanısın. Yalnızca araçlardan gelen bilgiyle cevap ver.'), user(`${c.id} numaralı sipariş kimin ve tutarı ne?`), bot('Siparişlere bakıyorum.'), tool(one), bot('İlk sayfada yok, ikinci sayfaya geçiyorum.'), tool(two_)] };
}
function kod() {
  const f = read('src/engine.js'), g = f.replace('const MINRUN = 6;', 'const MINRUN = 8;'), t = read('tests/engine.test.js');
  const run = (ok) => Array.from({ length: 9 }, (_, i) => `${ok || i !== 4 ? 'ok' : 'not ok'} ${i + 1} - test ${i + 1}\n  ---\n  duration_ms: ${(r() * 90).toFixed(3)}\n  ...`).join('\n');
  return { ad: 'Kod asistanı (dosya oku, düzelt, yeniden oku)', kanit: ['const MINRUN = 8;', 'not ok 5'], mesajlar: [sys('Kod asistanısın. Önce dosyayı oku, sonra değiştir, sonra testi çalıştır.'), user('Kısa tekrarları görmezden gel, eşiği 8 satır yap.'), bot('Dosyayı okuyorum.'), tool(f), bot('Testlere bakıyorum.'), tool(t), bot('Değiştirdim, kontrol için yeniden okuyorum.'), tool(g), bot('Testi çalıştırıyorum.'), tool(run(false)), bot('Bir test kaldı, dosyaya yeniden bakıyorum.'), tool(g), tool(t)] };
}
function log() {
  const L = []; for (let i = 0; i < 900; i++) { const at = `2026-12-26T0${3 + Math.floor(i / 300)}:${two(Math.floor(i / 5) % 60)}:${two((i * 12) % 60)}.${100 + Math.floor(r() * 899)}Z`; const k = r();
    L.push(i === 611 ? `${at} ERROR [settlement] batch 8841 failed: connection pool exhausted (max=20) host=db-02` : k < 0.5 ? `${at} INFO  [http] GET /api/v1/orders/${Math.floor(r() * 9e5)} 200 ${Math.floor(r() * 90)}ms trace=${hex(16)}` : k < 0.8 ? `${at} DEBUG [pool] acquired connection ${Math.floor(r() * 20)} in ${Math.floor(r() * 9)}ms` : k < 0.99 ? `${at} INFO  [queue] message ${hex(12)} consumed from payments.settled` : `${at} WARN  [pool] ${15 + Math.floor(r() * 5)} of 20 connections in use`); }
  return { ad: 'Günlük (log) inceleme', kanit: ['batch 8841 failed: connection pool exhausted (max=20) host=db-02'], mesajlar: [sys('Nöbetçi mühendisin yardımcısısın.'), user('Gece settlement neden durdu?'), tool(L.join('\n'))] };
}
function web() {
  const page = (h, ps) => `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>${h}</title><style>${'.c{margin:0 auto;padding:12px;display:flex}'.repeat(20)}</style><script>${'window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}'.repeat(12)}</script></head><body class="page page--article"><nav class="site-nav"><ul>${['Ana sayfa', 'Haberler', 'İletişim', 'Hakkımızda', 'Arşiv'].map((x, i) => `<li class="site-nav__item"><a class="site-nav__link" href="/k/${i}">${x}</a></li>`).join('')}</ul></nav><article class="article article--wide"><h1 class="article__title">${h}</h1>${ps.map((p) => `<p class="article__paragraph" data-track="scroll" style="line-height:1.6">${p}</p>`).join('\n')}</article><footer class="footer"><div class="footer__col"><a href="/gizlilik">Gizlilik</a></div></footer></body></html>`;
  const p = (k) => Array.from({ length: 14 }, (_, i) => `${k} hakkında ${i + 1}. bölüm: ölçümler ${20 + i * 3} farklı noktada yapıldı, sonuçlar mevsime ve bakıma göre değişti. Uzmanlar düzenli kontrol öneriyor.`);
  const b = p('Isı pompası'); b[6] = 'Isı pompasının verimi dış sıcaklık eksi 7 derecenin altına inince belirgin biçimde düşer.';
  return { ad: 'Web araştırması (HTML sayfalar)', kanit: ['eksi 7 derecenin altına inince'], mesajlar: [sys('Araştırma asistanısın.'), user('Isı pompasının verimi hangi dış sıcaklıkta düşer?'), tool(page('Güneş paneli bakımı', p('Güneş paneli'))), tool(page('Isı pompası rehberi', b))] };
}
function belge() {
  const K = ['yıllık izin', 'uzaktan çalışma', 'seyahat avansı', 'eğitim desteği', 'servis kullanımı', 'yemek kartı', 'bilgi güvenliği', 'fazla mesai'], E = ['Başvuru bir üst yöneticiye yazılı yapılır.', 'Onay süresi en çok beş iş günüdür.', 'Belgeler on yıl saklanır.', 'İtirazlar insan kaynaklarına iletilir.', 'Koşullar her ocak ayında gözden geçirilir.', 'Geçici personel için ayrı çizelge uygulanır.'];
  const L = []; for (let m = 1; m <= 260; m++) { L.push(m === 173 ? `Madde ${m}. Yurt dışı seyahat avansı kapanışı dönüşten sonra on dört gün içinde yapılır; gecikirse tutar maaştan kesilir.` : `Madde ${m}. Konu: ${K[m % 8]}. ${pick(E)} ${pick(E)} Bu madde ${2015 + (m % 11)} yılında yürürlüğe girmiştir.`); }
  return { ad: 'Uzun belgeye soru sorma', kanit: ['on dört gün içinde yapılır; gecikirse tutar maaştan kesilir'], mesajlar: [sys('Yönetmelik asistanısın. Madde numarasıyla cevap ver.'), user('Yurt dışı avansı kapanışı için sürem ne?'), tool(L.join('\n'))] };
}
function hesap() {
  const rows = Array.from({ length: 150 }, (_, i) => ({ tarih: `2026-11-${two(1 + (i % 30))}`, sube: pick(['Kadıköy', 'Beşiktaş', 'Üsküdar']), kategori: pick(['kira', 'elektrik', 'personel', 'kargo']), tutar: +(r() * 9000).toFixed(2) }));
  return { ad: 'Tablo üzerinde toplam alma', kanit: rows.map((x) => String(x.tutar)), mesajlar: [sys('Finans asistanısın.'), user('Kasımda şube bazında toplam gider ne?'), tool(JSON.stringify(rows, null, 2))] };
}
function sohbet() {
  return { ad: 'Düz sohbet ve metin yazdırma', kanit: ['doğum günü'], mesajlar: [sys('Yardımsever bir asistansın.'), user('Annemin doğum günü için kısa ve içten bir mesaj yazar mısın? Bahçeyle uğraşmayı çok sever.'), bot('Elbette. "Bahçendeki her çiçek senin emeğini anlatıyor. İyi ki doğdun anneciğim." Biraz daha uzun ister misin?'), user('Evet, bir cümle daha ekle ve daha az süslü olsun. Kahvaltıya bekliyoruz diye bitir.')] };
}
module.exports = () => { a = 42; return [api(), kod(), log(), web(), belge(), hesap(), sohbet()]; };
