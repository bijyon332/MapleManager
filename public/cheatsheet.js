/* =========================================================
 *  Cheat Sheet
 *  調べればすぐ出るけど一覧がない数値の早見表（GMS基準）。
 *  入力は無く、表を描くだけ。1画面に収まる密度を優先している。
 *  数値の出典は SOURCES と各注記。2026-09-24 時点で調べた値。
 *  ボス追加やパッチで変わったら、ここのデータだけ直せばよい。
 * ========================================================= */

const cheatsheet = {
    // アーケインシンボルは Lv20 で 220。6地域すべて Lv20 で 1320 がシンボルだけの上限。
    ARC_CAP: 1320,

    // 難易度の列。カオスはハードの列に入れる（同じボスに両方あることはない）。
    COLS: [
        { key: 'E', label: 'イージー' },
        { key: 'N', label: 'ノーマル' },
        { key: 'H', label: 'ハード / カオス' },
        { key: 'X', label: 'エクストリーム' },
    ],

    // ---- アーケインボス ------------------------------------------------------
    // entry: 入場Lv / 各難易度: lv = ボスLv（レベル差補正はこちらで効く）、af = 必要AF
    // 値は boss_master.js（全アプリ共通のボス定義）から作る。
    get ARCANE_BOSSES() { return bossForceTable('arc'); },
    ARC_TIERS: [1.5, 1.3, 1.1],

    // ---- オーセンティックボス ------------------------------------------------
    // sub: ボス名の横に出す補足（1段階目だけ要求が低いなど）。値は boss_master.js から作る。
    get SACRED_BOSSES() { return bossForceTable('sac'); },
    SACRED_MAX_OVER: 50,   // 必要値 +50 で与ダメが最大（125%）

    // ---- アーケインフォースの比率（自分AF ÷ 必要AF）ごとの倍率 --------------
    // 公式ガイド（KMS）の表そのまま。被ダメは狩り場での値。
    ARCANE_RATIO: [
        { range: '〜9%',    dealt: 10,  taken: 280 },
        { range: '10%〜',   dealt: 30,  taken: 240 },
        { range: '30%〜',   dealt: 60,  taken: 180 },
        { range: '50%〜',   dealt: 70,  taken: 160 },
        { range: '70%〜',   dealt: 80,  taken: 140 },
        { range: '100%〜',  dealt: 100, taken: 100 },
        { range: '110%〜',  dealt: 110, taken: 80 },
        { range: '130%〜',  dealt: 130, taken: 40 },
        { range: '150%〜',  dealt: 150, taken: 0 },
    ],

    // ---- オーセンティックフォースの差（自分AUT − 必要AUT）ごとの倍率 ---------
    // 与ダメ: 不足は1ポイントにつき −1%（最低5%）、超過は2ポイントにつき +1%（最大125%）。
    // 被ダメ: 公式に載っているのは 0 → 100%、−50 → 150%、−95以下 → 200% の3点だけ。
    //         間は1ポイントにつき +1% として補っている（推定）。超過しても100%未満にはならない。
    sacredDealt(d) { return d >= 0 ? Math.min(125, 100 + d / 2) : Math.max(5, 100 + d); },
    sacredTaken(d) { return d >= 0 ? 100 : d <= -95 ? 200 : 100 - d; },
    SACRED_DIFFS: [-95, -90, -80, -70, -60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50],

    // ---- レベル差（自分Lv − 相手Lv）ごとの補正 ------------------------------
    // 与ダメ: (100 − 2.5 × 格上レベル差) × (1 + ボーナス)。ボーナスは差0で+10%、
    //   1Lvごとに ±2%p、0%〜+20% の範囲（JMS公式ゲームガイド「レベル別ダメージ量」）。
    //   −1 は 97.5×1.08 = 105.3%、−5 でボーナスが0になり以降は −2.5%p ずつ、−40 で 0%。
    levelDamage(d) {
        const bonus = Math.min(0.2, Math.max(0, 0.1 + 0.02 * d));
        return Math.max(0, (100 - 2.5 * Math.max(0, -d)) * (1 + bonus));
    },
    // 経験値: 相手と同じくらいが一番多い（±1で120%）。
    levelExp(d) {
        const a = Math.abs(d);
        if (a <= 1) return 120;
        if (a <= 4) return 110;
        if (a <= 9) return 105;
        if (a === 10) return 100;
        if (d > 0) return d <= 20 ? 100 - Math.ceil((d - 10) / 2) : Math.max(70, 110 - d);
        return d >= -20 ? 100 + (d + 10) : Math.max(10, 70 + (d + 21) * 4);
    },
    // メル: ±10までは100%。自分が上すぎても、相手が上すぎても減る。
    //   ※ +28 は MapleStory Wiki（GMS）が17%、MapleWidget（KMS）が16%。GMS側を採用。
    MESO_HIGH: { 29: 3, 28: 17, 27: 24, 26: 35, 25: 45, 24: 54, 23: 62, 22: 69, 21: 75, 20: 80 },
    levelMeso(d) {
        if (d >= 30) return 0;
        if (d >= 20) return this.MESO_HIGH[d];
        if (d > 10) return 100 - (d - 10) * 2;
        if (d >= -10) return 100;
        if (d >= -20) return 100 + (d + 10) * 3;
        return Math.max(0, 70 + (d + 20) * 5);
    },
    LEVEL_NEAR: 10,   // 数字を出す範囲（±）
    LEVEL_FAR: 40,    // 色の帯で出す範囲（±）

    // ---- オートキューブの停止条件 --------------------------------------------
    // bi 提供の表（2026-12-29）。1プリセット = 3行ぶんの条件。1マスは「種類 + 値」。
    // T=攻撃力/魔力% B=ボスダメ% S=メインステ% A=オールステ% C=クリダメ% D=CT（秒）
    // 値は Lv160 以上の装備のもの（cube_rates.js の Lv120〜159 の値 +1%）。
    CUBE_KINDS: { T: 'ATT', B: 'Boss', S: 'Stat', A: 'All', C: 'Crit', D: 'CT' },
    CUBE_PRESETS: [
        { slot: '武器・補助', goal: '3L ATT / Boss', presets: ['- T10 T10', 'T13 B30 B30', 'B35 B30 T10', 'B35 B30 B30'] },
        { slot: '武器・補助', goal: '2L ATT + 1L Boss', presets: ['T13 T10 T10', 'T13 T10 B30', 'B35 T10 T10'] },
        { slot: '手袋', goal: '1L Crit + 2L Stat', presets: ['C8 S10 S10', 'C8 S10 A7', 'C8 C8 -'] },
        { slot: '帽子', goal: '−2 + 2L / TP', presets: ['D-2 S10 S10', 'D-2 S10 A7', 'D-2 D-2 -', 'S13 S13 S13'] },
        { slot: 'ステータス部位', goal: '疑似3L（24%〜）', presets: ['S13 S13 -', 'A10 A7 A7'] },
        { slot: 'ステータス部位', goal: '30%〜', presets: ['S13 S10 S10', 'S13 S10 A7'] },
    ],

    SOURCES: [
        { label: 'MapleStory Wiki: Bosses（入場Lv・ボスLv・必要AF/AUT）', url: 'https://maplestorywiki.net/w/Bosses' },
        { label: 'Mapler House: Boss HP, Level & Force Table（GMS）', url: 'https://www.maplerhouse.com/guide/boss/boss-overview' },
        { label: '公式ガイド: アーケインフォース/オーセンティックフォース（KMS）', url: 'https://maplestory.nexon.com/Guide/N23GameInformation/Articles/396' },
        { label: 'MapleStory Wiki: Damage Formula', url: 'https://maplestorywiki.net/w/Damage_Formula' },
        { label: 'MapleStory Wiki: Experience', url: 'https://maplestorywiki.net/w/Experience' },
        { label: 'MapleStory Wiki: Meso', url: 'https://maplestorywiki.net/w/Meso' },
        { label: 'MapleWidget: レベル差表（KMS）', url: 'https://www.maplewidget.com/tables/level-gap' },
    ],

    init(rootId) {
        document.getElementById(rootId).innerHTML = this.render();
        mmUI.headline('cheatsheet', [{ label: '数値の基準', value: 'GMS', sub: '2026-09-24 時点' }]);
    },

    // ---------------------------------------------------------
    //  描画の部品
    // ---------------------------------------------------------
    fmtNum(v) { return Number.isInteger(v) ? String(v) : (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, ''); },
    fmtDiff(d) { return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0'; },

    // 100% を基準に、良い方へ離れるほど緑、悪い方へ離れるほど赤を濃くする。
    // up: 良い側でいちばん濃くなる差、invert: 被ダメのように小さい方が良いもの。
    heat(v, { up = 50, invert = false } = {}) {
        let t = invert ? 100 - v : v - 100;
        if (t === 0) return 'background:rgba(148,163,184,0.10)';
        const good = t > 0;
        t = Math.min(1, Math.abs(t) / (good ? up : 100));
        const a = (0.10 + 0.50 * t).toFixed(3);
        return good ? `background:rgba(16,185,129,${a})` : `background:rgba(244,63,94,${a})`;
    },

    card(title, sub, body) {
        return `<section class="mm-sec">
            <div class="mm-sec-h"><h3>${title}</h3>${sub ? `<span>${sub}</span>` : ''}</div>
            ${body}
        </section>`;
    },

    // 数字入りの色つきの帯。cols が横、rows が行（与ダメ・被ダメなど）。
    heatGrid(cols, rows, { labelWidth = '3.5rem', mark = null } = {}) {
        const tmpl = `grid-template-columns:${labelWidth} repeat(${cols.length},minmax(0,1fr))`;
        const head = `<div></div>` + cols.map((c, i) =>
            `<div class="text-center text-[11px] leading-4 ${mark === i ? 'text-white font-bold' : 'text-slate-500'} whitespace-nowrap flex justify-center">${c}</div>`).join('');
        const body = rows.map(r => `<div class="text-[11px] text-slate-400 self-center pr-1 whitespace-nowrap">${r.label}</div>` +
            r.values.map((v, i) => `<div class="text-center text-[11px] leading-5 tabular-nums text-slate-100 ${mark === i ? 'font-bold ring-1 ring-inset ring-slate-400/60' : ''}"
                style="${this.heat(v, r.opts)}" ${r.titles ? `title="${r.titles[i]}"` : ''}>${this.fmtNum(v)}</div>`).join('')).join('');
        return `<div class="grid gap-px" style="${tmpl}">${head}${body}</div>`;
    },

    // ---------------------------------------------------------
    //  ボスの表（行 = ボス、列 = 難易度 × ボスLv / 必要 / 最大）
    //  数字の位置が揃うよう、1マスには数字1つだけを入れる。
    // ---------------------------------------------------------
    TIER_COLOR: { 1.5: 'text-cat-gold', 1.3: 'text-cat-orange', 1.1: 'text-cat-pink' },

    // 1.5倍がシンボル上限（1320）を超えるときは、届く中で一番上の倍率を出す。
    // どれも届かない（暗黒の魔法使い）ときは 1.1倍 を出す。倍率は色で見分ける。
    arcaneMax(af) {
        const tiers = this.ARC_TIERS.map(m => ({ m, v: Math.ceil(af * m - 1e-9) }));
        return tiers.find(t => t.v <= this.ARC_CAP) || tiers[tiers.length - 1];
    },

    arcaneCells(c) {
        const max = this.arcaneMax(c.af);
        return [
            `<span class="text-slate-500">${c.lv}</span>`,
            `<b class="text-indigo-300">${c.af}</b>`,
            `<b class="${this.TIER_COLOR[max.m]}">${max.v}</b>`,
        ];
    },

    sacredCells(c) {
        return [
            `<span class="text-slate-500">${c.lv}</span>`,
            `<b class="text-cyan-300">${c.sac}</b>`,
            `<b class="text-white">${c.sac + this.SACRED_MAX_OVER}</b>`,
        ];
    },

    // ボスの並びは、ハード（無ければカオス、それも無ければ一番上の難易度）の要求フォースの
    // 多い順（降順）。オーセンティックのボスはアーケインのボスより上に扱う。
    hardReq(b) {
        const c = b.H || b.X || b.N || b.E;
        return c.af != null ? c.af : 10000 + c.sac;
    },
    byHardReq(list) { return [...list].sort((a, b) => this.hardReq(b) - this.hardReq(a)); },

    bossTable(list, cells) {
        list = this.byHardReq(list);
        const cols = this.COLS.filter(col => list.some(b => b[col.key]));
        const sub = ['Lv', '必要', '最大'];
        const head = `<tr>
                <th rowspan="2" class="text-left px-1.5 font-bold align-bottom">ボス</th>
                ${cols.map(c => `<th colspan="3" class="text-center px-1 font-bold text-slate-400 border-l border-base-content/10">${c.label}</th>`).join('')}
            </tr>
            <tr>${cols.map(() => sub.map((s, i) =>
                `<th class="text-right px-1 pb-1 font-normal whitespace-nowrap ${i === 0 ? 'border-l border-base-content/10' : ''}">${s}</th>`).join('')).join('')}</tr>`;
        const rows = list.map(b => `<tr class="border-t border-base-content/10">
            <td class="px-1.5 py-1 whitespace-nowrap">
                <span class="text-slate-100 font-bold text-[12px]">${b.boss}</span>
                <span class="cs-entry">入場${b.entry}${b.sub ? `<i>${b.sub}</i>` : ''}</span>
            </td>
            ${cols.map(col => {
                const c = b[col.key];
                if (!c) return `<td colspan="3" class="px-1.5 py-1 text-center text-slate-700 border-l border-base-content/10">—</td>`;
                return cells.call(this, c).map((v, i) =>
                    `<td class="cs-n ${i === 0 ? 'border-l border-base-content/10' : ''}">${v}</td>`).join('');
            }).join('')}
        </tr>`).join('');
        return `<div class="overflow-x-auto"><table class="w-full text-[12px] tabular-nums">
            <thead class="text-[11px] text-slate-500 border-b border-base-content/20">${head}</thead><tbody>${rows}</tbody>
        </table></div>`;
    },

    renderArcane() {
        const legend = Object.entries(this.TIER_COLOR).sort((a, b) => b[0] - a[0])
            .map(([m, cls]) => `<span class="${cls}">■</span>${m}倍`).join(' ');
        return this.card('アーケインボス', `ボスLv / 必要AF / 最大（${legend}）`,
            this.bossTable(this.ARCANE_BOSSES, this.arcaneCells));
    },

    renderSacred() {
        return this.card('オーセンティックボス', 'ボスLv / 必要AUT / 最大（要求 +50）',
            this.bossTable(this.SACRED_BOSSES, this.sacredCells));
    },

    // ---------------------------------------------------------
    //  倍率の帯
    // ---------------------------------------------------------
    renderArcaneRatio() {
        const r = this.ARCANE_RATIO;
        return this.card('アーケインフォース比率', '自分AF ÷ 必要AF',
            this.heatGrid(r.map(x => x.range), [
                { label: '与ダメ%', values: r.map(x => x.dealt), opts: { up: 50 } },
                { label: '被ダメ%', values: r.map(x => x.taken), opts: { invert: true } },
            ], { mark: 5 }));
    },

    // シンボル1個のLvとフォースの対応。
    renderSymbols() {
        const row = (label, n, fn, cls) => `<div class="text-[11px] text-slate-400 self-center pr-1 whitespace-nowrap">${label}</div>`
            + Array.from({ length: 20 }, (_, i) => i < n
                ? `<div class="text-center text-[11px] leading-5 tabular-nums ${cls} bg-slate-800/60">${fn(i + 1)}</div>`
                : '<div></div>').join('');
        const head = `<div class="text-[11px] text-slate-500">Lv</div>` + Array.from({ length: 20 }, (_, i) =>
            `<div class="text-center text-[11px] leading-4 text-slate-500">${i + 1}</div>`).join('');
        return this.card('シンボル1個のLvとフォース', '',
            `<div class="grid gap-px" style="grid-template-columns:3.5rem repeat(20,minmax(0,1fr))">
                ${head}${row('アーケイン', 20, lv => 20 + 10 * lv, 'text-indigo-300')}${row('オーセン', 11, lv => 10 * lv, 'text-cyan-300')}
            </div>`);
    },

    renderSacredDiff() {
        const ds = this.SACRED_DIFFS;
        return this.card('オーセンティックフォース差', '自分AUT − 必要AUT（両端は、その先も同じ値）',
            this.heatGrid(ds.map(d => this.fmtDiff(d)), [
                { label: '与ダメ%', values: ds.map(d => this.sacredDealt(d)), opts: { up: 25 } },
                { label: '被ダメ%', values: ds.map(d => this.sacredTaken(d)), opts: { invert: true } },
            ], { mark: ds.indexOf(0) }));
    },

    renderLevel() {
        const near = [];
        for (let d = -this.LEVEL_NEAR; d <= this.LEVEL_NEAR; d++) near.push(d);
        const far = [];
        for (let d = -this.LEVEL_FAR; d <= this.LEVEL_FAR; d++) far.push(d);

        const kinds = [
            { label: '与ダメ%', fn: d => this.levelDamage(d), opts: { up: 20 } },
            { label: '経験値%', fn: d => this.levelExp(d), opts: { up: 20 } },
            { label: 'メル%', fn: d => this.levelMeso(d), opts: { up: 20 } },
        ];
        const nearGrid = this.heatGrid(near.map(d => this.fmtDiff(d)),
            kinds.map(k => ({ label: k.label, values: near.map(k.fn), opts: k.opts })),
            { mark: near.indexOf(0) });

        // ±40 は色だけの帯。数字はマウスを載せると出る。
        const tmpl = `grid-template-columns:3.5rem repeat(${far.length},minmax(0,1fr))`;
        const bars = kinds.map(k => `<div class="text-[11px] text-slate-400 self-center pr-1">${k.label}</div>` +
            far.map(d => {
                const v = k.fn(d);
                return `<div class="h-3" style="${this.heat(v, k.opts)}" title="${this.fmtDiff(d)}: ${this.fmtNum(v)}%"></div>`;
            }).join('')).join('');
        const ticks = `<div></div>` + far.map(d => `<div class="relative h-3">${d % 10 === 0
            ? `<span class="absolute left-1/2 -translate-x-1/2 text-[11px] ${d === 0 ? 'text-white' : 'text-slate-500'} whitespace-nowrap">${this.fmtDiff(d)}</span>` : ''}</div>`).join('');
        const farGrid = `<div class="grid gap-y-px mt-2" style="${tmpl}">${bars}${ticks}</div>`;

        return this.card('レベル差', '自分Lv − 相手Lv', nearGrid + farGrid);
    },

    // ---------------------------------------------------------
    //  結晶石の価格
    // ---------------------------------------------------------
    // 値は Character Manager と同じボスマスタ（boss_master.js）を使う。
    // 各難易度にソロ価格と、最大人数で割った1人分（価格 ÷ 最大人数）を並べる。
    // デミアンより安いボスは載せない（最大価格がデミアンの最大価格未満のもの）。
    CRYSTAL_COL: { EASY: 'E', NORMAL: 'N', HARD: 'H', CHAOS: 'H', EXTREME: 'X' },
    CRYSTAL_FLOOR_BOSS: 'Damien',
    // 要求フォースの無いボス（ボスマスタの name）。boss_master.js で force: 'none' のもの。
    get NO_FORCE_BOSSES() { return BOSS_MASTER.filter(b => b.force === 'none').map(b => b.en); },
    crystalBosses() {
        const master = (window.app && app.data && app.data.masterBosses && app.data.masterBosses.length)
            ? app.data.masterBosses : DEFAULT_BOSSES;
        const byName = new Map();
        master.filter(b => b.type !== 'DAILY' && b.meso > 0).forEach(b => {
            const col = this.CRYSTAL_COL[b.difficulty];
            if (!col) return;
            if (!byName.has(b.name)) byName.set(b.name, {
                name: b.kana || b.name, party: (bossByEn(b.name) || {}).maxMembers || 6, monthly: false, max: 0, key: b.name });
            const e = byName.get(b.name);
            e[col] = { meso: b.meso, chaos: b.difficulty === 'CHAOS' };
            e.monthly = e.monthly || b.type === 'MONTHLY';
            e.max = Math.max(e.max, b.meso);
        });
        const all = [...byName.values()];
        const floor = all.find(b => b.key === this.CRYSTAL_FLOOR_BOSS);
        // 左がオーセンティック、右がアーケイン。どちらもハードの要求フォースの降順
        // （上のボスの表と同じ並び）。
        // - 要求フォースが上の表（ARCANE_BOSSES / SACRED_BOSSES）にあるボスはその値で並べる。
        // - 要求フォースが無いと分かっているボス（NO_FORCE_BOSSES）はアーケイン側の末尾に、
        //   最大価格の降順で置く。
        // - どちらでもないボス（上の表にまだ入れていない新ボス）は、新しいボスはオーセンティック
        //   だとみなして、オーセンティック側の先頭に最大価格の降順で置く。名前の横に「要求未登録」
        //   と出るので、上の表に要求フォースを足せば正しい位置に移る。
        const req = {};
        [...this.ARCANE_BOSSES, ...this.SACRED_BOSSES].forEach(b => { req[b.en] = this.hardReq(b); });
        const rank = b => req[b.key] != null ? req[b.key]
            : this.NO_FORCE_BOSSES.includes(b.key) ? b.max / 1e12
            : 1e6 + b.max / 1e12;
        return all.filter(b => !floor || b.max >= floor.max).sort((a, b) => rank(b) - rank(a))
            .map(b => ({ ...b, sacred: rank(b) >= 10000, unknown: req[b.key] == null && !this.NO_FORCE_BOSSES.includes(b.key) }));
    },

    fmtM(v) { return Math.round(v / 1e6).toLocaleString(); },

    crystalTable(list) {
        const cols = this.COLS;
        const head = `<tr>
                <th rowspan="2" class="text-left px-1.5 font-bold align-bottom">ボス</th>
                ${cols.map(c => `<th colspan="2" class="text-center px-1 font-bold text-slate-400 border-l border-base-content/10">${c.label}</th>`).join('')}
            </tr>
            <tr>${cols.map(() => `<th class="text-right px-1.5 pb-1 font-normal border-l border-base-content/10">ソロ</th>
                <th class="text-right px-1.5 pb-1 font-normal">1人分</th>`).join('')}</tr>`;
        const rows = list.map(b => `<tr class="border-t border-base-content/10">
            <td class="px-1.5 py-0.5 whitespace-nowrap"><span class="text-slate-100 font-bold">${b.name}</span>
                <span class="text-[11px] text-slate-500 ml-1">${b.party}人</span>${b.monthly ? '<span class="ml-1 text-[11px] text-month">月</span>' : ''}${b.unknown ? '<span class="ml-1 text-[11px] text-warning" title="上のボスの表に要求フォースが無いので、オーセンティックの先頭に仮置きしている">要求未登録</span>' : ''}</td>
            ${cols.map(c => {
                const x = b[c.key];
                if (!x) return '<td colspan="2" class="px-1.5 py-0.5 text-center text-slate-700 border-l border-base-content/10">—</td>';
                return `<td class="px-1.5 py-0.5 text-right border-l border-base-content/10" title="${x.meso.toLocaleString()}">
                        ${x.chaos ? '<span class="text-[11px] text-slate-500 mr-1">C</span>' : ''}<b class="text-white">${this.fmtM(x.meso)}</b></td>
                    <td class="px-1.5 py-0.5 text-right text-slate-300" title="${Math.floor(x.meso / b.party).toLocaleString()}">${this.fmtM(x.meso / b.party)}</td>`;
            }).join('')}
        </tr>`).join('');
        return `<table class="w-full text-[12px] tabular-nums">
            <thead class="text-[11px] text-slate-500 border-b border-base-content/20">${head}</thead><tbody>${rows}</tbody></table>`;
    },

    renderCrystal() {
        const list = this.crystalBosses();

        return this.card('結晶石の価格',
            '単位は百万メル（M）。1人分は最大人数で割った額',
            `<div class="grid grid-cols-1 2xl:grid-cols-2 gap-x-6 gap-y-2 overflow-x-auto">
                ${this.crystalTable(list.filter(b => b.sacred))}
                ${this.crystalTable(list.filter(b => !b.sacred))}
            </div>`);
    },

    // ---------------------------------------------------------
    //  オートキューブの停止条件（列 = 目標、行 = プリセット）
    //  ゲームの設定画面と同じく、1プリセットの3行を縦に並べる。
    // ---------------------------------------------------------
    renderAutoCube() {
        const line = 'border-l border-base-content/10';
        const row = c => c === '-' ? `<span></span><span class="text-slate-700">—</span>`
            : `<span class="${c[0] === 'A' ? 'text-cat-gold' : 'text-slate-400'}">${this.CUBE_KINDS[c[0]]}</span><b class="text-white">${c.slice(1).replace('-', '−')}</b>`;
        const cell = preset => `<td class="px-2 py-1.5 ${line}">${preset
            ? `<div class="grid grid-cols-[2.25rem_1.5rem] justify-center gap-x-2 leading-5 [&>:nth-child(even)]:text-right">${preset.split(' ').map(row).join('')}</div>` : ''}</td>`;
        const list = this.CUBE_PRESETS;
        const table = `<table class="w-full table-fixed text-[12px] tabular-nums">
            <colgroup><col style="width:4.5rem">${list.map(() => '<col>').join('')}</colgroup>
            <thead class="border-b border-base-content/20"><tr><th></th>${list.map(r => `<th class="px-1 pb-1 text-center whitespace-nowrap ${line}">
                <div class="text-[11px] font-normal text-slate-400">${r.slot}</div><div class="font-bold text-slate-100">${r.goal}</div></th>`).join('')}</tr></thead>
            <tbody>${[0, 1, 2, 3].map(p => `<tr class="border-t border-base-content/10">
                <th class="px-1.5 text-left text-[11px] font-bold text-slate-400 whitespace-nowrap">Preset ${p + 1}</th>${list.map(r => cell(r.presets[p])).join('')}</tr>`).join('')}</tbody>
        </table>`;
        const notes = [
            ['1種類だけの3L', 'は 13 / 10 / 10 の1枠で、DP・TP（13が2行・3行）も拾う。'],
            ['3L ATT / Boss', 'は4枠では拾い切れず、最適でない行でも止まる。'],
            ['帽子', 'は −4 ＞ −2 + 2L ＞ TP の想定。必要なCTは職で違うので調整する。'],
            ['付いた All', 'は Stat の条件に足される。付いた Stat は All の条件に足されない。'],
        ].map(([h, t]) => `<li><b class="text-white">${h}</b>${t}</li>`).join('');
        return this.card('オートキューブの停止条件', 'Lv160以上の装備の値。— は指定なし',
            `<div class="grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_29rem] gap-x-6 gap-y-2">
                <div class="overflow-x-auto">${table}</div>
                <ul class="text-[12px] text-slate-300 leading-5 space-y-1">${notes}</ul>
            </div>`);
    },

    render() {
        const sources = this.SOURCES.map(s =>
            `<a href="${s.url}" target="_blank" rel="noopener" class="text-indigo-300 hover:text-indigo-200 underline decoration-slate-700">${s.label}</a>`).join('<span class="text-slate-700"> / </span>');
        return `<div class="mm-face">
            <div class="mm-cols cs-cols">
                <div class="mm-col">
                    ${this.renderSacred()}
                    ${this.renderSacredDiff()}
                </div>
                <div class="mm-col">
                    ${this.renderArcane()}
                    ${this.renderArcaneRatio()}
                    ${this.renderSymbols()}
                </div>
            </div>
            ${this.renderLevel()}
            ${this.renderCrystal()}
            ${this.renderAutoCube()}
            <section class="mm-sec"><p class="mm-note">出典 ${sources}</p></section>
        </div>`;
    },
};
