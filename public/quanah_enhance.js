/* =========================================================
 *  Quanah Tools の「Enhance」タブ（2026-12-07 bi 依頼）
 *  Quanah で装備を強化するのに Quanah Crystal（Mapae は Mapae Fragment）がいくら要るか、
 *  今どこまで終わっていて、残りいくつ要るかを装備1つ＝1行で出す。
 *
 *  - 対象（bi 決定）: Libae's Supercharged 8部位（Lv160・30★まで、早々に要らなくなるので畳める。畳むと集計から外す）、
 *    持ち帰る装備（22★まで。Guardian Angel Ring・漆黒一式・Eternal 一式を最初から並べる、bi 指定）、Inspector's Mapae（欠片・22★）。
 *  - 強化はスターフォースと潜在だけ。炎（Bonus Stats）は割高なので入れない（bi 指定）。
 *  - スターフォース: 1回の値段は masonym.dev（Quanah Calculators）の式
 *      0〜14★: 10×(floor(★/5)+1)、15★〜: round(L^3×(★+1)^2.7 / 2e8)（L = 装備 Lv の10の位切り捨て）
 *      Mapae: 0〜14★: floor(★/5)+1、15★〜: 同じ式 / 2e9（L=160）。Mapae が破壊したら復元に 100 Crystal。
 *    確率は通常のスターフォース（スターキャッチ込みで成功率×1.05、破壊後は 12/15/17/19/20★に戻る）。
 *    15〜21★は破壊防止の強化モード（Mode 1〜4、値段の倍率と成功・破壊率が変わる。masonym.dev の表）を★ごとに選ぶ（bi 指定）。
 *    サンデーの「破壊率30%減」（21★まで）は選べる。30%割引は Crystal に効かないので無し。値段は★ごとに上書きできる。
 *    残りはその★から目標★までの期待値。進みは「ゴールまでの全体（★は0★から、潜在はレアから）の期待値のうち、今の所までで済んだ割合」。
 *  - 潜在: ブライトキューブと同じレート（bi 指定）。等級アップ レア→エピック 15%・エピック→ユニーク 3.5%・ユニーク→レジェ 1.4%、
 *    行の確率は quanah_pot_rates.js（KMS 公式の表、Lv160 以上は％+1）。1回 20 Crystal。
 *    ゴール（bi 指定）: メイン2L（ユニーク）／メイン2L（レジェ）／3L（オール含み）／33%以上（メイン3L 相当、オールも同じ1%として数える）。
 *    行の顔ぶれは Upgrade Priority と同じ（bi 指定）: 武器・補助はメイン＝攻撃力%、オール＝ボスダメ%（ボスは3行そろわない）、
 *    エンブレムは攻撃力%だけ（ボスなし。攻撃3L と 33%以上は同じなので 33%以上は出さない）。期待回数 = 等級アップの 1/確率 の和 ＋ 1/（ゴールの等級で1回で出る確率）。
 *    途中まで進んでいるということはないので、潜在は「ゴール」と「済」だけを入れ、済むまではレアからの満額で数える（bi 指定）。
 *  - 入力: 表は結果だけ。行を押すとその装備の入力欄（今の★・目標の★・潜在のゴール・済）が開く（bi 決定）。
 *  - アイコン: 持ち帰る装備は Upgrade Priority と同じ maplestory.io のアイテム画像（gear_items.js の ID）、Libae は Gear タブの部位の絵。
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
    // 持ち帰る装備（bi 指定: スライムリング・漆黒一式・エテルネル一式）。pot は潜在の行の確率の部位（quanah_pot_rates.js）、sf:false は★なし。
    // id・ver はアイコン（maplestory.io、gear_items.js と同じ）。Genesis Badge・Cursed Spellbook は★も潜在もないので入れない。
    const KEEP_ITEMS = [
        { key: 'ga-ring', name: 'Guardian Angel Ring', lv: 160, pot: 'ring', id: 1113313 },
        { key: 'berserked', name: 'Berserked', lv: 160, pot: 'ring', id: 1012632 },
        { key: 'eyepatch', name: 'Magic Eyepatch', lv: 160, pot: 'ring', id: 1022278 },
        { key: 'suffering', name: 'Source of Suffering', lv: 160, pot: 'ring', id: 1122430 },
        { key: 'cfe', name: 'Commanding Force Earring', lv: 200, pot: 'ring', id: 1032316 },
        { key: 'terror', name: 'Endless Terror', lv: 200, pot: 'ring', id: 1113306 },
        { key: 'dreamy', name: 'Dreamy Belt', lv: 200, pot: 'belt', id: 1132308 },
        { key: 'mitra', name: "Mitra's Rage", lv: 200, pot: 'emblem', sf: false, id: 1190555, ver: 270 },
        // 補助武器（bi 指定）は職ごとに違うので名前は「補助武器」、★なし。Lv は入力欄で選ぶ（潜在の％が Lv160 から +1）
        { key: 'secondary', name: '補助武器', lv: 100, lvPick: [100, 140, 160, 200], pot: 'secondary', sf: false },
        { key: 'tc', name: 'Total Control', lv: 200, pot: 'heart', id: 1672095 },
        { key: 'et-hat', name: 'Eternal Hat', lv: 250, pot: 'hat', id: 1005980 },
        { key: 'et-top', name: 'Eternal Top', lv: 250, pot: 'top', id: 1042433 },
        { key: 'et-bottom', name: 'Eternal Bottom', lv: 250, pot: 'bottom', id: 1062285 },
        { key: 'et-shoulder', name: 'Eternal Shoulder', lv: 250, pot: 'shoulder', id: 1152212 },
        { key: 'et-cape', name: 'Eternal Cape', lv: 250, pot: 'cape', id: 1103433 },
        { key: 'et-gloves', name: 'Eternal Gloves', lv: 250, pot: 'gloves', id: 1082760 },
        { key: 'et-shoes', name: 'Eternal Shoes', lv: 250, pot: 'shoes', id: 1073629 },
    ];
    const KEEP_BY_KEY = Object.fromEntries(KEEP_ITEMS.map((k) => [k.key, k]));
    // 行を足すときの「その他」の部位（潜在の行の確率に使う）
    const OTHER_SLOTS = [['hat', '帽子'], ['top', '服（上）'], ['bottom', '服（下）'], ['shoulder', '肩'], ['cape', 'マント'], ['gloves', '手袋'], ['shoes', '靴'],
        ['ring', 'アクセ'], ['belt', 'ベルト'], ['heart', '心臓'], ['weapon', '武器'], ['secondary', '補助'], ['emblem', 'エンブレム']];
    const LEVELS = [0, 130, 140, 150, 160, 200, 250];   // 0 = スターフォースなし
    // 狩りの1時間の Crystal。数字で入れる（bi 指定: 15,000 くらいまで）。候補は datalist
    const FARM_RATES = [500, 1000, 2000, 3000, 5000, 8000, 10000, 12000, 15000];
    const FARM_MAX = 20000;

    /* ---------- スターフォースの表 ---------- */
    // 通常のスターフォースの確率（★ → 成功・維持・破壊）。GMS の現行仕様（下落なし）。
    const RATES = [
        [.95, .05, 0], [.9, .1, 0], [.85, .15, 0], [.85, .15, 0], [.8, .2, 0], [.75, .25, 0], [.7, .3, 0], [.65, .35, 0], [.6, .4, 0], [.55, .45, 0],
        [.5, .5, 0], [.45, .55, 0], [.4, .6, 0], [.35, .65, 0], [.3, .7, 0], [.3, .679, .021], [.3, .679, .021], [.15, .782, .068], [.15, .782, .068], [.15, .765, .085],
        [.3, .595, .105], [.15, .7225, .1275], [.15, .68, .17], [.1, .72, .18], [.1, .72, .18], [.1, .72, .18], [.07, .744, .186], [.05, .76, .19], [.03, .776, .194], [.01, .792, .198],
    ];
    // 破壊防止の強化モード（15〜21★）: [値段の倍率, 成功, 破壊]。Mode 1 は上の表のまま。出典 masonym.dev。
    const MODES = {
        15: [[1, .3, .021], [1.5, .3, .014], [2.5, .3, .007], [3, .3, 0]],
        16: [[1, .3, .021], [1.5, .3, .014], [2.5, .3, .007], [3, .3, 0]],
        17: [[1, .15, .068], [1.5, .15, .0425], [2.5, .15, .017], [3, .15, 0]],
        18: [[1, .15, .068], [2, .12, .044], [3.5, .1, .018], [6.5, .08, 0]],
        19: [[1, .15, .085], [2, .12, .0616], [3.5, .1, .036], [6.5, .08, 0]],
        20: [[1, .3, .105], [2, .25, .075], [3.5, .2, .04], [6.5, .15, 0]],
        21: [[1, .15, .1275], [2, .12, .088], [3.5, .1, .045], [6.5, .08, 0]],
    };
    const MODE_STARS = Object.keys(MODES).map(Number);
    const recoverStar = (s) => (s < 15 ? s : s <= 19 ? 12 : s === 20 ? 15 : s <= 22 ? 17 : s <= 25 ? 19 : 20);

    /* ---------- 潜在（ブライトキューブ） ---------- */
    const TIERS = [['rare', 'レア'], ['epic', 'エピック'], ['unique', 'ユニーク'], ['legendary', 'レジェ']];
    const TIER_UP = [0.15, 0.035, 0.014];
    const GOALS = [['u2', 'メイン2L・ユニ', 2], ['l2', 'メイン2L・レジェ', 3], ['l3', '有効3L・オール可', 3], ['l33', '33%以上', 3]];
    const GOAL_BY = Object.fromEntries(GOALS.map((g) => [g[0], g]));
    const WEAPONISH = new Set(['weapon', 'secondary', 'emblem']);
    // ゴールの名前は Upgrade Priority の潜在の数え方に合わせて部位ごとに変える（bi 指定）。
    // 武器・補助はメイン＝攻撃%・オール＝ボス、エンブレムはボスが出ないので攻撃%だけ。
    const goalName = (slot, id) => {
        const w = slot === 'weapon' || slot === 'secondary', e = slot === 'emblem', m = w || e ? '攻撃' : 'メイン';
        return {
            u2: `${m}2L・ユニ`, l2: `${m}2L・レジェ`,
            l3: e ? '攻撃3L' : w ? '3L（ボス含み）' : '3L（オール含み）',
            l33: w || e ? '攻撃33%以上' : '33%以上',
        }[id] || '';
    };
    // エンブレムは攻撃%しか数えないので、Lv200 では攻撃3L＝攻撃33%以上（13+10+10）。同じものは1つにする
    const goalsFor = (slot) => (slot === 'emblem' ? GOALS.filter((g) => g[0] !== 'l33') : GOALS);

    /* ---------- 保存 ---------- */
    const blankPot = () => ({ cur: 0, tgt: 0, pt: 'rare', pg: '' });
    const blank = () => ({
        libae: Object.fromEntries(LIBAE_SLOTS.map(([k]) => [k, blankPot()])), libaeOff: false,
        keep: [], keepSeeded: false, mapae: { cur: 0, tgt: 0 },
        owned: { qc: 0, frag: 0 }, farm: 500, unit: { pot: 20 }, sunday: false, over: {}, tableLv: LIBAE_LV,
        modes: { equip: {}, mapae: {} },
    });
    let st = null, root = null, active = false, nextId = 1, openRow = null;
    const openFolds = new Set();
    const fixRow = (r) => { const b = blankPot(); const o = { ...b, ...(r && typeof r === 'object' ? r : {}) }; delete o.pot; if (o.modes && typeof o.modes !== 'object') delete o.modes; if (!TIERS.some((t) => t[0] === o.pt) && o.pt !== 'done') o.pt = 'rare'; if (o.pg && !GOAL_BY[o.pg]) o.pg = ''; return o; };
    function load() {
        if (st) return st;
        let s = null;
        try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { s = null; }
        const b = blank();
        st = s && typeof s === 'object' ? { ...b, ...s } : b;
        st.libae = Object.fromEntries(LIBAE_SLOTS.map(([k]) => [k, fixRow((st.libae || {})[k])]));
        st.unit = { ...b.unit, ...(st.unit || {}) };
        st.owned = { ...b.owned, ...(st.owned || {}) };
        st.modes = { equip: { ...((st.modes || {}).equip || {}) }, mapae: { ...((st.modes || {}).mapae || {}) } };
        if (!st.over || typeof st.over !== 'object') st.over = {};
        st.mapae = { cur: Number((st.mapae || {}).cur) || 0, tgt: Number((st.mapae || {}).tgt) || 0, ...((st.mapae || {}).modes && typeof st.mapae.modes === 'object' ? { modes: st.mapae.modes } : {}) };
        if (!Array.isArray(st.keep)) st.keep = [];
        st.keep = st.keep.map((r) => ({ ...fixRow(r), id: r.id, key: r.key || '', name: r.name || '', lv: Number(r.lv) || 0, slot: r.slot || 'ring' }));
        // 持ち帰る装備は最初に一式を並べる（bi 指定）。消した行は戻さない
        if (!st.keepSeeded) {
            st.keep = KEEP_ITEMS.map((k, i) => ({ ...blankPot(), id: i + 1, key: k.key })).concat(st.keep.filter((r) => !r.key).map((r, i) => ({ ...r, id: KEEP_ITEMS.length + i + 1 })));
            st.keepSeeded = true; st.seedSub = true;
        }
        // 補助武器は後から足した（bi 指定）。前から使っている人にも1回だけ足す
        if (!st.seedSub) {
            const top = st.keep.reduce((a, r) => Math.max(a, r.id || 0), 0);
            if (!st.keep.some((r) => r.key === 'secondary')) st.keep.push({ ...blankPot(), id: top + 1, key: 'secondary', lv: 100 });
            st.seedSub = true;
        }
        nextId = st.keep.reduce((a, r) => Math.max(a, r.id || 0), 0) + 1;
        return st;
    }
    function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { /* 何もしない */ } }
    const keepInfo = (r) => {
        const k = KEEP_BY_KEY[r.key];
        return k ? { name: k.name, lv: k.lvPick && k.lvPick.includes(Number(r.lv)) ? Number(r.lv) : k.lv, pot: k.pot, sf: k.sf !== false, id: k.id, ver: k.ver }
            : { name: r.name || 'その他', lv: Number(r.lv) || 0, pot: r.slot || 'ring', sf: (Number(r.lv) || 0) > 0, id: 0 };
    };

    /* ---------- スターフォースの計算 ---------- */
    const lvBase = (lv) => 10 * Math.floor(lv / 10);
    // kind: 'equip'（Crystal）／'mapae'（欠片）
    function formulaCost(kind, lv, s) {
        if (kind === 'mapae') return s < 15 ? Math.floor(s / 5) + 1 : Math.round(lvBase(MAPAE_LV) ** 3 * (s + 1) ** 2.7 / 2e9);
        return s < 15 ? 10 * (Math.floor(s / 5) + 1) : Math.round(lvBase(lv) ** 3 * (s + 1) ** 2.7 / 2e8);
    }
    const overKey = (kind, lv) => (kind === 'mapae' ? 'mapae' : String(lv));
    function baseCost(kind, lv, s) {
        const o = st.over[overKey(kind, lv)];
        return o && Number(o[s]) > 0 ? Number(o[s]) : formulaCost(kind, lv, s);
    }
    // ms: 強化モードの組み合わせ（装備ごとに変えていればその行の分、なければ共通の設定）
    const modeOf = (kind, s, ms = st.modes[kind]) => (MODES[s] ? Math.min(4, Math.max(1, Number((ms || {})[s]) || 1)) : 1);
    // その★の1回: 成功・維持・破壊（スターキャッチ ×1.05 とサンデーの破壊30%減を入れたもの）と値段
    function step(kind, lv, s, mode = modeOf(kind, s)) {
        let ps, pb, mult = 1;
        if (MODES[s] && mode > 1) [mult, ps, pb] = MODES[s][mode - 1];
        else { ps = RATES[s][0]; pb = RATES[s][2]; }
        const pm = 1 - ps - pb;
        const succ = Math.min(1, ps * 1.05), rest = 1 - succ, sum = pm + pb;
        let maintain = sum > 0 ? pm / sum * rest : 0, boom = sum > 0 ? pb / sum * rest : 0;
        if (st.sunday && s <= 21 && boom > 0) { maintain += boom * 0.3; boom *= 0.7; }
        return { succ, maintain, boom, cost: Math.floor(baseCost(kind, lv, s) * mult), rec: recoverStar(s), mult };
    }
    // from★ → to★ の期待値（値段・破壊回数）。設定が変わるたびに作り直すのでメモ化する。
    const memo = new Map();
    const stateKey = (kind, lv, ms) => `${st.sunday ? 1 : 0}|${JSON.stringify(st.over[overKey(kind, lv)] || {})}|${MODE_STARS.map((s) => modeOf(kind, s, ms)).join('')}`;
    function expected(kind, lv, from, to, ms = st.modes[kind]) {
        if (to <= from) return { cost: 0, booms: 0 };
        const key = `${kind}|${lv}|${from}|${to}|${stateKey(kind, lv, ms)}`;
        if (memo.has(key)) return memo.get(key);
        const E = new Float64Array(to + 1), B = new Float64Array(to + 1);
        const steps = [];
        for (let s = 0; s < to; s++) steps.push(step(kind, lv, s, modeOf(kind, s, ms)));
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
    // 0★ → to★ の期待値が一番安くなる強化モードの組み合わせ（破壊は★が戻るだけとして数える）
    function cheapestModes(kind, lv, to) {
        const E = new Float64Array(to + 1), pick = {};
        for (let it = 0; it < 5000; it++) {
            let diff = 0;
            for (let s = to - 1; s >= 0; s--) {
                let best = Infinity, bm = 1;
                for (let m = 1; m <= (MODES[s] ? 4 : 1); m++) {
                    const p = step(kind, lv, s, m);
                    const e = (p.cost + p.succ * E[s + 1] + (p.boom ? p.boom * E[p.rec] : 0)) / (1 - p.maintain);
                    if (e < best - 1e-9) { best = e; bm = m; }
                }
                diff = Math.max(diff, Math.abs(best - E[s]) / (1 + best));
                E[s] = best; pick[s] = bm;
            }
            if (diff < 1e-10) break;
        }
        return Object.fromEntries(MODE_STARS.map((s) => [s, pick[s] || 1]));
    }

    /* ---------- 潜在の計算 ---------- */
    const potMemo = new Map();
    // ゴールの等級で1回振ってゴールに届く確率
    function goalChance(slot, tier, goal, lv) {
        const key = `${slot}|${tier}|${goal}|${lv}`;
        if (potMemo.has(key)) return potMemo.get(key);
        const R = window.QUANAH_POT_RATES && QUANAH_POT_RATES[slot] && QUANAH_POT_RATES[slot][tier];
        if (!R) return 0;
        const weap = WEAPONISH.has(slot), plus = lv >= 160 ? 1 : 0, thr = lv >= 160 ? 33 : 30;
        const lines = R.map((ln) => {
            const xs = ln.map(([k, v, p]) => ({ k, v: v + (k === 'main' || !weap ? plus : 0), p }));
            const junk = 1 - xs.reduce((a, x) => a + x.p, 0);
            if (junk > 1e-9) xs.push({ k: '', v: 0, p: junk });
            return xs;
        });
        const ok = (a) => {
            const main = a.filter((x) => x.k === 'main'), use = a.filter((x) => x.k);
            if (goal === 'u2' || goal === 'l2') return main.length >= 2;
            if (goal === 'l3') return use.length >= 3;
            const sum = (weap ? main : use).reduce((t, x) => t + x.v, 0);
            return sum >= thr;
        };
        // ボスは3行そろわない（Upgrade Priority と同じ）。その分を除いて割り直す
        let p = 0, kept = 0;
        for (const a of lines[0]) for (const b of lines[1]) for (const c of lines[2]) {
            if (weap && [a, b, c].filter((x) => x.k === 'all').length > 2) continue;
            const q = a.p * b.p * c.p;
            kept += q;
            if (ok([a, b, c])) p += q;
        }
        p = kept > 0 ? p / kept : 0;
        potMemo.set(key, p);
        return p;
    }
    // ゴールまでの期待回数（済むまではレアからの満額）
    function potCalc(slot, lv, r) {
        if (!r.pg) return { state: 'none' };
        if (r.pt === 'done') return { state: 'done' };
        // 途中まで進んでいるということはないので、済むまではレアからの満額（bi 指定）
        const g = GOAL_BY[r.pg], from = 0;
        let rolls = 0;
        for (let i = from; i < g[2]; i++) rolls += 1 / TIER_UP[i];
        const evalTier = Math.max(from, g[2]) >= 3 ? 'legendary' : 'unique';
        const p = goalChance(slot, evalTier, r.pg, lv);
        if (!(p > 0)) return { state: 'na' };
        rolls += 1 / p;
        return { state: 'left', rolls, p, cost: rolls * (Number(st.unit.pot) || 0) };
    }

    /* ---------- 行の集計 ---------- */
    // x: { kind, lv（★の Lv、0 は★なし）, potLv（潜在の Lv）, max, potSlot, r }
    function rowCalc(x) {
        const r = x.r, sfOk = x.lv > 0 && x.max > 0;
        const cur = sfOk ? Math.min(r.cur || 0, x.max) : 0, tgt = sfOk ? Math.min(r.tgt || 0, x.max) : 0;
        const ms = r.modes || st.modes[x.kind];
        const left = sfOk ? expected(x.kind, x.lv, cur, tgt, ms) : { cost: 0, booms: 0 };
        const all = sfOk && tgt > 0 ? expected(x.kind, x.lv, 0, tgt, ms) : { cost: 0, booms: 0 };
        const pot = x.potSlot ? potCalc(x.potSlot, x.potLv || x.lv, r) : { state: 'off' };
        // 全体（★は 0★、潜在はレアから）のコスト。済んだ割合 = 1 − 残り ÷ 全体
        const potFull = pot.state === 'left' || pot.state === 'done' ? potCalc(x.potSlot, x.potLv || x.lv, { pt: 'rare', pg: r.pg }) : null;
        const potAll = potFull && potFull.state === 'left' ? potFull.cost : 0;
        const mapae = x.kind === 'mapae';
        return { sfOk, cur, tgt, sfLeft: left.cost, sfAll: all.cost, booms: left.booms, restoreQc: mapae ? left.booms * MAPAE_RESTORE : 0, restoreAll: mapae ? all.booms * MAPAE_RESTORE : 0, pot, potAll };
    }
    function allRows() {
        const rows = [];
        LIBAE_SLOTS.forEach(([k, ja, en]) => rows.push({ group: 'libae', key: k, label: ja, en, kind: 'equip', lv: LIBAE_LV, potLv: LIBAE_LV, max: LIBAE_MAX, potSlot: k, r: st.libae[k] }));
        st.keep.forEach((r) => { const k = keepInfo(r); rows.push({ group: 'keep', key: r.id, label: k.name, kind: 'equip', lv: k.sf ? k.lv : 0, potLv: k.lv || 200, max: KEEP_MAX, potSlot: k.pot, icon: k.id, ver: k.ver, custom: !r.key, r }); });
        rows.push({ group: 'mapae', key: 'mapae', label: "Inspector's Mapae", kind: 'mapae', lv: MAPAE_LV, potLv: MAPAE_LV, max: MAPAE_MAX, potSlot: '', r: st.mapae });
        rows.forEach((x) => { x.c = rowCalc(x); });
        return rows;
    }
    const rowLeft = (x) => (x.c.sfOk && x.c.tgt > x.c.cur ? x.c.sfLeft : 0) + (x.c.pot.state === 'left' ? x.c.pot.cost : 0);
    function totals(rows) {
        const t = { sf: 0, pot: 0, restore: 0, frag: 0, sfAll: 0, potAll: 0, restoreAll: 0, fragAll: 0 };
        rows.forEach((x) => {
            if (x.group === 'libae' && st.libaeOff) return;
            const c = x.c;
            if (x.kind === 'mapae') { t.frag += c.sfLeft; t.fragAll += c.sfAll; t.restore += c.restoreQc; t.restoreAll += c.restoreAll; }
            else { t.sf += c.sfLeft; t.sfAll += c.sfAll; }
            if (c.pot.state === 'left') t.pot += c.pot.cost;
            t.potAll += c.potAll;
        });
        t.qc = t.sf + t.pot + t.restore;
        t.qcAll = t.sfAll + t.potAll + t.restoreAll;
        return t;
    }

    /* ---------- 小物 ---------- */
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Math.round(n || 0).toLocaleString();
    const pctTxt = (p) => `${Math.round(p * 100)}%`;
    const pctFine1 = (p) => `${(Math.floor(p * 1000) / 10).toFixed(1)}%`;
    // 進みの内訳1行: 名前・バー・済み% ・残り
    const progRow = (label, all, left, unit) => {
        const p = all > 0 ? Math.max(0, all - left) / all : 0, fin = all > 0 && left < 0.5;
        return `<tr><td class="whitespace-nowrap w-0 pr-2">${label}</td><td>${bar(p, fin)}</td>
            <td class="text-right font-mono font-bold w-0 whitespace-nowrap ${fin ? 'text-success' : 'text-white'}">${all > 0 ? pctTxt(p) : '—'}</td>
            <td class="text-right font-mono text-[11px] text-base-content/60 w-0 whitespace-nowrap">${all > 0 ? (fin ? '済' : `残り ${fmt(left)}`) : ''}</td></tr>`;
    };
    const pctFine = (p) => `${(p * 100).toFixed(p < 0.001 ? 3 : p < 0.01 ? 2 : 1)}%`;
    const opts = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const starOpts = (max, cur) => opts(Array.from({ length: max + 1 }, (_, i) => [i, `${i}★`]), cur);
    const bar = (p, done) => `<div class="qe-bar"><div style="width:${Math.max(0, Math.min(100, p * 100))}%;${done ? 'background:var(--color-success)' : ''}"></div></div>`;
    const dash = '<span class="text-base-content/30">—</span>';
    const slotSvg = (slot) => {
        if (typeof libaeGear !== 'undefined' && libaeGear.slotIcon && !['weapon', 'shoulder'].includes(slot)) return libaeGear.slotIcon(slot, 16);
        const p = slot === 'weapon' ? '<path d="M14.5 3.5h6v6l-11 11-3-3z"/><path d="M5 16l3 3"/><path d="M3.5 20.5l2-2"/>'
            : '<path d="M4 15c0-4 3.5-7 8-7s8 3 8 7"/><path d="M4 15h16"/><path d="M8 11.5V8.5M16 11.5V8.5"/>';
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    };
    const itemIcon = (id, ver) => (id ? `<span class="qe-ico"><img src="https://maplestory.io/api/GMS/${ver || 255}/item/${id}/icon" alt="" width="22" height="22" loading="lazy" onerror="this.style.visibility='hidden'"></span>` : '<span class="qe-ico"></span>');

    /* ---------- 画面 ---------- */
    function rowHTML(x) {
        const c = x.c, g = x.group, id = esc(x.key), unit = x.kind === 'mapae' ? '欠片' : '';
        const rk = `${g}:${x.key}`, open = openRow === rk;
        let name;
        if (g === 'libae') name = `<span class="qe-ico qe-ico-svg">${slotSvg(x.key)}</span><span class="font-bold">${esc(x.label)}</span><span class="qe-sub">${esc(x.en)}</span>`;
        else if (g === 'mapae') name = `<span class="qe-ico qe-ico-svg"><i data-lucide="badge" class="w-4 h-4"></i></span><span class="font-bold">Inspector's Mapae</span>`;
        else if (!x.custom) name = `${x.icon ? itemIcon(x.icon, x.ver) : '<span class="qe-ico qe-ico-svg"><i data-lucide="shield" class="w-4 h-4"></i></span>'}<span class="font-bold truncate min-w-0" title="${esc(x.label)}">${esc(x.label)}</span><span class="qe-sub shrink-0">Lv${x.potLv}</span>`;
        else name = `<span class="qe-ico"></span><span class="font-bold truncate min-w-0 ${x.r.name ? '' : 'text-base-content/40'}">${esc(x.r.name || 'その他')}</span><span class="qe-sub shrink-0">${x.r.lv ? `Lv${x.r.lv}` : '★なし'}</span>`;
        // スターフォース: 今 → 目標（文字）、下に進み
        let sf;
        if (!c.sfOk) sf = '<td class="text-base-content/40 text-[11px]">★なし</td>';
        else if (!(c.tgt > 0)) sf = `<td><div class="qe-val qe-val-sf text-base-content/40">${c.cur}★ <span class="qe-arrow">→</span> 目標なし</div></td>`;
        else {
            const done = c.cur >= c.tgt, p = c.sfAll > 0 ? 1 - c.sfLeft / c.sfAll : 1;
            const own = x.r.modes ? `<span class="qe-chip qe-chip-own" title="この装備だけの破壊防止: ${esc(modeSummary(x.kind, x.r.modes))}">個別</span>` : '';
            sf = `<td><div class="qe-val qe-val-sf"><b class="${done ? 'text-success' : 'text-white'}">${c.cur}★</b> <span class="qe-arrow">→</span> ${c.tgt}★${own}</div>
                <div class="qe-under">${bar(p, done)}<span class="${done ? 'text-success font-bold' : ''}">${done ? '済' : pctTxt(p)}</span></div></td>`;
        }
        // 潜在: ゴールと「済」だけ。済むまではレアからの満額（bi 指定: 途中まで進んでいるということはない）
        let pot;
        const ps = c.pot;
        if (ps.state === 'off') pot = '<td class="text-base-content/40 text-[11px]">—</td>';
        else if (ps.state === 'none') pot = '<td><div class="qe-val text-base-content/40">ゴールなし</div></td>';
        else {
            const gl = goalName(x.potSlot, x.r.pg);
            const under = ps.state === 'left' ? `<span title="ゴールの等級で1回振って届く確率">1回 ${pctFine(ps.p)}</span><span>約 ${fmt(ps.rolls)}回</span>`
                : ps.state === 'na' ? '<span class="text-warning">この部位では出ない</span>' : '';
            pot = `<td><div class="qe-val">${ps.state === 'done' ? `<span class="qe-chip qe-chip-ok">済</span>` : ''}<span class="${ps.state === 'done' ? 'text-success font-bold' : 'text-white'}">${esc(gl)}</span></div>
                <div class="qe-under">${under}</div></td>`;
        }
        const left = rowLeft(x);
        const parts = [];
        if (c.sfOk && c.tgt > c.cur) parts.push(`★ ${fmt(c.sfLeft)}`);
        if (ps.state === 'left') parts.push(`潜在 ${fmt(ps.cost)}`);
        const allDone = !left && ((c.sfOk && c.tgt > 0) || ps.state === 'done');
        const row = `<tr class="qe-row ${open ? 'qe-row-open' : ''}" data-qe-row="${esc(rk)}" title="押すと今と目標を入れる欄が開きます">
            <td><div class="qe-name"><span class="qe-caret"><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></span>${name}</div></td>
            ${sf}${pot}
            <td class="text-right font-mono qe-num qe-total">${left > 0 ? `<b>${fmt(left)}</b>${unit ? `<span class="qe-u">${unit}</span>` : ''}${parts.length > 1 ? `<div class="qe-sub2">${parts.map((t) => `<span>${t}</span>`).join('')}</div>` : ''}`
                : allDone ? '<span class="text-success text-[11px] font-bold">済</span>' : dash}</td>
        </tr>`;
        return open ? row + editHTML(x) : row;
    }
    // 行を押すと開く入力欄: 今の★・目標の★・潜在のゴール・済
    function editHTML(x) {
        const c = x.c, g = x.group, id = esc(x.key), r = x.r;
        const f = (label, body) => `<label class="qe-f"><span>${label}</span>${body}</label>`;
        const fields = [];
        const pick = g === 'keep' && KEEP_BY_KEY[r.key] && KEEP_BY_KEY[r.key].lvPick;
        if (pick) fields.push(f('Lv', `<select data-qe="k-lv" data-id="${id}" class="select select-sm w-24 font-mono">${opts(pick.map((l) => [l, `Lv${l}`]), x.potLv)}</select>`));
        if (g === 'keep' && x.custom) {
            fields.push(f('名前', `<input type="text" maxlength="24" value="${esc(r.name)}" placeholder="名前" data-qe="k-name" data-id="${id}" class="input input-sm w-40">`));
            fields.push(f('部位', `<select data-qe="k-slot" data-id="${id}" class="select select-sm w-28">${opts(OTHER_SLOTS, r.slot)}</select>`));
            fields.push(f('Lv', `<select data-qe="k-lv" data-id="${id}" class="select select-sm w-24 font-mono">${opts(LEVELS.map((l) => [l, l ? `Lv${l}` : '★なし']), r.lv)}</select>`));
        }
        if (c.sfOk) {
            const quick = [17, 22, 30].filter((s) => s <= x.max).map((s) => `<button type="button" data-qe="tgt-q" data-g="${g}" data-id="${id}" data-s="${s}" aria-pressed="${c.tgt === s}">${s}★</button>`).join('');
            fields.push(f('今の★', `<select data-qe="cur" data-g="${g}" data-id="${id}" class="select select-sm w-24 font-mono">${starOpts(x.max, c.cur)}</select>`));
            fields.push(f('目標の★', `<span class="flex items-center gap-1"><select data-qe="tgt" data-g="${g}" data-id="${id}" class="select select-sm w-24 font-mono">${starOpts(x.max, c.tgt)}</select><span class="mm-seg is-xs">${quick}</span></span>`));
        }
        let modes = '';
        if (c.sfOk && c.tgt > 15) {
            const own = !!r.modes, ms = r.modes || st.modes[x.kind];
            const cells = MODE_STARS.filter((s) => s < x.max).map((s) => {
                const m = modeOf(x.kind, s, ms), use = s >= c.cur && s < c.tgt, p = step(x.kind, x.lv, s, m);
                return `<label class="qe-f qe-mstar ${use ? '' : 'qe-off'}"><span>${s}→${s + 1}★</span><select data-qe="rmode" data-g="${g}" data-id="${id}" data-s="${s}" class="select select-xs w-full ${m > 1 ? 'qe-on' : ''}">${[1, 2, 3, 4].map((k) => `<option value="${k}" ${k === m ? 'selected' : ''}>${MODE_LABEL[k - 1]}</option>`).join('')}</select><em>${p.boom ? `破壊 ${(p.boom * 100).toFixed(1)}%` : '破壊なし'}</em></label>`;
            }).join('');
            modes = `<div class="qe-mrow"><div class="qe-mhead"><span>破壊防止</span><em>${own ? 'この装備だけ' : '共通の設定（変えるとこの装備だけになる）'}</em>
                    <span class="ml-auto flex gap-1"><button type="button" class="btn btn-xs btn-ghost" data-qe="rmode-best" data-g="${g}" data-id="${id}" title="0★→目標の期待値が一番安くなる組み合わせ">最安</button><button type="button" class="btn btn-xs btn-ghost" data-qe="rmode-all" data-g="${g}" data-id="${id}" data-m="4">全部 防止</button>${own ? `<button type="button" class="btn btn-xs btn-ghost" data-qe="rmode-reset" data-g="${g}" data-id="${id}">共通に戻す</button>` : ''}</span></div>
                <div class="qe-mcells">${cells}</div></div>`;
        }
        if (c.pot.state !== 'off') {
            fields.push(f('潜在のゴール', `<select data-qe="pg" data-g="${g}" data-id="${id}" class="select select-sm w-44">${opts([['', 'なし（数えない）'], ...goalsFor(x.potSlot).map((x2) => [x2[0], goalName(x.potSlot, x2[0])]), ...(goalsFor(x.potSlot).some((x2) => x2[0] === r.pg) || !r.pg ? [] : [[r.pg, goalName(x.potSlot, r.pg)]])], r.pg)}</select>`));
            fields.push(f('潜在', `<span class="flex items-center gap-2 h-8"><input type="checkbox" data-qe="pdone" data-g="${g}" data-id="${id}" class="checkbox checkbox-sm" ${r.pt === 'done' ? 'checked' : ''} ${r.pg ? '' : 'disabled'}><span class="text-[12px]">ゴールに届いた</span></span>`));
        }
        const del = g === 'keep' ? `<button type="button" class="btn btn-xs btn-ghost text-base-content/60" data-qe="k-del" data-id="${id}"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i>この行を消す</button>` : '';
        return `<tr class="qe-edit"><td colspan="4"><div class="qe-edit-in">
            <div class="qe-fields">${fields.join('')}</div>${modes}
            <div class="qe-edit-btns">${del}<button type="button" class="btn btn-xs" data-qe="row-close">閉じる</button></div>
        </div></td></tr>`;
    }
    const thead = `<colgroup><col><col class="qe-c-sf"><col class="qe-c-pot"><col class="qe-c-left"></colgroup>
        <thead><tr><th>装備</th><th>スターフォース</th><th>潜在</th><th class="text-right">残り</th></tr></thead>`;
    const tableHTML = (rows) => `<div class="overflow-x-auto"><table class="table table-xs qe-table qe-rows">${thead}<tbody>${rows.map(rowHTML).join('')}</tbody></table></div>`;

    const MODE_LABEL = ['標準', 'M2', 'M3', '防止'];
    function modeSummary(kind, mset) {
        const ms = MODE_STARS.map((s) => modeOf(kind, s, mset));
        if (ms.every((m) => m === 1)) return 'なし';
        if (ms.every((m) => m === 4)) return '全部 防止';
        const runs = [];
        MODE_STARS.forEach((s, i) => { const m = ms[i]; const last = runs[runs.length - 1]; if (last && last.m === m) last.to = s; else runs.push({ from: s, to: s, m }); });
        return runs.filter((r) => r.m > 1).map((r) => `${r.from === r.to ? r.from : `${r.from}〜${r.to}`}★ ${MODE_LABEL[r.m - 1]}`).join('・');
    }
    function modesHTML() {
        const row = (kind, label, lv) => `<tr><td class="font-bold whitespace-nowrap">${label}</td>${MODE_STARS.map((s) => {
            const cur = modeOf(kind, s);
            const now = step(kind, lv, s, cur);
            return `<td><select data-qe="mode" data-kind="${kind}" data-s="${s}" class="select select-xs w-full ${cur > 1 ? 'qe-on' : ''}" title="${s}→${s + 1}★">${[1, 2, 3, 4].map((m) => {
                const p = step(kind, lv, s, m);
                return `<option value="${m}" ${m === cur ? 'selected' : ''}>${MODE_LABEL[m - 1]} ×${p.mult}</option>`;
            }).join('')}</select><div class="qe-mode-note">${MODES[s][cur - 1][1] !== MODES[s][0][1] ? `成功 ${(now.succ * 100).toFixed(1)}%・` : ''}${now.boom ? `破壊 ${(now.boom * 100).toFixed(1)}%` : '破壊なし'}</div></td>`;
        }).join('')}</tr>`;
        const btns = (kind) => `<button type="button" class="btn btn-xs btn-ghost" data-qe="mode-all" data-kind="${kind}" data-m="1">標準</button><button type="button" class="btn btn-xs btn-ghost" data-qe="mode-all" data-kind="${kind}" data-m="4">全部 防止</button><button type="button" class="btn btn-xs btn-ghost" data-qe="mode-best" data-kind="${kind}" title="0→22★ の期待値が一番安くなる組み合わせ">最安</button>`;
        return `<div class="overflow-x-auto"><table class="table table-xs qe-table qe-modes"><thead><tr><th></th>${MODE_STARS.map((s) => `<th>${s}★</th>`).join('')}</tr></thead>
            <tbody>${row('equip', '装備', LIBAE_LV)}${row('mapae', 'Mapae', MAPAE_LV)}</tbody></table></div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"><span class="flex items-center gap-0.5"><span class="text-base-content/60 mr-1">装備</span>${btns('equip')}</span><span class="flex items-center gap-0.5"><span class="text-base-content/60 mr-1">Mapae</span>${btns('mapae')}</span></div>`;
    }
    function priceTableHTML() {
        const lvSel = st.tableLv;
        const kind = lvSel === 'mapae' ? 'mapae' : 'equip', lv = kind === 'mapae' ? MAPAE_LV : Number(lvSel) || LIBAE_LV;
        const max = kind === 'mapae' ? MAPAE_MAX : lv === LIBAE_LV ? LIBAE_MAX : KEEP_MAX;
        const o = st.over[overKey(kind, lv)] || {};
        let rows = '';
        for (let s = 0; s < max; s++) {
            const p = step(kind, lv, s), e = expected(kind, lv, s, s + 1).cost, cum = expected(kind, lv, 0, s + 1).cost;
            const formula = formulaCost(kind, lv, s), set = Number(o[s]) > 0, m = modeOf(kind, s);
            rows += `<tr><td class="font-mono">${s}→${s + 1}★${m > 1 ? `<span class="qe-sub ml-1">${MODE_LABEL[m - 1]}</span>` : ''}</td>
                <td class="text-right font-mono">${(p.succ * 100).toFixed(p.succ < .1 ? 2 : 1)}%</td>
                <td class="text-right font-mono ${p.boom ? 'text-error/80' : 'text-base-content/30'}">${p.boom ? `${(p.boom * 100).toFixed(2)}%` : '—'}</td>
                <td class="text-right"><input type="number" min="0" max="99999" value="${set ? Number(o[s]) : ''}" placeholder="${formula}" data-qe="over" data-s="${s}" class="input input-xs w-20 font-mono text-right ${set ? 'text-indigo-300 font-bold' : ''}"></td>
                <td class="text-right font-mono">${fmt(p.cost)}</td>
                <td class="text-right font-mono">${fmt(e)}</td><td class="text-right font-mono text-white">${fmt(cum)}</td></tr>`;
        }
        const lvOpts = opts([[LIBAE_LV, `Lv${LIBAE_LV}（Libae など）`], ...LEVELS.filter((l) => l && l !== LIBAE_LV).map((l) => [l, `Lv${l}`]), ['mapae', "Inspector's Mapae（欠片）"]], lvSel);
        const hasOver = Object.keys(o).length > 0;
        return `<div class="flex flex-wrap items-center gap-2"><select data-qe="tableLv" class="select select-xs w-56">${lvOpts}</select>
                ${hasOver ? '<button type="button" class="btn btn-xs btn-ghost" data-qe="over-reset">式の値に戻す</button>' : ''}</div>
            <div class="overflow-x-auto"><table class="table table-xs qe-table qe-price"><thead><tr><th>★</th><th class="text-right">成功</th><th class="text-right">破壊</th><th class="text-right">値段（標準）</th><th class="text-right">1回</th><th class="text-right">その★の期待値</th><th class="text-right">0★からの累計</th></tr></thead><tbody>${rows}</tbody></table></div>
            <p class="mm-note">値段の欄が空なら masonym.dev の式の値（薄い数字）。ゲームで見た標準（Mode 1）の値段を入れると、その Lv の計算はその値になります。1回は破壊防止の倍率をかけた値です。</p>`;
    }
    const fold = (key, title, sub, body) => `<details class="mm-sec" data-fold="${key}" ${openFolds.has(key) ? 'open' : ''}>
            <summary class="mm-sec-h"><span class="mm-caret"></span><h3>${title}</h3><span>${sub}</span></summary>${body}</details>`;

    function sideHTML(t) {
        const owned = Number(st.owned.qc) || 0, frag = Number(st.owned.frag) || 0, farm = Number(st.farm) || 500;
        const short = Math.max(0, t.qc - owned), fragShort = Math.max(0, t.frag - frag);
        const js = typeof libaeGear !== 'undefined' && libaeGear.jewelSummary ? libaeGear.jewelSummary() : null;
        const shortCell = (v, total) => `<td class="text-right font-mono font-black ${v > 0 ? 'text-white' : total > 0 ? 'text-success' : 'text-base-content/30'}">${v > 0 ? fmt(v) : total > 0 ? '足りる' : '—'}</td>`;
        return `<div class="mm-face">
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>残り</h3><span>期待値${st.libaeOff ? '・Libae は外す' : ''}</span></div>
                <div class="flex items-end justify-between gap-3"><div><span class="font-mono font-black text-[28px] leading-none text-white">${fmt(t.qc)}</span><span class="text-[12px] font-bold ml-1">Crystal</span></div>
                    <div class="text-right font-mono text-[11px] text-base-content/60 leading-relaxed">★ ${fmt(t.sf)}<br>潜在 ${fmt(t.pot)}${t.restore > 0 ? `<br>Mapae 復元 ${fmt(t.restore)}` : ''}</div></div>
                <div><span class="font-mono font-black text-[20px] leading-none text-white">${fmt(t.frag)}</span><span class="text-[12px] font-bold ml-1">欠片</span></div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>手持ち</h3></div>
                <div class="sc-q-grid">
                    <label class="sc-q-f"><span>Crystal</span><input type="number" min="0" max="9999999" value="${owned || ''}" placeholder="0" data-qe="own-qc" class="input input-sm w-full font-mono text-right"></label>
                    <label class="sc-q-f"><span>欠片</span><input type="number" min="0" max="999999" value="${frag || ''}" placeholder="0" data-qe="own-frag" class="input input-sm w-full font-mono text-right"></label>
                </div>
                <table class="table table-xs qe-table"><tbody>
                    <tr><td>足りない Crystal</td>${shortCell(short, t.qc)}</tr>
                    <tr><td>足りない欠片</td>${shortCell(fragShort, t.frag)}</tr>
                    <tr><td><span class="flex items-center gap-1.5">狩りで集めると<input type="number" min="1" max="${FARM_MAX}" step="100" value="${farm}" list="qe-farm-list" data-qe="farm" class="input input-xs w-[5.5rem] font-mono text-right"><span class="text-[11px] text-base-content/60">/ 時</span><datalist id="qe-farm-list">${FARM_RATES.map((r) => `<option value="${r}"></option>`).join('')}</datalist></span></td>
                        <td class="text-right font-mono font-bold text-white">${short > 0 ? `${(short / farm).toFixed(1)} 時間` : '—'}</td></tr>
                </tbody></table>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>進み</h3><span>ゴールまでの Crystal のうち済んだ分</span></div>
                ${(() => {
                    const done = Math.max(0, t.qcAll - t.qc), p = t.qcAll > 0 ? done / t.qcAll : 0, fin = t.qcAll > 0 && t.qc < 0.5;
                    return `<div class="flex items-end justify-between gap-3"><span class="font-mono font-black text-[28px] leading-none ${fin ? 'text-success' : 'text-white'}">${t.qcAll > 0 ? pctFine1(p) : '—'}</span>
                        <span class="font-mono text-[11px] text-base-content/60 text-right">${t.qcAll > 0 ? `${fmt(done)} / ${fmt(t.qcAll)} Crystal` : 'ゴールを選ぶと出ます'}</span></div>
                    <div class="qe-bar qe-bar-lg"><div style="width:${Math.min(100, p * 100)}%;${fin ? 'background:var(--color-success)' : ''}"></div></div>`;
                })()}
                <table class="table table-xs qe-table"><tbody>
                    ${progRow('スターフォース', t.sfAll, t.sf, 'Crystal')}
                    ${progRow('潜在', t.potAll, t.pot, 'Crystal')}
                    ${t.restoreAll > 0 ? progRow('Mapae 復元', t.restoreAll, t.restore, 'Crystal') : ''}
                    ${progRow('Mapae（欠片）', t.fragAll, t.frag, '欠片')}
                </tbody></table>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>ジュエル</h3><span>Jewels の Lv.5 まで</span><div class="mm-sec-r"><button type="button" class="btn btn-xs btn-ghost" data-qe="to-jewel">Jewels を開く</button></div></div>
                <table class="table table-xs qe-table"><tbody>
                    <tr><td>残りの素材</td><td class="text-right font-mono font-bold text-white">${js && js.equipped ? `${fmt(js.remaining)} 個` : '—'}</td></tr>
                    <tr><td>Dust で買うと</td><td class="text-right font-mono font-bold text-white">${js && js.equipped ? `${fmt(js.remainingDust)} Dust` : '—'}</td></tr>
                </tbody></table>
            </section>
        </div>`;
    }

    function html() {
        load();
        const rows = allRows(), t = totals(rows);
        const lib = rows.filter((x) => x.group === 'libae'), keep = rows.filter((x) => x.group === 'keep'), mp = rows.filter((x) => x.group === 'mapae');
        const sum = (xs) => xs.reduce((a, x) => a + rowLeft(x), 0);
        const missing = KEEP_ITEMS.filter((k) => !st.keep.some((r) => r.key === k.key));
        const addSel = `<select data-qe="k-preset" class="select select-xs w-56">${opts([...missing.map((k) => [k.key, k.name]), ['', 'その他（名前・部位・Lv を入れる）']], missing.length ? missing[0].key : '')}</select><button type="button" class="btn btn-xs" data-qe="k-add"><i data-lucide="plus" class="w-3 h-3"></i>行を足す</button>`;
        const settings = `<div class="sc-q-grid">
                <label class="sc-q-f"><span>潜在 1回（Crystal）</span><input type="number" min="0" max="9999" value="${esc(st.unit.pot)}" data-qe="u-pot" class="input input-sm w-full font-mono text-right"></label>
            </div>
            <label class="flex items-center gap-2 text-[12px]"><input type="checkbox" class="checkbox checkbox-xs" data-qe="sunday" ${st.sunday ? 'checked' : ''}>サンデーの破壊率30%減（21★まで）で計算する</label>`;
        return `<div class="qe-grid">
            <div class="mm-face min-w-0">
                <details class="mm-sec" data-qe-libae ${st.libaeOff ? '' : 'open'}>
                    <summary class="mm-sec-h"><span class="mm-caret"></span><h3>Libae's Supercharged</h3><span>${st.libaeOff ? '畳んでいる間は集計に入れない' : `Lv${LIBAE_LV}・30★まで`}</span><em>${st.libaeOff ? '—' : fmt(sum(lib))}</em></summary>
                    ${tableHTML(lib)}
                </details>
                <section class="mm-sec">
                    <div class="mm-sec-h"><h3>持ち帰る装備</h3><span>22★まで</span><em>${fmt(sum(keep))}</em></div>
                    ${keep.length ? tableHTML(keep) : `<div class="overflow-x-auto"><table class="table table-xs qe-table qe-rows">${thead}<tbody><tr><td class="text-base-content/40">—</td><td colspan="3"></td></tr></tbody></table></div>`}
                    <div class="flex items-center gap-1.5">${addSel}</div>
                </section>
                <section class="mm-sec">
                    <div class="mm-sec-h"><h3>Inspector's Mapae</h3><span>Mapae Fragment・22★まで</span><em>${fmt(sum(mp))} 欠片</em></div>
                    ${tableHTML(mp)}
                </section>
                <section class="mm-sec">
                    <div class="mm-sec-h"><h3>破壊防止</h3><span>15〜21★の強化モード・装備ごとに変えていない行に使う</span><em>装備 ${esc(modeSummary('equip'))}・Mapae ${esc(modeSummary('mapae'))}</em></div>
                    ${modesHTML()}
                </section>
                ${fold('price', '★1回の値段と期待値', `Libae は Lv${LIBAE_LV}・式は masonym.dev`, priceTableHTML())}
                ${fold('set', '設定', `潜在 ${fmt(st.unit.pot)} / 回${st.sunday ? '・サンデー破壊30%減' : ''}`, settings)}
            </div>
            <div class="qe-side min-w-0">${sideHTML(t)}</div>
        </div>`;
    }

    function mount(el) {
        root = el || root; if (!root) return;
        const main = root.closest('main'), y = main ? main.scrollTop : 0;
        root.innerHTML = `<div class="lg-root">${html()}</div>`;
        if (window.lucide) lucide.createIcons();
        if (main) main.scrollTop = y;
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
        if (a === 'cur' || a === 'tgt' || a === 'pdone' || a === 'pg') {
            const r = rowOf(el.dataset.g, el.dataset.id); if (!r) return;
            if (a === 'pdone') r.pt = el.checked ? 'done' : 'rare';
            else if (a === 'pg') { r.pg = v; if (!v) r.pt = 'rare'; }
            else {
                r[a] = Number(v) || 0;
                // 今を目標より上にしたら目標も合わせる（目標が未設定のときはそのまま）
                if (a === 'cur' && r.tgt > 0 && r.cur > r.tgt) r.tgt = r.cur;
            }
        } else if (a === 'k-name') { const r = rowOf('keep', el.dataset.id); if (!r) return; r.name = v.slice(0, 24); }
        else if (a === 'k-lv') { const r = rowOf('keep', el.dataset.id); if (!r) return; r.lv = Number(v) || 0; }
        else if (a === 'k-slot') { const r = rowOf('keep', el.dataset.id); if (!r) return; r.slot = v; }
        else if (a === 'mode') st.modes[el.dataset.kind][el.dataset.s] = Number(v) || 1;
        else if (a === 'rmode') {
            const r = rowOf(el.dataset.g, el.dataset.id); if (!r) return;
            const kind = el.dataset.g === 'mapae' ? 'mapae' : 'equip';
            r.modes = { ...Object.fromEntries(MODE_STARS.map((s2) => [s2, modeOf(kind, s2, r.modes || st.modes[kind])])), [el.dataset.s]: Number(v) || 1 };
        }
        else if (a === 'own-qc') st.owned.qc = Math.max(0, Number(v) || 0);
        else if (a === 'own-frag') st.owned.frag = Math.max(0, Number(v) || 0);
        else if (a === 'farm') st.farm = Math.min(FARM_MAX, Math.max(1, Math.round(Number(v)) || 500));
        else if (a === 'u-pot') st.unit.pot = Math.max(0, Number(v) || 0);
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
            const sel = root.querySelector('[data-qe="k-preset"]'), key = sel ? sel.value : '';
            const nr = KEEP_BY_KEY[key] ? { ...blankPot(), id: nextId++, key } : { ...blankPot(), id: nextId++, key: '', name: '', slot: 'ring', lv: 200 };
            st.keep.push(nr); openRow = `keep:${nr.id}`;
        } else if (a === 'k-del') {
            // 確認は挟まず、消したあとに数秒「戻す」を出す（全アプリ共通のやり方）
            const at = st.keep.findIndex((r) => String(r.id) === String(el.dataset.id)); if (at < 0) return;
            const [gone] = st.keep.splice(at, 1), key = openRow; openRow = null;
            mmUI.toast('装備の行を消しました', { undo: () => { st.keep.splice(Math.min(at, st.keep.length), 0, gone); openRow = key; save(); if (active) mount(); } });
        }
        else if (a === 'tgt-q') { const r = rowOf(el.dataset.g, el.dataset.id); if (!r) return; r.tgt = Number(el.dataset.s) || 0; if (r.cur > r.tgt) r.cur = r.tgt; }
        else if (a === 'row-close') { openRow = null; mount(); return; }
        else if (a === 'over-reset') { const lv = st.tableLv; delete st.over[lv === 'mapae' ? 'mapae' : String(lv)]; }
        else if (a === 'mode-all') { const m = Number(el.dataset.m) || 1; st.modes[el.dataset.kind] = Object.fromEntries(MODE_STARS.map((s) => [s, m])); }
        else if (a === 'rmode-reset' || a === 'rmode-all' || a === 'rmode-best') {
            const r = rowOf(el.dataset.g, el.dataset.id); if (!r) return;
            const x = allRows().find((y) => y.r === r); if (!x) return;
            if (a === 'rmode-reset') delete r.modes;
            else if (a === 'rmode-all') r.modes = Object.fromEntries(MODE_STARS.map((s2) => [s2, 4]));
            else r.modes = cheapestModes(x.kind, x.lv, Math.max(16, x.c.tgt || 22));
        }
        else if (a === 'mode-best') { const k = el.dataset.kind; st.modes[k] = cheapestModes(k, k === 'mapae' ? MAPAE_LV : LIBAE_LV, 22); }
        else if (a === 'to-jewel') { if (typeof libaeGear !== 'undefined') libaeGear.setTab('jewel'); return; }
        else return;
        save(); mount();
    }
    function bind(el) {
        el.addEventListener('change', (ev) => { const t = ev.target; if (active && t.dataset && t.dataset.qe) onChange(t); });
        el.addEventListener('click', (ev) => {
            if (!active || !ev.target.closest) return;
            const t = ev.target.closest('button[data-qe]');
            if (t && el.contains(t)) { onClick(t); return; }
            // 行を押すと、その装備の今と目標を入れる欄を開く（もう一度押すと閉じる）
            const tr = ev.target.closest('tr[data-qe-row]');
            if (tr && el.contains(tr) && !ev.target.closest('input, select, label, a')) {
                const k = tr.dataset.qeRow; openRow = openRow === k ? null : k; mount();
            }
        });
        el.addEventListener('toggle', (ev) => {
            const d = ev.target; if (!active || !d.closest || !d.closest('.qe-grid')) return;
            // Libae の欄は畳むと集計から外す（bi 指定: 早々に強化が要らなくなる）
            if (d.hasAttribute('data-qe-libae')) { const off = !d.open; if (off !== st.libaeOff) { st.libaeOff = off; save(); mount(); } return; }
            const k = d.dataset && d.dataset.fold; if (!k) return;
            if (d.open) openFolds.add(k); else openFolds.delete(k);
        }, true);
    }

    // Take Home タブ（quanah_takehome.js）が★の値段・確率を共有するための口。値段の上書きとサンデーは Enhance の設定のまま
    // kind を省くと装備（Crystal）、'mapae' で Inspector's Mapae（欠片、Lv160 固定。破壊したら復元に MAPAE_RESTORE Crystal）
    const sf = {
        steps: (lv, to, ms, kind = 'equip') => { load(); return Array.from({ length: to }, (_, s2) => step(kind, kind === 'mapae' ? MAPAE_LV : lv, s2, modeOf(kind, s2, ms || {}))); },
        expected: (lv, from, to, ms, kind = 'equip') => { load(); return expected(kind, kind === 'mapae' ? MAPAE_LV : lv, from, to, ms || {}); },
        cheapest: (lv, to, kind = 'equip') => { load(); return cheapestModes(kind, kind === 'mapae' ? MAPAE_LV : lv, to); },
        stars: MODE_STARS,
        // 通常の確率表（成功・維持・破壊）。Take Home のラダー予備の参考表で使う
        rate: (s2) => RATES[s2] || null,
        mapae: { lv: MAPAE_LV, max: MAPAE_MAX, restore: MAPAE_RESTORE },
    };
    return { mount, setActive, bind, refresh, expected: (...a) => { load(); return expected(...a); }, goalChance, potCalc: (...a) => { load(); return potCalc(...a); }, sf };
})();
window.quanahEnhance = quanahEnhance;
