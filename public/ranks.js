// ranks.js
// EXP Leaderboard & Progress: per-character EXP tracking with two tabs.
//   - リーダーボード: sortable table (yesterday / 7d / 14d / 30d averages,
//     +1..+5 level ETAs, predicted order of reaching Lv.290 / Lv.295).
//     Clicking a row opens a modal with that character's level / daily-EXP chart (7/14/30/90d).
//   - 推移: pick characters from the roster list and overlay their curves
//     on a single Chart.js chart (level / delta / cumulative EXP / daily EXP).
//     The window is the last N days, or an explicit date range.
//
// Data source: Nexon の公式ランキング（Worker の /api 経由）。返るのは「今の Lv と
// レベル内EXP」だけなので、1日1回（日本時間1時以降）このブラウザに記録して推移を作る。
// 日ごとの獲得EXPは記録どうしの累計EXPの差。開かなかった日は差を日数で均等に割る。
// （2026-10 まで使っていた MapleHub・MapleBot は Bot 対策で取れなくなった。そのころに
// 取り込んだ過去の日次データはキャッシュにそのまま残る。）
//
// Level predictions use tnlData (exp_data.js, Lv.200-299). Characters outside
// that table show "—" instead of a forecast.
//
// Persistence:
//   - Roster:  localStorage[gmsManager.ranks.roster] = [{name, region}, ...]
//   - Cache:   localStorage[gmsManager.ranks.cache]  = { 'na:name': { labels, values, expDaily, charInfo, last, base, importedAt } }
//              last = 最後の記録 { date, lv, within, cum }、base = その前の記録（同じ日に取り直したときの差の基準）
//   - Prefs:   localStorage[gmsManager.ranks.prefs]  = { range, yMode, region, tab, sortKey, sortDir, selected, detailMode, detailRange }
//
//   values[]   : fractional level per day  (Lv + withinLevelExp / TNL(level))
//   expDaily[] : EXP gained that day (raw number; the series ends on yesterday)

const ranks = {
    STORAGE_KEY: 'gmsManager.ranks.roster',
    CACHE_KEY:   'gmsManager.ranks.cache',
    PREFS_KEY:   'gmsManager.ranks.prefs',

    SNAPSHOT_HOUR_JST: 1, // 日本時間1時を過ぎたら、その前日分として記録する

    initialized: false,
    roster: [],          // [{ name, region }]
    cache: {},           // { 'na:name': { labels, values, expDaily, charInfo, importedAt } }
    busy: false,
    autoAttemptAt: 0,    // last automatic refresh attempt (epoch ms)
    _watcher: null,

    // tabs & leaderboard state
    activeTab: 'board',  // 'board' | 'trend'
    sortKey: 'char',     // column key
    sortDir: 'desc',
    detailKey: null,     // cache key of the character shown in the chart modal
    boardOrder: [],      // cache keys in the order the board last drew them (for ◀ ▶ in the modal)
    detailMode: 'level', // 'level' | 'exp'
    detailRange: 30,     // 7 | 14 | 30 | 90
    detailChart: null,

    // trend tab state
    selectedKeys: null,  // array of cache keys shown in the trend chart (null = all)
    selectedRange: 14,   // 7 | 14 | 30 | 90
    dateFrom: null,      // 'YYYY-MM-DD'。入っていれば selectedRange より優先する
    dateTo: null,        // 'YYYY-MM-DD'
    yMode: 'absolute',   // 'absolute' | 'delta' | 'expCum' | 'exp'
    pickedRegion: 'na',  // for the import form
    chart: null,

    // キャラの線の色。カテゴリ色（低彩度）から取る。canvas でも使うので mmColor で値にする
    get PALETTE() {
        return ['indigo', 'cyan', 'gold', 'green', 'red', 'purple', 'lime', 'orange', 'sky', 'pink', 'teal', 'magenta'].map(n => mmColor(`cat-${n}`));
    },

    init() {
        if (this.initialized) return;
        this.initialized = true;
        this.loadPrefs();
        this.loadRoster();
        this.loadCache();
        this.bindUI();
        this.renderRegionButtons();
        this.renderAll();
        this.autoRefresh();     // pull a new day's snapshot if 01:00 JST has passed
        this.startAutoWatcher();
    },

    /* ---------- auto refresh ---------- */

    // 直近の日本時間1時（記録の区切り）。これより前に取った記録は1日遅れている。
    lastSnapshotAt(now = new Date()) {
        const JST = 9 * 3600000;
        const j = new Date(now.getTime() + JST); // shifted, so getUTC* reads as JST
        const ms = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate(), this.SNAPSHOT_HOUR_JST) - JST;
        return ms > now.getTime() ? ms - 86400000 : ms; // before 01:00 → yesterday's
    },

    // 記録する日（'YYYY-MM-DD'）。1時を過ぎたら前日分、1時より前なら前々日分。
    dayKey(now = new Date()) {
        const d = new Date(now.getTime() + 9 * 3600000 - (this.SNAPSHOT_HOUR_JST + 24) * 3600000);
        return d.toISOString().slice(0, 10);
    },

    // その日の記録がまだのキャラがいれば取りに行く。Nexon 側の更新が遅れて値が
    // 変わっていなかったときに備え、1時間おきまでは取り直す。
    async autoRefresh() {
        if (this.busy || this.roster.length === 0) return;
        const day = this.dayKey();
        const stale = this.roster.some(r => {
            const c = this.cache[this._key(r)];
            return !c || !c.last || c.last.date < day;
        });
        const retryAfter = Math.max(this.lastSnapshotAt(), Date.now() - 3600000);
        if (stale && !(this.autoAttemptAt >= retryAfter)) {
            this.autoAttemptAt = Date.now();
            this.savePrefs();
            await this.refreshAll(true);
        }
    },

    // 開いたまま1時をまたいでも取れるように。
    startAutoWatcher() {
        if (this._watcher) return;
        this._watcher = setInterval(() => this.autoRefresh(), 5 * 60000);
    },

    renderAll() {
        this.renderTabs();
        this.renderBoard();
        this.renderTrend();
    },

    _key(r) { return `${r.region}:${r.name.toLowerCase()}`; },

    /* ---------- 日付での期間指定 ---------- */

    _isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); },
    _hasDateRange() { return !!(this.dateFrom || this.dateTo); },

    // ラベルは "6/9" のように年が入っていない。系列は最大90日ぶんで
    // 末尾が直近の日なので、末尾から遡りながら「月が大きくなったら前年」で年を補う。
    // 返すのは labels と同じ並びの 'YYYY-MM-DD'（読めなかった要素は null）。
    _labelDates(labels) {
        const out = new Array(labels.length).fill(null);
        const parse = (s) => {
            const m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(String(s || '').trim());
            return m ? { mo: +m[1], d: +m[2] } : null;
        };
        let i = labels.length - 1;
        while (i >= 0 && !parse(labels[i])) i--;
        if (i < 0) return out;

        const today = new Date();
        const last = parse(labels[i]);
        let year = today.getFullYear();
        // 年をまたいだ直後は、末尾の日付が「今年」だと未来になってしまう。
        if (new Date(year, last.mo - 1, last.d) > today) year--;

        let prevMo = last.mo;
        for (; i >= 0; i--) {
            const p = parse(labels[i]);
            if (!p) continue;
            if (p.mo > prevMo) year--;   // 遡っていて月が増えた＝前の年に入った
            prevMo = p.mo;
            out[i] = `${year}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
        }
        return out;
    },

    // グラフに出すラベルの添字。日付指定があればそれで絞り、無ければ末尾N日ぶん。
    _visibleIndices(labels) {
        if (!this._hasDateRange()) {
            const start = Math.max(0, labels.length - this.selectedRange);
            return labels.map((_, i) => i).filter(i => i >= start);
        }
        const dates = this._labelDates(labels);
        const from = this.dateFrom, to = this.dateTo;
        return labels
            .map((_, i) => i)
            .filter(i => dates[i] && (!from || dates[i] >= from) && (!to || dates[i] <= to));
    },

    /* ---------- storage ---------- */

    loadRoster() {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            if (raw) this.roster = JSON.parse(raw) || [];
        } catch (_) { this.roster = []; }
    },
    saveRoster() {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.roster));
    },

    loadCache() {
        try {
            const raw = localStorage.getItem(this.CACHE_KEY);
            if (raw) this.cache = JSON.parse(raw) || {};
        } catch (_) { this.cache = {}; }
    },
    saveCache() {
        const lean = {};
        for (const [k, v] of Object.entries(this.cache)) {
            lean[k] = { labels: v.labels, values: v.values, expDaily: v.expDaily, charInfo: v.charInfo, last: v.last, base: v.base, importedAt: v.importedAt };
        }
        localStorage.setItem(this.CACHE_KEY, JSON.stringify(lean));
    },

    loadPrefs() {
        try {
            const raw = localStorage.getItem(this.PREFS_KEY);
            if (!raw) return;
            const p = JSON.parse(raw);
            if ([7, 14, 30, 90].includes(p.range)) this.selectedRange = p.range;
            if (this._isDate(p.dateFrom)) this.dateFrom = p.dateFrom;
            if (this._isDate(p.dateTo)) this.dateTo = p.dateTo;
            if (['absolute', 'delta', 'expCum', 'exp'].includes(p.yMode)) this.yMode = p.yMode;
            if (['na', 'eu'].includes(p.region)) this.pickedRegion = p.region;
            if (['board', 'trend'].includes(p.tab)) this.activeTab = p.tab;
            if (typeof p.sortKey === 'string' && this.BOARD_COLUMNS.some(c => c.key === p.sortKey && c.sortable !== false)) this.sortKey = p.sortKey;
            if (['asc', 'desc'].includes(p.sortDir)) this.sortDir = p.sortDir;
            if (Array.isArray(p.selected)) this.selectedKeys = p.selected;
            if (['level', 'exp'].includes(p.detailMode)) this.detailMode = p.detailMode;
            if ([7, 14, 30, 90].includes(p.detailRange)) this.detailRange = p.detailRange;
            if (Number.isFinite(p.autoAttemptAt)) this.autoAttemptAt = p.autoAttemptAt;
        } catch (_) { /* ignore */ }
    },
    savePrefs() {
        const p = {
            range: this.selectedRange, dateFrom: this.dateFrom, dateTo: this.dateTo,
            yMode: this.yMode, region: this.pickedRegion,
            tab: this.activeTab, sortKey: this.sortKey, sortDir: this.sortDir,
            selected: this.selectedKeys, detailMode: this.detailMode, detailRange: this.detailRange,
            autoAttemptAt: this.autoAttemptAt
        };
        localStorage.setItem(this.PREFS_KEY, JSON.stringify(p));
    },

    /* ---------- ui bindings ---------- */

    bindUI() {
        const form = document.getElementById('ranks-import-form');
        if (form) form.addEventListener('submit', e => { e.preventDefault(); this.importFromApi(); });

        document.querySelectorAll('.ranks-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.activeTab = btn.dataset.tab;
                this.savePrefs();
                this.renderAll();
            });
        });

        document.querySelectorAll('.ranks-range-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.selectedRange = parseInt(btn.dataset.range, 10);
                // プリセットを押したら日付指定は解除する（両方効いていると分かりにくい）
                this.dateFrom = this.dateTo = null;
                this.savePrefs();
                this.renderRangeButtons();
                this.renderChart();
            });
        });

        const applyDates = () => {
            const f = document.getElementById('ranks-date-from');
            const t = document.getElementById('ranks-date-to');
            let from = f && f.value ? f.value : null;
            let to = t && t.value ? t.value : null;
            if (from && to && from > to) { const x = from; from = to; to = x; }   // 逆に入れても通す
            this.dateFrom = from;
            this.dateTo = to;
            this.savePrefs();
            this.renderRangeButtons();
            this.renderChart();
        };
        ['ranks-date-from', 'ranks-date-to'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('change', applyDates);
        });
        const clearDates = document.getElementById('ranks-date-clear');
        if (clearDates) clearDates.addEventListener('click', () => {
            this.dateFrom = this.dateTo = null;
            this.savePrefs();
            this.renderRangeButtons();
            this.renderChart();
        });

        document.querySelectorAll('.ranks-mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.yMode = btn.dataset.mode;
                this.savePrefs();
                this.renderModeButtons();
                this.renderChart();
            });
        });

        document.querySelectorAll('.ranks-region-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.pickedRegion = btn.dataset.region;
                this.savePrefs();
                this.renderRegionButtons();
            });
        });

        const refreshBtn = document.getElementById('ranks-refresh-all');
        if (refreshBtn) refreshBtn.addEventListener('click', () => this.refreshAll());

        const openPicker = document.getElementById('ranks-community-open');
        if (openPicker) openPicker.addEventListener('click', () => this.openCommunityPicker());

        this.initCommunity();
    },

    // ---- コミュニティ名簿との連携 ---------------------------------------
    // 「名簿から追加」を押すと、まだ入っていないキャラをカードで並べたモーダルが
    // 開く。複数選んでまとめて取り込める。名簿が無い環境では導線ごと隠し、
    // 今までどおり手入力だけで使える。
    initCommunity() {
        const store = window.communityStore;
        const row = document.getElementById('ranks-community-row');
        if (!store || !row) return;
        store.ready().then(() => {
            store.onChange(() => this.renderCommunityRow());
            this.renderCommunityRow();
        });
    },

    _esc(v) {
        return String(v == null ? '' : v)
            .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    // 名簿にいて、まだリーダーボードに入っていないキャラ（持ち主の情報つき）。
    _communityCandidates() {
        const store = window.communityStore;
        if (!store) return [];
        const region = this.pickedRegion;
        const already = new Set(this.roster.map(r => this._key(r)));
        return store.members().flatMap(m => m.characters
            .filter(c => c.name && !already.has(`${region}:${c.name.toLowerCase()}`))
            .map(c => ({ char: c, member: m, who: store.label(m) })));
    },

    renderCommunityRow() {
        const store = window.communityStore;
        const row = document.getElementById('ranks-community-row');
        const note = document.getElementById('ranks-community-note');
        if (!store || !row) return;

        const hasRoster = store.members().some(m => m.characters.length);
        row.classList.toggle('hidden', !hasRoster);
        row.classList.toggle('flex', hasRoster);
        if (!hasRoster) return;

        const left = this._communityCandidates().length;
        const btn = document.getElementById('ranks-community-open');
        if (btn) btn.disabled = !left;
        if (note) note.textContent = left ? `未追加 ${left}体` : 'すべて追加済み';
    },

    // 名簿のキャラをカードで選ぶモーダル。
    openCommunityPicker() {
        const store = window.communityStore;
        if (!store) return;
        const cands = this._communityCandidates();
        if (!cands.length) { this.showMsg('名簿のキャラはすべて追加済みです。', 'warn'); return; }

        const esc = v => this._esc(v);
        const picked = new Set();

        const veil = document.createElement('div');
        veil.className = 'modal modal-open bg-slate-950/80 z-50';
        veil.innerHTML = `
<div class="modal-box max-w-5xl w-full p-0 flex flex-col max-h-[88vh] bg-base-100 border border-base-content/15">
    <div class="px-4 py-3 border-b border-base-content/10 flex items-center gap-3">
        <div>
            <h3 class="text-white font-bold text-sm leading-tight">名簿から追加</h3>
            <p class="text-[11px] text-base-content/50 mt-0.5">追加したいキャラを選んでください（${cands.length}体が未追加・${this.pickedRegion.toUpperCase()}）</p>
        </div>
        <div class="flex-1"></div>
        <input type="search" data-x="q" placeholder="キャラ名 / 職 / メンバーで絞り込み"
            class="input input-sm w-64">
        <button type="button" data-x="close" class="btn btn-sm btn-ghost btn-square"><i data-lucide="x" class="w-4 h-4"></i></button>
    </div>
    <div data-x="grid" class="flex-1 overflow-y-auto custom-scrollbar p-4 grid gap-2"
        style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr));align-content:start"></div>
    <div class="px-4 py-2.5 border-t border-base-content/10 flex items-center gap-2">
        <button type="button" data-x="all" class="btn btn-sm">表示中をすべて選択</button>
        <button type="button" data-x="none" class="btn btn-sm">選択を解除</button>
        <span data-x="status" class="text-[11px] text-base-content/50 ml-1"></span>
        <div class="flex-1"></div>
        <button type="button" data-x="add" class="btn btn-sm btn-primary">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i><span data-x="add-label">追加</span>
        </button>
    </div>
</div>`;
        document.body.appendChild(veil);

        const $ = k => veil.querySelector(`[data-x="${k}"]`);
        const card = e => {
            const c = e.char;
            const on = picked.has(c.id);
            const face = c.imgURL
                ? `<img src="${esc(c.imgURL)}" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-contain">`
                : '<div class="absolute inset-0 flex items-center justify-center text-slate-700"><i data-lucide="user" class="w-6 h-6"></i></div>';
            return `<button type="button" data-cid="${c.id}"
    class="text-left flex gap-3 p-2 border transition-colors ${on ? 'border-indigo-500 bg-indigo-500/10' : 'border-base-content/10 bg-base-200 hover:border-base-content/30'}">
    <span class="relative w-14 h-14 bg-base-300 overflow-hidden shrink-0">${face}</span>
    <span class="min-w-0 flex-1">
        <span class="block text-[13px] font-bold text-white truncate">${esc(c.name)}</span>
        <span class="block text-[11px] text-slate-400">${c.level ? 'Lv.' + c.level : 'Lv.--'}${c.job ? ' · ' + esc(c.job) : ''}</span>
        <span class="block text-[10px] text-slate-500 truncate mt-0.5">${esc(e.who)}</span>
    </span>
    <span class="shrink-0 self-start w-4 h-4 rounded border ${on ? 'bg-indigo-500 border-indigo-500' : 'border-slate-600'} flex items-center justify-center">
        ${on ? '<i data-lucide="check" class="w-3 h-3 text-white"></i>' : ''}
    </span>
</button>`;
        };
        const visible = () => {
            const q = ($('q').value || '').trim().toLowerCase();
            if (!q) return cands;
            return cands.filter(e => [e.char.name, e.char.job, e.who]
                .some(v => String(v || '').toLowerCase().includes(q)));
        };
        // 表示中のキャラを持ち主ごとにまとめる。並びは名簿の順。
        const groups = () => {
            const map = new Map();
            visible().forEach(e => {
                if (!map.has(e.member.id)) map.set(e.member.id, { member: e.member, who: e.who, items: [] });
                map.get(e.member.id).items.push(e);
            });
            return Array.from(map.values());
        };
        const memberPicked = (mid) => {
            const items = visible().filter(e => e.member.id === mid);
            return items.length > 0 && items.every(e => picked.has(e.char.id));
        };
        // 見出しは1行まるごと使う（グリッドの列をまたぐ）。
        const header = (g) => `<div class="col-span-full flex items-center gap-2 pt-3 first:pt-0">
    <span class="w-2 h-2 rounded-full shrink-0" style="background:${store.color(g.member)}"></span>
    <span class="text-[12px] font-bold text-slate-200">${esc(g.who)}</span>
    <span class="text-[10px] text-slate-500 font-mono">${g.items.length}体</span>
    <span class="flex-1 h-px bg-slate-800"></span>
    <button type="button" data-mid="${g.member.id}"
        class="text-[10px] font-bold text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-slate-800 transition-colors">${memberPicked(g.member.id) ? 'この人を解除' : 'この人をすべて選択'}</button>
</div>`;
        // 選択の切り替えで一覧を作り直すと、スクロール位置が先頭に戻ってしまう。
        // 押したカードと下のボタンだけを塗り替える。
        const paintCard = (btn) => {
            const on = picked.has(btn.dataset.cid);
            btn.className = 'text-left flex gap-3 p-2 border transition-colors '
                + (on ? 'border-indigo-500 bg-indigo-500/10' : 'border-base-content/10 bg-base-200 hover:border-base-content/30');
            const box = btn.lastElementChild;
            box.className = 'shrink-0 self-start w-4 h-4 rounded border '
                + (on ? 'bg-indigo-500 border-indigo-500' : 'border-slate-600')
                + ' flex items-center justify-center';
            box.innerHTML = on ? '<i data-lucide="check" class="w-3 h-3 text-white"></i>' : '';
            if (on && window.lucide) lucide.createIcons();
        };
        const paintFooter = () => {
            $('status').textContent = picked.size ? `${picked.size}体を選択中` : '';
            $('add').disabled = !picked.size;
            $('add-label').textContent = picked.size ? `選択した${picked.size}体を追加` : '追加';
        };
        const paintHeaders = () => {
            veil.querySelectorAll('[data-mid]').forEach(btn => {
                btn.textContent = memberPicked(btn.dataset.mid) ? 'この人を解除' : 'この人をすべて選択';
            });
        };
        const paintAll = () => {
            veil.querySelectorAll('[data-cid]').forEach(paintCard);
            paintHeaders();
            paintFooter();
        };
        const draw = () => {
            const gs = groups();
            $('grid').innerHTML = gs.length
                ? gs.map(g => header(g) + g.items.map(card).join('')).join('')
                : '<div class="col-span-full text-center text-slate-500 text-xs py-10">条件に合うキャラがいません。</div>';
            paintFooter();
            if (window.lucide) lucide.createIcons();
        };
        draw();
        $('q').focus();

        const close = () => { document.removeEventListener('keydown', onKey); veil.remove(); };
        const onKey = e => { if (e.key === 'Escape' && !this.busy) close(); };
        document.addEventListener('keydown', onKey);

        $('q').addEventListener('input', draw);
        veil.addEventListener('click', async e => {
            if (e.target === veil) { if (!this.busy) close(); return; }
            const cardBtn = e.target.closest('[data-cid]');
            if (cardBtn) {
                const id = cardBtn.dataset.cid;
                if (picked.has(id)) picked.delete(id); else picked.add(id);
                paintCard(cardBtn);
                paintHeaders();
                paintFooter();
                return;
            }
            const memberBtn = e.target.closest('[data-mid]');
            if (memberBtn) {
                const mid = memberBtn.dataset.mid;
                const items = visible().filter(e2 => e2.member.id === mid);
                const on = memberPicked(mid);
                items.forEach(e2 => { if (on) picked.delete(e2.char.id); else picked.add(e2.char.id); });
                paintAll();
                return;
            }
            const b = e.target.closest('[data-x]');
            if (!b || b.tagName === 'INPUT') return;
            const x = b.dataset.x;
            if (x === 'close') { if (!this.busy) close(); }
            else if (x === 'all' || x === 'none') {
                if (x === 'all') visible().forEach(e2 => picked.add(e2.char.id));
                else picked.clear();
                paintAll();
            }
            else if (x === 'add' && picked.size && !this.busy) {
                b.disabled = true;
                await this.importCharsFromCommunity(Array.from(picked), t => { $('status').textContent = t; });
                close();
            }
        });
    },

    // 選んだキャラをまとめて取り込む。1体ずつ Nexon のランキングを見に行く。
    async importCharsFromCommunity(charIds, onProgress) {
        const store = window.communityStore;
        if (this.busy || !store || !charIds.length) return;
        const region = this.pickedRegion;
        const targets = charIds.map(id => store.charById(id)).filter(Boolean);

        this.setBusy(true);
        let ok = 0;
        const missed = [];
        for (let i = 0; i < targets.length; i++) {
            const { char } = targets[i];
            const msg = `取得中 (${i + 1}/${targets.length}) ${char.name}`;
            this.showMsg(msg, 'info');
            if (onProgress) onProgress(msg);
            try {
                const snap = await this._fetchNexon(char.name, region);
                const canonicalName = snap.name || char.name;
                const key = `${region}:${canonicalName.toLowerCase()}`;
                this._recordSnapshot(key, snap, this.dayKey());
                if (!this.roster.some(r => this._key(r) === key)) this.roster.push({ name: canonicalName, region });
                if (Array.isArray(this.selectedKeys) && !this.selectedKeys.includes(key)) this.selectedKeys.push(key);
                ok++;
            } catch (e) {
                missed.push(char.name);
            }
        }
        this.saveRoster();
        this.saveCache();
        this.savePrefs();
        this.renderAll();
        this.renderCommunityRow();
        this.setBusy(false);
        this.showMsg(
            `${ok}体を追加しました` + (missed.length ? ` / ランキングで見つからなかったキャラ: ${missed.join(', ')}` : ''),
            missed.length ? 'warn' : 'ok');
    },

    renderTabs() {
        document.querySelectorAll('.ranks-tab-btn').forEach(btn => {
            const active = btn.dataset.tab === this.activeTab;
            // タブは上部バー（index.html の ranks-nav）にある。
            btn.classList.toggle('tab-active', active);
        });
        const board = document.getElementById('ranks-tab-board');
        const trend = document.getElementById('ranks-tab-trend');
        if (board) board.classList.toggle('hidden', this.activeTab !== 'board');
        if (trend) trend.classList.toggle('hidden', this.activeTab !== 'trend');
    },

    renderRangeButtons() {
        // 日付を入れているあいだはプリセットを効いていない見た目にする。
        const byDate = this._hasDateRange();
        document.querySelectorAll('.ranks-range-btn').forEach(btn => {
            const active = !byDate && parseInt(btn.dataset.range, 10) === this.selectedRange;
            btn.className = `ranks-range-btn join-item btn btn-xs ${active ? 'bg-indigo-600 border-indigo-600 text-white' : 'text-base-content/60'}${byDate ? ' opacity-50' : ''}`;
        });

        const f = document.getElementById('ranks-date-from');
        const t = document.getElementById('ranks-date-to');
        const clear = document.getElementById('ranks-date-clear');
        if (!f || !t) return;
        if (f.value !== (this.dateFrom || '')) f.value = this.dateFrom || '';
        if (t.value !== (this.dateTo || '')) t.value = this.dateTo || '';

        // 選べる範囲は、手元にあるデータの範囲に合わせる。
        let longest = [];
        for (const r of this.roster) {
            const c = this.cache[this._key(r)];
            if (c && Array.isArray(c.labels) && c.labels.length > longest.length) longest = c.labels;
        }
        const dates = this._labelDates(longest).filter(Boolean);
        const min = dates[0] || '';
        const max = dates[dates.length - 1] || '';
        [f, t].forEach(el => { el.min = min; el.max = max; });
        [f, t].forEach(el => el.classList.toggle('border-indigo-500', byDate));
        if (clear) clear.style.visibility = byDate ? 'visible' : 'hidden';
    },
    renderModeButtons() {
        document.querySelectorAll('.ranks-mode-btn').forEach(btn => {
            const active = btn.dataset.mode === this.yMode;
            btn.className = `ranks-mode-btn join-item btn btn-xs ${active ? 'bg-indigo-600 border-indigo-600 text-white' : 'text-base-content/60'}`;
        });
    },
    renderRegionButtons() {
        document.querySelectorAll('.ranks-region-btn').forEach(btn => {
            const active = btn.dataset.region === this.pickedRegion;
            btn.className = `ranks-region-btn join-item btn btn-sm ${active ? 'bg-indigo-600 border-indigo-600 text-white' : 'text-base-content/60'}`;
        });
    },

    /* ---------- import (API) ---------- */

    async importFromApi() {
        if (this.busy) return;
        const nameEl = document.getElementById('ranks-input-name');
        if (!nameEl) return;

        const typedName = (nameEl.value || '').trim();
        const region = this.pickedRegion;
        if (!typedName) { this.showMsg('キャラクター名を入力してください。', 'warn'); return; }

        this.setBusy(true);
        this.showMsg(`${typedName} (${region.toUpperCase()}) を取得中…`, 'info');
        try {
            const snap = await this._fetchNexon(typedName, region);
            const canonicalName = snap.name || typedName;
            const cacheKey = `${region}:${canonicalName.toLowerCase()}`;
            this._recordSnapshot(cacheKey, snap, this.dayKey());

            const existing = this.roster.findIndex(r => r.region === region && r.name.toLowerCase() === canonicalName.toLowerCase());
            if (existing === -1) this.roster.push({ name: canonicalName, region });
            else this.roster[existing].name = canonicalName;

            // newly added characters join the trend chart selection
            if (Array.isArray(this.selectedKeys) && !this.selectedKeys.includes(cacheKey)) {
                this.selectedKeys.push(cacheKey);
            }

            this.saveRoster();
            this.saveCache();
            this.savePrefs();
            this.renderAll();
            nameEl.value = '';
            const days = this.cache[cacheKey].labels.length;
            this.showMsg(`${canonicalName} (${region.toUpperCase()}) を追加しました · ${days}日分の記録` + (days < 2 ? '（推移は明日の記録から出ます）' : ''), 'ok');
        } catch (e) {
            this.showMsg(`取得に失敗しました: ${e.message}`, 'err');
        } finally {
            this.setBusy(false);
        }
    },

    async refreshAll(auto = false) {
        if (this.busy || this.roster.length === 0) return;
        this.setBusy(true);
        if (auto) this.showMsg('Nexon のランキングから今日の記録を取得中…', 'info');
        const day = this.dayKey();
        // 1時から6時間たっても値が同じなら、更新待ちではなくその日は遊んでいないと見て記録する。
        const settled = Date.now() - this.lastSnapshotAt() >= 6 * 3600000;
        let ok = 0, fail = 0, same = 0;
        for (const r of this.roster) {
            try {
                const snap = await this._fetchNexon(r.name, r.region);
                if (this._recordSnapshot(this._key(r), snap, day, settled)) ok++; else same++;
            } catch (_) { fail++; }
        }
        this.saveCache();
        this.renderAll();
        this.setBusy(false);
        const notes = [];
        if (same) notes.push(`${same}件は Nexon 側がまだ更新されていないため後で取り直します`);
        if (fail) notes.push(`${fail}件失敗`);
        this.showMsg(`${auto ? '自動更新: ' : ''}${ok}キャラを記録しました${notes.length ? `（${notes.join('、')}）` : ''}。`, fail ? 'warn' : 'ok');
    },

    // Nexon の公式ランキングから1キャラの今の値を取る（Worker の /api 経由）。
    async _fetchNexon(name, region) {
        const res = await fetch(`/api?name=${encodeURIComponent(name)}&region=${region}`, { cache: 'no-cache' });
        let data;
        try { data = await res.json(); } catch (_) { data = null; }
        if (!res.ok || !data || data.error) throw new Error((data && data.error) || `HTTP ${res.status}`);
        const ranks = Array.isArray(data.ranks) ? data.ranks : [];
        const hit = ranks.find(x => String(x.characterName).toLowerCase() === name.toLowerCase()) || null;
        if (!hit) throw new Error('ランキングに見つかりません');
        const level = Number(hit.level), within = Number(hit.exp);
        if (!Number.isFinite(level) || !Number.isFinite(within)) throw new Error('Lv・EXPが読めません');
        return {
            name: hit.characterName, level, within,
            job: hit.jobName || null,
            world: this.WORLDS[hit.worldID] || null,
            img: this._fixImgUrl(hit.characterImgURL)
        };
    },

    WORLDS: { 45: 'Kronos' },

    // Lv200 からの累計EXP。tnlData（Lv200〜299）の外は出せないので null。
    _cumExp(lv, within) {
        const tnl = (typeof tnlData !== 'undefined') ? tnlData : {};
        if (!Number.isFinite(lv) || !Number.isFinite(within) || lv < 200) return null;
        let sum = 0;
        for (let l = 200; l < lv; l++) { if (!tnl[l]) return null; sum += tnl[l]; }
        return sum + within;
    },

    _fracLevel(lv, within) {
        const tnl = (typeof tnlData !== 'undefined') ? tnlData : {};
        const need = tnl[lv];
        return need ? lv + Math.min(within / need, 0.9999) : lv;
    },

    // 前の版（MapleHub・MapleBot から取り込んだ系列）のキャッシュには last が無いので、
    // 系列の最後の日の小数Lvから記録を組み立てる。
    _lastFromSeries(c) {
        if (!c || !Array.isArray(c.labels) || !c.labels.length) return null;
        const dates = this._labelDates(c.labels);
        for (let i = c.labels.length - 1; i >= 0; i--) {
            const v = Number(c.values && c.values[i]);
            if (!dates[i] || !Number.isFinite(v)) continue;
            const tnl = (typeof tnlData !== 'undefined') ? tnlData : {};
            const lv = Math.floor(v), within = tnl[lv] ? Math.round((v - lv) * tnl[lv]) : 0;
            return { date: dates[i], lv, within, cum: this._cumExp(lv, within) };
        }
        return null;
    },

    _addDays(dt, n) {
        const d = new Date(dt + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
    },

    // その日の記録を系列に足す。前の記録との累計EXPの差を、あいだの日数で割って
    // 日ごとの獲得EXPにする。前日から値が変わっていなければ（Nexon 側の更新待ち）
    // 何もせず false を返す（force なら獲得0として記録）。同じ日に取り直したときは、その日の値を上書きする。
    MAX_DAYS: 180,
    _recordSnapshot(key, snap, day, force = false) {
        const prev = this.cache[key] || null;
        const cur = { date: day, lv: snap.level, within: snap.within, cum: this._cumExp(snap.level, snap.within) };
        const last = (prev && prev.last) || this._lastFromSeries(prev);
        let base = last;
        if (last && last.date === day) base = prev.base || null;
        else if (last && last.date > day) base = null;
        if (!force && last && last.date < day && last.lv === cur.lv && last.within === cur.within) return false;

        const rows = {};
        if (prev && Array.isArray(prev.labels)) {
            this._labelDates(prev.labels).forEach((dt, i) => {
                if (dt) rows[dt] = { v: prev.values ? prev.values[i] : null, e: prev.expDaily ? prev.expDaily[i] : null };
            });
        }
        rows[day] = { v: this._fracLevel(cur.lv, cur.within), e: null };
        if (base && base.date < day) {
            let n = 0;
            for (let dt = this._addDays(base.date, 1); dt <= day; dt = this._addDays(dt, 1)) n++;
            const gain = (base.cum != null && cur.cum != null) ? (cur.cum - base.cum) / n : null;
            for (let dt = this._addDays(base.date, 1); dt <= day; dt = this._addDays(dt, 1)) {
                rows[dt] = { v: rows[dt] ? rows[dt].v : null, e: gain };
            }
        }
        const dates = Object.keys(rows).sort().slice(-this.MAX_DAYS);
        const tnl = (typeof tnlData !== 'undefined') ? tnlData : {};
        const old = (prev && prev.charInfo) || {};
        this.cache[key] = {
            labels:   dates.map(dt => this._dateToLabel(dt)),
            values:   dates.map(dt => rows[dt].v ?? null),
            expDaily: dates.map(dt => rows[dt].e ?? null),
            charInfo: {
                name: snap.name || old.name || null,
                level: cur.lv,
                expPct: tnl[cur.lv] ? (cur.within / tnl[cur.lv]) * 100 : null,
                withinExp: cur.within,
                world: snap.world || old.world || null,
                job: snap.job || old.job || null,
                img: snap.img || old.img || null
            },
            last: cur,
            base: (last && last.date === day) ? (prev.base || null) : (last || null),
            importedAt: Date.now()
        };
        return true;
    },

    setBusy(on) {
        this.busy = on;
        const btn = document.getElementById('ranks-import-btn');
        const refresh = document.getElementById('ranks-refresh-all');
        [btn, refresh].forEach(b => { if (b) b.disabled = on; if (b) b.classList.toggle('opacity-50', on); });
    },

    removeCharacter(key) {
        this.roster = this.roster.filter(r => this._key(r) !== key);
        delete this.cache[key];
        if (Array.isArray(this.selectedKeys)) this.selectedKeys = this.selectedKeys.filter(k => k !== key);
        if (this.detailKey === key) this.closeDetail();
        this.saveRoster();
        this.saveCache();
        this.savePrefs();
        this.renderAll();
    },

    /* ---------- labels ---------- */

    // 'YYYY-MM-DD' → "M/D" ラベル（キャッシュと推移グラフの突き合わせがこの形なので揃える）。
    _dateToLabel(dt) {
        const [, m, d] = dt.split('-').map(Number);
        return `${m}/${d}`;
    },

    /* ---------- stats & predictions ---------- */

    // Per-character derived numbers for the leaderboard.
    _computeStats(c) {
        const s = {
            level: null, frac: null, expPct: null, tnl: null,
            yesterday: null, avg7: null, avg14: null, avg30: null, avg90: null,
            rate: null, longRate: null, preds: [null, null, null, null, null],
            to290: null, to295: null
        };
        if (!c || !c.charInfo) return s;
        const tnl = (typeof tnlData !== 'undefined') ? tnlData : {};
        const lv = Number(c.charInfo.level);
        const within = Number.isFinite(Number(c.charInfo.withinExp)) ? Number(c.charInfo.withinExp) : 0;
        if (Number.isFinite(lv)) {
            s.level = lv;
            s.tnl = tnl[lv] || null;
            s.expPct = (s.tnl) ? (within / s.tnl) * 100 : (Number.isFinite(c.charInfo.expPct) ? c.charInfo.expPct : null);
            s.frac = lv + (s.tnl ? Math.min(within / s.tnl, 0.9999) : 0);
        }

        const daily = Array.isArray(c.expDaily) ? c.expDaily : [];
        const finite = n => n != null && Number.isFinite(Number(n));
        const avgN = n => {
            const arr = daily.slice(-n).filter(finite).map(Number);
            if (!arr.length) return null;
            return arr.reduce((a, b) => a + b, 0) / arr.length;
        };
        // series ends on yesterday → last finite value = yesterday's gain
        for (let i = daily.length - 1; i >= 0; i--) {
            if (finite(daily[i])) { s.yesterday = Number(daily[i]); break; }
        }
        s.avg7 = avgN(7);
        s.avg14 = avgN(14);
        s.avg30 = avgN(30);
        s.avg90 = avgN(90);
        // Short-term rate for the +1..+5 level ETAs (reacts to recent pace).
        s.rate = s.avg14 || s.avg7 || s.avg30 || null;
        // Long-term rate for the 290/295 milestones: 30-day first (stable, reflects
        // sustained motivation), then 90-day. Avoids event-day spikes skewing the
        // far-out forecast. Falls back to the short rate only for very new characters.
        s.longRate = s.avg30 || s.avg90 || s.rate;

        if (Number.isFinite(lv) && s.rate > 0) {
            for (let k = 1; k <= 5; k++) {
                const need = this._expForLevels(tnl, lv, within, k);
                s.preds[k - 1] = (need == null) ? null : this._eta(need, s.rate);
            }
            s.to290 = this._reachEta(tnl, lv, within, 290, s.longRate);
            s.to295 = this._reachEta(tnl, lv, within, 295, s.longRate);
        } else if (Number.isFinite(lv)) {
            if (lv >= 290) s.to290 = { days: 0, date: new Date(), reached: true };
            if (lv >= 295) s.to295 = { days: 0, date: new Date(), reached: true };
        }
        return s;
    },

    // EXP needed to gain k levels from (lv, within). null if tnlData doesn't cover it.
    _expForLevels(tnl, lv, within, k) {
        let total = 0;
        for (let i = 0; i < k; i++) {
            const need = tnl[lv + i];
            if (!need) return null;
            total += (i === 0) ? Math.max(need - within, 0) : need;
        }
        return total;
    },

    _reachEta(tnl, lv, within, target, rate) {
        if (lv >= target) return { days: 0, date: new Date(), reached: true };
        const need = this._expForLevels(tnl, lv, within, target - lv);
        if (need == null || !(rate > 0)) return null;
        return this._eta(need, rate);
    },

    _eta(needExp, rate) {
        const days = Math.max(Math.ceil(needExp / rate), 0);
        const date = new Date();
        date.setDate(date.getDate() + days);
        return { days, date, reached: false };
    },

    // Rank roster characters by predicted arrival at `target` level.
    // Characters that have already reached the target are excluded from the
    // ranking entirely (not counted, not shown as a position), so the fastest
    // not-yet-there character gets rank 1.
    // Returns { cacheKey: rank }.
    _reachRanks(rows, prop) {
        const ranked = rows
            .filter(row => row.s[prop] && !row.s[prop].reached)
            .sort((a, b) => {
                const d = a.s[prop].days - b.s[prop].days;
                if (d !== 0) return d;
                return (b.s.frac || 0) - (a.s.frac || 0); // earlier = higher current progress
            });
        const map = {};
        ranked.forEach((row, i) => { map[row.key] = i + 1; });
        return map;
    },

    /* ---------- leaderboard ---------- */

    // group: buckets columns that share a meaning so each gets its own tint.
    //   avg   = 実績(昨日/n日平均)  · sky
    //   pred  = +nLv 予測           · violet
    //   reach = 到達予想ランキング   · gold
    BOARD_COLUMNS: [
        { key: 'char',      label: 'キャラ',        align: 'left',   group: null },
        { key: 'yesterday', label: '昨日の獲得EXP', align: 'right',  group: 'avg' },
        { key: 'avg7',      label: '7日平均',       align: 'right',  group: 'avg' },
        { key: 'avg14',     label: '14日平均',      align: 'right',  group: 'avg' },
        { key: 'avg30',     label: '30日平均',      align: 'right',  group: 'avg' },
        { key: 'lv1',       label: '+1Lv予測',      align: 'center', group: 'pred' },
        { key: 'lv2',       label: '+2Lv予測',      align: 'center', group: 'pred' },
        { key: 'lv3',       label: '+3Lv予測',      align: 'center', group: 'pred' },
        { key: 'lv4',       label: '+4Lv予測',      align: 'center', group: 'pred' },
        { key: 'lv5',       label: '+5Lv予測',      align: 'center', group: 'pred' },
        { key: 'r290',      label: '290到達予想',   align: 'center', group: 'reach' },
        { key: 'r295',      label: '295到達予想',   align: 'center', group: 'reach' },
        { key: 'del',       label: '',              align: 'center', sortable: false, group: null }
    ],

    GROUP_BG: {
        avg:   { head: 'bg-cat-sky/10',    cell: 'bg-cat-sky/5' },
        pred:  { head: 'bg-cat-violet/10', cell: 'bg-cat-violet/5' },
        reach: { head: 'bg-cat-gold/10',  cell: 'bg-cat-gold/5' }
    },
    ACTIVE_BG: { head: 'bg-indigo-500/25', cell: 'bg-indigo-500/10' },

    // td background for a column: active-sort highlight wins, else group tint.
    _colBg(col, which) {
        const active = this.sortKey === col.key && col.sortable !== false;
        if (active) return this.ACTIVE_BG[which];
        return col.group ? this.GROUP_BG[col.group][which] : '';
    },

    // Sort value accessor. Returns null for "no data" (always sorted last).
    _sortValue(row, key, rank290, rank295) {
        const s = row.s;
        switch (key) {
            case 'char':      return s.frac;
            case 'yesterday': return s.yesterday;
            case 'avg7':      return s.avg7;
            case 'avg14':     return s.avg14;
            case 'avg30':     return s.avg30;
            case 'lv1': case 'lv2': case 'lv3': case 'lv4': case 'lv5': {
                const p = s.preds[parseInt(key.slice(2), 10) - 1];
                return p ? -p.days : null; // fewer days = "bigger" so desc shows fastest first
            }
            case 'r290': return rank290[row.key] != null ? -rank290[row.key] : null;
            case 'r295': return rank295[row.key] != null ? -rank295[row.key] : null;
            default: return null;
        }
    },

    setSort(key) {
        if (this.sortKey === key) {
            this.sortDir = this.sortDir === 'desc' ? 'asc' : 'desc';
        } else {
            this.sortKey = key;
            this.sortDir = 'desc';
        }
        this.savePrefs();
        this.renderBoard();
    },

    // 行クリックでグラフをモーダルで開く。表の下に差し込むと表がずれるので、上に重ねる。
    // 開けるのは1つだけで、別のキャラは ◀ ▶（または ← → キー）で切り替える。
    openDetail(key) {
        this.detailKey = key;
        this.renderBoard();
        this._renderDetail();
    },
    closeDetail() {
        this._destroyDetailChart();
        const m = document.getElementById('ranks-detail-modal');
        if (m) m.remove();
        if (this._detailKeyHandler) { document.removeEventListener('keydown', this._detailKeyHandler); this._detailKeyHandler = null; }
        const had = this.detailKey;
        this.detailKey = null;
        if (had) this.renderBoard();
    },
    stepDetail(delta) {
        const order = this.boardOrder;
        const i = order.indexOf(this.detailKey);
        if (i < 0 || order.length < 2) return;
        this.openDetail(order[(i + delta + order.length) % order.length]);
    },

    renderBoard() {
        const wrap = document.getElementById('ranks-board-wrap');
        const empty = document.getElementById('ranks-board-empty');
        const head = document.getElementById('ranks-board-head');
        const body = document.getElementById('ranks-board-body');
        if (!wrap || !empty || !head || !body) return;

        if (this.roster.length === 0) {
            wrap.classList.add('hidden');
            empty.classList.remove('hidden');
            return;
        }
        empty.classList.add('hidden');
        wrap.classList.remove('hidden');

        const rows = this.roster.map((r, idx) => {
            const key = this._key(r);
            const c = this.cache[key];
            return { r, idx, key, c, s: this._computeStats(c) };
        });

        const rank290 = this._reachRanks(rows, 'to290');
        const rank295 = this._reachRanks(rows, 'to295');

        rows.sort((a, b) => {
            const va = this._sortValue(a, this.sortKey, rank290, rank295);
            const vb = this._sortValue(b, this.sortKey, rank290, rank295);
            if (va == null && vb == null) return 0;
            if (va == null) return 1;
            if (vb == null) return -1;
            return this.sortDir === 'desc' ? vb - va : va - vb;
        });

        head.innerHTML = '<tr>' + this.BOARD_COLUMNS.map(col => {
            const sortable = col.sortable !== false;
            const active = this.sortKey === col.key;
            const arrow = active ? (this.sortDir === 'desc' ? ' ▼' : ' ▲') : '';
            const alignCls = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
            const textCls = active ? 'text-indigo-300' : 'text-base-content/60';
            return `<th data-sort="${sortable ? col.key : ''}" class="text-[11px] font-semibold whitespace-nowrap ${alignCls} ${this._colBg(col, 'head')} ${textCls} ${sortable ? 'cursor-pointer select-none hover:text-white' : ''}">${col.label}${arrow}</th>`;
        }).join('') + '</tr>';

        this.boardOrder = rows.map(row => row.key);
        body.innerHTML = rows.map(row => this._boardRowHtml(row, rank290, rank295)).join('');

        // listeners
        head.querySelectorAll('th[data-sort]').forEach(th => {
            const key = th.dataset.sort;
            if (key) th.addEventListener('click', () => this.setSort(key));
        });
        body.querySelectorAll('tr[data-key]').forEach(tr => {
            tr.addEventListener('click', e => {
                if (e.target.closest('[data-del]')) return;
                this.openDetail(tr.dataset.key);
            });
        });
        body.querySelectorAll('button[data-del]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                this.removeCharacter(btn.dataset.del);
            });
        });

        if (window.lucide) lucide.createIcons();
    },

    _boardRowHtml(row, rank290, rank295) {
        const { r, key, s } = row;
        const info = (row.c && row.c.charInfo) || {};
        const expanded = this.detailKey === key;

        // inner content per column key (no <td> wrapper — the loop adds it)
        const inner = {
            char:      this._charCellInner(r, info, s),
            yesterday: this._expInner(s.yesterday, s),
            avg7:      this._expInner(s.avg7, s),
            avg14:     this._expInner(s.avg14, s),
            avg30:     this._expInner(s.avg30, s),
            lv1:       this._predInner(s.preds[0]),
            lv2:       this._predInner(s.preds[1]),
            lv3:       this._predInner(s.preds[2]),
            lv4:       this._predInner(s.preds[3]),
            lv5:       this._predInner(s.preds[4]),
            r290:      this._reachInner(s.to290, rank290[key]),
            r295:      this._reachInner(s.to295, rank295[key]),
            del:       this._delInner(key)
        };

        const tds = this.BOARD_COLUMNS.map(col => {
            const alignCls = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
            return `<td class="py-1 align-middle ${alignCls} ${this._colBg(col, 'cell')}">${inner[col.key]}</td>`;
        }).join('');

        return `
            <tr data-key="${this._escape(key)}" class="cursor-pointer transition-colors ${expanded ? 'bg-base-200' : 'hover:bg-base-200/60'}">
                ${tds}
            </tr>`;
    },

    /* ---------- board cell renderers (inner HTML, no <td>) ---------- */

    _charCellInner(r, info, s) {
        const imgUrl = this._fixImgUrl(info.img);
        const img = imgUrl
            ? `<img src="${this._escape(imgUrl)}" alt="" class="w-12 h-12 object-contain object-bottom shrink-0 -my-1" loading="lazy">`
            : `<div class="w-12 h-12 bg-base-300 flex items-center justify-center shrink-0"><i data-lucide="user" class="w-5 h-5 text-base-content/30"></i></div>`;

        const pct = (s.expPct != null) ? Math.max(0, Math.min(100, s.expPct)) : null;
        const lvTxt = s.level != null
            ? `<span class="font-bold text-white font-mono">Lv.${s.level}</span>${s.expPct != null ? ` <span class="font-bold text-indigo-300 font-mono">${s.expPct.toFixed(2)}%</span>` : ''}`
            : '<span class="font-bold text-warning">データなし</span>';
        const sub = [info.job, info.world].filter(Boolean).join(' · ');
        const bar = pct != null ? `<progress class="progress progress-primary h-1 w-full block mt-1" value="${pct.toFixed(2)}" max="100"></progress>` : '';

        return `
            <div class="flex items-center gap-2.5 min-w-[230px]">
                ${img}
                <div class="min-w-0 flex-1">
                    <div class="flex items-baseline gap-1.5 leading-tight">
                        <span class="text-sm font-bold text-white truncate">${this._escape(r.name)}</span>
                        <span class="text-[10px] uppercase tracking-wider text-base-content/40">${r.region}</span>
                        <span class="ml-auto text-xs whitespace-nowrap">${lvTxt}</span>
                    </div>
                    ${sub ? `<div class="text-[11px] text-base-content/50 truncate leading-tight">${this._escape(sub)}</div>` : ''}
                    ${bar}
                </div>
            </div>`;
    },

    _expInner(v, s) {
        if (v == null) return '<span class="text-base-content/30">—</span>';
        const pct = s.tnl ? (v / s.tnl) * 100 : null;
        return `<div class="text-sm font-bold text-white font-mono whitespace-nowrap">${this._fmtExp(v)}</div>
                <div class="text-[11px] text-base-content/50">${pct != null ? pct.toFixed(2) + '%' : '—'}</div>`;
    },

    _predInner(p) {
        if (!p) return '<span class="text-base-content/30">—</span>';
        return `<div class="text-sm font-bold text-white font-mono whitespace-nowrap">${this._fmtDate(p.date)}</div>
                <div class="text-[11px] text-base-content/50">${p.days}日後</div>`;
    },

    // Reached characters are not ranked, so show only a muted "到達済" (no position).
    _reachInner(eta, rank) {
        if (!eta) return '<span class="text-base-content/30">—</span>';
        if (eta.reached) return '<span class="text-xs font-bold text-base-content/40">到達済</span>';
        return `<div class="text-base font-black text-white whitespace-nowrap leading-tight">${rank != null ? rank + '位' : '—'}</div>
                <div class="text-[11px] text-base-content/50 whitespace-nowrap">${this._fmtDate(eta.date)} · ${eta.days}日後</div>`;
    },

    _delInner(key) {
        return `<button type="button" data-del="${this._escape(key)}" title="削除"
                    class="btn btn-ghost btn-xs btn-square text-base-content/40 hover:text-rose-400">
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>`;
    },

    _destroyDetailChart() {
        if (this.detailChart) { this.detailChart.destroy(); this.detailChart = null; }
    },

    _renderDetail() {
        const key = this.detailKey;
        const c = this.cache[key];
        const r = this.roster.find(x => this._key(x) === key);
        if (!r) { this.closeDetail(); return; }
        const info = (c && c.charInfo) || {};
        const s = this._computeStats(c);

        let m = document.getElementById('ranks-detail-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'ranks-detail-modal';
            m.className = 'modal modal-open bg-slate-950/80 z-50';
            m.addEventListener('click', e => { if (e.target === m) this.closeDetail(); });
            document.body.appendChild(m);
            this._detailKeyHandler = e => {
                if (e.key === 'Escape') this.closeDetail();
                else if (e.key === 'ArrowLeft') this.stepDetail(-1);
                else if (e.key === 'ArrowRight') this.stepDetail(1);
            };
            document.addEventListener('keydown', this._detailKeyHandler);
        }

        const seg = (attr, val, label, on) => `
            <button type="button" ${attr}="${val}" class="join-item btn btn-xs ${on ? 'bg-indigo-600 border-indigo-600 text-white' : 'text-base-content/60'}">${label}</button>`;
        const navBtn = (d, icon, title) => `
            <button type="button" data-detail-step="${d}" title="${title}" class="btn btn-sm btn-square"><i data-lucide="${icon}" class="w-4 h-4"></i></button>`;
        const pos = this.boardOrder.indexOf(key);
        const imgUrl = this._fixImgUrl(info.img);
        const sub = [info.job, info.world].filter(Boolean).join(' · ');
        const lv = s.level != null ? `Lv.${s.level}${s.expPct != null ? ` ${s.expPct.toFixed(2)}%` : ''}` : 'データなし';

        m.innerHTML = `
<div class="modal-box max-w-4xl w-full p-0 flex flex-col bg-base-100 border border-base-content/15">
    <div class="flex items-center gap-3 px-3 py-2 border-b border-base-content/10">
        ${imgUrl ? `<img src="${this._escape(imgUrl)}" alt="" class="w-10 h-10 object-contain object-bottom shrink-0">` : ''}
        <div class="min-w-0">
            <div class="flex items-baseline gap-2">
                <span class="text-base font-bold text-white truncate">${this._escape(r.name)}</span>
                <span class="text-[10px] uppercase tracking-wider text-base-content/40">${r.region}</span>
                <span class="font-mono text-xs font-bold text-indigo-300">${lv}</span>
            </div>
            ${sub ? `<div class="text-[11px] text-base-content/50 truncate">${this._escape(sub)}</div>` : ''}
        </div>
        <div class="flex-1"></div>
        ${navBtn(-1, 'chevron-left', '前のキャラ（←）')}
        <span class="font-mono text-[11px] text-base-content/50 w-12 text-center">${pos + 1}/${this.boardOrder.length}</span>
        ${navBtn(1, 'chevron-right', '次のキャラ（→）')}
        <button type="button" data-detail-close title="閉じる（Esc）" class="btn btn-sm btn-ghost btn-square ml-1"><i data-lucide="x" class="w-4 h-4"></i></button>
    </div>
    <div class="flex items-center gap-2 flex-wrap px-3 py-2 border-b border-base-content/10">
        <span class="text-[11px] text-base-content/50">グラフ</span>
        <div class="join">
            ${seg('data-detail-mode', 'level', 'レベル推移', this.detailMode === 'level')}${seg('data-detail-mode', 'exp', '獲得経験値', this.detailMode === 'exp')}
        </div>
        <span class="text-[11px] text-base-content/50 ml-2">期間</span>
        <div class="join">
            ${[7, 14, 30, 90].map(n => seg('data-detail-range', n, `${n}d`, this.detailRange === n)).join('')}
        </div>
    </div>
    <div class="relative h-[340px] p-3">
        ${c && Array.isArray(c.labels) ? '<canvas id="ranks-detail-canvas"></canvas>' : '<div class="h-full flex items-center justify-center text-xs text-base-content/50">データがありません</div>'}
    </div>
</div>`;

        m.querySelector('[data-detail-close]').addEventListener('click', () => this.closeDetail());
        m.querySelectorAll('[data-detail-step]').forEach(btn => btn.addEventListener('click', () => this.stepDetail(parseInt(btn.dataset.detailStep, 10))));
        m.querySelectorAll('[data-detail-mode]').forEach(btn => btn.addEventListener('click', () => {
            this.detailMode = btn.dataset.detailMode;
            this.savePrefs();
            this._renderDetail();
        }));
        m.querySelectorAll('[data-detail-range]').forEach(btn => btn.addEventListener('click', () => {
            this.detailRange = parseInt(btn.dataset.detailRange, 10);
            this.savePrefs();
            this._renderDetail();
        }));
        if (window.lucide) lucide.createIcons();

        const canvas = document.getElementById('ranks-detail-canvas');
        if (!canvas) { this._destroyDetailChart(); return; }

        const N = this.detailRange;
        const labels = c.labels.slice(-N);
        const isExp = this.detailMode === 'exp';
        const data = (isExp ? (c.expDaily || []) : (c.values || [])).slice(-N);
        const fmtExp = this._fmtExp;

        this._destroyDetailChart();
        this.detailChart = new Chart(canvas.getContext('2d'), {
            type: isExp ? 'bar' : 'line',
            data: {
                labels,
                datasets: [{
                    label: (c.charInfo && c.charInfo.name) || '',
                    data,
                    borderColor: mmColor('accent'),
                    backgroundColor: isExp ? mmColor('accent') : mmColor('accent') + '22',
                    borderWidth: 2,
                    pointRadius: 2,
                    pointHoverRadius: 4,
                    tension: 0.25,
                    spanGaps: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: ctx => {
                                const v = ctx.parsed.y;
                                if (v == null) return '—';
                                if (isExp) return `${fmtExp(v)} EXP`;
                                const lv = Math.floor(v);
                                return `Lv.${lv} ${((v - lv) * 100).toFixed(2)}%`;
                            }
                        }
                    }
                },
                scales: {
                    x: { ticks: { color: mmColor('tx-sub'), font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
                    y: {
                        beginAtZero: isExp,
                        ticks: {
                            color: mmColor('tx-sub'), font: { size: 10 },
                            callback: v => {
                                if (isExp) return fmtExp(v);
                                const lv = Math.floor(v);
                                return `${lv}.${(((v - lv) * 100).toFixed(0)).padStart(2, '0')}%`;
                            }
                        },
                        grid: this._yGrid(!isExp)
                    }
                }
            }
        });
    },

    /* ---------- trend tab ---------- */

    // null selection = "all roster characters"
    _selKeys() {
        if (!Array.isArray(this.selectedKeys)) return this.roster.map(r => this._key(r));
        return this.selectedKeys;
    },

    toggleSelect(key) {
        const cur = this._selKeys();
        this.selectedKeys = cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key];
        this.savePrefs();
        this.renderTrend();
    },

    renderTrend() {
        this.renderRangeButtons();
        this.renderModeButtons();
        this.renderTrendList();
        this.renderChart();
    },

    renderTrendList() {
        const wrap = document.getElementById('ranks-trend-list');
        if (!wrap) return;

        if (this.roster.length === 0) {
            wrap.innerHTML = '<div class="text-[11px] text-base-content/50 px-1 py-2">まだキャラがいません</div>';
            return;
        }

        const sel = this._selKeys();
        wrap.innerHTML = this.roster.map((r, idx) => {
            const key = this._key(r);
            const c = this.cache[key];
            const info = (c && c.charInfo) || {};
            const selected = sel.includes(key);
            const color = this.PALETTE[idx % this.PALETTE.length];
            const imgUrl = this._fixImgUrl(info.img);
            const img = imgUrl
                ? `<img src="${this._escape(imgUrl)}" alt="" class="w-9 h-9 object-contain object-bottom shrink-0" loading="lazy">`
                : `<div class="w-9 h-9 bg-base-300 flex items-center justify-center shrink-0"><i data-lucide="user" class="w-4 h-4 text-base-content/30"></i></div>`;
            const lvTxt = info.level != null
                ? `Lv.${info.level}${Number.isFinite(info.expPct) ? ` (${info.expPct.toFixed(2)}%)` : ''}`
                : 'データなし';
            return `
                <button type="button" data-key="${this._escape(key)}"
                        class="ranks-trend-item w-full flex items-center gap-2 border px-2 py-1 transition-colors text-left ${selected ? 'bg-indigo-500/10 border-indigo-500/50' : 'bg-base-200 border-base-content/10 hover:border-base-content/30 opacity-60 hover:opacity-100'}">
                    <span class="w-1 self-stretch shrink-0" style="background:${selected ? color : 'var(--mm-tx-off)'}"></span>
                    ${img}
                    <div class="flex-1 min-w-0">
                        <div class="text-xs font-bold text-white truncate">${this._escape(r.name)}
                            <span class="text-[9px] uppercase tracking-wider text-base-content/40 ml-1">${r.region}</span>
                        </div>
                        <div class="text-[10px] text-base-content/60 font-mono">${lvTxt}</div>
                    </div>
                    ${selected ? '<i data-lucide="check" class="w-3.5 h-3.5 text-indigo-400 shrink-0"></i>' : ''}
                </button>`;
        }).join('');

        wrap.querySelectorAll('.ranks-trend-item').forEach(btn => {
            btn.addEventListener('click', () => this.toggleSelect(btn.dataset.key));
        });
        if (window.lucide) lucide.createIcons();
    },

    showMsg(text, kind) {
        const el = document.getElementById('ranks-msg');
        if (!el) return;
        if (!text) { el.classList.add('hidden'); el.textContent = ''; return; }
        el.classList.remove('hidden');
        const palette = { warn: 'text-warning', err: 'text-rose-400', ok: 'text-emerald-400', info: 'text-slate-400' };
        el.className = `text-[11px] font-medium ${palette[kind] || palette.info}`;
        el.textContent = text;
    },

    /* ---------- trend chart ---------- */

    // Scriptable y-axis grid: emphasize the "clean" reference lines so the chart
    // reads at a glance. The zero baseline is strongest; in level modes the
    // whole-level lines (integers) stand out over the fractional ticks; in EXP
    // mode every auto-tick is already a round value so they share one weight.
    _yGrid(isLevel) {
        const FAINT  = 'rgba(148,163,184,0.05)';
        const MID    = 'rgba(148,163,184,0.55)';   // clean reference lines
        const STRONG = 'rgba(226,232,240,0.85)';   // zero baseline (near-white)
        const isWhole = v => Math.abs(v - Math.round(v)) < 1e-6;
        return {
            color: (ctx) => {
                const v = ctx.tick && ctx.tick.value;
                if (v == null) return FAINT;
                if (Math.abs(v) < 1e-9) return STRONG;                 // zero baseline
                if (isLevel) return isWhole(v) ? MID : FAINT;          // whole levels only
                return MID;                                            // exp: all ticks round
            },
            lineWidth: (ctx) => {
                const v = ctx.tick && ctx.tick.value;
                if (v == null) return 1;
                if (Math.abs(v) < 1e-9) return 2.5;                    // bold baseline
                if (isLevel && isWhole(v)) return 2;
                return isLevel ? 1 : 1.75;                             // exp: all lines bolder
            }
        };
    },

    renderChart() {
        const wrap = document.getElementById('ranks-chart-wrap');
        const empty = document.getElementById('ranks-empty');
        const canvas = document.getElementById('ranks-chart');
        if (!wrap || !empty || !canvas) return;

        const isCum = this.yMode === 'expCum';          // 期間内の累積EXP
        const isExp = this.yMode === 'exp' || isCum;    // Y軸がEXPかどうか
        const sel = this._selKeys();

        const ready = this.roster.filter(r => {
            const key = this._key(r);
            const c = this.cache[key];
            return sel.includes(key) && c && Array.isArray(c.labels) && c.labels.length > 0;
        });

        if (ready.length === 0) {
            wrap.classList.add('hidden');
            empty.classList.remove('hidden');
            const msg = empty.querySelector('[data-empty-msg]');
            if (msg) msg.textContent = '左のキャラを押すと出ます';
            if (this.chart) { this.chart.destroy(); this.chart = null; }
            return;
        }

        empty.classList.add('hidden');
        wrap.classList.remove('hidden');

        // Union of label dates (from the longest cached series), clipped to range.
        let unionLabels = [];
        for (const r of ready) {
            const c = this.cache[this._key(r)];
            if (c.labels.length > unionLabels.length) unionLabels = c.labels.slice();
        }
        const labels = this._visibleIndices(unionLabels).map(i => unionLabels[i]);
        const labelIndex = Object.fromEntries(labels.map((l, i) => [l, i]));

        // 日付を絞りすぎて1日も残らないときは、空グラフではなく理由を出す。
        if (!labels.length) {
            wrap.classList.add('hidden');
            empty.classList.remove('hidden');
            const msg = empty.querySelector('[data-empty-msg]');
            if (msg) msg.textContent = '指定した期間にデータがありません。日付を広げてください。';
            if (this.chart) { this.chart.destroy(); this.chart = null; }
            return;
        }

        const datasets = this.roster.map((r, idx) => {
            const key = this._key(r);
            if (!sel.includes(key)) return null;
            const c = this.cache[key];
            if (!c || !c.labels) return null;
            const src = isExp ? (c.expDaily || []) : (c.values || []);
            const aligned = new Array(labels.length).fill(null);
            for (let i = 0; i < c.labels.length; i++) {
                const li = labelIndex[c.labels[i]];
                if (li != null) aligned[li] = src[i];
            }
            let display = aligned;
            if (isCum) {
                // 期間の初日を0として足し上げる。欠測日は加算せず、線だけ繋ぐ。
                let sum = 0, started = false;
                display = aligned.map((v) => {
                    if (typeof v !== 'number') return started ? sum : null;
                    sum += v; started = true;
                    return sum;
                });
            } else if (this.yMode === 'delta') {
                const base = aligned.find(v => typeof v === 'number');
                if (typeof base === 'number') {
                    display = aligned.map(v => typeof v === 'number' ? (v - base) : null);
                }
            }
            const color = this.PALETTE[idx % this.PALETTE.length];
            return {
                label: r.name,
                data: display,
                borderColor: color,
                backgroundColor: color + '22',
                borderWidth: 2,
                pointRadius: 2,
                pointHoverRadius: 4,
                tension: 0.25,
                spanGaps: true
            };
        }).filter(Boolean);

        const fmtExp = this._fmtExp;
        const cfg = {
            // 複数キャラを重ねる画面なので、EXPでも棒ではなく線で出す。
            type: 'line',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { position: 'top', labels: { color: mmColor('tx-body'), font: { size: 11, weight: 'bold' } } },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => {
                                const v = ctx.parsed.y;
                                if (v == null) return `${ctx.dataset.label}: —`;
                                if (isCum) return `${ctx.dataset.label}: 累計 ${fmtExp(v)} EXP`;
                                if (isExp) return `${ctx.dataset.label}: ${fmtExp(v)} EXP`;
                                if (this.yMode === 'delta') return `${ctx.dataset.label}: +${v.toFixed(4)} lv`;
                                const lv = Math.floor(v);
                                const pct = (v - lv) * 100;
                                return `${ctx.dataset.label}: Lv.${lv} ${pct.toFixed(2)}%`;
                            }
                        }
                    }
                },
                scales: {
                    x: { ticks: { color: mmColor('tx-sub'), font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
                    y: {
                        beginAtZero: isExp,
                        ticks: {
                            color: mmColor('tx-sub'), font: { size: 10 },
                            callback: (v) => {
                                if (isExp) return fmtExp(v);
                                if (this.yMode === 'delta') return `+${Number(v).toFixed(2)}`;
                                const lv = Math.floor(v);
                                const pct = ((v - lv) * 100).toFixed(0);
                                return `${lv}.${pct.padStart(2, '0')}%`;
                            }
                        },
                        grid: this._yGrid(!isExp)
                    }
                }
            }
        };

        if (this.chart) {
            this.chart.data = cfg.data;
            this.chart.options = cfg.options;
            this.chart.update();
        } else {
            this.chart = new Chart(canvas.getContext('2d'), cfg);
        }
    },

    /* ---------- misc ---------- */

    _fmtExp(v) {
        const n = Number(v);
        if (!Number.isFinite(n)) return '—';
        const abs = Math.abs(n);
        if (abs >= 1e12) return (n / 1e12).toFixed(2) + 'T';
        if (abs >= 1e9)  return (n / 1e9).toFixed(2) + 'B';
        if (abs >= 1e6)  return (n / 1e6).toFixed(2) + 'M';
        if (abs >= 1e3)  return (n / 1e3).toFixed(2) + 'K';
        return String(n);
    },

    _fmtDate(d) {
        if (!(d instanceof Date) || isNaN(d)) return '—';
        return `${d.getMonth() + 1}月${d.getDate()}日`;
    },

    _escape(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    // 画像URLが CDN の頭に別の絶対URLをつなげた壊れた形で来ることがある（以前の MapleHub）。
    // prepended onto an already-absolute S3 URL with no separator, e.g.
    // "https://cdn.maplebot.iohttps://maplebot-storage.s3.../x.png".
    // Keep only the last absolute URL so the <img> resolves correctly.
    _fixImgUrl(url) {
        if (!url || typeof url !== 'string') return null;
        const m = [...url.matchAll(/https?:\/\//g)];
        return (m.length > 1) ? url.slice(m[m.length - 1].index) : url;
    }
};
