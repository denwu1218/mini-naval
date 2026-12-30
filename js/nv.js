/* nv.js — 全域命名空間 NV 與多語系（i18n）
   ─────────────────────────────────────────────────────────────
   為什麼是一般 <script>？ 雙擊 index.html（file://）時，瀏覽器會擋 ES 模組與 fetch，
   所以語系檔也是「一般 .js」，載入後呼叫 NV.register(代碼, 名稱, { 鍵: 文字 }) 登記。

   在程式裡使用文字：   NV.t('game.012')            或    NV.t('pvp.002', { p0: 局數, p1: 勝場 })
   在 HTML 裡使用文字： <h3 data-i18n="html.010">…</h3>        （純文字）
                        <li data-i18n-html="html.020">…</li>    （含 <b> 等標籤）
                        <div data-i18n-attr-aria-label="html.030" aria-label="…">
   文字裡的 {p0}、{p1} 是「填入的值」，翻譯時請保留，順序可以調整。
   找不到翻譯時，會退回繁體中文（zh-TW）；再找不到就顯示鍵本身，並記在 NV.missing。
   切換語言：NV.setLang('en')（會儲存選擇並重新載入頁面）。 */
(function () {
  const NV = window.NV = { version: '0.1-R1', locales: {}, names: {}, fallback: 'zh-TW', lang: 'zh-TW', missing: new Set(), data: {} };
  NV.register = (code, name, dict) => { NV.locales[code] = Object.assign(NV.locales[code] || {}, dict); NV.names[code] = name; };
  NV.pick = () => {
    let want = '';
    try { want = (/[?&]lang=([\w-]+)/.exec(location.search) || [])[1] || localStorage.getItem('mnb-lang') || ''; } catch (e) {}
    return NV.locales[want] ? want : NV.fallback;
  };
  NV.t = (key, params) => {
    let s = (NV.locales[NV.lang] || {})[key];
    if (s == null) s = (NV.locales[NV.fallback] || {})[key];
    if (s == null) { NV.missing.add(key); return key; }
    return params ? s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? params[k] : m)) : s;
  };
  NV.apply = (root) => {
    root = root || document;
    root.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = NV.t(e.getAttribute('data-i18n')); });
    root.querySelectorAll('[data-i18n-html]').forEach(e => { e.innerHTML = NV.t(e.getAttribute('data-i18n-html')); });
    root.querySelectorAll('*').forEach(e => {
      for (const a of e.attributes) {
        const m = /^data-i18n-attr-(.+)$/.exec(a.name);
        if (m) e.setAttribute(m[1], NV.t(a.value));
      }
    });
    document.documentElement.lang = NV.lang === 'zh-TW' ? 'zh-Hant' : NV.lang;
    const ti = document.querySelector('title[data-i18n]'); if (ti) document.title = NV.t(ti.getAttribute('data-i18n'));
  };
  NV.setLang = (code) => { try { localStorage.setItem('mnb-lang', code); } catch (e) {} location.reload(); };
  NV.list = () => Object.keys(NV.locales);
})();
