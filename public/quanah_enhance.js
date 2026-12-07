/* =========================================================
 *  Quanah Tools の「Enhance」タブ（2026-12-07 bi 依頼）
 *  Quanah で装備を強化するのに Quanah Crystal（Mapae は Mapae Fragment）がいくら要るか、
 *  今どこまで終わっていて、残りいくつ要るかを装備1つ＝1行で出す。
 *
 *  - 対象（bi 決定）: Libae's Supercharged 8部位（30★まで）、持ち帰る装備（22★まで、行を足す）、Inspector's Mapae（欠片、22★まで）。
 *  - 強化はスターフォースと潜在だけ。炎（Bonus Stats）は割高なので入れない（bi 指定）。
 *  - スターフォースの1回の値段は masonym.dev（Quanah Calculators）の式:
 *      0〜14★: 10×(floor(★/5)+1)、15★〜: round(L^3×(★+1)^2.7 / 2e8)（L = 装備 Lv の10の位切り捨て）
 *      Mapae: 0〜14★: floor(★/5)+1、15★〜: 同じ式 / 2e9（L=160）。破壊したら復元に 100 Crystal。
 *    確率は通常のスターフォースと同じ（Mode 1、スターキャッチ込みで成功率×1.05、破壊後は 12/15/17/19/20★に戻る）。
 *    サンデーの「破壊率30%減」（21★まで）は選べる。30%割引は Crystal に効かないので無し。
 *    値段は ★ごとに設定で上書きできる（ゲームで見た値に合わせる用）。
 *  - 残りはその★から目標★までの期待値。進捗は「0★から目標までの期待値のうち、今の★までで済んだ割合」。
 *  - 潜在は「残り何回」を自分で選ぶ（平均回数の出典が推測しかないため、bi 了承）。1回 20 Crystal。
 *  - Libae 装備の Lv は 160（Maple Prog のデータ、2026-11-22）。
 *  - 保存はこのブラウザ（localStorage mm-quanah-enhance）。
 * ========================================================= */

const quanahEnhance = (() => {
    'use strict';

    const LS = 'mm-quanah-enhance';
    const LIBAE_LV = 160, LIBAE_MAX = 30, KEEP_MAX = 22, MAPAE_MAX = 22, MAPAE_LV = 160, MAPAE_RESTORE = 100;
    const LIBAE_SLOTS = [
        ['weapon', '武器', 'Weapon'], ['shoulder', '肩', 'Shoulder'], ['hat', '帽子', 'Hat'], ['top', '服（上）', 'Top'],
        ['bottom', '服（下）', 'Bottom'], ['cape', 'マント', 'Cape'], ['gloves', '手袋', 'Gloves'], ['shoes', '靴', 'Shoes'],
    ];
    // 持ち帰る装備を足すときの候補（名前と Lv。sf:false はスターフォースの無い装備）
    const KEEP_PRESETS = [
        { name: 'Eternal Hat', lv: 250 }, { name: 'Eternal Top', lv: 250 }, { name: 'Eternal Bottom', lv: 250 },
        { name: 'Eternal Shoulder', lv: 250 }, { name: 'Eternal Cape', lv: 250 }, { name: 'Eternal Gloves', lv: 250 }, { name: 'Eternal Shoes', lv: 250 },
        { name: 'Daybreak Pendant', lv: 140 }, { name: 'Slime Ring', lv: 140 },
        { name: '漆黒（Lv160）', lv: 160 }, { name: '漆黒（Lv200）', lv: 200 }, { name: '漆黒（Lv250）', lv: 250 },
        { name: 'Secondary', lv: 0 }, { name: 'Emblem', lv: 0 },
        { name: 'その他', lv: 200 },
    ];
    const LEVELS = [0, 130, 140, 150, 160, 200, 250];   // 0 = スターフォースなし
    const POT_ROLLS = [10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000];
    const FARM_RATES = [300, 400, 500, 600, 800, 1000];

    // 通常のスターフォースの確率（★ → 成功・維持・破壊）。GMS の現行仕様（下落なし）。
    const RATES = [
        [.95, .05, 0], [.9, .1, 0], [.85, .15, 0], [.85, .15, 0], [.8, .2, 0], [.75, .25, 0], [.7, .3, 0], [.65, .35, 0], [.6, .4, 0], [.55, .45, 0],
        [.5, .5, 0], [.45, .55, 0], [.4, .6, 0], [.35, .65, 0], [.3, .7, 0], [.3, .679, .021], [.3, .679, .021], [.15, .782, .068], [.15, .782, .068], [.15, .765, .085],
        [.3, .595, .105], [.15, .7225, .1275], [.15, .68, .17], [.1, .72, .18], [.1, .72, .18], [.1, .72, .18], [.07, .744, .186], [.05, .76, .19], [.03, .776, .194], [.01, .792, .198],
    ];
    const recoverStar = (s) => (s < 15 ? s : s <= 19 ? 12 : s === 20 ? 15 : s <= 22 ? 17 : s <= 25 ? 19 : 20);

    /* ---------- 保存 ---------- */
    const blank = () => ({
        libae: Object.fromEntries(LIBAE_SLOTS.map(([k]) => [k, { cur: 0, tgt: 0, pot: '' }])),
        keep: [], mapae: { cur: 0, tgt: 0, pot: '' },
        owned: { qc: 0, frag: 0 }, farm: 500, unit: { pot: 20, mapaePot: 0 }, sunday: false, over: {}, tableLv: LIBAE_LV,
    });
    let st = null, root = null, active = false, nextId = 1, delAsk = null;
    const openFolds = new Set();
    function load() {
        if (st) return st;
        let s = null;
        try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { s = null; }
        const b = blank();
        st = s && typeof s === 'object' ? { ...b, ...s } : b;
        st.libae = { ...b.libae, ...(st.libae || {}) };
        st.unit = { ...b.unit, ...(st.unit || {}) };
        st.owned = { ...b.owned, ...(st.owned || {}) };
        if (!Array.isArray(st.keep)) st.keep = [];
        if (!st.mapae || typeof st.mapae !== 'object') st.mapae = b.mapae;
        if (!st.over || typeof st.over !== 'object') st.over = {};
        nextId = st.keep.reduce((a, r) => Math.max(a, r.id || 0), 0) + 1;
        return st;
    }
    function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { /* 何もしない */ } }

    /* ---------- スターフォースの計算 ---------- */
    const lvBase = (lv) => 10 * Math.floor(lv / 10);
    // kind: 'equip'（Crystal）／'mapae'（欠片）
    function formulaCost(kind, lv, s) {
        if (kind === 'mapae') return s < 15 ? Math.floor(s / 5) + 1 : Math.round(lvBase(MAPAE_LV) ** 3 * (s + 1) ** 2.7 / 2e9);
        return s < 15 ? 10 * (Math.floor(s / 5) + 1) : Math.round(lvBase(lv) ** 3 * (s + 1) ** 2.7 / 2e8);
    }
    const overKey = (kind, lv) => (kind === 'mapae' ? 'mapae' : String(lv));
    function unitCost(kind, lv, s) {
        const o = st.over[overKey(kind, lv)];
        return o && Number(o[s]) > 0 ? Number(o[s]) : formulaCost(kind, lv, s);
    }
    function stepRates(s) {
        const [ps, pm, pb] = RATES[s];
        const succ = Math.min(1, ps * 1.05), rest = 1 - succ, sum = pm + pb;
        let maintain = sum > 0 ? pm / sum * rest : 0, boom = sum > 0 ? pb / sum * rest : 0;
        if (st.sunday && s <= 21 && boom > 0) { maintain += boom * 0.3; boom *= 0.7; }
        return { succ, maintain, boom };
    }
    // from★ → to★ の期待値（値段・破壊回数）。値段の表が変わるたびに作り直すのでメモ化する。
    const memo = new Map();
    function expected(kind, lv, from, to) {
        if (to <= from) return { cost: 0, booms: 0 };
        const key = `${kind}|${lv}|${from}|${to}|${st.sunday ? 1 : 0}|${JSON.stringify(st.over[overKey(kind, lv)] || {})}`;
        if (memo.has(key)) return memo.get(key);
        const E = new Float64Array(to + 1), B = new Float64Array(to + 1);
        const steps = [];
        for (let s = 0; s < to; s++) steps.push({ ...stepRates(s), cost: unitCost(kind, lv, s), rec: recoverStar(s) });
        for (let it = 0; it < 5000; it++) {
            let diff = 0;
            for (let s = to - 1; s >= 0; s--) {
                const p = steps[s], stay = 1 - p.maintain;
                const e = (p.cost + p.succ * E[s + 1] + (p.boom ? p.boom * E[p.rec] : 0)) / stay;
                const b = (p.succ * B[s + 1] + (p.boom ? p.boom * (1 + B[p.rec]) : 0)) / stay;
                diff = Math.max(diff, Math.abs(e - E[s]) / (1 + e), Math.abs(b - B[s]));
                E[s] = e; B[s] = b;
            }
            if (diff < 1e-10) break;
        }
        const r = { cost: E[from], booms: B[from] };
        memo.set(key, r);
        return r;
    }

    /* ---------- 行の集計 ---------- */
    // 1行分: { label, sub, kind, lv, max, cur, tgt, pot, sfLeft, sfAll, booms, potLeft, potState, unit:'Crystal'|'欠片' }
    function rowCalc(kind, lv, max, r) {
        const sfOk = lv > 0 && max > 0;
        const cur = sfOk ? Math.min(r.cur || 0, max) : 0, tgt = sfOk ? Math.min(r.tgt || 0, max) : 0;
        const left = sfOk ? expected(kind, lv, cur, tgt) : { cost: 0, booms: 0 };
        const all = sfOk && tgt > 0 ? expected(kind, lv, 0, tgt) : { cost: 0, booms: 0 };
        let sfLeft = left.cost;
        if (kind === 'mapae') sfLeft = left.cost;   // 欠片。破壊の復元 Crystal は別に数える
        const potUnit = kind === 'mapae' ? Number(st.unit.mapaePot) || 0 : Number(st.unit.pot) || 0;
        const potN = r.pot === 'done' || r.pot === '' ? 0 : Number(r.pot) || 0;
        return {
            sfOk, cur, tgt, sfLeft, sfAll: all.cost, booms: left.booms, restoreQc: kind === 'mapae' ? left.booms * MAPAE_RESTORE : 0,
            potState: r.pot === 'done' ? 'done' : potN > 0 ? 'left' : 'none', potN, potLeft: potN * potUnit, potUnknown: potN > 0 && !potUnit,
        };
    }
    function allRows() {
        const rows = [];
        LIBAE_SLOTS.forEach(([k, ja, en]) => rows.push({ group: 'libae', key: k, label: ja, en, kind: 'equip', lv: LIBAE_LV, max: LIBAE_MAX, r: st.libae[k] }));
        st.keep.forEach((r) => rows.push({ group: 'keep', key: r.id, label: r.name || '装備', en: '', kind: 'equip', lv: Number(r.lv) || 0, max: KEEP_MAX, r }));
        rows.push({ group: 'mapae', key: 'mapae', label: "Inspector's Mapae", en: '', kind: 'mapae', lv: MAPAE_LV, max: MAPAE_MAX, r: st.mapae });
        rows.forEach((x) => { x.c = rowCalc(x.kind, x.lv, x.max, x.r); });
        return rows;
    }
    function totals(rows) {
        const t = { sf: 0, pot: 0, restore: 0, frag: 0, fragPot: 0, sfAll: 0, sfDoneAll: 0, potDone: 0, potPlan: 0, potUnknown: false };
        rows.forEach((x) => {
            const c = x.c;
            if (x.kind === 'mapae') { t.frag += c.sfLeft; t.fragPot += c.potLeft; t.restore += c.restoreQc; }
            else { t.sf += c.sfLeft; t.pot += c.potLeft; t.sfAll += c.sfAll; t.sfDoneAll += Math.max(0, c.sfAll - c.sfLeft); }
            if (c.potState === 'done') { t.potDone++; t.potPlan++; } else if (c.potState === 'left') t.potPlan++;
            if (c.potUnknown) t.potUnknown = true;
        });
        t.qc = t.sf + t.pot + t.restore;
        t.fragTotal = t.frag + t.fragPot;
        return t;
    }

    /* ---------- 小物 ---------- */
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Math.round(n || 0).toLocaleString();
    const pctTxt = (p) => `${Math.round(p * 100)}%`;
    const opts = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const starOpts = (max, cur) => opts(Array.from({ length: max + 1 }, (_, i) => [i, `${i}★`]), cur);
    const potOpts = (cur) => opts([['', '—'], ['done', '済'], ...POT_ROLLS.map((n) => [n, `残り ${n}回`])], cur);
    const bar = (p, done) => `<div class="qe-bar"><div style="width:${Math.max(0, Math.min(100, p * 100))}%;${done ? 'background:var(--color-success)' : ''}"></div></div>`;

    /* ---------- 画面 ---------- */
    function rowHTML(x) {
        const c = x.c, g = x.group, id = esc(x.key);
        const unit = x.kind === 'mapae' ? '欠片' : '';
        let name;
        if (g === 'libae') name = `<span class="font-bold">${esc(x.label)}</span><span class="qe-sub">${esc(x.en)}</span>`;
        else if (g === 'mapae') name = `<span class="font-bold">Inspector's Mapae</span><span class="qe-sub">欠片</span>`;
        else name = `<input type="text" maxlength="24" value="${esc(x.r.name)}" data-qe="k-name" data-id="${id}" class="input input-xs flex-1 min-w-0" title="${esc(x.r.name)}">
            <select data-qe="k-lv" data-id="${id}" class="select select-xs w-[4.75rem] shrink-0 font-mono">${opts(LEVELS.map((l) => [l, l ? `Lv${l}` : '★なし']), x.lv)}</select>`;
        let sf;
        if (!c.sfOk) sf = '<td colspan="3" class="text-base-content/40 text-[11px]">スターフォースなし</td>';
        else {
            const done = c.tgt > 0 && c.cur >= c.tgt, p = c.sfAll > 0 ? 1 - c.sfLeft / c.sfAll : (c.tgt > 0 ? 1 : 0);
            sf = `<td><select data-qe="cur" data-g="${g}" data-id="${id}" class="select select-xs w-[4.25rem] font-mono">${starOpts(x.max, c.cur)}</select></td>
                <td><select data-qe="tgt" data-g="${g}" data-id="${id}" class="select select-xs w-[4.25rem] font-mono ${c.tgt > 0 ? '' : 'text-base-content/40'}">${starOpts(x.max, c.tgt)}</select></td>
                <td class="qe-prog">${c.tgt > 0 ? `${bar(p, done)}<span class="font-mono text-[11px] ${done ? 'text-success font-bold' : 'text-base-content/60'}">${done ? '済' : pctTxt(p)}</span>` : '<span class="text-base-content/30">—</span>'}</td>`;
        }
        const del = g === 'keep' ? (delAsk === x.key
            ? `<button type="button" class="btn btn-xs btn-error shrink-0" data-qe="k-del-yes" data-id="${id}">削除</button><button type="button" class="btn btn-xs btn-ghost shrink-0" data-qe="k-del-no">戻す</button>`
            : `<button type="button" class="btn btn-xs btn-ghost btn-square shrink-0 text-base-content/40" data-qe="k-del" data-id="${id}" title="この行を消す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>`) : '';
        // 残り = ★の期待値＋潜在。下に内訳（★・潜在・破壊の回数）
        const sfPart = c.sfOk && c.tgt > c.cur ? c.sfLeft : 0, potPart = c.potState === 'left' && !c.potUnknown ? c.potLeft : 0;
        const left = sfPart + potPart;
        const parts = [];
        if (sfPart) parts.push(`★ ${fmt(sfPart)}`);
        if (potPart) parts.push(`潜在 ${fmt(potPart)}`);
        if (c.potUnknown) parts.push('<span class="text-warning">潜在の単価？</span>');
        const sub = parts.map((t) => `<span>${t}</span>`).join('');
        const allDone = !left && !c.potUnknown && ((c.sfOk && c.tgt > 0) || c.potState === 'done');
        return `<tr>
            <td><div class="qe-name">${name}${del}</div></td>
            ${sf}
            <td><select data-qe="pot" data-g="${g}" data-id="${id}" class="select select-xs w-full font-mono ${c.potState === 'none' ? 'text-base-content/40' : ''}">${potOpts(x.r.pot)}</select></td>
            <td class="text-right font-mono qe-num qe-total">${left > 0 ? `<b>${fmt(left)}</b>${unit ? `<span class="qe-u">${unit}</span>` : ''}${parts.length > 1 ? `<div class="qe-sub2">${sub}</div>` : ''}`
                : allDone ? '<span class="text-success text-[11px] font-bold">済</span>' : c.potUnknown ? `<div class="qe-sub2">${sub}</div>` : '<span class="text-base-content/30">—</span>'}</td>
        </tr>`;
    }
    const thead = `<colgroup><col><col class="qe-c-star"><col class="qe-c-star"><col class="qe-c-prog"><col class="qe-c-pot"><col class="qe-c-left"></colgroup>
        <thead><tr><th>装備</th><th>今</th><th>目標</th><th>★の進み</th><th>潜在</th><th class="text-right">残り</th></tr></thead>`;
    function tableHTML(rows) {
        return `<div class="overflow-x-auto"><table class="table table-xs qe-table qe-rows">${thead}<tbody>${rows.map(rowHTML).join('')}</tbody></table></div>`;
    }
    function priceTableHTML() {
        const lvSel = st.tableLv;
        const kind = lvSel === 'mapae' ? 'mapae' : 'equip', lv = kind === 'mapae' ? MAPAE_LV : Number(lvSel) || LIBAE_LV;
        const max = kind === 'mapae' ? MAPAE_MAX : lv === LIBAE_LV ? LIBAE_MAX : KEEP_MAX;
        const o = st.over[overKey(kind, lv)] || {};
        let cum = 0, rows = '';
        for (let s = 0; s < max; s++) {
            const r = stepRates(s), e = expected(kind, lv, s, s + 1).cost;
            cum = expected(kind, lv, 0, s + 1).cost;
            const formula = formulaCost(kind, lv, s), set = Number(o[s]) > 0;
            rows += `<tr><td class="font-mono">${s}→${s + 1}★</td>
                <td class="text-right font-mono">${(r.succ * 100).toFixed(r.succ < .1 ? 2 : 1)}%</td>
                <td class="text-right font-mono ${r.boom ? 'text-error/80' : 'text-base-content/30'}">${r.boom ? `${(r.boom * 100).toFixed(2)}%` : '—'}</td>
                <td class="text-right"><input type="number" min="0" max="99999" value="${set ? Number(o[s]) : ''}" placeholder="${formula}" data-qe="over" data-s="${s}" class="input input-xs w-20 font-mono text-right ${set ? 'text-warning' : ''}"></td>
                <td class="text-right font-mono">${fmt(e)}</td><td class="text-right font-mono text-white">${fmt(cum)}</td></tr>`;
        }
        const lvOpts = opts([[LIBAE_LV, `Libae（Lv${LIBAE_LV}）`], ...LEVELS.filter((l) => l && l !== LIBAE_LV).map((l) => [l, `持ち帰る装備 Lv${l}`]), ['mapae', "Inspector's Mapae（欠片）"]], lvSel);
        const hasOver = Object.keys(o).length > 0;
        return `<div class="flex flex-wrap items-center gap-2"><select data-qe="tableLv" class="select select-xs w-56">${lvOpts}</select>
                ${hasOver ? '<button type="button" class="btn btn-xs btn-ghost" data-qe="over-reset">式の値に戻す</button>' : ''}</div>
            <div class="overflow-x-auto"><table class="table table-xs qe-table qe-price"><thead><tr><th>★</th><th class="text-right">成功</th><th class="text-right">破壊</th><th class="text-right">1回（${kind === 'mapae' ? '欠片' : 'Crystal'}）</th><th class="text-right">その★の期待値</th><th class="text-right">0★からの累計</th></tr></thead><tbody>${rows}</tbody></table></div>
            <p class="mm-note">1回の欄が空なら masonym.dev の式の値（薄い数字）。ゲームで見た値を入れると、その Lv の計算はその値になります。</p>`;
    }
    const fold = (key, title, sub, body) => `<details class="mm-sec" data-fold="${key}" ${openFolds.has(key) ? 'open' : ''}>
            <summary class="mm-sec-h"><span class="mm-caret"></span><h3>${title}</h3><span>${sub}</span></summary>${body}</details>`;

    function sideHTML(t) {
        const owned = Number(st.owned.qc) || 0, frag = Number(st.owned.frag) || 0, farm = Number(st.farm) || 500;
        const short = Math.max(0, t.qc - owned), fragShort = Math.max(0, t.fragTotal - frag);
        const p = t.sfAll > 0 ? t.sfDoneAll / t.sfAll : 0;
        const js = typeof libaeGear !== 'undefined' && libaeGear.jewelSummary ? libaeGear.jewelSummary() : null;
        const big = (v, cls = 'text-white') => `<span class="font-mono font-black text-[28px] leading-none ${cls}">${fmt(v)}</span>`;
        return `<div class="mm-face">
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>残り</h3><span>期待値</span></div>
                <div class="flex items-end justify-between gap-3"><div>${big(t.qc)}<span class="text-[12px] font-bold ml-1">Crystal</span></div>
                    <div class="text-right font-mono text-[11px] text-base-content/60 leading-relaxed">★ ${fmt(t.sf)}<br>潜在 ${fmt(t.pot)}${t.restore > 0 ? `<br>Mapae 復元 ${fmt(t.restore)}` : ''}</div></div>
                <div class="flex items-end justify-between gap-3 pt-1"><div><span class="font-mono font-black text-[20px] leading-none text-white">${fmt(t.fragTotal)}</span><span class="text-[12px] font-bold ml-1">欠片</span></div>
                    ${t.potUnknown ? '<div class="text-right text-[11px] text-warning">Mapae の潜在の単価が未設定</div>' : ''}</div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>手持ち</h3></div>
                <div class="sc-q-grid">
                    <label class="sc-q-f"><span>Crystal</span><input type="number" min="0" max="9999999" value="${owned || ''}" placeholder="0" data-qe="own-qc" class="input input-sm w-full font-mono text-right"></label>
                    <label class="sc-q-f"><span>欠片</span><input type="number" min="0" max="999999" value="${frag || ''}" placeholder="0" data-qe="own-frag" class="input input-sm w-full font-mono text-right"></label>
                </div>
                <table class="table table-xs qe-table"><tbody>
                    <tr><td>足りない Crystal</td><td class="text-right font-mono font-black ${short > 0 ? 'text-amber-300' : t.qc > 0 ? 'text-success' : 'text-base-content/30'}">${short > 0 ? fmt(short) : t.qc > 0 ? '足りる' : '—'}</td></tr>
                    <tr><td>足りない欠片</td><td class="text-right font-mono font-black ${fragShort > 0 ? 'text-amber-300' : t.fragTotal > 0 ? 'text-success' : 'text-base-content/30'}">${fragShort > 0 ? fmt(fragShort) : t.fragTotal > 0 ? '足りる' : '—'}</td></tr>
                    <tr><td><span class="flex items-center gap-1.5">狩りで集めると<select data-qe="farm" class="select select-xs w-[7.5rem] font-mono">${opts(FARM_RATES.map((r) => [r, `${r} / 時`]), farm)}</select></span></td>
                        <td class="text-right font-mono font-bold text-white">${short > 0 ? `${(short / farm).toFixed(1)} 時間` : '—'}</td></tr>
                </tbody></table>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>進み</h3></div>
                <div class="flex items-center gap-2"><span class="text-[12px] w-24 shrink-0">スターフォース</span>${bar(p, t.sfAll > 0 && t.sfDoneAll >= t.sfAll - 0.5)}<span class="font-mono text-[12px] font-bold w-10 text-right">${t.sfAll > 0 ? pctTxt(p) : '—'}</span></div>
                <div class="flex items-center gap-2"><span class="text-[12px] w-24 shrink-0">潜在</span>${bar(t.potPlan ? t.potDone / t.potPlan : 0, t.potPlan > 0 && t.potDone === t.potPlan)}<span class="font-mono text-[12px] font-bold w-10 text-right">${t.potPlan ? `${t.potDone}/${t.potPlan}` : '—'}</span></div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>ジュエル</h3><span>Jewels の Lv.5 まで</span><div class="mm-sec-r"><button type="button" class="btn btn-xs btn-ghost" data-qe="to-jewel">Jewels を開く</button></div></div>
                <table class="table table-xs qe-table"><tbody>
                    <tr><td>残りの素材</td><td class="text-right font-mono font-bold text-white">${js && js.equipped ? `${fmt(js.remaining)} 個` : '—'}</td></tr>
                    <tr><td>Dust で買うと</td><td class="text-right font-mono font-bold text-amber-300">${js && js.equipped ? `${fmt(js.remainingDust)} Dust` : '—'}</td></tr>
                </tbody></table>
            </section>
        </div>`;
    }

    function html() {
        load();
        const rows = allRows(), t = totals(rows);
        const lib = rows.filter((x) => x.group === 'libae'), keep = rows.filter((x) => x.group === 'keep'), mp = rows.filter((x) => x.group === 'mapae');
        const sum = (xs) => xs.reduce((a, x) => a + x.c.sfLeft + x.c.potLeft, 0);
        const addSel = `<select data-qe="k-preset" class="select select-xs w-44">${opts(KEEP_PRESETS.map((p, i) => [i, p.name]), 0)}</select><button type="button" class="btn btn-xs" data-qe="k-add"><i data-lucide="plus" class="w-3 h-3"></i>行を足す</button>`;
        const settings = `<div class="sc-q-grid">
                <label class="sc-q-f"><span>潜在 1回（Crystal）</span><input type="number" min="0" max="9999" value="${esc(st.unit.pot)}" data-qe="u-pot" class="input input-sm w-full font-mono text-right"></label>
                <label class="sc-q-f"><span>Mapae の潜在 1回（欠片）</span><input type="number" min="0" max="9999" value="${Number(st.unit.mapaePot) || ''}" placeholder="未設定" data-qe="u-mpot" class="input input-sm w-full font-mono text-right"></label>
            </div>
            <label class="flex items-center gap-2 text-[12px]"><input type="checkbox" class="checkbox checkbox-xs" data-qe="sunday" ${st.sunday ? 'checked' : ''}>サンデーの破壊率30%減（21★まで）で計算する</label>`;
        return `<div class="qe-grid">
            <div class="mm-face min-w-0">
                <section class="mm-sec">
                    <div class="mm-sec-h"><h3>Libae's Supercharged</h3><span>Lv${LIBAE_LV}・30★まで</span><em>${fmt(sum(lib))}</em></div>
                    ${tableHTML(lib)}
                </section>
                <section class="mm-sec">
                    <div class="mm-sec-h"><h3>持ち帰る装備</h3><span>22★まで</span><em>${fmt(sum(keep))}</em></div>
                    ${keep.length ? tableHTML(keep) : `<div class="overflow-x-auto"><table class="table table-xs qe-table qe-rows">${thead}<tbody><tr><td class="text-base-content/40">—</td><td colspan="5"></td></tr></tbody></table></div>`}
                    <div class="flex items-center gap-1.5">${addSel}</div>
                </section>
                <section class="mm-sec">
                    <div class="mm-sec-h"><h3>Inspector's Mapae</h3><span>Mapae Fragment・22★まで</span><em>${fmt(sum(mp))} 欠片</em></div>
                    ${tableHTML(mp)}
                </section>
                ${fold('price', '★1回の値段と期待値', `Libae は Lv${LIBAE_LV}・式は masonym.dev`, priceTableHTML())}
                ${fold('set', '設定', `潜在 ${fmt(st.unit.pot)} / 回${st.sunday ? '・サンデー破壊30%減' : ''}`, settings)}
            </div>
            <div class="qe-side min-w-0">${sideHTML(t)}</div>
        </div>`;
    }

    function mount(el) {
        root = el || root; if (!root) return;
        root.innerHTML = `<div class="lg-root">${html()}</div>`;
        if (window.lucide) lucide.createIcons();
    }
    function setActive(on) { active = on; }
    function refresh() { if (active) mount(); }

    /* ---------- 操作 ---------- */
    function rowOf(g, id) {
        if (g === 'libae') return st.libae[id];
        if (g === 'mapae') return st.mapae;
        return st.keep.find((r) => String(r.id) === String(id));
    }
    function onChange(el) {
        const a = el.dataset.qe, v = el.value;
        if (a === 'cur' || a === 'tgt' || a === 'pot') {
            const r = rowOf(el.dataset.g, el.dataset.id); if (!r) return;
            if (a === 'pot') r.pot = v === '' || v === 'done' ? v : Number(v);
            else {
                r[a] = Number(v) || 0;
                // 今を目標より上にしたら目標も合わせる（目標が未設定のときはそのまま）
                if (a === 'cur' && r.tgt > 0 && r.cur > r.tgt) r.tgt = r.cur;
            }
        } else if (a === 'k-name') { const r = rowOf('keep', el.dataset.id); if (r) r.name = v.slice(0, 24); save(); return; }
        else if (a === 'k-lv') { const r = rowOf('keep', el.dataset.id); if (!r) return; r.lv = Number(v) || 0; }
        else if (a === 'own-qc') st.owned.qc = Math.max(0, Number(v) || 0);
        else if (a === 'own-frag') st.owned.frag = Math.max(0, Number(v) || 0);
        else if (a === 'farm') st.farm = Number(v) || 500;
        else if (a === 'u-pot') st.unit.pot = Math.max(0, Number(v) || 0);
        else if (a === 'u-mpot') st.unit.mapaePot = Math.max(0, Number(v) || 0);
        else if (a === 'sunday') st.sunday = el.checked;
        else if (a === 'tableLv') st.tableLv = v === 'mapae' ? 'mapae' : Number(v) || LIBAE_LV;
        else if (a === 'over') {
            const lv = st.tableLv, key = lv === 'mapae' ? 'mapae' : String(lv), s = Number(el.dataset.s), n = Number(v);
            const o = st.over[key] || (st.over[key] = {});
            if (n > 0) o[s] = n; else delete o[s];
            if (!Object.keys(o).length) delete st.over[key];
        } else return;
        save(); mount();
    }
    function onClick(el) {
        const a = el.dataset.qe;
        if (a === 'k-add') {
            const sel = root.querySelector('[data-qe="k-preset"]'), p = KEEP_PRESETS[Number(sel && sel.value) || 0];
            st.keep.push({ id: nextId++, name: p.name, lv: p.lv, cur: 0, tgt: 0, pot: '' });
        } else if (a === 'k-del') delAsk = Number(el.dataset.id);
        else if (a === 'k-del-no') delAsk = null;
        else if (a === 'k-del-yes') { st.keep = st.keep.filter((r) => String(r.id) !== String(el.dataset.id)); delAsk = null; }
        else if (a === 'over-reset') { const lv = st.tableLv; delete st.over[lv === 'mapae' ? 'mapae' : String(lv)]; }
        else if (a === 'to-jewel') { if (typeof libaeGear !== 'undefined') libaeGear.setTab('jewel'); return; }
        else return;
        save(); mount();
    }
    function bind(el) {
        el.addEventListener('change', (ev) => { const t = ev.target; if (active && t.dataset && t.dataset.qe) onChange(t); });
        el.addEventListener('click', (ev) => { const t = ev.target.closest && ev.target.closest('button[data-qe]'); if (active && t && el.contains(t)) onClick(t); });
        el.addEventListener('toggle', (ev) => { const d = ev.target; const k = d.dataset && d.dataset.fold; if (!active || !k || !d.closest('.qe-grid')) return; if (d.open) openFolds.add(k); else openFolds.delete(k); }, true);
    }

    return { mount, setActive, bind, refresh, expected: (...a) => { load(); return expected(...a); } };
})();
window.quanahEnhance = quanahEnhance;
