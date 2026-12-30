/* =========================================================
 *  Quanah Tools の「Take Home」タブ（持って帰るリスト、2026-12-30 bi 依頼）
 *  Quanah から持って帰る予定の物を全部並べ、目標を決めて、終わったらチェックする。
 *  装備は必要な Quanah Crystal（QC）の期待値と「90%の確率で足りる QC」、進捗を出す。
 *
 *  - Enhance タブ（quanah_enhance.js）は残したまま、独立したタブ（bi 指定）。
 *  - 装備: 漆黒・黎明・Eternal・武器（Genesis 武器・補助武器）・その他（スライムリング＝Guardian Angel Ring と自由入力）。
 *    同じ物をいくつでも足せる（bi 指定）。入力は ★の目標と潜在の目標、それぞれの「終わった」チェックだけ（bi 指定）。
 *    チェックのない分は 0★から目標まで・レアからゴールまでを満額で数える。
 *  - ★: 値段・確率・破壊後の戻り先は Enhance と同じ（quanahEnhance.sf。★ごとの値段の上書きとサンデーも Enhance の設定）。
 *    破壊防止は装備ごとに なし／15〜17★／15〜21★／最安 から選ぶ。
 *  - 潜在: ブライトキューブ＝KMS のブラックキューブの確率（cube_rates.js、Upgrade Priority と同じ表。Lv160 以上は％+1）。
 *    等級アップ レア→エピック 15%・エピック→ユニーク 3.5%・ユニーク→レジェ 1.4% のあと、レジェで1回振ってゴールに届く確率。
 *    1回 20 QC。ゴールは部位ごと（bi 指定）:
 *      防具・アクセ: fake3以上（メイン・オールの有効3ライン、ALL 10/7/7 以上）／33%以上／36%以上（メインとオールの合計）
 *      帽子: ＋ CT-2 メイン10×2・CT-4 メイン10、手袋: ＋ クリダメ8 メイン10×2・クリダメ8×2・クリダメ8×2 メイン10
 *      エンブレム: AMA 2L・3L・ダブルプライム、武器・補助: ＋ AMA 2L＋ボス（レジェ枠＝1行目は AMA）
 *  - 90%の線: 残りの★と潜在を QC で何千回もまとめて試し、9割が収まる額。
 *  - 6次進捗・ファミリア（費用は数えない、bi 指定）・ドロップ装備（メル確100・ドロ200 を、持っているアクセで埋める）は別の欄。
 *  - Inspector's Mapae（持ち帰り可）は別の欄で、★に使う Mapae Fragment を QC と別に数える（bi 指定）。破壊時の復元 100 QC は QC に入れる。
 *  - 期限: 2027-03-09 に全員 World Leap ゾーンへ（公式）。右に残り日数。
 *  - 保存はこのブラウザ（localStorage mm-quanah-takehome）。
 * ========================================================= */

const quanahTakehome = (() => {
    'use strict';

    const LS = 'mm-quanah-takehome';
    const POT_QC = 20;
    const TIER_UP = [0.15, 0.035, 0.014];
    const SIMS = 2000;   // 4000 だと選び直すたびに 0.7 秒ほど待つ。2000 で90%の線の揺れは 1% 程度
    const MAX_STAR = 22;

    // 装備の候補。slot は潜在の表（cube_rates.js のキー）、sf:false は★なし
    const CATS = [
        { key: 'eternal', name: 'Eternal', items: [
            { k: 'et-hat', name: 'Eternal Hat', lv: 250, slot: 'hat', id: 1005980 },
            { k: 'et-top', name: 'Eternal Top', lv: 250, slot: 'top', id: 1042433 },
            { k: 'et-bottom', name: 'Eternal Bottom', lv: 250, slot: 'bottom', id: 1062285 },
            { k: 'et-shoulder', name: 'Eternal Shoulder', lv: 250, slot: 'shoulder', id: 1152212 },
            { k: 'et-cape', name: 'Eternal Cape', lv: 250, slot: 'cape', id: 1103433 },
            { k: 'et-gloves', name: 'Eternal Gloves', lv: 250, slot: 'gloves', id: 1082760 },
            { k: 'et-shoes', name: 'Eternal Shoes', lv: 250, slot: 'shoes', id: 1073629 },
        ] },
        { key: 'pitched', name: '漆黒', items: [
            { k: 'berserked', name: 'Berserked', lv: 160, slot: 'ring', id: 1012632 },
            { k: 'eyepatch', name: 'Magic Eyepatch', lv: 160, slot: 'ring', id: 1022278 },
            { k: 'suffering', name: 'Source of Suffering', lv: 160, slot: 'ring', id: 1122430 },
            { k: 'cfe', name: 'Commanding Force Earring', lv: 200, slot: 'ring', id: 1032316 },
            { k: 'terror', name: 'Endless Terror', lv: 200, slot: 'ring', id: 1113306 },
            { k: 'dreamy', name: 'Dreamy Belt', lv: 200, slot: 'belt', id: 1132308 },
            { k: 'tc', name: 'Total Control', lv: 200, slot: 'heart', id: 1672095 },
            { k: 'mitra', name: "Mitra's Rage", lv: 200, slot: 'emblem', sf: false, id: 1190555, ver: 270 },
            // ★も潜在もない（bi 指定）。手に入れたかのチェックだけ
            { k: 'badge', name: 'Genesis Badge', lv: 200, slot: 'badge', sf: false, pot: false, id: 1182285 },
        ] },
        { key: 'dawn', name: '黎明', items: [
            { k: 'twilight', name: 'Twilight Mark', lv: 140, slot: 'ring', id: 1012757 },
            { k: 'estella', name: 'Estella Earrings', lv: 160, slot: 'ring', id: 1032330 },
            { k: 'daybreak', name: 'Daybreak Pendant', lv: 140, slot: 'ring', id: 1122443 },
            { k: 'dawn-ring', name: 'Dawn Guardian Angel Ring', lv: 160, slot: 'ring', id: 1113316 },
        ] },
        { key: 'weapon', name: '武器・補助武器', items: [
            // Genesis の解放は Quanah ではできない（公式）。跳ぶ前に解放した武器を★・潜在だけ上げる
            { k: 'genesis', name: 'Genesis 武器', lv: 200, slot: 'weapon', sf: false, id: 1402268 }, // ★は最初から22で上げられない（bi 指定）
            // メルショップの各職の補助武器（Lv100）。ほかの Lv の補助も選べる
            { k: 'secondary', name: '補助武器', lv: 100, lvPick: [100, 140, 160, 200], slot: 'secondary', sf: false },
        ] },
        // ラダー用（bi 指定）: 着けている装備と同じ★・潜在を付けた予備。23★以上を狙って壊れたときに装備が弱くならないようにする。
        // 行は装備の種類ごとで、作る数（予備の数）と、★・潜在それぞれ何個済んだか
        { key: 'ladder', name: 'ラダー用', items: [], ladder: true },
        { key: 'etc', name: 'その他', items: [
            { k: 'ga-ring', name: 'Guardian Angel Ring', lv: 160, slot: 'ring', id: 1113313 },
        ] },
    ];
    const ITEM = {};
    CATS.forEach((c) => c.items.forEach((it) => { ITEM[it.k] = { ...it, cat: c.key }; }));
    // 自由入力の行の部位と Lv
    const FREE_SLOTS = [['ring', 'アクセ'], ['belt', 'ベルト'], ['heart', '心臓'], ['hat', '帽子'], ['top', '服（上）'], ['overall', '服（全身）'], ['bottom', '服（下）'],
        ['shoulder', '肩'], ['cape', 'マント'], ['gloves', '手袋'], ['shoes', '靴'], ['weapon', '武器'], ['secondary', '補助武器'], ['emblem', 'エンブレム']];
    const FREE_LV = [0, 100, 130, 140, 150, 160, 200, 250];   // 0 = ★なし（潜在は Lv200 として数える）

    // 破壊防止（装備ごと）
    const PROT = [['none', 'なし'], ['p17', '15〜17★'], ['p21', '15〜21★'], ['best', '最安']];

    // 潜在のゴール
    // メインステの％も装備の Lv で1段変わる（Lv160 以上 13・10、未満 12・9。bi 指定「160以上かどうかで数値が1段低い」）。
    // s33 = P+N+N、s36 = P+P+N（Lv160 未満は 30%・33%）。N はメイン1行の下の数字
    const STAT_SUM = { s33: (P, N) => P + N + N, s36: (P, N) => P + P + N };
    const GOAL_NAME = {
        f3: () => 'fake3以上',
        ct2m2: (P, N) => `CT-2 メイン${N}×2`, ct4m1: (P, N) => `CT-4 メイン${N}`,
        c1m2: (P, N) => `クリダメ8 メイン${N}×2`, c2: () => 'クリダメ8×2', c2m1: (P, N) => `クリダメ8×2 メイン${N}`,
    };
    // AMA（攻撃力%・魔力%）は「3L」などでは数字が分かりにくいので合計の％で出す（bi 指定）。
    // 数字は装備の Lv で変わる（Lv160 以上はプライム 13・ノンプライム 10、未満は 12・9。bi の「33%」は 13 の装備のときの数字）。
    // 1行目はいつもプライムなので3行は最低 P+N+N。a20=N+N（2行）、a33=P+N+N、a36=P+P+N、a39=P+P+P
    const AMA_SUM = { a20: (P, N) => N + N, a33: (P, N) => P + N + N, a36: (P, N) => P + P + N, a39: (P, N) => P * 3 };
    const amaPN = (lv) => (lv >= 160 ? [13, 10] : [12, 9]);
    const goalName = (g, lv) => {
        const [P, N] = amaPN(lv);
        // ダブルプライムは 13/13/10 のこと（bi 指定）なので AMA 36%以上に名前を添える
        if (g === 'a36') return `AMA ${AMA_SUM[g](P, N)}%以上（${P}/${P}/${N}）`;
        if (AMA_SUM[g]) return `AMA ${AMA_SUM[g](P, N)}%以上`;
        if (g === 'a2b') return `AMA ${P}/${N}＋ボス`;
        if (g === 'a2b40') return `AMA ${P}/ボス40/${N}`;
        if (STAT_SUM[g]) return `${STAT_SUM[g](P, N)}%以上`;
        return GOAL_NAME[g] ? GOAL_NAME[g](P, N) : '';
    };
    const goalsFor = (slot) => {
        if (slot === 'emblem') return ['a20', 'a33', 'a36', 'a39'];
        // a2b40 = 13/40/10 のボスのレジェ（40%）混じり（bi 指定）
        if (slot === 'weapon' || slot === 'secondary') return ['a20', 'a33', 'a36', 'a39', 'a2b', 'a2b40'];
        if (slot === 'hat') return ['f3', 's33', 's36', 'ct2m2', 'ct4m1'];
        if (slot === 'gloves') return ['f3', 's33', 's36', 'c1m2', 'c2', 'c2m1'];
        return ['f3', 's33', 's36'];
    };
    // 初期値は装備が 33%以上、武器・補助武器・エンブレムは AMA 33%以上（Lv160 未満は 30%）（bi 指定）
    const defaultGoal = (slot) => (goalsFor(slot).includes('a33') ? 'a33' : 's33');
    const OLD_GOAL = { a2: 'a20', a3: 'a33', a30: 'a33', dp: 'a36' };

    // タブの中の切り替え（bi 指定）: まとめ（終わっていないものを全部）／装備（Mapae・Badge 込み）／ラダー用（引き継ぐ元の装備と復旧用の素体）／ドロ装備／6次・ファミリア
    const VIEWS = [['dash', 'まとめ'], ['gear', '装備'], ['ladder', 'ラダー用'], ['drop', 'ドロ装備'], ['other', '6次・ファミリア']];
    // 6次進捗とファミリア
    const HEXA_GOALS = [['map', 'マップの上限まで'], ['lv30', '全部 Lv30'], ['free', '自分で決める']];
    // 2027-03-09 23:59 UTC に全員が World Leap ゾーンへ移される（公式）
    const LEAP_AT = Date.UTC(2027, 2, 9, 23, 59, 59);
    const FAM_GOALS = [['boss', 'ボス40'], ['drop', 'ドロ110'], ['ama', 'AMA6']];
    // ドロップ装備: 1行の％の選択肢
    const PCT_OPTS = [0, 10, 20, 30, 40, 50, 60];

    let st = null, root = null, active = false, nextId = 1;
    let simCache = { key: '', q90: { qc: 0, frag: 0 } };

    /* ---------- 保存 ---------- */
    const gearRow = (k, id) => {
        const it = ITEM[k];
        return { id, k, tgt: it && it.sf === false ? 0 : MAX_STAR, sfDone: false, pg: it && it.pot === false ? '' : defaultGoal(it ? it.slot : 'ring'), potDone: false, prot: 'none', got: false };
    };
    function blank() {
        let id = 1;
        const gear = [];
        CATS.forEach((c) => c.items.forEach((it) => gear.push(gearRow(it.k, id++))));
        return {
            gear,
            hexa: [{ id: id++, char: '', goal: 'map', note: '', done: false }],
            fam: [{ id: id++, name: '', goal: 'boss', done: false }, { id: id++, name: '', goal: 'drop', done: false }, { id: id++, name: '', goal: 'ama', done: false }],
            drop: { meso: 100, item: 200, rows: [] },
            mapae: [{ id: id++, tgt: MAX_STAR, prot: 'none', done: false, pg: 's33', potDone: false }], mapaePot: MAPAE_POT_DEF,
            view: 'dash', cat: 'eternal',
        };
    }
    function load() {
        if (st) return st;
        let raw = null;
        try { raw = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { raw = null; }
        st = raw && typeof raw === 'object' && Array.isArray(raw.gear) ? raw : blank();
        const b = blank();
        st.hexa = Array.isArray(st.hexa) ? st.hexa : b.hexa;
        st.fam = Array.isArray(st.fam) ? st.fam : b.fam;
        st.drop = { ...b.drop, ...(st.drop || {}) };
        if (!Array.isArray(st.drop.rows)) st.drop.rows = [];
        st.mapae = Array.isArray(st.mapae) ? st.mapae : b.mapae;
        if (st.mapaePot == null) st.mapaePot = MAPAE_POT_DEF;
        if (!VIEWS.some(([k]) => k === st.view)) st.view = 'dash';
        if (!CATS.some((c) => c.key === st.cat) && st.cat !== 'mapae') st.cat = 'eternal';
        st.gear = st.gear.filter((r) => r && (ITEM[r.k] || r.k === 'free'));
        st.gear.forEach((r) => {
            if (OLD_GOAL[r.pg]) r.pg = OLD_GOAL[r.pg];
            // ★・潜在のない物（Genesis Badge）に前の版で入った目標を消す
            const it = ITEM[r.k];
            if (it && it.pot === false) { r.pg = ''; r.potDone = false; r.potN = 0; }
            if (it && it.sf === false) { r.tgt = 0; r.sfDone = false; r.sfN = 0; }
            // ラダー用: ★・潜在を付けるのは1個だけで、残りは素体で持って帰る（bi 指定）。前の版の「予備 n 個・済 k 個」を移す
            if (r.cat === 'ladder' && r.base == null) {
                const n = Math.max(1, Math.round(Number(r.n)) || 1);
                r.base = n - 1; r.baseGot = 0;
                r.sfDone = (Number(r.sfN) || 0) >= 1; r.potDone = (Number(r.potN) || 0) >= 1;
                delete r.n; delete r.sfN; delete r.potN;
            }
        });
        nextId = [...st.gear, ...st.fam, ...st.hexa, ...st.mapae, ...st.drop.rows].reduce((a, r) => Math.max(a, Number(r.id) || 0), 0) + 1;
        return st;
    }
    function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { /* 何もしない */ } }

    /* ---------- 装備1行の中身 ---------- */
    function info(r) {
        if (r.k === 'free') {
            const lv = Number(r.lv) || 0;
            return { name: r.name || '', lv: lv || 200, sfLv: lv, slot: r.slot || 'ring', cat: r.cat === 'ladder' ? 'ladder' : 'etc', free: true };
        }
        const it = ITEM[r.k];
        const ladCat = r.cat === 'ladder' ? 'ladder' : null;
        const lv = it.lvPick && it.lvPick.includes(Number(r.lv)) ? Number(r.lv) : it.lv;
        return { name: it.name, lv, sfLv: it.sf === false ? 0 : lv, slot: it.slot, cat: ladCat || it.cat, id: it.id, ver: it.ver, lvPick: it.lvPick, img: it.img, checkOnly: it.sf === false && it.pot === false, obtain: !!it.obtain };
    }
    const sfApi = () => (window.quanahEnhance && quanahEnhance.sf) || null;
    function protModes(r, lv, tgt, kind = 'equip') {
        const sf = sfApi(); if (!sf) return {};
        if (r.prot === 'p17') return { 15: 4, 16: 4, 17: 4 };
        if (r.prot === 'p21') return Object.fromEntries(sf.stars.map((s) => [s, 4]));
        if (r.prot === 'best') return sf.cheapest(lv, Math.max(16, tgt), kind);
        return {};
    }
    // Inspector's Mapae: ★は Mapae Fragment で上げる（QC とは別に数える、bi 指定）。破壊したら復元に QC（Enhance と同じ 100）
    // Mapae の潜在（bi 指定で追加）: 表は心臓と同じ（bi 指定）、Lv160。1回の欠片は分からないので入力（既定 2 は推測:
    // ★の欠片が装備の QC のほぼ 1/10 なので、潜在 20 QC の 1/10）
    const MAPAE_POT_DEF = 2;
    // ラダー用: 素体の数の上限と、参考表（22★から 23・24・25★）
    const BASE_MAX = 50, SPARE_FROM = 22, SPARE_TO = [23, 24, 25];
    // Mapae のアイコン（bi 提供の画像。maplestory.io は GMS v.270 までで、この絵がない）
    const MAPAE_ICON = '<span class="qe-ico"><img src="assets/quanah/items/inspectors_mapae.png" alt="" width="22" height="22" loading="lazy" style="image-rendering:auto"></span>';
    function calcMapae(m) {
        const sf = sfApi();
        const pr = m.pg ? potRolls('heart', m.pg, 160) : null, unit = Math.max(0, Number(st.mapaePot) || 0);
        const potAll = pr ? pr.rolls * unit : 0, potLeft = m.potDone ? 0 : potAll;
        if (!sf || !sf.mapae) return { tgt: 0, ms: {}, sfAll: 0, fragAll: potAll, fragLeft: potLeft, resAll: 0, resLeft: 0, pr, potAll, potLeft, unit };
        const tgt = Math.min(sf.mapae.max, Number(m.tgt) || 0), ms = tgt > 0 ? protModes(m, sf.mapae.lv, tgt, 'mapae') : {};
        const e = tgt > 0 ? sf.expected(sf.mapae.lv, 0, tgt, ms, 'mapae') : { cost: 0, booms: 0 };
        const resAll = e.booms * sf.mapae.restore, sfLeft = m.done ? 0 : e.cost;
        return { tgt, ms, sfAll: e.cost, sfLeft, fragAll: e.cost + potAll, fragLeft: sfLeft + potLeft, resAll, resLeft: m.done ? 0 : resAll, pr, potAll, potLeft, unit };
    }

    /* ---------- 潜在（cube_rates.js のブラックキューブ＝ブライト） ---------- */
    const HI_UP = new Set(['main', 'all', 'att', 'dmg']);
    const potMemo = new Map();
    function goalChance(slot, goal, lv) {
        const key = `${slot}|${goal}|${lv >= 160 ? 1 : 0}`;
        if (potMemo.has(key)) return potMemo.get(key);
        const R = window.CUBE_RATES && CUBE_RATES[slot] && CUBE_RATES[slot].black;
        if (!R) { potMemo.set(key, 0); return 0; }
        const plus = lv >= 160 ? 1 : 0;
        const lines = R.map((rows) => {
            const xs = rows.map(([k, v, p]) => ({ k, v: v + (HI_UP.has(k) ? plus : 0), p }));
            const rest = 1 - xs.reduce((a, x) => a + x.p, 0);
            if (rest > 1e-9) xs.push({ k: '', v: 0, p: rest });
            return xs;
        });
        const weap = slot === 'weapon' || slot === 'secondary';
        const ok = (a) => {
            const n = (k, min = 0) => a.filter((x) => x.k === k && x.v >= min).length;
            const sum = (ks) => a.reduce((t, x) => t + (ks.includes(x.k) ? x.v : 0), 0);
            const cd = sum(['cd']);
            const [P, N] = amaPN(lv);
            switch (goal) {
                case 'f3': return n('main') + n('all') >= 3;
                case 's33': case 's36': return sum(['main', 'all']) >= STAT_SUM[goal](P, N);
                case 'ct2m2': return cd >= 2 && n('main', N) >= 2;
                case 'ct4m1': return cd >= 4 && n('main', N) >= 1;
                case 'c1m2': return n('crit') >= 1 && n('main', N) >= 2;
                case 'c2': return n('crit') >= 2;
                case 'c2m1': return n('crit') >= 2 && n('main', N) >= 1;
                case 'a20': case 'a33': case 'a36': case 'a39': return sum(['att']) >= AMA_SUM[goal](P, N);
                case 'a2b40': return a[0].k === 'att' && n('att') >= 2 && sum(['att']) >= P + N && n('boss', 40) >= 1;
                case 'a2b': return a[0].k === 'att' && n('att') >= 2 && n('boss') >= 1;
                default: return false;
            }
        };
        let p = 0, kept = 0;
        for (const a of lines[0]) for (const b of lines[1]) for (const c of lines[2]) {
            // ボスは3行そろわない（Upgrade Priority と同じ）
            if (weap && a.k === 'boss' && b.k === 'boss' && c.k === 'boss') continue;
            const q = a.p * b.p * c.p;
            kept += q;
            if (ok([a, b, c])) p += q;
        }
        p = kept > 0 ? p / kept : 0;
        potMemo.set(key, p);
        return p;
    }
    // レアからゴールまでの平均回数（途中まで進むことはないので満額、bi 指定）
    function potRolls(slot, goal, lv) {
        const p = goalChance(slot, goal, lv);
        if (!(p > 0)) return null;
        return { p, rolls: TIER_UP.reduce((a, q) => a + 1 / q, 0) + 1 / p };
    }

    /* ---------- 集計 ---------- */
    function calc(r) {
        const x = info(r), sf = sfApi();
        const hasSf = x.sfLv > 0 && sf;
        const tgt = hasSf ? Math.min(MAX_STAR, Number(r.tgt) || 0) : 0;
        const ms = hasSf && tgt > 0 ? protModes(r, x.sfLv, tgt) : {};
        const sfE = hasSf && tgt > 0 ? sf.expected(x.sfLv, 0, tgt, ms) : { cost: 0, booms: 0 };
        const pr = r.pg ? potRolls(x.slot, r.pg, x.lv) : null;
        const sfPer = sfE.cost, potPer = pr ? pr.rolls * POT_QC : 0;
        // ★・潜在は1行1個（ラダー用も★・潜在を付けるのは1個で、残りは素体＝費用なし）。済のチェックを 0/1 個とみなす
        const lad = x.cat === 'ladder', n = 1;
        const sfN = r.sfDone ? 1 : 0, potN = r.potDone ? 1 : 0;
        const base = lad ? Math.max(0, Math.min(BASE_MAX, Math.round(Number(r.base)) || 0)) : 0;
        const baseGot = Math.min(base, Math.max(0, Number(r.baseGot) || 0));
        const sfOn = hasSf && tgt > 0, potOn = !!pr;
        const sfRem = sfOn ? n - sfN : 0, potRem = potOn ? n - potN : 0;
        const sfAll = n * sfPer, potAll = n * potPer, sfLeft = sfRem * sfPer, potLeft = potRem * potPer;
        return { x, hasSf, tgt, ms, n, sfN, potN, base, baseGot, sfRem, potRem, sfPer, potPer, sfAll, sfLeft, booms: sfE.booms, pr, potAll, potLeft, left: sfLeft + potLeft, all: sfAll + potAll };
    }
    function totals(rows, mps) {
        const t = { left: 0, all: 0, checks: 0, done: 0, cat: {}, frag: 0, fragAll: 0 };
        mps.forEach(({ m, c }) => {
            t.frag += c.fragLeft; t.fragAll += c.fragAll;
            if (m.pg) { t.checks++; if (m.potDone) t.done++; }
            if (!(c.tgt > 0)) return;
            t.left += c.resLeft; t.all += c.resAll;
            const ct = t.cat.mapae || (t.cat.mapae = { left: 0, all: 0 });
            ct.left += c.resLeft; ct.all += c.resAll;
            t.checks++; if (m.done) t.done++;
        });
        rows.forEach(({ r, c }) => {
            t.left += c.left; t.all += c.all;
            if (c.x.checkOnly || c.x.obtain) { t.checks++; if (r.got) t.done++; }
            const k = c.x.cat, ct = t.cat[k] || (t.cat[k] = { left: 0, all: 0 });
            ct.left += c.left; ct.all += c.all;
            if (c.hasSf && c.tgt > 0) { t.checks += c.n; t.done += c.sfN; }
            if (r.pg) { t.checks += c.n; t.done += c.potN; }
            if (c.base > 0) { t.checks += c.base; t.done += c.baseGot; }
        });
        return t;
    }

    /* ---------- 90%の線（残りをまとめて何千回も試す） ---------- */
    function geom(p, u) { return p >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - u) / Math.log(1 - p))); }
    // 返すのは { qc, frag }: 残りの QC と Mapae Fragment が9割の確率で足りる数
    function quantile90(rows, mps) {
        const sf = sfApi();
        const jobs = [];
        rows.forEach(({ r, c }) => {
            for (let i = 0; i < c.sfRem && sf; i++) jobs.push({ t: 'sf', steps: sf.steps(c.x.sfLv, c.tgt, c.ms) });
            for (let i = 0; i < c.potRem && c.pr; i++) jobs.push({ t: 'pot', ps: [...TIER_UP, c.pr.p] });
        });
        mps.forEach(({ c }) => {
            if (c.sfLeft > 0 && sf) jobs.push({ t: 'sf', mapae: true, steps: sf.steps(0, c.tgt, c.ms, 'mapae') });
            if (c.potLeft > 0 && c.pr) jobs.push({ t: 'pot', mapae: true, unit: c.unit, ps: [...TIER_UP, c.pr.p] });
        });
        const key = JSON.stringify([rows.map(({ c }) => [c.sfLeft, c.potLeft, c.x.sfLv, c.tgt, c.ms, c.sfRem, c.potRem]), mps.map(({ c }) => [c.fragLeft, c.tgt, c.ms, c.potLeft, c.unit])]);
        if (simCache.key === key) return simCache.q90;
        if (!jobs.length) { simCache = { key, q90: { qc: 0, frag: 0 } }; return simCache.q90; }
        const restore = sf && sf.mapae ? sf.mapae.restore : 0;
        // 毎回同じ答えになるよう、乱数は固定の種から
        let seed = 1234567;
        const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
        const out = new Float64Array(SIMS), outF = new Float64Array(SIMS);
        for (let i = 0; i < SIMS; i++) {
            let total = 0, frag = 0;
            for (const j of jobs) {
                if (j.t === 'pot') { for (const p of j.ps) { const n = geom(p, rnd()); if (j.mapae) frag += n * j.unit; else total += n * POT_QC; } continue; }
                let s = 0, guard = 0;
                const to = j.steps.length;
                while (s < to && guard++ < 200000) {
                    const p = j.steps[s];
                    if (j.mapae) frag += p.cost; else total += p.cost;
                    const u = rnd();
                    if (u < p.succ) s++;
                    else if (u < p.succ + p.boom) { s = p.rec; if (j.mapae) total += restore; }
                }
            }
            out[i] = total; outF[i] = frag;
        }
        out.sort(); outF.sort();
        const q90 = { qc: out[Math.floor(SIMS * 0.9)], frag: outF[Math.floor(SIMS * 0.9)] };
        simCache = { key, q90 };
        return q90;
    }

    /* ---------- 小物 ---------- */
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Math.round(n || 0).toLocaleString();
    const opts = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const pctFine = (p) => `${(p * 100).toFixed(p < 0.001 ? 3 : p < 0.01 ? 2 : 1)}%`;
    const bar = (p, done) => `<div class="qe-bar"><div style="width:${Math.max(0, Math.min(100, p * 100))}%;${done ? 'background:var(--mm-ok)' : ''}"></div></div>`;
    const icon = (x) => (x.img ? `<span class="qe-ico"><img src="${x.img}" alt="" width="22" height="22" loading="lazy" style="image-rendering:auto"></span>` : x.id ? `<span class="qe-ico"><img src="https://maplestory.io/api/GMS/${x.ver || 255}/item/${x.id}/icon" alt="" width="22" height="22" loading="lazy" onerror="this.style.visibility='hidden'"></span>`
        : `<span class="qe-ico qe-ico-svg"><i data-lucide="${x.slot === 'secondary' ? 'shield' : x.slot === 'emblem' ? 'medal' : 'circle-dashed'}" class="w-4 h-4"></i></span>`);
    const check = (act, id, on, label, dis, text = '済') => `<label class="qt-done ${on ? 'is-on' : ''}" title="${label}"><input type="checkbox" class="checkbox checkbox-xs" data-qt="${act}" data-id="${id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span>${text}</span></label>`;

    /* ---------- 画面 ---------- */
    function gearRowHTML({ r, c }) {
        const x = c.x, id = r.id, lad = x.cat === 'ladder';
        const name = x.free
            ? `<input type="text" maxlength="24" value="${esc(r.name)}" placeholder="名前" data-qt="name" data-id="${id}" class="input input-xs flex-1 min-w-0 font-bold">`
            : `<span class="font-bold truncate min-w-0" title="${esc(x.name)}">${esc(x.name)}</span>`;
        const freeSel = x.free
            ? `<div class="flex gap-1 mt-1"><select data-qt="slot" data-id="${id}" class="select select-xs flex-1 min-w-[5rem]" title="部位（潜在の表）">${opts(FREE_SLOTS, r.slot || 'ring')}</select><select data-qt="lv" data-id="${id}" class="select select-xs w-[5rem] shrink-0 font-mono" title="装備の Lv（★の値段）">${opts(FREE_LV.map((l) => [l, l ? `Lv${l}` : '★なし']), Number(r.lv) || 0)}</select></div>`
            : '';
        const lvCell = x.free ? ''
            : x.lvPick ? `<select data-qt="lv" data-id="${id}" class="select select-xs w-[5.5rem] font-mono shrink-0">${opts(x.lvPick.map((l) => [l, `Lv${l}`]), x.lv)}</select>`
                : `<span class="qe-sub shrink-0">Lv${x.lv}</span>`;
        const gotCell = x.obtain ? `<label class="qt-done ml-auto ${r.got ? 'is-on' : ''}" title="手に入れた"><input type="checkbox" class="checkbox checkbox-xs" data-qt="got" data-id="${id}" ${r.got ? 'checked' : ''}><span>入手</span></label>` : '';
        const sfCell = x.checkOnly
            ? `<div class="qt-pair"><span class="text-[11px] text-base-content/60">★・潜在なし</span>${check('got', id, r.got, '手に入れた', false, '入手')}</div>`
            : c.hasSf
            ? `<div class="qt-pair"><select data-qt="tgt" data-id="${id}" class="select select-xs font-mono w-[4.5rem]">${opts(Array.from({ length: MAX_STAR + 1 }, (_, i) => [i, i ? `${i}★` : '—']), c.tgt)}</select>
                <select data-qt="prot" data-id="${id}" class="select select-xs w-[6.5rem]" title="破壊防止" ${c.tgt > 15 ? '' : 'disabled'}>${opts(PROT, r.prot || 'none')}</select>${check('sfDone', id, r.sfDone, 'スターフォースが終わった', !(c.tgt > 0))}</div>
                <div class="qe-under">${c.tgt > 0 ? (c.sfRem ? `<span>期待値 ${fmt(c.sfPer)}</span>` : '') : ''}</div>`
            : '<div class="qt-pair"><span class="text-[11px] text-base-content/40">★なし</span></div>';
        const potCell = x.checkOnly ? '' : `<div class="qt-pair"><select data-qt="pg" data-id="${id}" class="select select-xs flex-1 min-w-0">${opts([['', 'なし'], ...goalsFor(x.slot).map((g) => [g, goalName(g, x.lv)])], r.pg)}</select>${check('potDone', id, r.potDone, '潜在がゴールに届いた', !r.pg)}</div>
            <div class="qe-under">${r.pg ? (!c.potRem ? '' : c.pr ? `<span title="レジェで1回振って届く確率">1回 ${pctFine(c.pr.p)}</span><span>約 ${fmt(c.pr.rolls)}回</span>` : '<span class="text-warning">この部位では出ない</span>') : ''}</div>`;
        const allDone = c.all > 0 && c.left < 0.5;
        return `<tr>
            <td><div class="qe-name">${icon(x)}${name}${lvCell}${gotCell}</div>${freeSel}${lad ? `<div class="qt-pair mt-1" title="★・潜在を付けない素体を何個持って帰るか（手に入れた数）"><span class="text-[11px] text-base-content/60 w-[2.5rem] shrink-0">素体</span><input type="number" min="0" max="${BASE_MAX}" step="1" value="${c.base}" data-qt="base" data-id="${id}" class="input input-xs w-[3.5rem] font-mono text-right" aria-label="持って帰る素体の数"><span class="text-[11px] text-base-content/60">個</span>${cntSel('baseGot', id, c.baseGot, c.base, !c.base)}</div>` : ''}</td>
            <td>${sfCell}</td>
            <td>${potCell}</td>

            <td class="text-right font-mono qe-num qe-total">${x.checkOnly ? (r.got ? '<span class="text-success text-[11px] font-bold">済</span>' : '<span class="text-base-content/30">—</span>')
                : allDone ? `<span class="text-success font-bold">${fmt(c.all)}</span><div class="qe-under justify-end"><span class="text-success font-bold">済</span></div>`
                : c.all > 0 ? `<b>${fmt(c.all)}</b><div class="qe-under justify-end"><span>済 ${fmt(c.all - c.left)}</span></div>` : '<span class="text-base-content/30">—</span>'}</td>
            <td class="text-right"><button type="button" class="btn btn-xs btn-ghost btn-square text-base-content/40" data-qt="del" data-id="${id}" title="この行を消す" aria-label="この行を消す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button></td>
        </tr>`;
    }
    // ラダー用の素体: n 個のうち何個手に入れたか
    const cntSel = (act, id, cur, n, dis) => `<select data-qt="${act}" data-id="${id}" class="select select-xs w-[5.75rem] font-mono ${n > 0 && cur >= n ? 'text-success' : ''}" title="手に入れた素体の数" ${dis ? 'disabled' : ''}>${opts(Array.from({ length: n + 1 }, (_, i) => [i, `入手${i}/${n}`]), cur)}</select>`;
    function catHTML(cat, rows, t) {
        const mine = rows.filter(({ c }) => c.x.cat === cat.key), ct = t.cat[cat.key] || { left: 0, all: 0 };
        const addOpts = cat.ladder ? [...CATS.filter((c) => !c.ladder).flatMap((c) => c.items.map((it) => [it.k, `${it.name}（${c.name}）`])), ['free', 'その他（名前・部位・Lv を入れる）']]
            : [...cat.items.map((it) => [it.k, it.name]), ...(cat.key === 'etc' ? [['free', 'その他（名前・部位・Lv を入れる）']] : [])];
        const lad = cat.key === 'ladder';
        const addCtl = `<select data-qt="addsel" data-cat="${cat.key}" class="select select-xs w-48">${opts(addOpts, addOpts[0][0])}</select><button type="button" class="btn btn-xs" data-qt="add" data-cat="${cat.key}"><i data-lucide="plus" class="w-3 h-3"></i>足す</button>`;
        return `<section class="mm-sec">
            <div class="mm-sec-h"><h3>${esc(cat.name)}</h3><span>${lad ? `${mine.length} 個・素体 ${mine.reduce((a, { c }) => a + c.base, 0)} 個` : `${mine.length} 個`}</span>
                <div class="mm-sec-r">${addCtl}</div>
                <em>${ct.all > 0 ? `${fmt(ct.all - ct.left)} / ${fmt(ct.all)}` : '—'}</em></div>
            <div class="overflow-x-auto"><table class="table table-xs qe-table qt-rows ${lad ? 'qt-lad' : ''}">
                <colgroup><col><col class="qt-c-sf"><col class="qt-c-pot"><col class="qt-c-left"><col class="qt-c-x"></colgroup>
                <thead><tr><th>装備</th><th>スターフォース（目標・破壊防止）</th><th>潜在のゴール</th><th class="text-right">QC</th><th></th></tr></thead>
                <tbody>${mine.length ? mine.map(gearRowHTML).join('') : `<tr><td colspan="5" class="text-base-content/40 text-[11px]">${lad ? '右上で装備を選んで「足す」と、同じ★・潜在の予備1個と素体の数の行になります' : '—'}</td></tr>`}</tbody>
            </table></div>
        </section>`;
    }
    // 22★から 23・24・25★にするのに壊れる回数＝要る素体の数（bi 指定の前提: 22★までは破壊防止で壊さない）。
    // 壊れたら素体で戻して 22★まで上げ直し、また 22★から叩く。1回の挑戦（22★から目標まで壊れずに届く）の確率 q で、
    // 壊れる回数は幾何分布: 期待値 (1−q)/q、90%の線は 1−(1−q)^(k+1) ≥ 0.9 になる最小の k。スターキャッチ ×1.05 を入れる。
    // シャイニングスターフォース前提（bi 指定）だが、破壊30%減は21★まで（masonym.dev「to 21 stars」）なので 22★からの確率は変えない
    function spareNeed(to) {
        const sf = sfApi(); if (!sf || !sf.rate) return null;
        let q = 1;
        for (let s = SPARE_FROM; s < to; s++) {
            const r = sf.rate(s); if (!r) return null;
            const succ = Math.min(1, r[0] * 1.05), rest = 1 - succ, pm = r[1], pb = r[2];
            const boom = pm + pb > 0 ? pb / (pm + pb) * rest : 0;
            q *= succ / (succ + boom);
        }
        const exp = (1 - q) / q;
        const k90 = Math.max(0, Math.ceil(Math.log(0.1) / Math.log(1 - q) - 1 - 1e-9));
        return { q, exp, k90 };
    }
    function spareHTML() {
        const rows = SPARE_TO.map((to) => {
            const s = spareNeed(to);
            return `<tr><td class="font-bold">${SPARE_FROM}★ → ${to}★</td>
                <td class="text-right font-mono" title="22★から壊れずに届く確率">${s ? pctFine(s.q) : '—'}</td>
                <td class="text-right font-mono font-bold text-white">${s ? s.exp.toFixed(1) : '—'}</td>
                <td class="text-right font-mono font-bold text-white">${s ? fmt(s.k90) : '—'}</td></tr>`;
        }).join('');
        return `<section class="mm-sec">
            <div class="mm-sec-h"><h3>要る素体の目安</h3><span>22★から・参考</span></div>
            <table class="table table-xs qe-table">
                <thead><tr><th>目標</th><th class="text-right">壊れずに届く</th><th class="text-right">期待値</th><th class="text-right">90%の線</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
            <p class="text-[11px] text-base-content/50 mt-2">22★までは破壊防止で壊さず、壊れたら素体で戻して22★から叩き直す前提の、壊れる回数（＝素体の数）。シャイニングスターフォース・スターキャッチあり（シャイニングの破壊30%減は21★までなので、22★からの数字は変わりません）。</p>
        </section>`;
    }
    const pct1 = (p) => `${(Math.floor(p * 1000) / 10).toFixed(1)}%`;
    const leapDays = () => Math.max(0, Math.ceil((LEAP_AT - Date.now()) / 86400000));
    function summaryHTML(t, q90) {
        const done = t.all - t.left, pct = t.all > 0 ? done / t.all : 0, fin = t.all > 0 && t.left < 0.5;
        const catRows = [...CATS, ...(t.cat.mapae ? [{ key: 'mapae', name: 'Mapae 復元' }] : [])].map((c) => {
            const ct = t.cat[c.key] || { left: 0, all: 0 }, p = ct.all > 0 ? (ct.all - ct.left) / ct.all : 0, f = ct.all > 0 && ct.left < 0.5;
            return `<tr><td class="whitespace-nowrap w-0 pr-2">${esc(c.name)}</td><td>${bar(p, f)}</td>
                <td class="text-right font-mono text-[11px] text-base-content/60 w-0 whitespace-nowrap">${ct.all > 0 ? `${fmt(ct.all - ct.left)} / ${fmt(ct.all)}` : ''}</td>
                <td class="text-right font-mono font-bold w-0 whitespace-nowrap ${f ? 'text-success' : 'text-white'}">${ct.all > 0 ? `${Math.floor(p * 100)}%` : '—'}</td></tr>`;
        }).join('');
        return `<section class="mm-sec">
                <div class="mm-sec-h"><h3>QC</h3><span>済んだ分 / 必要な全体（期待値）</span><em>${t.done}/${t.checks} 済</em></div>
                <div class="flex items-end justify-between gap-3 flex-wrap">
                    <span class="font-mono leading-none"><b class="text-[22px] font-black ${fin ? 'text-success' : 'text-white'}">${fmt(done)}</b><span class="text-[13px] text-base-content/60"> / ${fmt(t.all)}</span></span>
                    <span class="font-mono font-black text-[22px] leading-none ${fin ? 'text-success' : 'text-white'}">${t.all > 0 ? pct1(pct) : '—'}</span></div>
                <div class="qe-bar qe-bar-lg"><div style="width:${Math.min(100, pct * 100)}%;${fin ? 'background:var(--mm-ok)' : ''}"></div></div>
                <table class="table table-xs qe-table"><tbody>
                    <tr><td>残り（期待値）</td><td class="text-right font-mono font-bold text-white">${t.left > 0 ? fmt(t.left) : '—'}</td></tr>
                    <tr><td title="残りの★と潜在をまとめて何千回も試し、9割がこの数で終わる">残りが90%の確率で足りる</td><td class="text-right font-mono font-bold text-white">${t.left > 0 ? fmt(q90.qc) : '—'}</td></tr>
                    <tr><td title="2027年3月9日 23:59 UTC に全員が World Leap ゾーンへ移される">World Leap まで</td><td class="text-right font-mono">${leapDays()} 日</td></tr>
                </tbody></table>
                <table class="table table-xs qe-table"><tbody>${catRows}</tbody></table>
            </section>
            ${t.fragAll > 0 ? `<section class="mm-sec">
                <div class="mm-sec-h"><h3>Mapae Fragment</h3><span>済んだ分 / 必要な全体（期待値）</span></div>
                <div class="flex items-end justify-between gap-3 flex-wrap">
                    <span class="font-mono leading-none"><b class="text-[18px] font-black ${t.frag < 0.5 ? 'text-success' : 'text-white'}">${fmt(t.fragAll - t.frag)}</b><span class="text-[13px] text-base-content/60"> / ${fmt(t.fragAll)}</span></span>
                    <span class="font-mono font-black text-[18px] leading-none ${t.frag < 0.5 ? 'text-success' : 'text-white'}">${pct1((t.fragAll - t.frag) / t.fragAll)}</span></div>
                <div class="qe-bar qe-bar-lg"><div style="width:${Math.min(100, (t.fragAll - t.frag) / t.fragAll * 100)}%;${t.frag < 0.5 ? 'background:var(--mm-ok)' : ''}"></div></div>
                <table class="table table-xs qe-table"><tbody>
                    <tr><td>残り（期待値）</td><td class="text-right font-mono font-bold text-white">${t.frag > 0 ? fmt(t.frag) : '—'}</td></tr>
                    <tr><td>残りが90%の確率で足りる</td><td class="text-right font-mono font-bold text-white">${t.frag > 0 ? fmt(q90.frag) : '—'}</td></tr>
                </tbody></table>
            </section>` : ''}`;
    }
    function mapaeHTML(mps, t) {
        const sf = sfApi(), max = sf && sf.mapae ? sf.mapae.max : MAX_STAR;
        const rows = mps.map(({ m, c }) => {
            const allDone = c.fragAll > 0 && c.fragLeft < 0.5;
            return `<tr>
                <td><div class="qe-name">${MAPAE_ICON}<span class="font-bold truncate">Inspector's Mapae</span><span class="qe-sub shrink-0">Lv${sf && sf.mapae ? sf.mapae.lv : 160}</span></div></td>
                <td><div class="qt-pair"><select data-qt="mp-tgt" data-id="${m.id}" class="select select-xs font-mono w-[4.5rem]">${opts(Array.from({ length: max + 1 }, (_, i) => [i, i ? `${i}★` : '—']), c.tgt)}</select>
                    <select data-qt="mp-prot" data-id="${m.id}" class="select select-xs w-[6.5rem]" title="破壊防止" ${c.tgt > 15 ? '' : 'disabled'}>${opts(PROT, m.prot || 'none')}</select>${check('mp-done', m.id, m.done, 'Mapae の★が終わった', !(c.tgt > 0))}</div>
                    <div class="qe-under">${c.tgt > 0 ? (m.done ? '' : `<span>欠片 ${fmt(c.sfAll)}</span><span>破壊 約${(c.resAll / (sf.mapae.restore || 1)).toFixed(1)}回</span>`) : ''}</div></td>
                <td><div class="qt-pair"><select data-qt="mp-pg" data-id="${m.id}" class="select select-xs flex-1 min-w-0">${opts([['', 'なし'], ...goalsFor('heart').map((g) => [g, goalName(g, 160)])], m.pg || '')}</select>${check('mp-potDone', m.id, m.potDone, 'Mapae の潜在がゴールに届いた', !m.pg)}</div>
                    <div class="qe-under">${m.pg && !m.potDone && c.pr ? `<span>1回 ${pctFine(c.pr.p)}</span><span>約 ${fmt(c.pr.rolls)}回</span>` : ''}</div></td>
                <td class="text-right font-mono qe-num qe-total">${c.resAll > 0.5 ? `${allDone ? `<span class="text-success font-bold">${fmt(c.resAll)}</span>` : `<b>${fmt(c.resAll)}</b>`}<div class="qe-under justify-end"><span>復元</span></div>` : '<span class="text-base-content/30">—</span>'}</td>
                <td class="text-right font-mono qe-num qe-total">${c.fragAll > 0 ? `${allDone ? `<span class="text-success font-bold">${fmt(c.fragAll)}</span><div class="qe-under justify-end"><span class="text-success font-bold">済</span></div>` : `<b>${fmt(c.fragAll)}</b>`}` : '<span class="text-base-content/30">—</span>'}</td>
                <td class="text-right"><button type="button" class="btn btn-xs btn-ghost btn-square text-base-content/40" data-qt="mp-del" data-id="${m.id}" title="この行を消す" aria-label="この行を消す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button></td>
            </tr>`;
        }).join('');
        return `<section class="mm-sec">
            <div class="mm-sec-h"><h3>Inspector's Mapae</h3><span>★と潜在は Mapae Fragment・破壊したら復元に QC</span>
                <div class="mm-sec-r"><label class="flex items-center gap-1 text-[11px] text-base-content/60" title="Mapae の潜在1回に使う欠片（分からないので仮に2。ゲームで確かめて直してください）">潜在1回<input type="number" min="0" max="999" step="1" value="${Number(st.mapaePot) || 0}" data-qt="mp-unit" class="input input-xs w-[3.5rem] font-mono text-right">欠片</label><button type="button" class="btn btn-xs" data-qt="mp-add"><i data-lucide="plus" class="w-3 h-3"></i>足す</button></div>
                <em>${t.fragAll > 0 ? `${fmt(t.fragAll - t.frag)} / ${fmt(t.fragAll)} 欠片` : '—'}</em></div>
            <div class="overflow-x-auto"><table class="table table-xs qe-table qt-rows qt-mp">
                <colgroup><col><col class="qt-c-sf"><col class="qt-c-pot"><col class="qt-c-left"><col class="qt-c-left"><col class="qt-c-x"></colgroup>
                <thead><tr><th>装備</th><th>スターフォース（目標・破壊防止）</th><th>潜在のゴール</th><th class="text-right">QC</th><th class="text-right">欠片</th><th></th></tr></thead>
                <tbody>${rows || '<tr><td colspan="6" class="text-base-content/40 text-[11px]">—</td></tr>'}</tbody>
            </table></div>
        </section>`;
    }
    function hexaHTML() {
        const hx = window.quanahHexa && quanahHexa.chars ? quanahHexa : null;
        const list = hx ? hx.chars() : [];
        const ready = hx && hx.ready && hx.ready();
        const rows = st.hexa.map((h) => {
            const pr = ready && h.char ? hx.progress(h.char) : null;
            const charOpts = [['', 'キャラを選ぶ'], ...list.map((c) => [String(c.id), c.name || `#${c.id}`])];
            const now = pr ? `<span title="6th Job タブの HEXA と同じ数え方（全スキル Lv30 を100%）">HEXA ${pr.pct.toFixed(1)}%</span>${pr.lastDate ? `<span>記録 ${esc(pr.lastDate.slice(5).replace('-', '/'))}</span>` : pr.pct > 0 ? '' : '<span>記録なし</span>'}` : '';
            return `<tr>
                <td><select data-qt="hexa-char" data-id="${h.id}" class="select select-xs w-full">${opts(charOpts, h.char || '')}</select>
                    <div class="qe-under">${now}</div></td>
                <td class="w-0"><select data-qt="hexa-goal" data-id="${h.id}" class="select select-xs w-[9rem]">${opts(HEXA_GOALS, h.goal)}</select>
                    ${h.goal === 'free' ? `<input type="text" maxlength="40" value="${esc(h.note)}" placeholder="例: Origin Lv30" data-qt="hexa-note" data-id="${h.id}" class="input input-xs w-[9rem] mt-1">` : ''}</td>
                <td class="w-0">${check('hexa-done', h.id, h.done, '6次の目標まで終わった')}</td>
                <td class="w-0"><button type="button" class="btn btn-xs btn-ghost btn-square text-base-content/40" data-qt="hexa-del" data-id="${h.id}" title="この行を消す" aria-label="この行を消す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button></td>
            </tr>`;
        }).join('');
        const done = st.hexa.filter((h) => h.done).length;
        return `<section class="mm-sec">
            <div class="mm-sec-h"><h3>6次進捗</h3><div class="mm-sec-r"><button type="button" class="btn btn-xs btn-ghost" data-qt="to-hexa">6th Job を開く</button><button type="button" class="btn btn-xs" data-qt="hexa-add"><i data-lucide="plus" class="w-3 h-3"></i>足す</button></div><em>${st.hexa.length ? `${done}/${st.hexa.length} 済` : '—'}</em></div>
            <table class="table table-xs qe-table"><tbody>${rows || '<tr><td class="text-base-content/40 text-[11px]">—</td></tr>'}</tbody></table>
        </section>`;
    }
    function famHTML() {
        const rows = st.fam.map((f) => `<tr>
                <td><input type="text" maxlength="24" value="${esc(f.name)}" placeholder="ファミリアの名前" data-qt="fam-name" data-id="${f.id}" class="input input-xs w-full"></td>
                <td class="w-0"><select data-qt="fam-goal" data-id="${f.id}" class="select select-xs w-[6.5rem]">${opts(FAM_GOALS, f.goal)}</select></td>
                <td class="w-0">${check('fam-done', f.id, f.done, 'このファミリアが目標に届いた')}</td>
                <td class="w-0"><button type="button" class="btn btn-xs btn-ghost btn-square text-base-content/40" data-qt="fam-del" data-id="${f.id}" title="この行を消す" aria-label="この行を消す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button></td>
            </tr>`).join('');
        const done = st.fam.filter((f) => f.done).length;
        return `<section class="mm-sec">
            <div class="mm-sec-h"><h3>ファミリア</h3><span>費用は数えない</span><div class="mm-sec-r"><button type="button" class="btn btn-xs" data-qt="fam-add"><i data-lucide="plus" class="w-3 h-3"></i>足す</button></div><em>${st.fam.length ? `${done}/${st.fam.length} 済` : '—'}</em></div>
            <table class="table table-xs qe-table"><tbody>${rows || '<tr><td class="text-base-content/40 text-[11px]">—</td></tr>'}</tbody></table>
        </section>`;
    }
    function dropNames() {
        const out = [];
        st.gear.forEach((r) => {
            if (r.cat === 'ladder') return;
            const x = info(r);
            if (x && x.slot === 'ring' && x.name && !out.some((o) => o.name === x.name)) out.push(x);
        });
        return out;
    }
    function dropHTML() {
        const d = st.drop;
        const sum = (k) => d.rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
        const meso = sum('meso'), item = sum('item');
        const line = (label, have, goal, k) => {
            const p = goal > 0 ? have / goal : 0, ok = goal > 0 && have >= goal;
            return `<tr><td class="whitespace-nowrap w-0 pr-2">${label}</td><td>${bar(p, ok)}</td>
                <td class="text-right font-mono font-bold w-0 whitespace-nowrap ${ok ? 'text-success' : 'text-white'}">${have}%</td>
                <td class="w-0 whitespace-nowrap"><span class="flex items-center gap-1 text-[11px] text-base-content/60">/<input type="number" min="0" max="500" step="10" value="${goal}" data-qt="drop-goal" data-k="${k}" class="input input-xs w-[4.5rem] font-mono text-right">%</span></td></tr>`;
        };
        // 選べるのは持って帰るリストに入れたアクセ（ラダー用は除く）。ほかの物は「その他」で名前を書く（bi 指定）
        const items = dropNames(), names = items.map((x) => x.name);
        const rows = d.rows.map((r) => {
            const other = r.other || (r.name && !names.includes(r.name));
            // 選んだ装備のアイコン（bi 指定）。その他・未選択は空の丸
            const it = !other && items.find((x) => x.name === r.name);
            const ico = icon(it || { slot: 'ring' });
            const sel = `<select data-qt="drop-pick" data-id="${r.id}" class="select select-xs ${other ? 'w-[9rem] shrink-0' : 'w-full'}">${opts([['', '選ぶ'], ...names.map((n) => [n, n]), ['__other', 'その他']], other ? '__other' : r.name)}</select>`;
            const txt = other ? `<input type="text" maxlength="32" value="${esc(r.name)}" placeholder="装備の名前" data-qt="drop-name" data-id="${r.id}" class="input input-xs flex-1 min-w-0">` : '';
            return `<tr>
                <td><div class="flex items-center gap-1.5">${ico}${sel}${txt}</div></td>
                <td class="w-0"><select data-qt="drop-meso" data-id="${r.id}" class="select select-xs w-[5rem] font-mono" title="メル確">${opts(PCT_OPTS.map((v) => [v, v ? `${v}%` : '—']), Number(r.meso) || 0)}</select></td>
                <td class="w-0"><select data-qt="drop-item" data-id="${r.id}" class="select select-xs w-[5rem] font-mono" title="ドロ">${opts(PCT_OPTS.map((v) => [v, v ? `${v}%` : '—']), Number(r.item) || 0)}</select></td>
                <td class="w-0"><button type="button" class="btn btn-xs btn-ghost btn-square text-base-content/40" data-qt="drop-del" data-id="${r.id}" title="この行を消す" aria-label="この行を消す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button></td>
            </tr>`;
        }).join('');
        return `<section class="mm-sec">
            <div class="mm-sec-h"><h3>ドロップ装備</h3><span>持っているアクセで埋める</span><div class="mm-sec-r"><button type="button" class="btn btn-xs" data-qt="drop-add"><i data-lucide="plus" class="w-3 h-3"></i>足す</button></div></div>
            <table class="table table-xs qe-table"><tbody>${line('メル確', meso, Number(d.meso) || 0, 'meso')}${line('ドロ', item, Number(d.item) || 0, 'item')}</tbody></table>
            <table class="table table-xs qe-table">
                <thead><tr><th>アクセ</th><th>メル確</th><th>ドロ</th><th></th></tr></thead>
                <tbody>${rows || '<tr><td colspan="4" class="text-base-content/40 text-[11px]">—</td></tr>'}</tbody>
            </table>
        </section>`;
    }
    function html() {
        const rows = st.gear.map((r) => ({ r, c: calc(r) }));
        const mps = st.mapae.map((m) => ({ m, c: calcMapae(m) }));
        const t = totals(rows, mps), q90 = quantile90(rows, mps);
        heads(t, q90);
        // 装備は縦に長いので区分でも分ける（bi 指定）: Eternal・漆黒・黎明・武器・補助武器・その他・Mapae。ボタンに区分の進み%
        const catPct = (ct) => (ct && ct.all > 0 ? ` <small>${Math.floor((ct.all - ct.left) / ct.all * 100)}%</small>` : '');
        const catSeg = st.view === 'gear' ? `<span class="mm-seg is-xs">${CATS.filter((c) => c.key !== 'ladder').map((c) => `<button type="button" aria-pressed="${st.cat === c.key}" data-qt="cat" data-v="${c.key}">${esc(c.name)}${catPct(t.cat[c.key])}</button>`).join('')}<button type="button" aria-pressed="${st.cat === 'mapae'}" data-qt="cat" data-v="mapae">Mapae${t.fragAll > 0 ? ` <small>${Math.floor((t.fragAll - t.frag) / t.fragAll * 100)}%</small>` : ''}</button></span>` : '';
        const views = `<div class="mm-sec qt-views"><div class="flex flex-wrap items-center gap-x-4 gap-y-2"><span class="mm-seg is-xs">${VIEWS.map(([k, n]) => `<button type="button" aria-pressed="${st.view === k}" data-qt="view" data-v="${k}">${n}</button>`).join('')}</span>${catSeg}</div></div>`;
        if (st.view === 'drop') return `<div class="mm-face qt-narrow">${views}${dropHTML()}</div>`;
        if (st.view === 'other') return `<div class="mm-face qt-narrow">${views}${hexaHTML()}${famHTML()}</div>`;
        if (st.view === 'dash') return `<div class="qt-grid">
            <div class="mm-face min-w-0">${views}${dashHTML(rows, mps)}</div>
            <div class="qt-side min-w-0"><div class="mm-face">${summaryHTML(t, q90)}</div></div>
        </div>`;
        // ラダー用は右に「23〜25★に要る素体」の参考表（bi 指定）、その下にいつもの QC
        if (st.view === 'ladder') return `<div class="qt-grid">
            <div class="mm-face min-w-0">${views}${catHTML(CATS.find((c) => c.key === 'ladder'), rows, t)}</div>
            <div class="qt-side min-w-0"><div class="mm-face">${spareHTML()}${summaryHTML(t, q90)}</div></div>
        </div>`;
        const body = st.cat === 'mapae' ? mapaeHTML(mps, t) : catHTML(CATS.find((c) => c.key === st.cat && c.key !== 'ladder') || CATS[0], rows, t);
        return `<div class="qt-grid">
            <div class="mm-face min-w-0">${views}${body}</div>
            <div class="qt-side min-w-0"><div class="mm-face">${summaryHTML(t, q90)}</div></div>
        </div>`;
    }
    /* ---------- まとめ: 終わっていないものを全部（bi 指定）。行を押すとその区分のタブへ ---------- */
    function dashHTML(rows, mps) {
        const tag = (txt, title) => `<span class="qt-tag" ${title ? `title="${esc(title)}"` : ''}>${txt}</span>`;
        const catName = (k) => (CATS.find((c) => c.key === k) || { name: '' }).name;
        const gear = [];
        rows.forEach(({ r, c }) => {
            const x = c.x, left = [];
            if ((x.obtain || x.checkOnly) && !r.got) left.push(tag('入手'));
            if (c.sfRem > 0) left.push(tag(`★${c.tgt}`, `期待値 ${fmt(c.sfPer)} QC`));
            if (c.potRem > 0) left.push(tag(`潜在 ${esc(goalName(r.pg, x.lv))}`, c.pr ? `約${fmt(c.pr.rolls)}回` : ''));
            if (c.base > c.baseGot) left.push(tag(`素体 あと${c.base - c.baseGot}個`));
            if (!left.length) return;
            const v = x.cat === 'ladder' ? 'ladder' : 'gear';
            gear.push(`<tr class="qe-row" data-qt-jump="${v}" data-cat="${x.cat}">
                <td><div class="qe-name">${icon(x)}<span class="font-bold truncate">${esc(x.name || '（名前なし）')}</span><span class="qe-sub shrink-0">${esc(catName(x.cat))}</span></div></td>
                <td><div class="flex flex-wrap gap-1">${left.join('')}</div></td>
                <td class="text-right font-mono qe-num qe-total">${c.left > 0 ? `<b>${fmt(c.left)}</b>` : ''}</td></tr>`);
        });
        mps.forEach(({ m, c }) => {
            const ml = [];
            if (c.tgt > 0 && !m.done) ml.push(tag(`★${c.tgt}`));
            if (m.pg && !m.potDone) ml.push(tag(`潜在 ${esc(goalName(m.pg, 160))}`));
            if (!ml.length) return;
            gear.push(`<tr class="qe-row" data-qt-jump="gear" data-cat="mapae">
                <td><div class="qe-name">${MAPAE_ICON}<span class="font-bold truncate">Inspector's Mapae</span><span class="qe-sub shrink-0">Mapae</span></div></td>
                <td><div class="flex flex-wrap gap-1">${ml.join('')}</div></td>
                <td class="text-right font-mono qe-num qe-total"><b>${fmt(c.fragLeft)}</b><span class="qe-u">欠片</span></td></tr>`);
        });
        const hx = window.quanahHexa && quanahHexa.chars ? quanahHexa : null;
        const chars = hx ? hx.chars() : [];
        const ready = hx && hx.ready && hx.ready();
        const other = [];
        st.hexa.filter((h) => !h.done).forEach((h) => {
            const ch = chars.find((c) => String(c.id) === String(h.char)), pr = ready && h.char ? hx.progress(h.char) : null;
            const goal = h.goal === 'free' ? (h.note || '自分で決める') : (HEXA_GOALS.find(([k]) => k === h.goal) || ['', ''])[1];
            other.push(`<tr class="qe-row" data-qt-jump="other"><td><span class="font-bold">6次</span> <span class="qe-sub">${esc(ch ? ch.name : 'キャラ未選択')}</span></td><td><div class="flex flex-wrap gap-1">${tag(esc(goal))}</div></td><td class="text-right font-mono text-[11px] text-base-content/60">${pr ? `HEXA ${pr.pct.toFixed(1)}%` : ''}</td></tr>`);
        });
        st.fam.filter((f) => !f.done).forEach((f) => {
            other.push(`<tr class="qe-row" data-qt-jump="other"><td><span class="font-bold">ファミリア</span> <span class="qe-sub">${esc(f.name || '（名前なし）')}</span></td><td><div class="flex flex-wrap gap-1">${tag((FAM_GOALS.find(([k]) => k === f.goal) || ['', ''])[1])}</div></td><td></td></tr>`);
        });
        const sum = (k) => st.drop.rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
        [['meso', 'メル確'], ['item', 'ドロ']].forEach(([k, n]) => {
            const have = sum(k), goal = Number(st.drop[k]) || 0;
            if (goal > 0 && have < goal) other.push(`<tr class="qe-row" data-qt-jump="drop"><td><span class="font-bold">ドロ装備</span> <span class="qe-sub">${n}</span></td><td><div class="flex flex-wrap gap-1">${tag(`あと ${goal - have}%`)}</div></td><td class="text-right font-mono text-[11px] text-base-content/60">${have}% / ${goal}%</td></tr>`);
        });
        const table = (head, list, empty) => `<table class="table table-xs qe-table qt-dash">
                <colgroup><col class="qt-d-name"><col><col class="qt-c-left"></colgroup>
                <thead><tr>${head}</tr></thead>
                <tbody>${list.length ? list.join('') : `<tr><td colspan="3" class="text-base-content/40 text-[11px]">${empty}</td></tr>`}</tbody></table>`;
        return `<section class="mm-sec">
                <div class="mm-sec-h"><h3>装備</h3><span>終わっていないもの・行を押すとその区分へ</span><em>${gear.length} 個</em></div>
                ${table('<th>装備</th><th>残っていること</th><th class="text-right">残りQC</th>', gear, '全部終わりました')}
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>6次・ファミリア・ドロ装備</h3><span>終わっていないもの</span><em>${other.length} 件</em></div>
                ${table('<th>項目</th><th>目標</th><th class="text-right">今</th>', other, '全部終わりました')}
            </section>`;
    }
    function heads(t, q90) {
        if (!window.mmUI || !mmUI.headline) return;
        if (st.view === 'drop') {
            const sum = (k) => st.drop.rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
            mmUI.headline('quanah', [{ label: 'メル確', value: `${sum('meso')}%`, sub: `/ ${Number(st.drop.meso) || 0}%` }, { label: 'ドロ', value: `${sum('item')}%`, sub: `/ ${Number(st.drop.item) || 0}%` }]);
            return;
        }
        if (st.view === 'other') {
            const n = (l) => `${l.filter((x) => x.done).length}/${l.length}`;
            mmUI.headline('quanah', [{ label: '6次', value: n(st.hexa) }, { label: 'ファミリア', value: n(st.fam) }]);
            return;
        }
        const pct = t.all > 0 ? (t.all - t.left) / t.all : 0;
        mmUI.headline('quanah', [
            // タブが多くヘッダーの右は狭いので、済/全体の数は右の「QC」の欄に任せて％だけ
            { label: 'QC', value: t.all > 0 ? pct1(pct) : '—', title: t.all > 0 ? `済んだ分 ${fmt(t.all - t.left)} / 必要な全体 ${fmt(t.all)}（期待値）` : '' },
            { label: 'World Leap まで', value: `${leapDays()}日`, title: '2027年3月9日' },
        ]);
    }

    function mount(el) {
        root = el || root; if (!root) return;
        load();
        const main = root.closest('main'), y = main ? main.scrollTop : 0;
        root.innerHTML = `<div class="lg-root">${html()}</div>`;
        if (window.lucide) lucide.createIcons();
        if (main) main.scrollTop = y;
        // 6次の欄の HEXA % は HEXA のデータ（hexa_*.js）が要る。キャラを選んだ行があれば裏で読んで描き直す
        const hx = window.quanahHexa;
        if (hx && hx.ensureDeps && !hx.ready() && st.hexa.some((h) => h.char)) hx.ensureDeps().then(() => { if (active && root && root.isConnected) mount(); }).catch(() => {});
    }
    function setActive(on) { active = on; }

    /* ---------- 操作 ---------- */
    const byId = (list, id) => list.find((r) => String(r.id) === String(id));
    function onChange(el) {
        const a = el.dataset.qt, v = el.value, id = el.dataset.id;
        const g = byId(st.gear, id);
        if (a === 'tgt' && g) { g.tgt = Number(v) || 0; if (!g.tgt) g.sfDone = false; }
        else if (a === 'prot' && g) g.prot = v;
        else if (a === 'pg' && g) { g.pg = v; if (!v) g.potDone = false; }
        else if (a === 'sfDone' && g) g.sfDone = el.checked;
        else if (a === 'potDone' && g) g.potDone = el.checked;
        else if (a === 'name' && g) g.name = v.slice(0, 24);
        else if (a === 'slot' && g) { g.slot = v; if (!goalsFor(v).includes(g.pg)) g.pg = defaultGoal(v); }
        else if (a === 'lv' && g) g.lv = Number(v) || 0;
        else if (a === 'got' && g) g.got = el.checked;
        else if (a === 'base' && g) { g.base = Math.max(0, Math.min(BASE_MAX, Math.round(Number(v)) || 0)); g.baseGot = Math.min(g.baseGot || 0, g.base); }
        else if (a === 'baseGot' && g) g.baseGot = Number(v) || 0;
        else if (a === 'mp-tgt') { const m = byId(st.mapae, id); if (m) { m.tgt = Number(v) || 0; if (!m.tgt) m.done = false; } }
        else if (a === 'mp-prot') { const m = byId(st.mapae, id); if (m) m.prot = v; }
        else if (a === 'mp-done') { const m = byId(st.mapae, id); if (m) m.done = el.checked; }
        else if (a === 'mp-pg') { const m = byId(st.mapae, id); if (m) { m.pg = v; if (!v) m.potDone = false; } }
        else if (a === 'mp-potDone') { const m = byId(st.mapae, id); if (m) m.potDone = el.checked; }
        else if (a === 'mp-unit') st.mapaePot = Math.max(0, Math.min(999, Math.round(Number(v)) || 0));
        else if (a === 'hexa-char') { const h = byId(st.hexa, id); if (h) h.char = v; }
        else if (a === 'hexa-goal') { const h = byId(st.hexa, id); if (h) h.goal = v; }
        else if (a === 'hexa-note') { const h = byId(st.hexa, id); if (h) h.note = v.slice(0, 40); save(); return; }
        else if (a === 'hexa-done') { const h = byId(st.hexa, id); if (h) h.done = el.checked; }
        else if (a === 'fam-name') { const f = byId(st.fam, id); if (f) f.name = v.slice(0, 24); save(); return; }
        else if (a === 'fam-goal') { const f = byId(st.fam, id); if (f) f.goal = v; }
        else if (a === 'fam-done') { const f = byId(st.fam, id); if (f) f.done = el.checked; }
        else if (a === 'drop-pick') { const r = byId(st.drop.rows, id); if (r) { r.other = v === '__other'; r.name = r.other ? '' : v; } }
        else if (a === 'drop-name') { const r = byId(st.drop.rows, id); if (r) r.name = v.slice(0, 32); save(); return; }
        else if (a === 'drop-meso' || a === 'drop-item') { const r = byId(st.drop.rows, id); if (r) r[a === 'drop-meso' ? 'meso' : 'item'] = Number(v) || 0; }
        else if (a === 'drop-goal') st.drop[el.dataset.k] = Math.max(0, Math.min(500, Math.round(Number(v)) || 0));
        else return;
        save(); mount();
    }
    function removeWithUndo(list, id, what) {
        const at = list.findIndex((r) => String(r.id) === String(id)); if (at < 0) return;
        const [gone] = list.splice(at, 1);
        save(); mount();
        if (window.mmUI && mmUI.toast) mmUI.toast(`${what}を消しました`, { undo: () => { list.splice(Math.min(at, list.length), 0, gone); save(); if (active) mount(); } });
    }
    function onClick(el) {
        const a = el.dataset.qt;
        if (a === 'add') {
            const cat = el.dataset.cat, sel = root.querySelector(`[data-qt="addsel"][data-cat="${cat}"]`), k = sel ? sel.value : '';
            const ladExtra = cat === 'ladder' ? { cat: 'ladder', base: 2, baseGot: 0 } : {};
            if (k === 'free') st.gear.push({ id: nextId++, k: 'free', cat: cat === 'ladder' ? 'ladder' : 'etc', name: '', slot: 'ring', lv: 200, tgt: MAX_STAR, sfDone: false, pg: 's33', potDone: false, prot: 'none', ...ladExtra });
            else if (ITEM[k]) {
                // 同じ区分の最後の行のすぐ後ろに足す
                const last = st.gear.map((r) => info(r).cat).lastIndexOf(cat);
                st.gear.splice(last < 0 ? st.gear.length : last + 1, 0, { ...gearRow(k, nextId++), ...ladExtra });
            } else return;
        } else if (a === 'del') { const g = byId(st.gear, el.dataset.id); removeWithUndo(st.gear, el.dataset.id, `${g ? info(g).name || '装備' : '装備'} の行`); return; }
        else if (a === 'mp-add') st.mapae.push({ id: nextId++, tgt: MAX_STAR, prot: 'none', done: false, pg: 's33', potDone: false });
        else if (a === 'mp-del') { removeWithUndo(st.mapae, el.dataset.id, 'Mapae の行'); return; }
        else if (a === 'hexa-add') st.hexa.push({ id: nextId++, char: '', goal: 'map', note: '', done: false });
        else if (a === 'hexa-del') { removeWithUndo(st.hexa, el.dataset.id, '6次の行'); return; }
        else if (a === 'fam-add') st.fam.push({ id: nextId++, name: '', goal: 'boss', done: false });
        else if (a === 'fam-del') { removeWithUndo(st.fam, el.dataset.id, 'ファミリアの行'); return; }
        else if (a === 'drop-add') st.drop.rows.push({ id: nextId++, name: '', meso: 0, item: 0 });
        else if (a === 'drop-del') { removeWithUndo(st.drop.rows, el.dataset.id, 'アクセの行'); return; }
        else if (a === 'cat') { st.cat = el.dataset.v; }
        else if (a === 'view') { st.view = VIEWS.some(([k]) => k === el.dataset.v) ? el.dataset.v : 'gear'; }
        else if (a === 'to-hexa') { if (typeof libaeGear !== 'undefined') libaeGear.setTab('hexa'); return; }
        else return;
        save(); mount();
    }
    function bind(el) {
        el.addEventListener('change', (ev) => { const t = ev.target; if (active && t.dataset && t.dataset.qt) onChange(t); });
        el.addEventListener('click', (ev) => {
            if (!active || !ev.target.closest) return;
            const t = ev.target.closest('button[data-qt]');
            if (t && el.contains(t)) { onClick(t); return; }
            const j = ev.target.closest('tr[data-qt-jump]');
            if (j && el.contains(j)) { st.view = j.dataset.qtJump; if (j.dataset.cat && j.dataset.qtJump === 'gear') st.cat = j.dataset.cat; save(); mount(); }
        });
    }

    return { mount, setActive, bind, goalChance, potRolls, quantile90, calc: (r) => { load(); return calc(r); } };
})();
window.quanahTakehome = quanahTakehome;
