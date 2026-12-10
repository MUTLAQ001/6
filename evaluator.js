(function() {
    'use strict';
    const d = document;
    const norm = s => (s || '').replace(/\s+/g, ' ').trim();
    if (window.__qmActive) return;
    const onPortal = /qu\.edu\.sa$/.test(location.hostname) || d.querySelector('#evList, table.rowFlow, .evQ') || [...d.querySelectorAll('a')].some(a => norm(a.textContent) === 'تقييم المقررات');
    if (!onPortal) return alert('⚠️ شغّل الأداة داخل بوابة الطالب (stu-gate.qu.edu.sa)');
    window.__qmActive = true;

    const LEVELS = ['موافق بشدة', 'موافق', 'غير متأكد', 'غير موافق', 'غير موافق بشدة'];
    const RATE_KEY = 'qm_last_rate';
    const TRAP_RE = /(^|[\s\d.(:\-،])(ظلل|اختر|اختار|حدد|ضع علامة|أشر على|Select|Choose|Mark)/i;
    const STRONG_TRAP_RE = /ظلل|Mark the|Select the/i;
    const OK_RE = /تم\s*(ال)?حفظ|تم\s*التقييم|بنجاح|saved successfully/i;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sleepTicks = ms => Math.ceil(ms / 400);

    const savedRate = (() => { try { return localStorage.getItem(RATE_KEY); } catch (e) { return null; } })();
    const initialRate = savedRate !== null && LEVELS[+savedRate] ? String(+savedRate) : '1';

    const readRows = doc => {
        const out = [];
        doc.querySelectorAll('#evList .raCard').forEach(card => {
            const a = card.querySelector('a[onmousedown*="setIndex"]');
            const ava = card.querySelector('.raAva');
            const code = ava ? norm(ava.children.length ? [...ava.children].map(s => s.textContent).join(' ') : ava.textContent) : '';
            const name = norm(card.querySelector('.raT') ? card.querySelector('.raT').textContent : '');
            const pick = sfx => { const el = card.querySelector(`[id$=":${sfx}"]`); return el ? norm(el.textContent) : ''; };
            const act = pick('evAct'), sec = pick('evSec');
            out.push({ key: [code, name, act, sec].join('|'), code, name, act, sec, link: a, status: pick('evTodo') });
        });
        if (!out.length) {
            doc.querySelectorAll('table.rowFlow tbody tr').forEach(r => {
                const a = r.querySelector('a[onmousedown*="setIndex"]');
                const c = i => r.cells[i] ? norm(r.cells[i].innerText) : '';
                const code = c(0), name = c(1), act = c(2);
                if (code || name) out.push({ key: [code, name, act, ''].join('|'), code, name, act, sec: '', link: a, status: '' });
            });
        }
        return out;
    };

    const viewOf = doc => {
        if (doc.querySelector('.evQ input[type="radio"]') || doc.querySelector('table input[type="radio"]')) return 'form';
        if (doc.querySelector('#evList, table.rowFlow')) return 'list';
        return 'other';
    };

    const openList = doc => {
        const a = [...doc.querySelectorAll('a')].find(x => norm(x.textContent) === 'تقييم المقررات');
        if (a) { a.click(); return true; }
        return false;
    };

    const THEME_KEY = 'qm_theme';
    const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } })();
    let theme = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');

    const ICON = {
        mark: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8.5 12.5l2.3 2.3 4.7-5"/></svg>',
        close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        sun: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
        moon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
        search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>',
        pause: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
        play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5z"/></svg>'
    };

    const css = `
        @import url("https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Alexandria:wght@500;600;700&display=swap");
        #qm-root { --bg:#0c131a; --panel:#111a23; --surface:#18232e; --line:rgba(255,255,255,.07); --line2:rgba(255,255,255,.15); --ink:#e9eef3; --mute:#8b97a4; --acc:#2db5a3; --acc-ink:#03211d; --ok:#3ecf8e; --warn:#f0b44c; --bad:#f2716b; --frame:#fff; }
        #qm-root[data-theme="light"] { --bg:#e8edf1; --panel:#ffffff; --surface:#f2f5f8; --line:#e4e9ee; --line2:#cbd4dc; --ink:#0f1a24; --mute:#5d6b78; --acc:#0d8b7c; --acc-ink:#ffffff; --ok:#0f8a5b; --warn:#a86a00; --bad:#c9362f; }
        * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        body { margin: 0; overflow: hidden; background: #0c131a; }
        #qm-root { display: flex; height: 100vh; width: 100vw; direction: rtl; background: var(--bg); color: var(--ink); font: 14px/1.5 "IBM Plex Sans Arabic", Tahoma, sans-serif; animation: qmIn .35s ease both; }
        #qm-root button, #qm-root input { font: inherit; color: inherit; }
        #qm-root :focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
        @keyframes qmIn { from { opacity: 0; } }
        @keyframes qmSpin { to { transform: rotate(360deg); } }
        @keyframes qmPulse { 50% { opacity: .35; } }

        #qm-sidebar { width: 400px; flex: none; display: flex; flex-direction: column; background: var(--panel); border-left: 1px solid var(--line); overflow-y: auto; z-index: 2; transition: height .35s cubic-bezier(.25,1,.5,1); }
        .qm-handle { display: none; width: 44px; height: 5px; border-radius: 99px; background: var(--line2); margin: 10px auto 0; cursor: pointer; flex: none; }
        .qm-head { display: flex; align-items: center; gap: 10px; padding: 14px 18px 12px; flex: none; background: var(--panel); }
        .qm-brand { display: flex; align-items: center; gap: 12px; flex: 1; cursor: default; }
        .qm-mark { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; color: var(--acc); border: 1px solid var(--line2); flex: none; }
        .qm-title { margin: 0; font: 700 18px/1.2 Alexandria, sans-serif; color: var(--ink); background: none; }
        .qm-sub { margin: 2px 0 0; font-size: 12px; color: var(--mute); }
        .qm-ib { width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--line); background: none; color: var(--mute) !important; display: grid; place-items: center; cursor: pointer; flex: none; transition: color .2s, border-color .2s; }
        .qm-ib:hover { color: var(--ink) !important; border-color: var(--line2); }
        #qm-close:hover { color: var(--bad) !important; }

        .qm-sec { padding: 14px 18px; border-top: 1px solid var(--line); flex: none; }
        .qm-sec-h { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
        .qm-sec-h h3 { margin: 0; font-size: 13px; font-weight: 600; color: var(--mute); }

        .qm-prog-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
        .qm-bigline { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
        .qm-big { font: 700 26px/1 Alexandria, sans-serif; font-variant-numeric: tabular-nums; }
        .qm-big small { font-size: 16px; color: var(--mute); font-weight: 600; }
        .qm-cap { font-size: 13px; color: var(--mute); }
        .qm-time { font: 600 14px/1 Alexandria, sans-serif; color: var(--mute); font-variant-numeric: tabular-nums; padding-bottom: 2px; }
        .qm-bar { height: 6px; border-radius: 99px; background: var(--surface); margin: 12px 0 10px; overflow: hidden; }
        .qm-bar i { display: block; height: 100%; width: 0; border-radius: inherit; background: var(--acc); transition: width .45s cubic-bezier(.25,1,.5,1); }
        .qm-nums { display: flex; gap: 18px; font-size: 12px; color: var(--mute); }
        .qm-nums b { font: 700 14px Alexandria, sans-serif; margin-left: 5px; font-variant-numeric: tabular-nums; }
        .n-ok b { color: var(--ok); } .n-left b { color: var(--ink); } .n-bad b { color: var(--bad); }

        .qm-courses { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 260px; padding: 14px 18px 0; border-top: 1px solid var(--line); }
        .qm-count { font-size: 12px; color: var(--mute); font-variant-numeric: tabular-nums; }
        .qm-search { position: relative; display: block; margin-bottom: 10px; }
        .qm-search svg { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: var(--mute); pointer-events: none; }
        .qm-search input { width: 100%; height: 40px; padding: 0 38px 0 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); font-size: 14px; }
        .qm-search input::placeholder { color: var(--mute); }
        .qm-search input:focus { outline: none; border-color: var(--acc); }
        .qm-all { display: inline-flex; align-items: center; gap: 9px; font-size: 13px; color: var(--mute); cursor: pointer; padding: 4px 0 10px; user-select: none; }
        .qm-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; margin: 0 -18px; padding: 2px 18px 14px; }
        .qm-empty { text-align: center; color: var(--mute); font-size: 13px; padding: 28px 0; margin: 0; }

        .qm-grp { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 8px; overflow: hidden; }
        .qm-grp.hidden, .qm-row.hidden { display: none; }
        .qm-grp-h { display: flex; align-items: center; gap: 10px; padding: 11px 12px; cursor: pointer; user-select: none; }
        .qm-code { font: 600 12px/1 Alexandria, sans-serif; direction: ltr; padding: 5px 8px; border-radius: 6px; border: 1px solid var(--line2); white-space: nowrap; }
        .qm-gname { flex: 1; font-weight: 600; font-size: 14px; line-height: 1.35; }
        .qm-row { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-top: 1px solid var(--line); cursor: pointer; user-select: none; transition: background .15s; }
        .qm-row:hover { background: var(--surface); }
        .qm-rtxt { flex: 1; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
        .qm-act { font-weight: 500; }
        .qm-secn { font-size: 12px; color: var(--mute); font-variant-numeric: tabular-nums; }
        .qm-note { flex-basis: 100%; font-size: 12px; color: var(--mute); }
        .qm-note:empty { display: none; }
        .qm-row.locked { cursor: default; }
        .qm-row.locked .qm-act { color: var(--mute); }
        .state-fail .qm-note { color: var(--bad); }
        .state-retry .qm-note, .state-active .qm-note { color: var(--warn); }
        .state-done .qm-note { color: var(--ok); }
        .qm-st { width: 18px; height: 18px; flex: none; display: grid; place-items: center; }
        .state-active .qm-st { border: 2px solid var(--warn); border-top-color: transparent; border-radius: 50%; animation: qmSpin .8s linear infinite; }
        .state-done .qm-st::after { content: "✓"; color: var(--ok); font-weight: 700; }
        .state-fail .qm-st::after { content: "✕"; color: var(--bad); font-weight: 700; font-size: 13px; }
        .state-retry .qm-st::after { content: "↻"; color: var(--warn); font-weight: 700; }

        .qm-cb { appearance: none; -webkit-appearance: none; width: 18px; height: 18px; margin: 0; flex: none; border: 1.5px solid var(--line2); border-radius: 5px; background: var(--panel); display: grid; place-content: center; cursor: pointer; transition: background .15s, border-color .15s; }
        .qm-cb::after { content: ""; width: 9px; height: 5px; border: 2px solid var(--acc-ink); border-top: 0; border-right: 0; transform: rotate(-45deg) translate(1px,-1px); opacity: 0; }
        .qm-cb:checked, .qm-cb:indeterminate { background: var(--acc); border-color: var(--acc); }
        .qm-cb:checked::after { opacity: 1; }
        .qm-cb:indeterminate::after { opacity: 1; width: 8px; height: 0; border-left: 0; transform: none; }
        .qm-cb:disabled { opacity: .35; cursor: default; }
        .qm-row.locked .qm-cb { visibility: hidden; }

        .qm-scale { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); border: 1px solid var(--line2); border-radius: 10px; overflow: hidden; }
        .qm-scale button { border: 0; border-right: 1px solid var(--line); background: none; color: var(--mute) !important; min-height: 44px; padding: 6px 3px; font-size: 12px !important; font-weight: 600; line-height: 1.3; cursor: pointer; transition: background .15s, color .15s; }
        .qm-scale button:first-child { border-right: 0; }
        .qm-scale button:hover:not(:disabled) { color: var(--ink) !important; background: var(--surface); }
        .qm-scale button[aria-checked="true"] { background: var(--acc); color: var(--acc-ink) !important; }
        .qm-scale button:disabled { cursor: default; }
        .qm-hint { font-size: 12px; color: var(--mute); }
        .qm-dock { display: grid; gap: 12px; padding: 14px 18px 12px; border-top: 1px solid var(--line); background: var(--panel); flex: none; }
        .qm-dock .qm-sec-h { margin-bottom: 8px; }

        .qm-actions { display: flex; gap: 8px; }
        #qm-run { flex: 1; height: 48px; border: 0; border-radius: 12px; background: var(--acc); color: var(--acc-ink) !important; font: 700 15px Alexandria, sans-serif !important; cursor: pointer; transition: filter .2s, background .2s; }
        #qm-run:hover:not(:disabled) { filter: brightness(1.08); }
        #qm-run:disabled { background: var(--surface); color: var(--mute) !important; cursor: not-allowed; }
        #qm-run.finished { background: var(--ok); color: #fff !important; }
        #qm-pause { display: none; width: 48px; height: 48px; border-radius: 12px; border: 1px solid var(--line2); background: none; cursor: pointer; place-items: center; }
        #qm-pause.visible { display: grid; }
        #qm-pause:hover { border-color: var(--acc); }
        #qm-status { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; color: var(--mute); min-height: 20px; }
        .qm-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--line2); flex: none; margin-top: 6px; }
        #qm-status.busy .qm-dot { background: var(--warn); animation: qmPulse 1s infinite; }
        #qm-status.ok .qm-dot { background: var(--ok); }
        #qm-status.err .qm-dot { background: var(--bad); }
        #qm-status.ok { color: var(--ink); }
        .qm-foot { font-size: 11px; color: var(--mute); text-align: center; padding-top: 2px; }
        .qm-foot a { color: var(--acc); text-decoration: none; font-weight: 600; }

        #qm-frame-box { flex: 1; padding: 12px; min-width: 0; }
        .qm-frame-in { height: 100%; border-radius: 14px; overflow: hidden; background: var(--frame); border: 1px solid var(--line); }
        #qm-ifr { width: 100%; height: 100%; border: 0; display: block; }

        #qm-sidebar::-webkit-scrollbar, .qm-list::-webkit-scrollbar { width: 6px; }
        #qm-sidebar::-webkit-scrollbar-thumb, .qm-list::-webkit-scrollbar-thumb { background: var(--line2); border-radius: 9px; }

        @media (max-width: 768px) {
            #qm-root { flex-direction: column-reverse; }
            #qm-sidebar { width: 100%; height: 72vh; border-left: 0; border-top: 1px solid var(--line); border-radius: 20px 20px 0 0; box-shadow: 0 -12px 40px rgba(0,0,0,.25); }
            #qm-sidebar.expanded { height: 92vh; }
            #qm-sidebar.collapsed { height: auto; }
            #qm-sidebar.collapsed .qm-courses, #qm-sidebar.collapsed .qm-rate, #qm-sidebar.collapsed .qm-foot { display: none; }
            .qm-courses { flex: none; min-height: 0; }
            .qm-list { overflow: visible; flex: none; }
            .qm-dock { position: sticky; bottom: 0; box-shadow: 0 -10px 24px rgba(0,0,0,.18); }
            .qm-handle { display: block; }
            .qm-brand { cursor: pointer; }
            .qm-head { padding-top: 12px; }
            #qm-frame-box { padding: 0; }
            .qm-frame-in { border-radius: 0; border: 0; }
        }
        @media (prefers-reduced-motion: reduce) { #qm-root *, #qm-root { animation: none !important; transition: none !important; } }
    `;

    d.querySelectorAll('link[rel~="stylesheet"], style').forEach(n => n.remove());
    d.documentElement.removeAttribute('style');
    d.body.innerHTML = `<style>${css}</style>
    <div id="qm-root" data-theme="${theme}">
        <div id="qm-sidebar">
            <div class="qm-handle" id="qm-drag"></div>
            <div class="qm-head">
                <div class="qm-brand" id="qm-brand">
                    <span class="qm-mark">${ICON.mark}</span>
                    <div><h2 class="qm-title">المقيّم الآلي</h2><p class="qm-sub">تقييم المقررات — جامعة القصيم</p></div>
                </div>
                <button class="qm-ib" id="qm-theme" title="تبديل المظهر">${theme === 'dark' ? ICON.sun : ICON.moon}</button>
                <button class="qm-ib" id="qm-close" title="إغلاق">${ICON.close}</button>
            </div>
            <div class="qm-sec qm-prog">
                <div class="qm-prog-top">
                    <div class="qm-bigline"><span class="qm-big" id="qm-big">—</span><span class="qm-cap" id="qm-cap">جارٍ تحميل المقررات</span></div>
                    <span class="qm-time" id="qm-time">0:00</span>
                </div>
                <div class="qm-bar"><i id="qm-fill"></i></div>
                <div class="qm-nums"><span class="n-ok"><b id="qm-done">0</b>مكتملة</span><span class="n-left"><b id="qm-left">0</b>متبقية</span><span class="n-bad"><b id="qm-fail">0</b>تعذّرت</span></div>
            </div>
            <div class="qm-courses">
                <div class="qm-sec-h"><h3>المقررات</h3><span class="qm-count" id="qm-count"></span></div>
                <label class="qm-search">${ICON.search}<input type="search" id="qm-search" placeholder="ابحث برمز المقرر أو اسمه" autocomplete="off"></label>
                <label class="qm-all"><input type="checkbox" class="qm-cb" id="qm-all">تحديد الكل</label>
                <div class="qm-list" id="qm-list"><p class="qm-empty">جارٍ تحميل المقررات…</p></div>
            </div>
            <div class="qm-dock">
                <div class="qm-rate">
                    <div class="qm-sec-h"><h3>الإجابة الافتراضية</h3><span class="qm-hint">أسئلة التحقق تُجاب تلقائياً</span></div>
                    <div class="qm-scale" id="qm-rate" role="radiogroup" aria-label="الإجابة الافتراضية">${LEVELS.map((l, i) => `<button type="button" role="radio" data-v="${i}" aria-checked="${String(i) === initialRate}">${l}</button>`).join('')}</div>
                </div>
                <div class="qm-actions"><button id="qm-run" disabled>جارٍ التحميل</button><button id="qm-pause" title="إيقاف مؤقت">${ICON.pause}</button></div>
                <div id="qm-status"><span class="qm-dot"></span><span id="qm-status-txt">جارٍ فتح صفحة التقييم…</span></div>
                <div class="qm-foot">Developed by <a href="https://t.me/MUTLAQ1" target="_blank">MUTLAQ</a></div>
            </div>
        </div>
        <div id="qm-frame-box"><div class="qm-frame-in"><iframe id="qm-ifr" src="${esc(location.href)}"></iframe></div></div>
    </div>`;

    const $ = id => d.getElementById(id);
    const root = $('qm-root'), ifr = $('qm-ifr'), btn = $('qm-run'), pauseBtn = $('qm-pause');
    const stWrap = $('qm-status'), stTxt = $('qm-status-txt');
    const all = $('qm-all'), cnt = $('qm-count'), listEl = $('qm-list'), searchEl = $('qm-search');
    const sidebar = $('qm-sidebar'), rateEl = $('qm-rate'), rateBtns = [...rateEl.querySelectorAll('button')];
    const bigEl = $('qm-big'), capEl = $('qm-cap'), fillEl = $('qm-fill'), doneEl = $('qm-done'), leftEl = $('qm-left'), failEl = $('qm-fail'), timeEl = $('qm-time');
    let rate = +initialRate;

    const setStatus = (txt, type) => { stTxt.textContent = txt; stWrap.className = type || ''; };

    let courses = [], items = new Map(), chks = [], gchks = [], loaded = false;
    const doneKeys = new Set();
    let queue = [], current = null, running = false, paused = false, phase = 'idle', ticks = 0, attempts = 0;
    let total = 0, done = 0, failed = 0, startTime = 0, timerInt = null, navTicks = 0;
    const fails = [];

    $('qm-close').onclick = () => {
        let url = location.href;
        try { url = ifr.contentWindow.location.href; } catch (e) {}
        location.assign(url);
    };

    $('qm-theme').onclick = () => {
        theme = theme === 'dark' ? 'light' : 'dark';
        root.dataset.theme = theme;
        $('qm-theme').innerHTML = theme === 'dark' ? ICON.sun : ICON.moon;
        try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    };

    const fmtTime = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const pending = () => courses.filter(c => c.link && !doneKeys.has(c.key)).length;

    const updateProgress = () => {
        if (!total) {
            const p = pending();
            bigEl.textContent = loaded ? p : '—';
            capEl.textContent = loaded ? (p ? 'مقرر بانتظار التقييم' : 'كل المقررات مُقيَّمة') : 'جارٍ تحميل المقررات';
            fillEl.style.width = '0%';
            doneEl.textContent = 0; failEl.textContent = 0; leftEl.textContent = loaded ? p : 0;
            return;
        }
        const n = done + failed;
        bigEl.innerHTML = `${n}<small> / ${total}</small>`;
        capEl.textContent = running ? (paused ? 'موقوف مؤقتاً' : 'جارٍ التقييم') : 'نتيجة آخر تشغيل';
        fillEl.style.width = Math.round((n / total) * 100) + '%';
        doneEl.textContent = done; failEl.textContent = failed; leftEl.textContent = Math.max(0, total - n);
    };

    const markItem = (key, state, note) => {
        const it = items.get(key);
        if (!it) return;
        it.classList.remove('state-active', 'state-done', 'state-fail', 'state-retry');
        if (state) it.classList.add('state-' + state);
        it.querySelector('.qm-note').textContent = note || '';
    };

    const syncAll = () => {
        gchks.forEach(g => {
            const kids = chks.filter(c => c.dataset.g === g.dataset.g && !c.disabled && !c.closest('.qm-row').classList.contains('hidden'));
            const on = kids.filter(c => c.checked).length;
            if (!running) g.disabled = !kids.length;
            g.checked = kids.length > 0 && on === kids.length;
            g.indeterminate = on > 0 && on < kids.length;
        });
        const vis = chks.filter(c => !c.disabled && !c.closest('.qm-row').classList.contains('hidden'));
        const on = vis.filter(c => c.checked).length;
        all.checked = vis.length > 0 && on === vis.length;
        all.indeterminate = on > 0 && on < vis.length;
    };

    const updateUI = () => {
        if (running) return;
        const n = chks.filter(c => c.checked && !c.disabled).length;
        cnt.textContent = courses.length ? `${n} محدد من ${pending()}` : '';
        btn.classList.remove('finished');
        btn.disabled = !n;
        btn.textContent = n ? (n === 1 ? 'ابدأ تقييم مقرر واحد' : n === 2 ? 'ابدأ تقييم مقررين' : `ابدأ تقييم ${n} ${n <= 10 ? 'مقررات' : 'مقرراً'}`) : 'حدّد مقرراً للبدء';
        syncAll();
    };

    const groupsOf = rows => {
        const m = new Map();
        rows.forEach((c, i) => {
            const g = c.code + '|' + c.name;
            if (!m.has(g)) m.set(g, { code: c.code, name: c.name, idx: [] });
            m.get(g).idx.push(i);
        });
        return [...m.values()];
    };

    const renderCourses = rows => {
        courses = rows; loaded = true;
        items.clear();
        if (!rows.length) {
            listEl.innerHTML = '<p class="qm-empty">لا توجد مقررات في صفحة التقييم</p>';
            chks = []; gchks = [];
        } else {
            listEl.innerHTML = groupsOf(rows).map((g, gi) => `<div class="qm-grp" data-g="${gi}">
                <label class="qm-grp-h"><input type="checkbox" class="qm-cb gchk" data-g="${gi}"><span class="qm-gname">${esc(g.name)}</span><span class="qm-code">${esc(g.code)}</span></label>
                ${g.idx.map(i => {
                    const c = rows[i], locked = !c.link;
                    return `<label class="qm-row${locked ? ' locked state-done' : ''}" data-i="${i}">
                        <input type="checkbox" class="qm-cb chk" data-i="${i}" data-g="${gi}"${locked ? ' disabled' : ''}>
                        <span class="qm-rtxt"><span class="qm-act">${esc(c.act || 'المقرر')}</span>${c.sec ? `<span class="qm-secn">شعبة ${esc(c.sec)}</span>` : ''}<span class="qm-note">${locked ? esc(c.status && !/لم/.test(c.status) ? c.status : 'مُقيَّم') : ''}</span></span>
                        <span class="qm-st"></span></label>`;
                }).join('')}</div>`).join('');
            listEl.querySelectorAll('.qm-row').forEach(el => items.set(rows[+el.dataset.i].key, el));
            chks = [...listEl.querySelectorAll('.chk')];
            gchks = [...listEl.querySelectorAll('.gchk')];
            chks.forEach(c => c.onchange = updateUI);
            gchks.forEach(g => g.onchange = () => {
                chks.filter(c => c.dataset.g === g.dataset.g && !c.disabled && !c.closest('.qm-row').classList.contains('hidden')).forEach(c => c.checked = g.checked);
                updateUI();
            });
        }
        const p = pending();
        setStatus(p ? 'حدّد المقررات ثم اضغط ابدأ' : 'ما فيه مقررات تحتاج تقييم', '');
        updateProgress();
        updateUI();
    };

    all.onchange = e => { chks.forEach(c => { if (!c.disabled && !c.closest('.qm-row').classList.contains('hidden')) c.checked = e.target.checked; }); updateUI(); };

    searchEl.addEventListener('input', () => {
        const q = norm(searchEl.value).toLowerCase();
        let visible = 0;
        items.forEach(it => {
            const c = courses[+it.dataset.i];
            const match = !q || `${c.code} ${c.code.replace(/\s/g, '')} ${c.name} ${c.act} ${c.sec}`.toLowerCase().includes(q);
            it.classList.toggle('hidden', !match);
            if (match) visible++;
        });
        listEl.querySelectorAll('.qm-grp').forEach(g => g.classList.toggle('hidden', !g.querySelector('.qm-row:not(.hidden)')));
        let empty = listEl.querySelector('.qm-empty');
        if (!visible && courses.length && !empty) { empty = d.createElement('p'); empty.className = 'qm-empty'; empty.textContent = 'لا نتائج مطابقة'; listEl.appendChild(empty); }
        else if (visible && empty) empty.remove();
        syncAll();
    });

    $('qm-drag').addEventListener('click', () => { if (innerWidth <= 768) { sidebar.classList.remove('collapsed'); sidebar.classList.toggle('expanded'); } });
    $('qm-brand').addEventListener('click', () => { if (innerWidth <= 768) { sidebar.classList.remove('expanded'); sidebar.classList.toggle('collapsed'); } });

    rateBtns.forEach(b => b.onclick = () => {
        rate = +b.dataset.v;
        rateBtns.forEach(x => x.setAttribute('aria-checked', String(x === b)));
        try { localStorage.setItem(RATE_KEY, String(rate)); } catch (er) {}
    });

    const lockControls = on => {
        [all, searchEl, ...chks, ...gchks, ...rateBtns].forEach(el => {
            if (on) { el.dataset.wasDisabled = el.disabled ? '1' : ''; el.disabled = true; }
            else el.disabled = el.dataset.wasDisabled === '1';
        });
    };

    const paintPause = () => {
        pauseBtn.innerHTML = paused ? ICON.play : ICON.pause;
        pauseBtn.title = paused ? 'استئناف' : 'إيقاف مؤقت';
    };

    pauseBtn.onclick = () => {
        paused = !paused;
        paintPause();
        setStatus(paused ? 'موقوف مؤقتاً — اضغط ▶ للمتابعة' : 'جارٍ المتابعة…', paused ? '' : 'busy');
        updateProgress();
    };

    btn.onclick = () => {
        const picked = chks.filter(c => c.checked && !c.disabled).map(c => courses[+c.dataset.i]);
        if (!picked.length || running) return;
        queue = picked.slice();
        total = queue.length; done = 0; failed = 0; fails.length = 0;
        running = true; paused = false; phase = 'pick'; current = null;
        picked.forEach(c => { delete c.retried; markItem(c.key, null); });
        paintPause();
        startTime = Date.now();
        timeEl.textContent = '0:00';
        clearInterval(timerInt);
        timerInt = setInterval(() => { timeEl.textContent = fmtTime(Math.floor((Date.now() - startTime) / 1000)); }, 1000);
        lockControls(true);
        btn.disabled = true;
        btn.classList.remove('finished');
        btn.textContent = 'جارٍ التقييم…';
        pauseBtn.classList.add('visible');
        setStatus('بدء المعالجة…', 'busy');
        updateProgress();
        if (innerWidth <= 768) sidebar.classList.add('collapsed');
    };

    const finish = () => {
        running = false; phase = 'idle'; current = null;
        clearInterval(timerInt);
        pauseBtn.classList.remove('visible');
        lockControls(false);
        updateProgress();
        updateUI();
        if (failed) {
            const n = chks.filter(c => c.checked && !c.disabled).length;
            if (n) btn.textContent = `أعد محاولة المتعذّرة (${n})`;
            const ff = listEl.querySelector('.state-fail');
            if (ff) ff.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } else {
            btn.disabled = false;
            btn.classList.add('finished');
            btn.textContent = 'تمت المهمة ✓';
        }
        setStatus(failed ? `اكتمل ${done} من ${total}، وتعذّر ${failed} — السبب مكتوب تحت كل مقرر، وتقدر تعيد تشغيلها.` : `اكتمل تقييم ${done} من ${total} بنجاح`, failed ? 'err' : 'ok');
        if (innerWidth <= 768) sidebar.classList.remove('collapsed');
    };

    const chkOf = key => { const it = items.get(key); return it ? it.querySelector('.chk') : null; };

    const succeed = () => {
        doneKeys.add(current.key);
        markItem(current.key, 'done', 'تم التقييم الآن');
        const it = items.get(current.key), ch = chkOf(current.key);
        if (it) it.classList.add('locked');
        if (ch) { ch.checked = false; ch.dataset.wasDisabled = '1'; }
        done++; updateProgress();
        current = null; phase = 'pick';
    };

    const fail = (reason, retry) => {
        if (current && retry && !current.retried) {
            current.retried = true;
            markItem(current.key, 'retry', `${reason} — ستُعاد المحاولة`);
            queue.push(current);
            setStatus(`إعادة محاولة لاحقاً: ${current.code} ${current.act}`, 'busy');
            current = null; phase = 'pick';
            return;
        }
        if (current) {
            markItem(current.key, 'fail', reason);
            fails.push(`${current.code}${current.act ? ' ' + current.act : ''} (${reason})`);
            failed++; updateProgress();
        }
        current = null; phase = 'pick';
    };

    const choose = (qText, opts) => {
        if (TRAP_RE.test(qText)) {
            const hit = opts.filter(x => x.t).sort((a, b) => b.t.length - a.t.length).find(x => qText.includes(x.t));
            if (hit) return { r: hit.r, trap: true };
            if (STRONG_TRAP_RE.test(qText)) return { r: null, trap: true };
        }
        const byLabel = opts.find(x => x.t === LEVELS[rate]);
        return { r: (byLabel || opts[Math.min(rate, opts.length - 1)]).r, trap: false };
    };

    const headerOf = table => {
        const h = [...table.rows].find(tr => !tr.querySelector('input[type="radio"]') && [...tr.cells].filter(c => LEVELS.some(l => norm(c.textContent) === l) || /محايد/.test(c.textContent)).length >= 3);
        return h ? [...h.cells].map(c => norm(c.textContent)) : [];
    };

    const fillForm = doc => {
        const groups = [];
        const qs = [...doc.querySelectorAll('.evQ')];
        if (qs.length) {
            qs.forEach(q => {
                const rds = [...q.querySelectorAll('input[type="radio"]')];
                if (rds.length) groups.push({ text: norm((q.querySelector('.evQT') || q).textContent), opts: rds.map(r => ({ r, t: norm((r.closest('label') || r.parentElement).textContent) })) });
            });
        } else {
            doc.querySelectorAll('table').forEach(table => {
                const head = headerOf(table);
                [...table.rows].forEach(row => {
                    const rds = [...row.querySelectorAll('input[type="radio"]')].filter(r => r.closest('tr') === row);
                    if (rds.length < 3) return;
                    groups.push({ text: norm(row.innerText), opts: rds.map(r => ({ r, t: head[r.closest('td,th').cellIndex] || '' })) });
                });
            });
        }
        let traps = 0, missing = 0;
        groups.forEach(g => {
            const { r, trap } = choose(g.text, g.opts);
            if (trap) r ? traps++ : missing++;
            if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
        });
        return { traps, missing, count: groups.length };
    };

    const formMatches = (doc, c) => {
        const head = norm([...doc.querySelectorAll('.raHChip b')].map(b => b.textContent).join(' '));
        if (!head) return true;
        const num = (c.code.match(/\d+/) || [''])[0];
        return head.includes(num) && (!c.act || head.includes(c.act));
    };

    const formMessage = doc => {
        const box = doc.querySelector('#validationDlg[open], .message.error, .message.success, [id$="errorMsg"], [id$="errorMsg2"], .ui-messages, .msg');
        return box ? norm(box.textContent) : '';
    };

    const clickBack = doc => {
        const b = doc.getElementById('frm:back2') || [...doc.querySelectorAll('a, button, input[type="button"], input[type="submit"]')].find(x => /^(رجوع|عودة|العودة|Back)$/.test(norm(x.textContent || x.value || ''))) || doc.querySelector('a[id*="back"]');
        if (b) { b.click(); return true; }
        return openList(doc);
    };

    const tick = () => {
        let doc;
        try { doc = ifr.contentDocument; } catch (e) { return; }
        if (!doc || doc.readyState !== 'complete' || !doc.body) return;
        const view = viewOf(doc);

        if (!loaded && !running) {
            if (view === 'list') { renderCourses(readRows(doc)); return; }
            if (++navTicks % sleepTicks(4000) === 1 && !openList(doc)) setStatus('افتح صفحة "تقييم المقررات" ثم شغّل الأداة', 'err');
            return;
        }
        if (!running || paused) return;
        ticks++;

        if (view === 'other') {
            if (phase === 'saving' && OK_RE.test(norm(doc.body.innerText))) { phase = 'returning'; ticks = 0; clickBack(doc); return; }
            if (ticks > sleepTicks(3000)) { ticks = 0; (phase === 'saving' || phase === 'returning') ? clickBack(doc) : openList(doc); }
            return;
        }

        if (view === 'list') {
            if (phase === 'saving' || phase === 'returning') {
                const row = readRows(doc).find(r => r.key === current.key);
                if (phase === 'saving' && row && row.link) fail('لم يُحفظ', true);
                else succeed();
                ticks = 0;
                return;
            }
            if (phase === 'opening') {
                if (doc.querySelector('[data-qm-clicked]')) {
                    if (ticks > sleepTicks(15000)) { ticks = 0; phase = 'pick'; }
                    return;
                }
                if (ticks < sleepTicks(1200)) return;
                phase = 'pick';
            }
            if (phase === 'pick') {
                if (!current) {
                    if (!queue.length) return finish();
                    current = queue.shift(); attempts = 0;
                }
                const row = readRows(doc).find(r => r.key === current.key);
                if (!row) return fail('غير موجود');
                if (!row.link) return succeed();
                if (++attempts > 3) return fail('لا يستجيب');
                setStatus(`فتح: ${current.code} ${current.act}`, 'busy');
                markItem(current.key, 'active', 'جارٍ التقييم…');
                row.link.setAttribute('data-qm-clicked', '1');
                row.link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
                row.link.click();
                phase = 'opening'; ticks = 0;
            }
            return;
        }

        if (view === 'form') {
            if (!current) { clickBack(doc); return; }
            if (phase === 'opening' || phase === 'pick') {
                if (!formMatches(doc, current)) { clickBack(doc); fail('فُتح مقرر آخر'); return; }
                setStatus(`تعبئة: ${current.code} ${current.act}`, 'busy');
                const { traps, missing, count } = fillForm(doc);
                if (!count) return;
                if (missing) { clickBack(doc); fail('سؤال تحقق غير مفهوم'); return; }
                const marker = doc.querySelector('.evQ input[type="radio"], input[type="radio"]');
                if (marker) marker.setAttribute('data-qm-sent', '1');
                setStatus(`حفظ: ${current.code} ${current.act}${traps ? ` (${traps} تحقق)` : ''}`, 'busy');
                const save = doc.getElementById('frm:saveLinkBtn');
                if (save) save.click();
                else if (typeof doc.defaultView.submitForm === 'function') doc.defaultView.submitForm('/qu');
                else doc.forms[0].submit();
                phase = 'saving'; ticks = 0;
                return;
            }
            if (phase === 'saving') {
                const dlg = doc.querySelector('#validationDlg[open]');
                if (dlg) { clickBack(doc); fail(norm(dlg.textContent).slice(0, 40) || 'نقص إجابات'); return; }
                if (doc.querySelector('[data-qm-sent]')) {
                    if (ticks > sleepTicks(20000)) { clickBack(doc); fail('انتهت المهلة', true); }
                    return;
                }
                const msg = formMessage(doc) || norm(doc.body.innerText).slice(0, 4000);
                if (OK_RE.test(msg)) { phase = 'returning'; ticks = 0; clickBack(doc); return; }
                clickBack(doc); fail('رفض الحفظ', true);
                return;
            }
            if (phase === 'returning' && ticks > sleepTicks(5000)) { ticks = 0; clickBack(doc); }
        }
    };

    setInterval(tick, 400);
})();
