/* =========================================================
 *  Backup（サイドバー下のボタン → 小窓）
 *  このサイトの localStorage を1つの JSON に全部書き出し、別の PC・ブラウザで読み込む（2026-12-06 bi 依頼）。
 *  - 書き出しは「入れないもの」以外の全キー。新しいアプリのキーも自動で入る（アプリ名の表示は APP_OF で振り分け、知らないキーは「その他」）。
 *  - 読み込みはファイルの中身どおりに置き換える（ファイルにないキーは消す）。入れないものは触らない。終わったらページを読み直す。
 *  - 入れないもの: Party Builder・Community Members の控え（D1 から読み直す）、利用集計の匿名 ID。
 *  - ファイルの形: { app: 'bijyontools-backup', v: 1, exportedAt, items: { key: 文字列 } }。
 *    手で JSON.stringify(localStorage) したもの（{ key: 文字列 } だけ）も読める。
 * ========================================================= */

const backup = {
    FORMAT: 'bijyontools-backup',
    // 書き出さない・読み込みで触らないキー
    SKIP: new Set(['boss-scheduler-v4', 'gms-community-roster', 'mm-usage-id']),

    // [表示名, キーが当てはまるか]。上から順に見て最初に当たったもの。並びはサイドバーの順。
    APP_OF: [
        ['Quanah Tools', k => /^libae-|^mm-libae-|^mm-quanah-/.test(k)],
        ['Ultima EXP Plan', k => k.startsWith('mm-exp-ultima::')],
        ['Character Manager', k => k === 'gms_v24_data' || k.startsWith('gms_v24_')],
        ['HEXA Tracker', k => k.startsWith('mapleManager_hexa_')],
        ['Upgrade Priority', k => k.startsWith('gms-gear-priority')],
        ['Scouter', k => k.startsWith('mapleManager_scouter_')],
        ['Party Scouter', k => k === 'mm-party-scouter'],
        ['EXP Simulator', k => k.startsWith('mm-exp-')],
        ['Symbol Planner', k => k.startsWith('mm-symbol-')],
        ['KMS Videos', k => k.startsWith('mm-kms-videos')],
        ['EXP Tracker', k => k.startsWith('gmsManager.ranks.')],
        ['Party Builder', k => k === 'boss-scheduler-edit-key'],
        ['Community Members', k => k.startsWith('gms-community-')],
        ['Weapon Liberation', k => /^gms-(genesis|destiny)-liberation-calc|^gms-astra-growth-calc/.test(k)],
        ['Job Art Position', k => k === 'mm-jobart-draft'],
    ],
    OTHER: 'その他（画面の設定など）',

    file: null,    // 読み込むファイル { name, exportedAt, items }
    msg: '',

    appOf(k) { const a = this.APP_OF.find(([, f]) => f(k)); return a ? a[0] : this.OTHER; },

    // いまのブラウザの対象キー { key: 文字列 }
    current() {
        const out = {};
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k != null && !this.SKIP.has(k)) out[k] = localStorage.getItem(k);
            }
        } catch (e) { /* 読めなければ空 */ }
        return out;
    },

    // 文字数をそのまま容量の目安に（localStorage は UTF-16 だが、ファイルの大きさに近い方で見せる）
    size(items, keys) { return keys.reduce((s, k) => s + k.length + (items[k] || '').length, 0); },
    fmt(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' B'; },
    esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },

    open() {
        this.ensureDom();
        this.file = null; this.msg = '';
        this.render();
        document.getElementById('backup-modal').classList.remove('hidden');
    },
    close() { const m = document.getElementById('backup-modal'); if (m) m.classList.add('hidden'); },

    ensureDom() {
        if (document.getElementById('backup-modal')) return;
        const m = document.createElement('div');
        m.id = 'backup-modal';
        m.className = 'modal modal-open hidden bg-slate-950/80 z-50';
        m.innerHTML = `
            <div class="modal-box max-w-[96vw] w-[640px] max-h-[94vh] p-0 flex flex-col bg-base-100 border border-base-content/15">
                <div class="flex items-center gap-2 px-4 h-11 border-b border-base-content/10 shrink-0">
                    <h3 class="font-bold text-white">Backup</h3>
                    <span class="text-xs text-slate-500">このブラウザに保存しているデータ</span>
                    <button type="button" onclick="backup.close()" class="btn btn-sm btn-ghost btn-square ml-auto"><i data-lucide="x" class="w-4 h-4"></i></button>
                </div>
                <div id="backup-body" class="flex-1 min-h-0 overflow-y-auto custom-scrollbar"></div>
                <input type="file" id="backup-file" accept=".json,application/json" class="hidden" onchange="backup.pick(this)">
            </div>`;
        m.addEventListener('click', e => { if (e.target === m) this.close(); });
        document.body.appendChild(m);
    },

    render() {
        const cur = this.current();
        const f = this.file;
        const fi = f ? f.items : {};
        const names = [...this.APP_OF.map(a => a[0]), this.OTHER];
        const group = items => { const g = {}; Object.keys(items).forEach(k => (g[this.appOf(k)] = g[this.appOf(k)] || []).push(k)); return g; };
        const gc = group(cur), gf = group(fi);
        const empty = !Object.keys(cur).length && !Object.keys(fi).length;
        const VERB = {
            add: ['追加', 'text-emerald-400'], over: ['上書き', 'text-warning'],
            del: ['消える', 'text-rose-400'], same: ['同じ', 'text-slate-500'],
        };
        const rows = names.map(n => {
            const ck = gc[n] || [], fk = gf[n] || [];
            if (!ck.length && !fk.length && !empty) return '';   // どちらにもない行は出さない（何もないときは全行を「—」で出す）
            let v = '';
            if (f) {
                const all = new Set([...ck, ...fk]);
                const changed = [...all].some(k => cur[k] !== fi[k]);
                v = !changed ? 'same' : !ck.length ? 'add' : !fk.length ? 'del' : 'over';
            }
            const cell = keys => keys.length ? `<span class="font-mono">${this.fmt(this.size(keys === ck ? cur : fi, keys))}</span>` : '<span class="text-slate-600">—</span>';
            return `<tr>
                <td class="text-slate-200">${this.esc(n)}</td>
                <td class="text-right">${cell(ck)}</td>
                <td class="text-right">${f ? cell(fk) : '<span class="text-slate-600">—</span>'}</td>
                <td class="!pl-5">${v ? `<span class="font-bold ${VERB[v][1]}">${VERB[v][0]}</span>` : '<span class="text-slate-600">—</span>'}</td>
            </tr>`;
        }).join('');
        const total = this.size(cur, Object.keys(cur));
        const when = f && f.exportedAt ? new Date(f.exportedAt) : null;
        const fileInfo = f ? `${this.esc(f.name)}${when && !isNaN(when) ? '・' + when.toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' }) + ' 書き出し' : ''}` : '';

        document.getElementById('backup-body').innerHTML = `
            <!-- 書き出したファイルを人に渡すと編集権限も渡るので、この注意だけは一番上に置く -->
            <section class="mm-sec"><p class="mm-warn">ファイルには Party Builder の編集キーも入ります。人には渡さないでください。</p></section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>保存データ</h3><em>${this.fmt(total)}</em></div>
                <table class="mm-table w-full">
                    <thead><tr><th>アプリ</th><th class="text-right w-28">このブラウザ</th><th class="text-right w-28">ファイル</th><th class="w-24 !pl-5">読み込むと</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>ファイル</h3><span>${fileInfo}</span></div>
                ${f ? '<p class="mm-warn">このブラウザの保存データを、ファイルの中身に置き換えます。元には戻せません。</p>' : ''}
                <div class="flex items-center gap-2">${f ? `
                    <button type="button" onclick="backup.apply()" class="btn btn-sm btn-primary gap-1"><i data-lucide="upload" class="w-3.5 h-3.5"></i>上書きする</button>
                    <button type="button" onclick="backup.cancel()" class="btn btn-sm btn-ghost">やめる</button>` : `
                    <button type="button" onclick="backup.download()" class="btn btn-sm btn-primary gap-1"><i data-lucide="download" class="w-3.5 h-3.5"></i>書き出す</button>
                    <button type="button" onclick="document.getElementById('backup-file').click()" class="btn btn-sm gap-1"><i data-lucide="folder-open" class="w-3.5 h-3.5"></i>ファイルを読み込む</button>`}
                </div>
                ${this.msg ? `<p class="text-xs ${this.msg.ok ? 'text-emerald-400' : 'text-rose-400'}">${this.esc(this.msg.text)}</p>` : ''}
                <p class="mm-note">Party Builder の編成と Community Members の名簿はサーバーから読み直すので入りません。</p>
            </section>`;
        if (window.lucide) lucide.createIcons();
    },

    download() {
        const items = this.current();
        const now = new Date();
        const body = JSON.stringify({ app: this.FORMAT, v: 1, exportedAt: now.toISOString(), items });
        const p = n => String(n).padStart(2, '0');
        const name = `bijyontools-backup-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
        a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        this.msg = { ok: true, text: `${name} を保存しました（${Object.keys(items).length} 項目）。` };
        this.render();
    },

    // ファイルの中身から { key: 文字列 } を取り出す。形が違えば null。
    parse(text) {
        let o; try { o = JSON.parse(text); } catch (e) { return null; }
        if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
        let items = o, exportedAt = null;
        if (o.app === this.FORMAT) { items = o.items; exportedAt = o.exportedAt || null; }
        if (!items || typeof items !== 'object' || Array.isArray(items)) return null;
        const keys = Object.keys(items);
        if (!keys.length || keys.some(k => typeof items[k] !== 'string')) return null;
        const out = {};
        keys.forEach(k => { if (!this.SKIP.has(k)) out[k] = items[k]; });
        return { items: out, exportedAt };
    },

    pick(input) {
        const file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        const r = new FileReader();
        r.onload = () => {
            const p = this.parse(String(r.result || ''));
            if (!p) { this.file = null; this.msg = { ok: false, text: `${file.name} は BijyonTools の書き出しファイルではないようです。` }; }
            else { this.file = { name: file.name, ...p }; this.msg = ''; }
            this.render();
        };
        r.onerror = () => { this.msg = { ok: false, text: 'ファイルを読めませんでした。' }; this.render(); };
        r.readAsText(file);
    },

    cancel() { this.file = null; this.msg = ''; this.render(); },

    apply() {
        if (!this.file) return;
        const next = this.file.items;
        const prev = this.current();
        try {
            Object.keys(prev).forEach(k => localStorage.removeItem(k));
            Object.keys(next).forEach(k => localStorage.setItem(k, next[k]));
        } catch (e) {
            // 途中で失敗（容量など）したら元に戻す
            try {
                Object.keys(next).forEach(k => localStorage.removeItem(k));
                Object.keys(prev).forEach(k => localStorage.setItem(k, prev[k]));
            } catch (e2) { /* 戻せない分はあきらめる */ }
            this.msg = { ok: false, text: '保存できませんでした（ブラウザの保存領域がいっぱいかもしれません）。元のデータのままです。' };
            this.render();
            return;
        }
        // 画面に持っている古いデータで上書きされないよう、すぐ読み直す
        location.reload();
    },
};
