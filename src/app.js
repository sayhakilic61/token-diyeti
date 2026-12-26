(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), D = window.Diyet;
  let seed = 9; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(r() * a.length)], two = (n) => String(n).padStart(2, '0');
  const orders = () => JSON.stringify({ page: 1, data: Array.from({ length: 40 }, (_, i) => ({ id: 'ORD-' + (10482 + i), customer: { name: pick(['Ayşe Demir', 'Mehmet Kaya', 'Elif Şahin', 'Can Yıldız']), segment: pick(['bireysel', 'kurumsal']) }, status: pick(['shipped', 'pending', 'delivered']), currency: 'TRY', amount: (r() * 4000).toFixed(2), warehouse: 'IST-02' })) }, null, 2);
  const log = () => Array.from({ length: 220 }, (_, i) => { const t = `2026-12-26T03:${two(Math.floor(i / 4))}:${two((i * 14) % 60)}Z`; return i === 151 ? `${t} ERROR [settlement] batch 8841 failed: connection pool exhausted host=db-02` : r() < 0.6 ? `${t} INFO  [http] GET /api/v1/orders/${Math.floor(r() * 9e5)} 200 ${Math.floor(r() * 90)}ms` : `${t} DEBUG [pool] acquired connection ${Math.floor(r() * 20)}`; }).join('\n');
  const doc = () => Array.from({ length: 120 }, (_, i) => i === 72 ? 'Madde 73. Yurt dışı seyahat avansı dönüşten sonra on dört gün içinde kapatılır.' : `Madde ${i + 1}. ${pick(['Yıllık izin', 'Uzaktan çalışma', 'Servis kullanımı', 'Yemek kartı', 'Fazla mesai'])} başvurusu yazılı yapılır, onay süresi en çok ${1 + Math.floor(r() * 9)} iş günüdür.`).join('\n');
  const S = [
    ['API yanıtı', orders, 'ORD-10497 kimin siparişi?', 'guvenli'], ['Sunucu günlüğü', log, 'Settlement neden durdu?', 'siki'], ['Uzun belge', doc, 'Yurt dışı avansını ne zaman kapatmalıyım?', 'siki'],
    ['Düz mektup', () => 'Sevgili anneciğim, bahçendeki her çiçek senin emeğini anlatıyor. İyi ki doğdun. Pazar günü kahvaltıya bekliyoruz, dolmayı ben sarıyorum. Babama söyle, bu sefer çayı o demlesin. Seni çok seviyoruz.', 'Bunu biraz kısalt', 'guvenli'],
  ];
  let kip = 'guvenli', timer = 0;

  function draw(share) {
    const c = $('grid'), w = c.clientWidth, dpr = Math.min(3, window.devicePixelRatio || 1), cols = w < 600 ? 25 : 50, rows = w < 600 ? 8 : 4, gap = w < 600 ? 3 : 4, s = (w - gap * (cols - 1)) / cols, h = rows * s + (rows - 1) * gap;
    if (!(w > 0)) return; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.height = h + 'px';
    const g = c.getContext('2d'); g.scale(dpr, dpr); const n = cols * rows, keep = Math.round(n * share);
    for (let i = 0; i < n; i++) {
      const x = (i % cols) * (s + gap), y = Math.floor(i / cols) * (s + gap);
      if (i < keep) { g.fillStyle = '#17130a'; g.fillRect(x, y, s, s); } else { g.strokeStyle = '#a88f00'; g.lineWidth = 1.5; g.strokeRect(x + 1, y + 1, s - 2, s - 2); }
    }
  }
  function run() {
    const src = $('in').value, out = D.metin(src, { kip, soru: $('q').value }), a = D.estimate(src), b = D.estimate(out), p = a ? 1 - b / a : 0;
    $('pct').textContent = '%' + Math.round(p * 100); $('cap').textContent = p < 0.01 ? 'Burada atılacak yük yok. Kısa ve düz yazı zaten zayıftır.' : 'daha az token';
    $('nums').textContent = `Yaklaşık ${a.toLocaleString('tr')} tokendan ${b.toLocaleString('tr')} tokena`;
    $('out').textContent = out; draw(a ? b / a : 1);
    for (const k of ['guvenli', 'siki']) $('m-' + k).setAttribute('aria-pressed', String(k === kip));
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(run, 180); };
  S.forEach(([ad, make, q, k], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = ad; b.addEventListener('click', () => { seed = 9 + i; $('in').value = make(); $('q').value = q; kip = k; [...$('tabs').children].forEach((x) => x.setAttribute('aria-pressed', String(x === b))); run(); $('in').scrollTop = 0; $('out').scrollTop = 0; }); $('tabs').append(b); });
  for (const k of ['guvenli', 'siki']) $('m-' + k).addEventListener('click', () => { kip = k; run(); });
  $('in').addEventListener('input', () => { [...$('tabs').children].forEach((x) => x.setAttribute('aria-pressed', 'false')); later(); }); $('q').addEventListener('input', later); window.addEventListener('resize', later);
  $('copy').addEventListener('click', async () => { let ok = true; try { await navigator.clipboard.writeText($('out').textContent); } catch { ok = false; const s = getSelection(); s.selectAllChildren($('out')); } $('copy').textContent = ok ? 'Kopyalandı' : 'Seçildi'; setTimeout(() => { $('copy').textContent = 'Kopyala'; }, 1600); });
  $('tabs').firstChild.click();
})();
