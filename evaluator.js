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

    const label = c => `${c.code} - ${c.name}${c.act ? ` (${c.act})` : ''}`;

    const css = `
        @import url("https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Alexandria:wght@600;700&display=swap");
        :root {
            --primary: #6ea8ff; --primary-dark: #4b7dcc; --primary-soft: rgba(110,168,255,0.12); --primary-glow: rgba(110,168,255,0.35);
            --success: #34d399; --warn: #fbbf24; --danger: #f87171;
            --bg: #08090c; --card: rgba(18,20,26,0.72); --card-solid: #14161d;
            --border: rgba(255,255,255,0.08); --border-strong: rgba(255,255,255,0.16);
            --text: #e7e9ee; --text-muted: #8b909c;
            --font-body: "IBM Plex Sans Arabic", sans-serif; --font-title: "Alexandria", "IBM Plex Sans Arabic", sans-serif;
            --radius: 14px; --anim: 0.28s cubic-bezier(0.22,0.61,0.36,1);
        }
        * { -webkit-tap-highlight-color: transparent; }
        body { margin: 0; overflow: hidden; background: var(--bg); font-family: var(--font-body); color: var(--text); }
        #qm-root { display: flex; height: 100vh; width: 100vw; overflow: hidden; direction: rtl; opacity: 0; animation: qmFade 0.45s ease forwards; }
        @keyframes qmFade { to { opacity: 1; } }
        @keyframes qmSlide { from { transform: translateX(16px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes qmSpin { to { transform: rotate(360deg); } }
        @keyframes qmPop { 0% { transform: scale(0.6); opacity: 0; } 60% { transform: scale(1.08); } 100% { transform: scale(1); opacity: 1; } }
        @keyframes qmPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }
        #qm-sidebar { width: 420px; min-width: 420px; background: var(--card); border-left: 1px solid var(--border); display: flex; flex-direction: column; padding: 22px; box-sizing: border-box; box-shadow: -20px 0 60px rgba(0,0,0,0.45); z-index: 1000; backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px); position: relative; overflow-y: auto; transition: height 0.4s cubic-bezier(0.25,1,0.5,1); }
        #qm-frame-box { flex: 1; position: relative; background: #fff; border-radius: 22px 0 0 22px; overflow: hidden; margin: 10px 0 10px 10px; }
        iframe { width: 100%; height: 100%; border: none; }
        .qm-handle { display: none; width: 46px; height: 5px; background: var(--border-strong); border-radius: 99px; margin: -8px auto 14px; cursor: pointer; }
        .qm-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; }
        .qm-brand { cursor: pointer; }
        .qm-title { margin: 0; font-family: var(--font-title); font-size: 1.4rem; font-weight: 700; color: #fff; }
        .qm-subtitle { margin: 1px 0 0; font-size: 0.72rem; color: var(--text-muted); font-weight: 500; }
        .qm-close { background: rgba(255,255,255,0.04); color: var(--text-muted); border: 1px solid var(--border); width: 38px; height: 38px; border-radius: 11px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 1.4rem; transition: var(--anim); flex-shrink: 0; }
        .qm-close:hover { background: rgba(248,113,113,0.14); color: var(--danger); border-color: rgba(248,113,113,0.3); transform: rotate(90deg); }
        .qm-progress-wrap { margin-bottom: 16px; }
        .qm-progress-top { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
        .qm-progress-label { font-size: 0.8rem; color: var(--text-muted); font-weight: 600; }
        .qm-progress-pct { font-family: var(--font-title); font-size: 1.05rem; font-weight: 700; color: var(--primary); }
        .qm-progress-bar { height: 8px; background: rgba(255,255,255,0.06); border-radius: 99px; overflow: hidden; }
        .qm-progress-fill { height: 100%; width: 0%; border-radius: 99px; background: linear-gradient(90deg, var(--primary-dark), var(--primary)); transition: width 0.5s cubic-bezier(0.25,1,0.5,1); box-shadow: 0 0 12px var(--primary-glow); }
        .qm-chips { display: flex; gap: 8px; margin-bottom: 16px; }
        .qm-chip { flex: 1; background: rgba(255,255,255,0.03); border: 1px solid var(--border); border-radius: 12px; padding: 9px 6px; text-align: center; }
        .qm-chip-val { font-family: var(--font-title); font-size: 1.15rem; font-weight: 700; color: var(--text); line-height: 1.1; }
        .qm-chip-lbl { font-size: 0.65rem; color: var(--text-muted); margin-top: 3px; font-weight: 500; }
        .qm-chip.done .qm-chip-val { color: var(--success); }
        .qm-chip.left .qm-chip-val { color: var(--warn); }
        .qm-chip.fail .qm-chip-val { color: var(--danger); }
        .qm-search-box { position: relative; margin-bottom: 12px; }
        .qm-search { width: 100%; box-sizing: border-box; padding: 11px 40px 11px 14px; background: rgba(0,0,0,0.28); border: 1px solid var(--border); border-radius: 12px; color: var(--text); font-family: var(--font-body); font-size: 0.88rem; font-weight: 500; transition: var(--anim); }
        .qm-search::placeholder { color: var(--text-muted); }
        .qm-search:focus { outline: none; border-color: var(--primary); background: rgba(0,0,0,0.4); }
        .qm-search-icon { position: absolute; right: 13px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; font-size: 0.9rem; }
        .qm-stats { display: flex; justify-content: space-between; align-items: center; font-size: 0.82rem; color: var(--text-muted); margin-bottom: 12px; font-weight: 600; padding: 0 2px; }
        .qm-chk-wrap { display: flex; align-items: center; cursor: pointer; gap: 8px; }
        .qm-chk-wrap:hover { color: var(--text); }
        .qm-chk-wrap input { accent-color: var(--primary); width: 17px; height: 17px; cursor: pointer; }
        .qm-count { font-family: var(--font-title); font-size: 0.95em; color: var(--text); }
        .qm-list { flex: 1 1 auto; min-height: 170px; overflow-y: auto; margin-bottom: 18px; padding-right: 4px; }
        .qm-header, .qm-progress-wrap, .qm-chips, .qm-search-box, .qm-stats, .qm-controls, #qm-status, .qm-footer { flex-shrink: 0; }
        .qm-empty { text-align: center; color: var(--text-muted); font-size: 0.85rem; padding: 30px 0; }
        .qm-item { display: block; position: relative; margin-bottom: 9px; cursor: pointer; user-select: none; animation: qmSlide 0.35s var(--anim) backwards; }
        .qm-item.hidden { display: none; }
        .qm-item input { position: absolute; opacity: 0; height: 0; width: 0; }
        .qm-card-ui { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 13px 16px; background: rgba(255,255,255,0.025); border: 1px solid var(--border); border-radius: var(--radius); transition: var(--anim); color: var(--text); }
        .qm-card-txt { display: flex; flex-direction: column; gap: 3px; text-align: right; }
        .qm-card-txt b { font-size: 0.92rem; font-weight: 600; line-height: 1.4; }
        .qm-card-txt small { font-size: 0.74rem; color: var(--text-muted); font-weight: 500; }
        .qm-item:hover .qm-card-ui { transform: translateY(-1px); border-color: var(--border-strong); background: rgba(255,255,255,0.04); }
        .qm-item input:checked ~ .qm-card-ui { border-color: rgba(110,168,255,0.5); background: var(--primary-soft); }
        .qm-item input:checked ~ .qm-card-ui b { color: #fff; }
        .qm-item.locked { cursor: default; }
        .qm-item.locked .qm-card-ui { opacity: 0.45; }
        .qm-item.state-done .qm-card-ui { border-color: rgba(52,211,153,0.4); background: rgba(52,211,153,0.07); opacity: 0.8; }
        .qm-item.state-active .qm-card-ui { border-color: var(--warn); background: rgba(251,191,36,0.08); }
        .qm-item.state-fail .qm-card-ui { border-color: rgba(248,113,113,0.5); background: rgba(248,113,113,0.07); }
        .qm-icon { width: 22px; height: 22px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.18); display: flex; align-items: center; justify-content: center; transition: var(--anim); color: transparent; font-size: 12px; flex-shrink: 0; }
        .qm-item input:checked ~ .qm-card-ui .qm-icon { background: var(--primary); border-color: var(--primary); color: #fff; box-shadow: 0 0 12px var(--primary-glow); }
        .qm-item.state-done .qm-card-ui .qm-icon { background: var(--success); border-color: var(--success); color: #fff; animation: qmPop 0.4s ease; }
        .qm-item.state-active .qm-card-ui .qm-icon { border-color: var(--warn); border-top-color: transparent; color: transparent; background: none; box-shadow: none; animation: qmSpin 0.9s linear infinite; }
        .qm-item.state-fail .qm-card-ui .qm-icon { background: var(--danger); border-color: var(--danger); color: #fff; }
        .qm-controls { display: flex; flex-direction: column; gap: 12px; margin-top: auto; }
        .custom-select { position: relative; width: 100%; }
        .select-trigger { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; background: rgba(0,0,0,0.28); color: var(--text); border: 1px solid var(--border); border-radius: 12px; font-size: 0.92rem; font-weight: 600; cursor: pointer; transition: var(--anim); user-select: none; }
        .select-trigger:hover, .custom-select.active .select-trigger { border-color: var(--primary); background: rgba(0,0,0,0.42); color: #fff; }
        .select-trigger::after { content: ''; border: 5px solid transparent; border-top-color: var(--text-muted); margin-top: 4px; transition: var(--anim); }
        .custom-select.active .select-trigger::after { transform: rotate(180deg); border-top-color: var(--primary); margin-top: -4px; }
        .select-options { position: absolute; bottom: 112%; left: 0; right: 0; background: var(--card-solid); border: 1px solid var(--border-strong); border-radius: 12px; overflow: hidden; opacity: 0; visibility: hidden; transform: translateY(8px); transition: var(--anim); z-index: 100; box-shadow: 0 14px 44px rgba(0,0,0,0.55); }
        .custom-select.active .select-options { opacity: 1; visibility: visible; transform: translateY(0); }
        .option { padding: 12px 16px; cursor: pointer; color: var(--text); transition: var(--anim); border-bottom: 1px solid rgba(255,255,255,0.04); font-weight: 600; font-size: 0.9rem; }
        .option:last-child { border-bottom: none; }
        .option:hover { background: var(--primary-soft); color: #fff; padding-right: 22px; }
        .option.selected { color: var(--primary); background: rgba(110,168,255,0.06); }
        .qm-btn-row { display: flex; gap: 10px; }
        #qm-run { flex: 1; padding: 16px; border: none; border-radius: 99px; background: linear-gradient(90deg, var(--primary-dark), var(--primary)); color: #fff; font-family: var(--font-title); font-size: 1.02rem; font-weight: 700; cursor: pointer; box-shadow: 0 6px 22px var(--primary-glow); transition: var(--anim); display: flex; justify-content: center; align-items: center; gap: 9px; }
        #qm-run:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 10px 30px var(--primary-glow); }
        #qm-run:disabled { background: #23262e; color: #5c616b; box-shadow: none; cursor: not-allowed; }
        #qm-run.finished { background: linear-gradient(90deg, var(--success), #059669); box-shadow: 0 6px 22px rgba(52,211,153,0.4); color: #fff; }
        #qm-pause { display: none; width: 54px; border: 1px solid var(--border-strong); border-radius: 99px; background: rgba(255,255,255,0.04); color: var(--text); font-size: 1.1rem; cursor: pointer; transition: var(--anim); align-items: center; justify-content: center; }
        #qm-pause:hover { background: rgba(255,255,255,0.1); border-color: var(--primary); }
        #qm-pause.visible { display: flex; }
        #qm-status { margin-top: 14px; display: flex; align-items: center; gap: 8px; justify-content: center; font-size: 0.9rem; font-weight: 600; color: var(--text-muted); min-height: 22px; text-align: center; }
        .qm-status-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--text-muted); flex-shrink: 0; transition: var(--anim); }
        #qm-status.busy .qm-status-dot { background: var(--warn); box-shadow: 0 0 8px var(--warn); animation: qmPulse 1s infinite; }
        #qm-status.ok .qm-status-dot { background: var(--success); box-shadow: 0 0 8px var(--success); }
        #qm-status.err .qm-status-dot { background: var(--danger); box-shadow: 0 0 8px var(--danger); }
        .qm-footer { margin-top: 14px; text-align: center; font-size: 0.78rem; color: var(--text-muted); padding-top: 12px; border-top: 1px solid var(--border); font-family: var(--font-title); }
        .qm-footer a { color: var(--primary); text-decoration: none; }
        .qm-footer a:hover { color: #fff; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
        @media (max-width: 768px) {
            #qm-root { flex-direction: column-reverse; }
            #qm-sidebar { width: 100%; min-width: 100%; height: 72vh; border-left: none; border-top: 1px solid var(--border); border-radius: 22px 22px 0 0; padding: 18px 18px 12px; }
            #qm-sidebar.expanded { height: 92vh; }
            #qm-sidebar.collapsed { height: 120px; padding-bottom: 5px; }
            #qm-sidebar.collapsed .qm-search-box, #qm-sidebar.collapsed .qm-chips, #qm-sidebar.collapsed .qm-stats,
            #qm-sidebar.collapsed .qm-list, #qm-sidebar.collapsed .qm-controls, #qm-sidebar.collapsed .qm-footer { display: none !important; }
            #qm-frame-box { margin: 0; border-radius: 0; }
            .qm-list { min-height: 0; }
            .qm-handle { display: block; }
        }
    `;

    const optionsHTML = LEVELS.map((l, i) => `<div class="option${String(i) === initialRate ? ' selected' : ''}" data-value="${i}">${l}</div>`).join('');

    d.body.innerHTML = `<style>${css}</style>
    <div id="qm-root">
        <div id="qm-sidebar">
            <div class="qm-handle" id="qm-drag"></div>
            <div class="qm-header">
                <div class="qm-brand" id="qm-brand">
                    <h2 class="qm-title">المقيّم الآلي</h2>
                    <p class="qm-subtitle">تقييم المقررات — جامعة القصيم</p>
                </div>
                <button class="qm-close" id="qm-close" title="إغلاق">×</button>
            </div>
            <div class="qm-progress-wrap">
                <div class="qm-progress-top"><span class="qm-progress-label">التقدّم الكلي</span><span class="qm-progress-pct" id="qm-pct">0%</span></div>
                <div class="qm-progress-bar"><div class="qm-progress-fill" id="qm-fill"></div></div>
            </div>
            <div class="qm-chips">
                <div class="qm-chip done"><div class="qm-chip-val" id="qm-done">0</div><div class="qm-chip-lbl">مكتملة</div></div>
                <div class="qm-chip left"><div class="qm-chip-val" id="qm-left">—</div><div class="qm-chip-lbl">متبقية</div></div>
                <div class="qm-chip fail"><div class="qm-chip-val" id="qm-fail">0</div><div class="qm-chip-lbl">تعذّرت</div></div>
                <div class="qm-chip"><div class="qm-chip-val" id="qm-time">0:00</div><div class="qm-chip-lbl">الوقت</div></div>
            </div>
            <div class="qm-search-box">
                <input type="text" class="qm-search" id="qm-search" placeholder="ابحث برمز أو اسم المقرر...">
                <span class="qm-search-icon">🔍</span>
            </div>
            <div class="qm-stats">
                <label class="qm-chk-wrap"><input type="checkbox" id="qm-all"> تحديد الكل</label>
                <span class="qm-count" id="qm-count">—</span>
            </div>
            <div class="qm-list" id="qm-list"><div class="qm-empty">جارٍ تحميل المقررات...</div></div>
            <div class="qm-controls">
                <div class="custom-select" id="custom-select">
                    <div class="select-trigger" id="select-trigger">${LEVELS[initialRate]}</div>
                    <div class="select-options">${optionsHTML}</div>
                </div>
                <div class="qm-btn-row">
                    <button id="qm-run" disabled><span>جارٍ التحميل</span></button>
                    <button id="qm-pause" title="إيقاف مؤقت">⏸</button>
                </div>
            </div>
            <div id="qm-status"><span class="qm-status-dot"></span><span id="qm-status-txt">جارٍ فتح صفحة التقييم...</span></div>
            <div class="qm-footer">Developed by <a href="https://t.me/MUTLAQ1" target="_blank">MUTLAQ</a></div>
        </div>
        <div id="qm-frame-box"><iframe id="qm-ifr" src="${esc(location.href)}"></iframe></div>
    </div>`;

    const $ = id => d.getElementById(id);
    const ifr = $('qm-ifr'), btn = $('qm-run'), pauseBtn = $('qm-pause');
    const stWrap = $('qm-status'), stTxt = $('qm-status-txt');
    const all = $('qm-all'), cnt = $('qm-count'), listEl = $('qm-list'), searchEl = $('qm-search');
    const sidebar = $('qm-sidebar'), selectEl = $('custom-select'), trigger = $('select-trigger');
    const fillEl = $('qm-fill'), pctEl = $('qm-pct'), doneEl = $('qm-done'), leftEl = $('qm-left'), failEl = $('qm-fail'), timeEl = $('qm-time');
    const options = selectEl.querySelectorAll('.option');
    let rate = +initialRate;

    const setStatus = (txt, type) => { stTxt.textContent = txt; stWrap.className = type || ''; };

    let courses = [], items = new Map(), chks = [];
    let queue = [], current = null, running = false, paused = false, phase = 'idle', ticks = 0, attempts = 0;
    let total = 0, done = 0, failed = 0, startTime = 0, timerInt = null, navTicks = 0;
    const fails = [];

    $('qm-close').onclick = () => {
        let url = location.href;
        try { url = ifr.contentWindow.location.href; } catch (e) {}
        location.assign(url);
    };

    const fmtTime = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const updateProgress = () => {
        const pct = total ? Math.round(((done + failed) / total) * 100) : 0;
        fillEl.style.width = pct + '%';
        pctEl.textContent = pct + '%';
        doneEl.textContent = done;
        failEl.textContent = failed;
        leftEl.textContent = Math.max(0, total - done - failed);
    };

    const markItem = (key, state) => {
        const it = items.get(key);
        if (!it) return;
        it.classList.remove('state-active', 'state-done', 'state-fail');
        if (state) it.classList.add('state-' + state);
    };

    const syncAll = () => {
        const vis = chks.filter(c => !c.disabled && !c.closest('.qm-item').classList.contains('hidden'));
        all.checked = vis.length > 0 && vis.every(c => c.checked);
    };

    const updateUI = () => {
        if (running) return;
        const n = chks.filter(c => c.checked).length;
        cnt.textContent = `${n}/${chks.filter(c => !c.disabled).length}`;
        btn.classList.remove('finished');
        if (n > 0) { btn.innerHTML = `<span>بدء التقييم (${n})</span> 🚀`; btn.disabled = false; }
        else { btn.innerHTML = '<span>اختر مقرراً</span>'; btn.disabled = true; }
        syncAll();
    };

    const renderCourses = rows => {
        courses = rows;
        items.clear();
        if (!rows.length) { listEl.innerHTML = '<div class="qm-empty">لا توجد مقررات متاحة للتقييم</div>'; return; }
        listEl.innerHTML = rows.map((c, i) => {
            const locked = !c.link;
            return `<label class="qm-item${locked ? ' locked state-done' : ''}" data-i="${i}" style="animation-delay:${i * 35}ms">
                <input type="checkbox" class="chk" data-i="${i}"${locked ? ' disabled' : ''}>
                <div class="qm-card-ui"><div class="qm-card-txt"><b>${esc(c.code)} — ${esc(c.name)}</b><small>${esc([c.act, c.sec && 'شعبة ' + c.sec, locked ? (c.status || 'مُقيَّم') : ''].filter(Boolean).join(' · '))}</small></div><div class="qm-icon">✓</div></div>
            </label>`;
        }).join('');
        listEl.querySelectorAll('.qm-item').forEach(el => items.set(rows[+el.dataset.i].key, el));
        chks = Array.from(listEl.querySelectorAll('.chk'));
        chks.forEach(c => c.onchange = updateUI);
        setStatus(`${rows.filter(r => r.link).length} مقرر بانتظار التقييم`, '');
        updateUI();
    };

    all.onchange = e => { chks.forEach(c => { if (!c.disabled && !c.closest('.qm-item').classList.contains('hidden')) c.checked = e.target.checked; }); updateUI(); };

    searchEl.addEventListener('input', () => {
        const q = norm(searchEl.value).toLowerCase();
        let visible = 0;
        items.forEach((it, key) => {
            const c = courses[+it.dataset.i];
            const match = `${c.code} ${c.code.replace(/\s/g, '')} ${c.name} ${c.act}`.toLowerCase().includes(q);
            it.classList.toggle('hidden', !match);
            if (match) visible++;
        });
        let empty = listEl.querySelector('.qm-empty');
        if (!visible && !empty) { empty = d.createElement('div'); empty.className = 'qm-empty'; empty.textContent = 'لا نتائج'; listEl.appendChild(empty); }
        else if (visible && empty) empty.remove();
        syncAll();
    });

    $('qm-drag').addEventListener('click', () => { if (innerWidth <= 768) { sidebar.classList.remove('collapsed'); sidebar.classList.toggle('expanded'); } });
    $('qm-brand').addEventListener('click', () => { if (innerWidth <= 768) { sidebar.classList.remove('expanded'); sidebar.classList.toggle('collapsed'); } });

    trigger.addEventListener('click', e => { e.stopPropagation(); selectEl.classList.toggle('active'); });
    options.forEach(opt => opt.addEventListener('click', e => {
        e.stopPropagation();
        rate = +opt.dataset.value;
        trigger.textContent = opt.textContent;
        try { localStorage.setItem(RATE_KEY, String(rate)); } catch (er) {}
        options.forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        selectEl.classList.remove('active');
    }));
    d.addEventListener('click', e => { if (!selectEl.contains(e.target)) selectEl.classList.remove('active'); });

    const lockControls = on => {
        [all, searchEl, ...chks].forEach(el => { if (on) { el.dataset.wasDisabled = el.disabled ? '1' : ''; el.disabled = true; } else el.disabled = el.dataset.wasDisabled === '1'; });
        selectEl.style.pointerEvents = on ? 'none' : '';
        selectEl.style.opacity = on ? '0.6' : '';
    };

    pauseBtn.onclick = () => {
        paused = !paused;
        pauseBtn.textContent = paused ? '▶' : '⏸';
        pauseBtn.title = paused ? 'استئناف' : 'إيقاف مؤقت';
        setStatus(paused ? 'موقوف مؤقتاً' : 'جارٍ المتابعة...', paused ? '' : 'busy');
    };

    btn.onclick = () => {
        const picked = chks.filter(c => c.checked).map(c => courses[+c.dataset.i]);
        if (!picked.length || running) return;
        queue = picked.slice();
        total = queue.length; done = 0; failed = 0; fails.length = 0;
        running = true; paused = false; phase = 'pick'; current = null;
        picked.forEach(c => { delete c.retried; markItem(c.key, null); });
        updateProgress();
        startTime = Date.now();
        clearInterval(timerInt);
        timerInt = setInterval(() => { timeEl.textContent = fmtTime(Math.floor((Date.now() - startTime) / 1000)); }, 1000);
        lockControls(true);
        btn.disabled = true;
        btn.innerHTML = '<span>جارٍ المعالجة</span> ⏳';
        pauseBtn.classList.add('visible');
        setStatus('بدء المعالجة...', 'busy');
        if (innerWidth <= 768) sidebar.classList.add('collapsed');
    };

    const finish = () => {
        running = false; phase = 'idle'; current = null;
        clearInterval(timerInt);
        pauseBtn.classList.remove('visible');
        lockControls(false);
        btn.disabled = false;
        btn.classList.add('finished');
        btn.innerHTML = '<span>تمت المهمة</span> 🎉';
        const msg = failed ? `اكتمل ${done} وتعذّر ${failed}: ${fails.join('، ')}` : `اكتملت جميع المواد (${done}) بنجاح`;
        setStatus(msg, failed ? 'err' : 'ok');
        if (innerWidth <= 768) sidebar.classList.remove('collapsed');
        setTimeout(() => {
            const doc = ifr.contentDocument;
            if (doc && viewOf(doc) === 'list') renderCourses(readRows(doc));
            setStatus(msg, failed ? 'err' : 'ok');
            btn.disabled = false;
            btn.classList.add('finished');
            btn.innerHTML = '<span>تمت المهمة</span> 🎉';
        }, 600);
    };

    const succeed = () => {
        markItem(current.key, 'done');
        done++; updateProgress();
        current = null; phase = 'pick';
    };

    const fail = (reason, retry) => {
        if (current && retry && !current.retried) {
            current.retried = true;
            markItem(current.key, null);
            queue.push(current);
            setStatus(`إعادة محاولة لاحقاً: ${current.code} ${current.act}`, 'busy');
            current = null; phase = 'pick';
            return;
        }
        if (current) {
            markItem(current.key, 'fail');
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

        if (!courses.length && !running) {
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
                markItem(current.key, 'active');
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
