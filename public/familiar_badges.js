/* =========================================================
 *  Familiar Badges（ファミリアバッジの収集チェックリスト）
 *  集めたいバッジを選ぶと必要なファミリアが並び、取ったものを1体ずつチェックで消していく（bi 依頼 2026-12-09）。
 *  バッジ10個でファミリアの3枠目が開くので、完了したバッジの数を「完了 n / 10」で出す。
 *
 *  - データは familiar_data.js（tools/familiar_badges.py で GMS v.270 のクライアントデータから作る）。
 *    ファミリアの絵は assets/familiar/mob/<MobID>.webp、バッジの絵は assets/familiar/badge/<id>.webp（未完了は _off）。
 *  - チェックはファミリアごと。同じファミリアが要る別のバッジ（Snail は Starter と Beach など）にも一緒に付く。
 *  - 記録はこのブラウザに1つだけ（キャラごとに分けない、bi 決定 2026-12-09）。
 *
 *  保存（localStorage）:
 *    mm-familiar-badges = { want: [バッジID], got: [ファミリアID], showGot: bool }
 * ========================================================= */

const familiarBadges = (() => {
    'use strict';

    const STORE_KEY = 'mm-familiar-badges';
    const GOAL = 10;
    const BADGE_IMG = 'assets/familiar/badge/';
    const MOB_IMG = 'assets/familiar/mob/';

    let rootEl = null;
    let state = { want: [], got: [], showGot: false };
    let got = new Set();
    let undo = null;   // 直前のチェック { ids: [...], on: bool, label }

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // familiar_data.js の const はトップレベルの宣言なので window には載らない
    const BADGES = () => (typeof FAMILIAR_BADGES !== 'undefined' ? FAMILIAR_BADGES : []);
    const FAM = (id) => (typeof FAMILIARS !== 'undefined' && FAMILIARS[id]) || ['?', 0, 0];
    const badgeById = (id) => BADGES().find((b) => b.id === id);
    const doneCount = (b) => b.fams.filter((f) => got.has(f)).length;
    const isDone = (b) => b.fams.length > 0 && doneCount(b) === b.fams.length;
    const lvRange = (b) => {
        const lv = b.fams.map((f) => FAM(f)[1]).filter((x) => x > 0);
        if (!lv.length) return '';
        const lo = Math.min(...lv), hi = Math.max(...lv);
        return lo === hi ? `Lv${lo}` : `Lv${lo}–${hi}`;
    };

    function load() {
        try {
            const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
            if (s && typeof s === 'object') state = { ...state, ...s };
        } catch (e) { /* 読めなければ初期値 */ }
        state.want = (Array.isArray(state.want) ? state.want : []).filter((id) => badgeById(id));
        got = new Set(Array.isArray(state.got) ? state.got : []);
    }
    function save() {
        state.got = [...got];
        try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 保存できなくても画面は動く */ }
    }

    /* ---------- 描画 ---------- */
    function init(id) {
        rootEl = document.getElementById(id);
        load();
        bind();
        render();
    }

    function render() {
        if (!rootEl) return;
        const side = rootEl.querySelector('.fb-list');
        const keep = side ? side.scrollTop : 0;   // 左の一覧のスクロール位置は描き直しても保つ
        rootEl.innerHTML = `<div class="fb-grid">${sideHTML()}${mainHTML()}</div>`;
        const list = rootEl.querySelector('.fb-list');
        if (list) list.scrollTop = keep;
        if (window.lucide) lucide.createIcons();
    }

    function sideHTML() {
        const all = BADGES();
        const rows = all.map((b) => {
            const n = doneCount(b), on = state.want.includes(b.id), ok = isDone(b);
            const pct = b.fams.length ? n / b.fams.length * 100 : 0;
            return `<button type="button" class="fb-badge ${on ? 'is-on' : ''} ${ok ? 'is-done' : ''}" data-fb="badge" data-id="${b.id}" aria-pressed="${on}">
                <img src="${BADGE_IMG}${b.id}${ok ? '' : '_off'}.webp" alt="" loading="lazy">
                <span class="fb-badge-t">
                    <b>${esc(b.name.replace(/ Badge$/, ''))}<small>${esc(lvRange(b))}</small></b>
                    <span>${b.stats.map(esc).join('・')}</span>
                </span>
                <span class="fb-badge-n"><b>${n}<i>/</i>${b.fams.length}</b><span class="fb-bar"><span style="width:${pct.toFixed(1)}%"></span></span></span>
            </button>`;
        }).join('');
        return `<div class="mm-face fb-side">
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>バッジ</h3><span>${all.length}種</span></div>
            </section>
            <div class="fb-list">${rows}</div>
        </div>`;
    }

    function tileHTML(f, ghost) {
        if (ghost) return '<span class="fb-fam fb-ghost"><span class="fb-fam-img"></span><span class="fb-fam-t"><b>—</b><small>Lv —</small></span></span>';
        const [name, lv, mob] = FAM(f);
        const on = got.has(f);
        return `<button type="button" class="fb-fam ${on ? 'is-got' : ''}" data-fb="fam" data-id="${f}" aria-pressed="${on}" title="${esc(name)}（Lv${lv}）${on ? '：チェックを外す' : ''}">
            <span class="fb-fam-img"><img src="${MOB_IMG}${mob}.webp" alt="" loading="lazy"></span>
            <span class="fb-fam-t"><b>${esc(name)}</b><small>Lv${lv}</small></span>
            <i data-lucide="${on ? 'check' : 'circle'}" class="fb-fam-ck"></i>
        </button>`;
    }

    function mainHTML() {
        // 並びは左の一覧と同じ順（選んだ順ではない）
        const sel = BADGES().filter((b) => state.want.includes(b.id));
        const left = new Set(sel.flatMap((b) => b.fams).filter((f) => !got.has(f))).size;
        const done = BADGES().filter(isDone).length;
        mmUI.headline('familiar', [
            { label: '残り', value: sel.length ? `${left}体` : '—', title: '選んだバッジで、まだ取っていないファミリア' },
            { label: '完了したバッジ', value: `${done} / ${GOAL}`, color: done >= GOAL ? 'var(--mm-ok)' : '', title: `${GOAL}個でファミリアの3枠目が開く` },
        ]);
        const head = `<section class="mm-sec">
            <div class="mm-sec-h"><h3>集めるファミリア</h3><span>${sel.length ? `${sel.length}バッジ` : 'バッジ未選択'}</span>
                <div class="mm-sec-r">
                    ${undo ? `<button type="button" class="btn btn-ghost btn-xs" data-fb="undo" title="${esc(undo.label)} の${undo.on ? 'チェック' : 'チェックを外したの'}を取り消す"><i data-lucide="undo-2" class="w-3 h-3"></i>取り消す</button>` : ''}
                    ${got.size ? `<button type="button" class="btn btn-ghost btn-xs" data-fb="clear" title="全バッジのチェック（${got.size}体）を外す。直後なら「取り消す」で戻せる"><i data-lucide="rotate-ccw" class="w-3 h-3"></i>全取り消し</button>` : ''}
                    <label class="flex items-center gap-1.5 text-[12px] text-base-content/70 cursor-pointer"><input type="checkbox" class="checkbox checkbox-xs" data-fb="showgot" ${state.showGot ? 'checked' : ''}>取ったものも表示</label>
                </div>
            </div>
        </section>`;
        if (!sel.length) {
            // 選ぶ前も並び方（バッジごとの見出しとファミリアのマス）を見せる
            return `<div class="mm-face fb-main">${head}
                <section class="mm-sec">
                    <div class="mm-sec-h"><h3 class="text-base-content/40">—</h3><em>0 / 0</em></div>
                    <div class="fb-fams">${Array.from({ length: 8 }, () => tileHTML(0, true)).join('')}</div>
                </section>
            </div>`;
        }
        const groups = sel.map((b) => {
            const n = doneCount(b), ok = isDone(b);
            const shown = state.showGot ? b.fams : b.fams.filter((f) => !got.has(f));
            return `<section class="mm-sec fb-group ${ok ? 'is-done' : ''}">
                <div class="mm-sec-h">
                    <img class="fb-group-ic" src="${BADGE_IMG}${b.id}${ok ? '' : '_off'}.webp" alt="">
                    <h3>${esc(b.name)}</h3><span>${b.stats.map(esc).join('・')}</span>
                    <div class="mm-sec-r">
                        <em class="${ok ? 'fb-goal' : ''}">${n} / ${b.fams.length}</em>
                        <button type="button" class="btn btn-ghost btn-xs" data-fb="all" data-id="${b.id}" title="${ok ? 'このバッジのチェックを全部外す' : 'もう持っているバッジは、全部チェックで完了にできる'}">${ok ? '全部外す' : '全部チェック'}</button>
                        <button type="button" class="btn btn-ghost btn-xs btn-square" data-fb="badge" data-id="${b.id}" title="集めるバッジから外す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
                    </div>
                </div>
                ${shown.length ? `<div class="fb-fams">${shown.map((f) => tileHTML(f)).join('')}</div>` : '<div class="fb-complete"><i data-lucide="check" class="w-4 h-4"></i>そろいました</div>'}
            </section>`;
        }).join('');
        return `<div class="mm-face fb-main">${head}${groups}</div>`;
    }

    /* ---------- 操作 ---------- */
    function undoLast() {
        if (!undo) return;
        undo.ids.forEach((f) => (undo.on ? got.delete(f) : got.add(f)));
        undo = null;
        save();
        render();
    }
    function setGot(ids, on, label) {
        const changed = ids.filter((f) => got.has(f) !== on);
        if (!changed.length) return;
        changed.forEach((f) => (on ? got.add(f) : got.delete(f)));
        undo = { ids: changed, on, label };
        save();
        render();
        // まとめて変えたときは、押した場所と「取り消す」が離れているので下にも出す
        const mine = undo;
        if (changed.length > 1) mmUI.toast(`${label}: ${changed.length}体を${on ? 'チェックしました' : '外しました'}`, { undo: () => { if (undo === mine) undoLast(); } });
    }

    function bind() {
        rootEl.addEventListener('click', (ev) => {
            const el = ev.target.closest('[data-fb]');
            if (!el || !rootEl.contains(el)) return;
            const id = Number(el.dataset.id);
            switch (el.dataset.fb) {
                case 'badge': {
                    const i = state.want.indexOf(id);
                    if (i >= 0) state.want.splice(i, 1); else state.want.push(id);
                    save();
                    render();
                    break;
                }
                case 'fam':
                    setGot([id], !got.has(id), FAM(id)[0]);
                    break;
                case 'all': {
                    const b = badgeById(id);
                    if (b) setGot(b.fams, !isDone(b), b.name);
                    break;
                }
                case 'clear':
                    // 選んだバッジはそのまま、チェックだけ全部外す（「取り消す」で戻せる）
                    setGot([...got], false, '全取り消し');
                    break;
                case 'undo':
                    undoLast();
                    break;
            }
        });
        rootEl.addEventListener('change', (ev) => {
            if (ev.target.dataset.fb !== 'showgot') return;
            state.showGot = ev.target.checked;
            save();
            render();
        });
    }

    return { init, render };
})();
