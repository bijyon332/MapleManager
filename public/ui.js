/**
 * mmUI: 全アプリ共通の小さな画面部品（見た目は style.css の「共通部品」）。
 *  - toast    … 画面の下の知らせ。undo を渡すと数秒間「戻す」が出る。
 *  - skeleton … アプリの読み込みが終わるまで出す骨格。
 *  - headline … ヘッダーの右に、そのアプリで一番大事な数字を出す。
 *  - 選択の丸 … .mm-seg と上部タブで、選んだものに敷く丸が前の位置から滑る動き（呼び出しは要らない）。
 * Party Builder（iframe）でも読むので、ほかのファイルには頼らない。
 */
const mmUI = (() => {
    let timer = 0;

    /** msg は文字だけ（HTML にしない。キャラ名などがそのまま入るため）。kind: ok / warn / err */
    function toast(msg, { kind = '', undo = null, ms = 0 } = {}) {
        document.querySelectorAll('.mm-toast').forEach((t) => t.remove());
        clearTimeout(timer);
        const box = document.createElement('div');
        box.className = `mm-toast ${kind} ${undo ? 'has-undo' : ''}`;
        box.setAttribute('role', kind === 'err' ? 'alert' : 'status');
        const text = document.createElement('span');
        text.textContent = msg;
        box.appendChild(text);
        if (undo) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn-sm';
            b.textContent = '戻す';
            b.addEventListener('click', () => { box.remove(); clearTimeout(timer); undo(); });
            box.appendChild(b);
        }
        document.body.appendChild(box);
        // 時間が来たら消す。「戻す」を押そうとして上に乗っている間だけ1秒ずつ待つが、最長でも +15 秒で消す。
        // 前は mouseenter で止めて mouseleave で再開していたので、上に乗ったまま別の窓へ移るなど mouseleave が来ないと
        // ずっと残っていた（bi 報告）
        const born = Date.now(), life = ms || (undo ? 7000 : 3000);
        const tryClose = () => {
            if (!box.isConnected) return;
            if (box.matches(':hover') && Date.now() - born < life + 15000) { timer = setTimeout(tryClose, 1000); return; }
            box.remove();
        };
        timer = setTimeout(tryClose, life);
    }

    const bar = (cls = '', w = '') => `<span class="mm-skel-b ${cls}"${w ? ` style="width:${w}"` : ''}></span>`;
    const sec = (rows, h = '') => `<section class="mm-sec">${bar('mm-skel-h', h)}${Array.from({ length: rows }, () => bar('mm-skel-r')).join('')}</section>`;
    const face = (...secs) => `<div class="mm-face">${secs.join('')}</div>`;

    /** type: split＝入力と結果の2列、table＝全幅の表、cards＝カード、read＝読み物 */
    function skeleton(type = 'table') {
        const body = type === 'split' ? face(sec(3), sec(5), sec(3)) + face(sec(7))
            : type === 'cards' ? Array.from({ length: 8 }, () => face(sec(2, '45%'))).join('')
            : type === 'read' ? face(sec(2), sec(4))
            : face(sec(1), sec(10));
        return `<div class="mm-skel is-${type}" role="status" aria-label="読み込み中">${body}</div>`;
    }

    /* ---------- ヘッダーの大事な数字 ----------
       items: [{ label, value, sub?, color?, title? }]（大事な順に最大3つ。幅が足りないと後ろから消える）。
       acts:  [{ label, icon?, tone?, title?, onClick }]（どのタブにも効く操作。同期の状態・データなど。tone: ok / warn / err / busy。こちらは消えない）。
       どちらも文字だけを渡す（HTML にしない）。アプリごとに覚えておき、アプリを切り替えると showHeadline がそのアプリの分を出す。 */
    const heads = new Map();
    let headApp = 'planner';
    function headline(app, items, acts = []) {
        const sig = JSON.stringify([items, acts]);
        if (heads.get(app)?.sig === sig) return;
        heads.set(app, { sig, items, acts });
        if (app === headApp) showHeadline(app);
    }
    function showHeadline(app) {
        headApp = app;
        const box = document.getElementById('mm-hl');
        if (!box) return;
        const { items = [], acts = [] } = heads.get(app) || {};
        const make = (tag, text, cls = '') => { const n = document.createElement(tag); n.textContent = text; n.className = cls; return n; };
        const nums = make('div', '', 'mm-hl-nums');
        nums.append(...items.map(({ label, value, sub, color, title }) => {
            const el = make('div', '');
            if (title) el.title = title;
            const b = make('b', value);
            if (color) b.style.color = color;
            el.append(make('span', label), b);
            if (sub) el.append(make('small', sub));
            return el;
        }));
        const btns = acts.map(({ label, icon, tone = '', title, onClick }) => {
            const el = make('button', '', `btn btn-sm btn-ghost mm-hl-act ${tone}`);
            el.type = 'button';
            el.title = title || label;
            el.setAttribute('aria-label', label);
            if (icon) { const i = document.createElement('i'); i.dataset.lucide = icon; i.className = 'w-3.5 h-3.5'; el.append(i); }
            el.append(make('span', label));
            el.addEventListener('click', onClick);
            return el;
        });
        box.replaceChildren(nums, ...btns);
        if (btns.length) window.lucide?.createIcons();
    }

    /* ---------- 選択の丸が滑る動き ----------
       丸そのものは CSS（選ばれたボタンの ::before）が描く。ここは「前の位置からの動き」だけを足すので、動かなくても見た目は正しい。
       各アプリは描き直しで切り替えごと作り直すことがあるため、前の位置は「切り替えの場所＋選択肢の名前」で覚えておく。 */
    const last = new Map();
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let queued = 0;
    function slide() {
        queued = 0;
        document.querySelectorAll('.tabs-box, .mm-seg').forEach((group) => {
            if (!group.offsetParent) return;
            const opts = [...group.children];
            const i = opts.findIndex((o) => o.classList.contains('tab-active') || o.getAttribute('aria-pressed') === 'true');
            if (i < 0) return;
            const now = opts[i];
            const key = `${group.id || group.parentElement.closest('[id]')?.id}:${opts.map((o) => o.textContent.trim()).join('|')}`;
            const x = now.offsetLeft, w = now.offsetWidth, was = last.get(key);
            last.set(key, { i, x, w });
            if (!was || was.i === i || calm.matches) return;
            const dx = was.x - x, s = was.w / w;
            const step = (tx, sx, sy, offset) => ({ transform: `translateX(${tx}px) scale(${sx}, ${sy})`, transformOrigin: '0 50%', offset });
            // 途中で少し伸び、わずかに行き過ぎてから収まる
            now.animate([step(dx, s, 1, 0), step(dx * .35, 1.14 + (s - 1) * .4, 1.1, .45), step(dx * -.02, 1, 1.02, .8), step(0, 1, 1, 1)],
                { duration: 380, easing: 'ease-out', pseudoElement: '::before' });
        });
    }
    const queueSlide = () => { if (!queued) queued = requestAnimationFrame(slide); };
    // 時計は毎秒書き換わるので数えない
    new MutationObserver((list) => { if (list.some((m) => m.attributeName || !m.target.closest?.('.mm-clock'))) queueSlide(); })
        .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-pressed'] });
    addEventListener('resize', queueSlide);   // 幅が変わったら位置だけ覚え直す
    queueSlide();

    // 浮いているヘッダーの右端を本文とそろえるため、スクロールバーの幅を CSS（--mm-sb）に渡す
    const main = document.querySelector('.mm-main');
    if (main) document.documentElement.style.setProperty('--mm-sb', `${main.offsetWidth - main.clientWidth}px`);

    return { toast, skeleton, headline, showHeadline };
})();
window.mmUI = mmUI;
