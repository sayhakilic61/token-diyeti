/*
 * Token Diyeti - yapay zekâya giden metni küçülten motor
 * Saf fonksiyonlar: ağ yok, dosya yok, bağımlılık yok. Node ve tarayıcıda aynı kod çalışır.
 *
 * İki kural hiç bozulmaz:
 *   1) "guvenli" kipte bilgi silinmez; yalnızca aynı bilgi daha az token ile yazılır.
 *   2) Bir mesajın çıktısı yalnızca kendinden önceki mesajlara bağlıdır. Sohbet uzayınca eski kısım değişmez,
 *      böylece sağlayıcının önbellek (prompt cache) indirimi bozulmaz.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Diyet = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- yaklaşık token sayacı ---------- */
  const PIECE = /[A-Za-z]+|[À-ÿĀ-ſ]|\d{1,3}|\n+|[ \t]{2,}|[^\sA-Za-z\d]/g;
  /** Gerçek sayı modelden modele değişir; bu yalnızca karşılaştırma için kullanılır. */
  function estimate(text) {
    let n = 0; const m = String(text).match(PIECE) || [];
    for (const p of m) n += /^[A-Za-z]/.test(p) ? 1 + Math.floor((p.length - 1) / 7) : /^[^\s\dA-Za-z]/.test(p) ? 0.72 : 1;
    return Math.round(n);
  }

  /* ---------- JSON: sayıların yazılışını koruyan ayrıştırıcı ---------- */
  class Num { constructor(raw) { this.raw = raw; } }
  const NUM = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y, STR = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y, WS = /[ \t\r\n]*/y;
  function reader(s, at) {
    let i = at || 0;
    const ws = () => { WS.lastIndex = i; WS.test(s); i = WS.lastIndex; };
    const take = (re) => { re.lastIndex = i; const m = re.exec(s); if (!m) throw new SyntaxError('json'); i = re.lastIndex; return m[0]; };
    const val = (d) => {
      if (d > 100) throw new SyntaxError('derin');
      ws(); const c = s[i];
      if (c === '"') return JSON.parse(take(STR));
      if (c === '{') {
        const o = new Map(); i++; ws();
        if (s[i] === '}') { i++; return o; }
        for (;;) {
          ws(); const k = JSON.parse(take(STR)); if (o.has(k)) throw new SyntaxError('yinelenen anahtar');
          ws(); if (s[i++] !== ':') throw new SyntaxError('json');
          o.set(k, val(d + 1)); ws(); const e = s[i++];
          if (e === '}') return o; if (e !== ',') throw new SyntaxError('json');
        }
      }
      if (c === '[') {
        const a = []; i++; ws();
        if (s[i] === ']') { i++; return a; }
        for (;;) { a.push(val(d + 1)); ws(); const e = s[i++]; if (e === ']') return a; if (e !== ',') throw new SyntaxError('json'); }
      }
      for (const [w, v] of [['true', true], ['false', false], ['null', null]]) if (s.startsWith(w, i)) { i += w.length; return v; }
      return new Num(take(NUM));
    };
    return { val, ws, get pos() { return i; }, set pos(v) { i = v; } };
  }
  function parse(s) { const r = reader(s); const v = r.val(0); r.ws(); if (r.pos !== s.length) throw new SyntaxError('json'); return v; }
  function print(v) {
    if (v instanceof Num) return v.raw;
    if (v instanceof Map) return '{' + [...v].map(([k, x]) => JSON.stringify(k) + ':' + print(x)).join(',') + '}';
    if (Array.isArray(v)) return '[' + v.map(print).join(',') + ']';
    return JSON.stringify(v);
  }

  /* ---------- tablo: tekrar eden alan adlarını bir kez yazar ---------- */
  const PLAIN = /^(?!-?\d|true$|false$|null$|[\[{"@])[^\s,"](?:[^,"\r\n\t]*[^\s,"])?$/;
  const cell = (v) => v === undefined ? '' : typeof v === 'string' ? (PLAIN.test(v) ? v : JSON.stringify(v)) : print(v);
  const keyCell = (k) => /^[A-Za-z_][\w.-]*$/.test(k) && !/^(true|false|null)$/.test(k) ? k : JSON.stringify(k);

  /** İç içe nesneleri a.b biçiminde açar. Anahtarda nokta varsa ya da nesne boşsa açmaz (geri çevrilebilir kalsın). */
  function flat(o) {
    const out = new Map();
    const go = (m, pre, d) => { for (const [k, v] of m) {
      if (k.includes('.')) throw new Error('nokta');
      if (v instanceof Map && v.size && d < 4) go(v, pre + k + '.', d + 1); else out.set(pre + k, v);
    } };
    go(o, '', 0); return out;
  }
  function table(rows) {
    let flatOk = true, list;
    try { list = rows.map(flat); } catch { flatOk = false; list = rows; }
    const keys = [], seen = new Set(); let filled = 0;
    for (const r of list) for (const k of r.keys()) { filled++; if (!seen.has(k)) { seen.add(k); keys.push(k); } }
    if (!keys.length || filled < keys.length * list.length * 0.6) return null;
    const same = [], cols = [];
    for (const k of keys) {
      const f = list[0].get(k), c = f === undefined ? null : cell(f);
      if (list.length > 2 && c !== null && list.every((r) => r.has(k) && cell(r.get(k)) === c)) same.push(k + '\u0000' + c); else cols.push(k);
    }
    if (!cols.length) return null;
    const head = `${flatOk ? 'table' : 'table-raw'} ${rows.length} rows` + (same.length ? '; every row: ' + same.map((x) => { const [k, c] = x.split('\u0000'); return keyCell(k) + '=' + c; }).join(',') : '');
    return [head, cols.map(keyCell).join(','), ...list.map((r) => cols.map((k) => cell(r.get(k))).join(','))].join('\n');
  }
  const isRows = (a) => Array.isArray(a) && a.length > 1 && a.every((x) => x instanceof Map && x.size);

  function encode(value) {
    const blocks = [];
    const hold = (v) => {
      if (typeof v === 'string' && /^@T\d+$/.test(v)) throw new Error('cakisma');
      if (isRows(v)) { const t = table(v); if (t && estimate(t) < estimate(print(v))) { blocks.push(t); return '@T' + blocks.length; } }
      if (Array.isArray(v)) return v.map(hold);
      if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, hold(x)]));
      return v;
    };
    const top = hold(value);
    if (!blocks.length) return print(value);
    if (top === '@T1' && blocks.length === 1) return blocks[0];
    return print(top) + '\n' + blocks.map((b, i) => `@T${i + 1} ${b}`).join('\n');
  }

  /** Tablo biçimini yeniden JSON metnine çevirir. Testlerde kayıpsızlık bununla kanıtlanır. */
  function decode(text) {
    const readCells = (r, s, end) => {
      const out = [];
      for (;;) {
        const c = s[r.pos];
        if (c === undefined || c === '\n' || c === ',') out.push(undefined);
        else if (/["\[{]/.test(c)) out.push(r.val(0));
        else { let e = r.pos; while (e < s.length && s[e] !== ',' && s[e] !== '\n') e++; const w = s.slice(r.pos, e); r.pos = e; out.push(w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : /^-?\d/.test(w) ? new Num(w) : w); }
        if (s[r.pos] === ',') { r.pos++; continue; }
        if (s[r.pos] === '\n') r.pos++; else if (r.pos < s.length && !end) throw new Error('hücre');
        return out;
      }
    };
    const readTable = (s, at) => {
      const m = /^table(-raw)? (\d+) rows(; every row: )?/.exec(s.slice(at, at + 80)); if (!m) throw new Error('tablo');
      const r = reader(s, at + m[0].length), same = [];
      if (m[3]) for (;;) {
        let k; if (s[r.pos] === '"') k = r.val(0); else { const e = s.indexOf('=', r.pos); k = s.slice(r.pos, e); r.pos = e; }
        r.pos++; const c = s[r.pos]; let v;
        if (/["\[{]/.test(c)) v = r.val(0); else { let e = r.pos; while (e < s.length && s[e] !== ',' && s[e] !== '\n') e++; const w = s.slice(r.pos, e); r.pos = e; v = w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : /^-?\d/.test(w) ? new Num(w) : w; }
        same.push([k, v]); if (s[r.pos] === ',') { r.pos++; continue; } break;
      }
      r.pos++;
      const keys = readCells(r, s), rows = [];
      for (let i = 0; i < +m[2]; i++) {
        const cells = readCells(r, s), o = new Map();
        const put = (k, v) => { if (m[1]) { o.set(k, v); return; } const p = k.split('.'); let t = o; for (const q of p.slice(0, -1)) { if (!t.has(q)) t.set(q, new Map()); t = t.get(q); } t.set(p[p.length - 1], v); };
        for (const [k, v] of same) put(k, v);
        keys.forEach((k, j) => { if (cells[j] !== undefined) put(k, cells[j]); });
        rows.push(o);
      }
      return { rows, pos: r.pos };
    };
    if (/^table(-raw)? \d/.test(text)) return print(readTable(text, 0).rows);
    const r = reader(text), top = r.val(0); r.ws();
    const T = {}; let p = r.pos;
    while (p < text.length) { const m = /^@T(\d+) /.exec(text.slice(p, p + 14)); if (!m) throw new Error('blok'); const t = readTable(text, p + m[0].length); T['@T' + m[1]] = t.rows; p = t.pos; }
    const put = (v) => typeof v === 'string' && T[v] ? T[v].map(put) : Array.isArray(v) ? v.map(put) : v instanceof Map ? new Map([...v].map(([k, x]) => [k, put(x)])) : v;
    return print(put(top));
  }

  function squeezeJson(text) {
    const s = text.trim(); if (!/^[\[{]/.test(s)) return null;
    let v; try { v = parse(s); } catch {
      const lines = s.split(/\r?\n/).filter((x) => x.trim()); if (lines.length < 2) return null;
      try { v = lines.map(parse); } catch { return null; }
      if (!isRows(v)) return null;
    }
    try { return encode(v); } catch { return print(v); }
  }

  /* ---------- düz metin ---------- */
  const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
  function tidy(text) {
    const out = []; let blank = 0;
    for (const l of text.replace(ANSI, '').replace(/\r\n/g, '\n').split('\n')) {
      const t = l.replace(/[ \t]+$/, ''); blank = t ? 0 : blank + 1; if (blank < 2) out.push(t);
    }
    return out.join('\n');
  }
  /** Art arda birebir aynı satırları sayıyla yazar. */
  function foldSame(text) {
    const src = text.split('\n'), out = [];
    for (let i = 0; i < src.length;) { let j = i; while (j < src.length && src[j] === src[i]) j++; if (j - i > 2 && src[i].trim()) out.push(src[i], `[last line repeated ${j - i - 1} more times]`); else out.push(...src.slice(i, j)); i = j; }
    return out.join('\n');
  }

  /* ---------- daha önce gönderilmiş satırlar ---------- */
  const MINRUN = 6;
  /** Metni, önceki çıktılarda aynen bulunan uzun satır dizilerine böler. Parçalar birleşince asıl metin geri gelir. */
  function segments(lines, past) {
    const segs = []; let buf = [];
    for (let i = 0; i < lines.length;) {
      let best = null;
      const key = lines.slice(i, i + MINRUN).join('\n');
      if (i + MINRUN <= lines.length) for (const [d, at] of past.index.get(key) || []) {
        const old = past.docs[d]; let n = MINRUN; while (i + n < lines.length && at + n < old.length && lines[i + n] === old[at + n]) n++;
        if (!best || n > best.n) best = { d, at, n };
      }
      if (best && estimate(lines.slice(i, i + best.n).join('\n')) > 60) { if (buf.length) segs.push({ lines: buf }); buf = []; segs.push(best); i += best.n; }
      else buf.push(lines[i++]);
    }
    if (buf.length) segs.push({ lines: buf });
    return segs;
  }
  const clip = (s) => { const t = s.trim(); return t.length > 48 ? t.slice(0, 48) + '…' : t; };
  function ref(seg, past) {
    const old = past.docs[seg.d].slice(seg.at, seg.at + seg.n), real = old.filter((x) => x.trim().length > 3);
    return `[${seg.n} lines identical to block #${seg.d + 1} above, from "${clip(real[0] || old[0])}" to "${clip(real[real.length - 1] || old[old.length - 1])}"]`;
  }
  function remember(lines, past) {
    const d = past.docs.push(lines) - 1;
    for (let i = 0; i + MINRUN <= lines.length; i++) { const k = lines.slice(i, i + MINRUN).join('\n'); const l = past.index.get(k); if (!l) past.index.set(k, [[d, i]]); else if (l.length < 8) l.push([d, i]); }
  }

  /* ---------- "siki" kip: işaret bırakarak kısaltır ---------- */
  const ALERT = /\b(error|fatal|fail(ed|ure)?|exception|warn(ing)?|critical|panic|denied|timeout|refused|traceback|hata|uyar[ıi]|başarısız)\b/i;
  const LOGLINE = /^\W*(\d{4}-\d\d-\d\d|\d\d:\d\d:\d\d|\w{3} +\d+ \d\d:|\[?(INFO|DEBUG|WARN|ERROR|TRACE)\b)/;
  function foldLogs(text) {
    const lines = text.split('\n'); if (lines.length < 12 || lines.filter((l) => LOGLINE.test(l)).length < lines.length * 0.6) return text;
    const shape = (l) => l.replace(/"[^"]*"/g, '"~"').replace(/\b[0-9a-f]{8,}\b|\b[0-9a-f]{8}-[0-9a-f-]{27}\b/gi, '~').replace(/\d+/g, '#');
    const groups = new Map(); lines.forEach((l, i) => { if (ALERT.test(l)) return; const s = shape(l); (groups.get(s) || groups.set(s, []).get(s)).push(i); });
    const drop = new Set(), note = new Map();
    for (const g of groups.values()) if (g.length > 3) { g.slice(1, -1).forEach((i) => drop.add(i)); note.set(g[0], g.length - 2); }
    return lines.flatMap((l, i) => drop.has(i) ? [] : note.has(i) ? [l + ` [+${note.get(i)} similar]`] : [l]).join('\n');
  }
  function unHtml(text) {
    if (!/<(html|body|div|table|article|section)[\s>]/i.test(text) || (text.match(/<\/?[a-z][^>]*>/gi) || []).length < 12) return text;
    let t = text.replace(/<!--[\s\S]*?-->/g, '');
    for (const tag of ['script', 'style', 'svg', 'noscript', 'nav', 'footer', 'head']) t = t.replace(new RegExp(`<${tag}(\\s[^>]*)?>[\\s\\S]*?</${tag}\\s*>`, 'gi'), ' ');
    t = t.replace(/\s+/g, ' ').replace(/<a\s[^>]*href="(https?:[^"]+)"[^>]*>(.*?)<\/a>/gi, '$2 ($1)').replace(/<\/(td|th)>\s*(?=<t[dh])/gi, ' | ').replace(/<li[^>]*>/gi, '\n- ').replace(/<h([1-6])[^>]*>/gi, (_, n) => '\n' + '#'.repeat(+n) + ' ').replace(/<br\s*\/?>|<\/(p|div|tr|h[1-6]|ul|ol|table|section|article)>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '');
    const ent = { '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
    return '[html, text only]\n' + tidy(t.replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (e) => ent[e]).split('\n').map((x) => x.replace(/ {2,}/g, ' ').trim()).join('\n')).replace(/\n{2,}/g, '\n').trim();
  }
  const fold = (s) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const words = (s) => fold(s).match(/[\p{L}\p{N}]+(?:[-_.][\p{L}\p{N}]+)*/gu) || [];
  const STOP = new Set('the a an of to in is are was were be for on and or with this that what which how why when where who do does did can could you your my me it its from by at as bir bu su ve ile icin mi mu ne nasil neden hangi olan var yok ya da de en cok ben sen bana sana lutfen please show find tell give about'.split(' '));
  const WHOLE = /\b(toplam\w*|kac|hepsi\w*|tum\w*|her|butun\w*|ortalama\w*|listele\w*|say|sirala\w*|ozetle\w*|karsilastir\w*|all|every|total|sum|count|average|mean|how many|list|each|summari[sz]e|compare|max\w*|min\w*|en (buyuk|kucuk|yuksek|dusuk)|most|least|highest|lowest)\b/;
  /** Kaynak kodu mu? Kesilmiş bir dosyayı düzelten model dosyayı bozar; bu yüzden kod hiç kesilmez. */
  function isCode(lines) {
    const l = lines.filter((x) => x.trim()); if (/^(diff --git|--- a\/|@@ )/m.test(lines.slice(0, 8).join('\n'))) return true;
    return l.filter((x) => /[;{}()\[\]]\s*$|[:,]\s*$|=>|^\s*(\/\/|\/\*|\*|#include|import |from \S+ import|def |class |return\b|func |fn |const |let |var |public |private |<\/?[a-z])/.test(x)).length > l.length * 0.35;
  }
  /** Soruyla ilgili satırları tutar, kestiği yere kaç satır kestiğini yazar. Bütünü isteyen sorularda dokunmaz. */
  function focus(text, question, budget) {
    if (!question || estimate(text) <= budget || WHOLE.test(fold(question))) return text;
    const q = [...new Set(words(question))].filter((w) => w.length > 1 && !STOP.has(w)); if (!q.length) return text;
    const lines = text.split('\n'); if (lines.length < 12 || isCode(lines)) return text;
    const low = lines.map(fold), hit = (l, w) => l.includes(w.length > 5 ? w.slice(0, Math.max(5, w.length - 2)) : w);
    const idf = q.map((w) => Math.log(1 + lines.length / (1 + low.filter((l) => hit(l, w)).length)));
    const score = low.map((l, i) => q.reduce((s, w, j) => s + (hit(l, w) ? idf[j] : 0), 0) + (ALERT.test(lines[i]) ? 0.8 : 0));
    if (Math.max(...score) < 1) return text;                       // ilgi kurulamadıysa kesmek kumar olur
    const keep = new Set(); let used = 0;
    const add = (i) => { if (i >= 0 && i < lines.length && !keep.has(i)) { keep.add(i); used += estimate(lines[i]) + 1; } };
    for (let i = 0; i < 4; i++) add(i); add(lines.length - 1);
    lines.forEach((l, i) => { if (/^(@T\d+ )?table(-raw)? \d+ rows/.test(l)) { add(i); add(i + 1); } });
    for (const i of score.map((_, i) => i).filter((i) => score[i] > 0).sort((a, b) => score[b] - score[a] || a - b)) { if (used > budget) break; for (const j of [i, i - 1, i + 1, i + 2]) add(j); }
    const out = []; let gap = 0; const flush = () => { if (gap) out.push(`[… ${gap} lines cut, ask to see them]`); gap = 0; };
    lines.forEach((l, i) => { if (keep.has(i)) { flush(); out.push(l); } else gap++; }); flush();
    const r = out.join('\n'); return estimate(r) < estimate(text) * 0.9 ? r : text;
  }

  /* ---------- tek metin ve sohbet ---------- */
  const DEFAULTS = { kip: 'guvenli', butce: 1200, enAz: 40 };
  const newPast = () => ({ docs: [], index: new Map(), question: '' });
  /** tool: araç/API çıktısı mı? Kullanıcının kendi yazdığı metin hiçbir kipte kesilmez. */
  function one(text, past, tool, opt) {
    const o = { ...DEFAULTS, ...opt };
    if (estimate(text) < o.enAz) return text;
    let t = text; const hard = o.kip === 'siki' && tool;
    if (hard) t = unHtml(t);
    const js = squeezeJson(t);
    if (js !== null) { if (estimate(js) < estimate(t)) t = js; } else if (tool) t = foldSame(tidy(t));
    if (hard) { if (js === null) t = foldLogs(t); t = focus(t, past.question, o.butce); }
    const lines = t.split('\n'), segs = segments(lines, past);
    if (lines.length >= MINRUN) remember(lines, past);
    if (segs.some((s) => s.n)) t = segs.map((s) => s.n ? ref(s, past) : s.lines.join('\n')).join('\n');
    return estimate(t) < estimate(text) ? t : text;
  }

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  /** Bilinen istek biçimlerindeki metin yerlerini sırayla gezer. OpenAI (iki API), Anthropic, Gemini ve uyumluları. */
  function visit(body, fn) {
    const parts = (c, tool) => typeof c === 'string' ? fn(c, tool) : Array.isArray(c) ? c.map((p) => {
      if (!isObj(p)) return p;
      if (p.type === 'tool_result') return p.content === undefined ? p : { ...p, content: parts(p.content, true) };
      if (typeof p.text === 'string' && (p.type === undefined || p.type === 'text' || p.type === 'input_text')) return { ...p, text: fn(p.text, tool) };
      return p;
    }) : c;
    const msg = (m) => {
      if (!isObj(m)) return m;
      if (m.type === 'function_call_output' && m.output !== undefined) return { ...m, output: parts(m.output, true) };
      if (m.role === 'tool' || m.role === 'function') return { ...m, content: parts(m.content, true) };
      if (m.role === 'user' && m.content !== undefined) return { ...m, content: parts(m.content, false) };
      if ((m.role === 'user' || m.role === 'function' || m.role === undefined) && Array.isArray(m.parts)) return { ...m, parts: m.parts.map((p) => {
        if (!isObj(p)) return p;
        if (typeof p.text === 'string') return { ...p, text: fn(p.text, false) };
        const fr = p.functionResponse; if (isObj(fr) && isObj(fr.response)) { const raw = JSON.stringify(fr.response), t = fn(raw, true); return t === raw ? p : { ...p, functionResponse: { ...fr, response: { result: t } } }; }
        return p;
      }) };
      return m;
    };
    const out = { ...body };
    for (const k of ['messages', 'contents', 'input']) if (Array.isArray(body[k])) out[k] = body[k].map(msg);
    return out;
  }

  /** İstek gövdesini (ya da yalın mesaj listesini) küçültür. Girdiyi değiştirmez. */
  function diyet(body, opt) {
    const bare = Array.isArray(body), past = newPast(); let before = 0, after = 0;
    const out = visit(bare ? { messages: body } : body, (text, tool) => {
      if (!tool && estimate(text) < 400) past.question = text;
      const t = one(text, past, tool, opt); before += estimate(text); after += estimate(t); return t;
    });
    return { govde: bare ? out.messages : out, once: before, sonra: after, oran: before ? 1 - after / before : 0 };
  }
  /** Tek bir metni küçültür. soru verilirse ve kip "siki" ise soruyla ilgisiz satırlar kesilir. */
  function metin(text, opt) { const p = newPast(); p.question = (opt && opt.soru) || ''; return one(String(text), p, true, opt); }

  /** OpenAI, Anthropic ve benzeri kütüphanelerin "fetch" ayarına verilir. Hata olursa isteği olduğu gibi yollar. */
  function diyetliFetch(opt, base) {
    const real = base || globalThis.fetch;
    return function (url, init) {
      let next = init;
      try {
        if (init && typeof init.body === 'string' && /"(messages|contents|input)"\s*:/.test(init.body)) {
          const r = diyet(JSON.parse(init.body), opt), b = JSON.stringify(r.govde);
          if (r.sonra < r.once) {
            const headers = new Headers(init.headers); headers.delete('content-length');
            next = { ...init, headers, body: b };
          }
          if (opt && typeof opt.rapor === 'function') opt.rapor({ once: r.once, sonra: r.sonra, oran: r.oran });
        }
      } catch { next = init; }
      return real(url, next);
    };
  }

  return { diyet, metin, diyetliFetch, coz: decode, estimate, _: { parse, print, encode, segments, remember, newPast, focus, foldLogs, unHtml } };
});
