// Shared engine for weapon liberation / growth date-projection calculators
// (Genesis Weapon, Destiny Weapon, Astra Secondary Weapon all share the same
// "accumulate currency from weekly boss clears until a cumulative stage
// threshold is reached" mechanic - only the stage/boss tables differ).
const DIFF_LABELS = { easy: 'イージー', normal: 'ノーマル', chaos: 'カオス', hard: 'ハード', extreme: 'エクストリーム' };

function createLiberationCalc(cfg) {
    return {
        cfg,
        state: null,
        root: null,

        defaultState() {
            const s = {
                startDate: new Date().toISOString().slice(0, 10),
                currentStageId: cfg.stages[0].id,
                holdings: 0,
                fragHoldings: 0,
                passActive: !!cfg.passDefaultActive,
                passEndDate: cfg.passDefaultEndDate || '',
                areaId: cfg.secondaryCurrency ? cfg.secondaryCurrency.dailySources[cfg.secondaryCurrency.dailySources.length - 1].id : null,
                schedule: {}
            };
            cfg.bosses.forEach(b => { s.schedule[b.id] = { difficulty: '', party: 1, breakingThisWeek: false }; });
            return s;
        },

        load() {
            const def = this.defaultState();
            const raw = localStorage.getItem(cfg.storageKey);
            if (!raw) return def;
            try {
                const parsed = JSON.parse(raw);
                const st = { ...def, ...parsed, schedule: { ...def.schedule, ...(parsed.schedule || {}) } };
                // 前の版で保存した期限切れのパス期限は、今のパスの期限に置き換える
                if (cfg.hasPass && cfg.passDefaultEndDate && st.passEndDate && st.passEndDate < cfg.passDefaultEndDate
                    && st.passEndDate < new Date().toISOString().slice(0, 10)) st.passEndDate = cfg.passDefaultEndDate;
                if (!cfg.stages.some(x => x.id === st.currentStageId)) st.currentStageId = def.currentStageId;
                return st;
            } catch {
                return def;
            }
        },

        save() {
            localStorage.setItem(this.cfg.storageKey, JSON.stringify(this.state));
        },

        init(rootId) {
            this.root = document.getElementById(rootId);
            this.state = this.load();
            this.root.innerHTML = this.buildHTML();
            this.bindEvents();
            this.recalc();
        },

        buildHTML() {
            const c = this.cfg;
            const stageOpts = c.stages.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
            const passRow = c.hasPass ? `
                <div class="lc-field">
                    <label class="lc-check"><input type="checkbox" class="checkbox checkbox-xs" id="lc-pass-active"><span>${c.passLabel}を適用</span></label>
                    <input type="date" id="lc-pass-end" class="input input-sm lc-input" title="${c.passLabel}適用期限">
                </div>` : '';
            const areaRow = c.secondaryCurrency ? `
                <div class="lc-field">
                    <label>デイリークエスト地域</label>
                    <select id="lc-area" class="select select-sm lc-input">
                        ${c.secondaryCurrency.dailySources.map(a => `<option value="${a.id}">${a.label} (${a.rate}個/日)</option>`).join('')}
                    </select>
                </div>
                <div class="lc-field">
                    <label>保有 ${c.secondaryCurrency.label}</label>
                    <input type="number" id="lc-frag-holdings" class="input input-sm lc-input" min="0" value="0">
                </div>` : '';
            const sc = c.secondaryCurrency;

            const bossRows = c.bosses.map(b => {
                const diffOpts = Object.keys(b.rates).map(d => `<option value="${d}">${DIFF_LABELS[d] || d}</option>`).join('');
                return `
                <tr data-boss="${b.id}">
                    <td class="lc-boss-name">${b.label}${b.monthly ? '<span class="lc-monthly-tag">月間</span>' : ''}</td>
                    <td>
                        <select class="select select-sm lc-diff-sel" data-boss="${b.id}">
                            <option value="">討伐しない</option>
                            ${diffOpts}
                        </select>
                    </td>
                    <td>
                        <input type="number" class="input input-sm lc-party-inp" data-boss="${b.id}" min="1" max="${b.partyMax}" value="1">
                    </td>
                    <td class="lc-center">
                        <input type="checkbox" class="checkbox checkbox-xs lc-cleared-chk" data-boss="${b.id}">
                    </td>
                    <td class="lc-num lc-gain-cell" data-boss="${b.id}">0</td>
                    ${sc ? `<td class="lc-num lc-frag-cell" data-boss="${b.id}">${b.fragRates ? '0' : '—'}</td>` : ''}
                </tr>`;
            }).join('');

            return `
            <style>
                .lc-wrapper { max-width: 1280px; }
                .lc-header { display: flex; align-items: baseline; gap: 12px; margin-bottom: 8px; }
                .lc-header h1 { font-size: 18px; font-weight: 700; color: var(--mm-tx-strong); margin: 0; white-space: nowrap; }
                .lc-header p { color: var(--mm-tx-sub); font-size: 11.5px; margin: 0; }
                .lc-cols { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 8px; align-items: start; }
                @media (max-width: 1000px) { .lc-cols { grid-template-columns: 1fr; } }
                .lc-card { background: var(--color-base-100); border: 1px solid color-mix(in oklab, var(--color-base-content) 10%, transparent); border-radius: var(--radius-box); padding: 8px 10px; margin-bottom: 8px; }
                                .lc-sec-label {
                    font-size: 11px; font-weight: 600; color: var(--mm-tx-sub); margin-bottom: 6px; display: flex; align-items: center; gap: 8px;
                }
                .lc-sec-label::after { content: ''; flex: 1; height: 1px; background: color-mix(in oklab, var(--color-base-content) 10%, transparent); }
                .lc-settings-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 6px 10px; }
                .lc-field { display: flex; flex-direction: column; gap: 2px; }
                .lc-field label { font-size: 10.5px; color: var(--mm-tx-sub); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .lc-field.lc-wide { grid-column: span 2; }
                .lc-input { width: 100%; }
                .lc-input::-webkit-calendar-picker-indicator { filter: invert(0.8); }
                .lc-check { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--mm-tx); cursor: pointer; margin-bottom: 2px; }
                                .lc-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
                .lc-table th {
                    color: var(--mm-tx-faint); font-weight: 600; font-size: 11px;
                    padding: 4px 8px; text-align: left; border-bottom: 1px solid color-mix(in oklab, var(--color-base-content) 20%, transparent); white-space: nowrap;
                }
                .lc-table td { padding: 2px 8px; height: 32px; border-bottom: 1px solid color-mix(in oklab, var(--color-base-content) 10%, transparent); vertical-align: middle; }
                                .lc-boss-name { font-weight: 700; color: var(--mm-tx-strong); white-space: nowrap; }
                .lc-monthly-tag { margin-left: 5px; font-size: 11px; background: color-mix(in srgb, var(--mm-month) 16%, transparent); color: var(--mm-month); padding: 0 4px; border-radius: var(--radius-selector); }
                .lc-diff-sel { width: 100%; min-width: 90px; }
                .lc-party-inp { width: 48px; text-align: center; font-family: "IBM Plex Mono", ui-monospace, monospace; }
                .lc-center { text-align: center; }
                                .lc-num { text-align: right; font-weight: 700; color: var(--mm-tx-strong); font-family: "IBM Plex Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums; }
                .lc-result-grid { display: grid; grid-template-columns: auto 1fr; gap: 4px 14px; font-size: 13px; align-items: baseline; }
                .lc-result-label { color: var(--mm-tx-sub); font-size: 11px; }
                .lc-result-val { font-weight: 700; color: var(--mm-tx); font-family: "IBM Plex Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums; }
                .lc-result-val.big { font-size: 20px; line-height: 1.2; color: var(--mm-accent-soft); }
                .lc-note { font-size: 10.5px; color: var(--mm-tx-faint); margin-top: 6px; line-height: 1.5; }
                .lc-table th.lc-num-h { text-align: right; }
                .lc-stage-table { margin-top: 10px; }
                .lc-stage-table td { height: 28px; }
                .lc-num.lc-plain { color: var(--mm-tx-body); font-weight: 500; }
                .lc-stage-date { white-space: nowrap; }
                .lc-stage-table tr.done td { color: var(--mm-tx-faint); }
                .lc-stage-table tr.cur td:first-child { color: var(--mm-accent-soft); font-weight: 700; }
            </style>
            <div class="lc-wrapper">
                <div class="lc-header">
                    <h1>${c.titleJa}</h1>
                    <p>${c.subtitleJa}</p>
                </div>
                <div class="lc-cols"><div>
                <div class="lc-card">
                    <div class="lc-sec-label">計算設定</div>
                    <div class="lc-settings-grid">
                        <div class="lc-field">
                            <label>計算開始日</label>
                            <input type="date" id="lc-start-date" class="input input-sm lc-input">
                        </div>
                        <div class="lc-field">
                            <label>今の段階</label>
                            <select id="lc-stage" class="select select-sm lc-input">${stageOpts}</select>
                        </div>
                        <div class="lc-field lc-wide">
                            <label>保有 ${c.currencyLabel}（上限 ${c.maxHold.toLocaleString()}）</label>
                            <input type="number" id="lc-holdings" class="input input-sm lc-input" min="0" max="${c.maxHold}" value="0">
                        </div>
                        ${areaRow}
                        ${passRow}
                    </div>
                </div>
                <div class="lc-card">
                    <div class="lc-sec-label">ボススケジュール</div>
                    <div style="overflow-x:auto">
                        <table class="lc-table">
                            <thead><tr>
                                <th>ボス</th><th>難易度</th><th>人数</th><th>今週討伐済</th><th class="lc-num-h">${c.currencyLabel}</th>${sc ? `<th class="lc-num-h">${sc.label}</th>` : ''}
                            </tr></thead>
                            <tbody>${bossRows}</tbody>
                        </table>
                    </div>
                </div>
                </div><div>
                <div class="lc-card lc-result">
                    <div class="lc-sec-label">結果</div>
                    <div class="lc-result-grid">
                        <div class="lc-result-label">獲得量</div>
                        <div class="lc-result-val" id="lc-out-gain">-</div>
                        <div class="lc-result-label">必要 ${c.currencyLabel}</div>
                        <div class="lc-result-val" id="lc-out-need">-</div>
                        ${sc ? `<div class="lc-result-label">必要 ${sc.label}</div>
                        <div class="lc-result-val" id="lc-out-frag-need">-</div>` : ''}
                        <div class="lc-result-label">完了予定日</div>
                        <div class="lc-result-val big" id="lc-out-date">-</div>
                        <div class="lc-result-label">残り期間</div>
                        <div class="lc-result-val" id="lc-out-remain">-</div>
                    </div>
                    <table class="lc-table lc-stage-table">
                        <thead><tr><th>段階</th><th class="lc-num-h">${c.currencyLabel}</th>${sc ? `<th class="lc-num-h">${sc.label}</th>` : ''}<th class="lc-num-h">完了予定日</th></tr></thead>
                        <tbody>${c.stages.map(st => `<tr data-stage="${st.id}"><td>${st.label}</td><td class="lc-num lc-plain">${st.need.toLocaleString()}</td>${sc ? `<td class="lc-num lc-plain">${(st.fragNeed || 0).toLocaleString()}</td>` : ''}<td class="lc-num lc-stage-date">—</td></tr>`).join('')}</tbody>
                    </table>
                    <div class="lc-note" id="lc-note"></div>
                </div>
                </div></div>
            </div>`;
        },

        bindEvents() {
            const self = this;
            const startEl = this.root.querySelector('#lc-start-date');
            startEl.value = this.state.startDate;
            startEl.addEventListener('change', () => { self.state.startDate = startEl.value; self.save(); self.recalc(); });

            const stageEl = this.root.querySelector('#lc-stage');
            stageEl.value = this.state.currentStageId;
            stageEl.addEventListener('change', () => { self.state.currentStageId = stageEl.value; self.save(); self.recalc(); });

            const holdEl = this.root.querySelector('#lc-holdings');
            holdEl.value = this.state.holdings;
            holdEl.addEventListener('input', () => {
                self.state.holdings = Math.max(0, Math.min(Number(holdEl.value) || 0, self.cfg.maxHold));
                self.save(); self.recalc();
            });

            if (this.cfg.secondaryCurrency) {
                const areaEl = this.root.querySelector('#lc-area');
                areaEl.value = this.state.areaId;
                areaEl.addEventListener('change', () => { self.state.areaId = areaEl.value; self.save(); self.recalc(); });
                const fragEl = this.root.querySelector('#lc-frag-holdings');
                fragEl.value = this.state.fragHoldings || 0;
                fragEl.addEventListener('input', () => {
                    self.state.fragHoldings = Math.max(0, Number(fragEl.value) || 0);
                    self.save(); self.recalc();
                });
            }

            if (this.cfg.hasPass) {
                const passChk = this.root.querySelector('#lc-pass-active');
                const passEnd = this.root.querySelector('#lc-pass-end');
                passChk.checked = this.state.passActive;
                passEnd.value = this.state.passEndDate;
                passChk.addEventListener('change', () => { self.state.passActive = passChk.checked; self.save(); self.recalc(); });
                passEnd.addEventListener('change', () => { self.state.passEndDate = passEnd.value; self.save(); self.recalc(); });
            }

            this.cfg.bosses.forEach(b => {
                const sch = this.state.schedule[b.id];
                const diffSel = this.root.querySelector(`.lc-diff-sel[data-boss="${b.id}"]`);
                const partyInp = this.root.querySelector(`.lc-party-inp[data-boss="${b.id}"]`);
                const chk = this.root.querySelector(`.lc-cleared-chk[data-boss="${b.id}"]`);
                diffSel.value = sch.difficulty || '';
                partyInp.value = sch.party || 1;
                partyInp.max = b.partyMax;
                chk.checked = !!sch.breakingThisWeek;

                diffSel.addEventListener('change', () => {
                    sch.difficulty = diffSel.value;
                    self.save(); self.recalc();
                });
                partyInp.addEventListener('input', () => {
                    sch.party = Math.max(1, Math.min(Number(partyInp.value) || 1, b.partyMax));
                    self.save(); self.recalc();
                });
                chk.addEventListener('change', () => {
                    sch.breakingThisWeek = chk.checked;
                    self.save(); self.recalc();
                });
            });
        },

        stageIndex() {
            const i = this.cfg.stages.findIndex(st => st.id === this.state.currentStageId);
            return i < 0 ? 0 : i;
        },

        // ボス1体ぶんの1人あたり獲得量（痕跡と Vestige of Erion Coupon。どちらも人数で割る）
        bossGain(b) {
            const sch = this.state.schedule[b.id];
            if (!sch || !sch.difficulty) return { main: 0, frag: 0 };
            const party = Math.max(1, sch.party || 1);
            return {
                main: Math.floor((b.rates[sch.difficulty] || 0) / party),
                frag: Math.floor(((b.fragRates || {})[sch.difficulty] || 0) / party)
            };
        },

        dailyFrag() {
            const sc = this.cfg.secondaryCurrency;
            if (!sc) return 0;
            const src = sc.dailySources.find(a => a.id === this.state.areaId) || sc.dailySources[sc.dailySources.length - 1];
            return src.rate;
        },

        // 日ごとに進める。週ボスは木曜、月ボスは1日に入る。開始日は「今週討伐済」でないボスを1回分入れる。
        // 痕跡は上限（maxHold）を超えた分が消える。ボス1体ごとに入れて、そのつど段階を進める
        // （必要量に届いたらすぐクエストを終える想定）。Astra は Vestige of Erion もそろったときに進む。
        simulate() {
            const c = this.cfg;
            const s = this.state;
            const sc = c.secondaryCurrency;
            const stages = c.stages;
            const startIdx = this.stageIndex();
            const gains = {};
            let weekMain = 0, monthMain = 0, weekFrag = 0, monthFrag = 0;
            c.bosses.forEach(b => {
                const g = gains[b.id] = this.bossGain(b);
                if (b.monthly) { monthMain += g.main; monthFrag += g.frag; } else { weekMain += g.main; weekFrag += g.frag; }
            });
            const dailyFrag = this.dailyFrag();

            const needMain = stages.slice(startIdx).reduce((a, st) => a + st.need, 0);
            const needFrag = sc ? stages.slice(startIdx).reduce((a, st) => a + (st.fragNeed || 0), 0) : 0;
            const r = {
                weekMain, monthMain, weekFrag, monthFrag, dailyFrag,
                remainMain: Math.max(0, needMain - (s.holdings || 0)),
                remainFrag: Math.max(0, needFrag - (s.fragHoldings || 0)),
                stageDates: {}, endDate: null, days: 0, lost: 0, never: false
            };

            const startDate = new Date(s.startDate + 'T00:00:00');
            if (isNaN(startDate)) { r.never = true; return r; }
            let idx = startIdx;
            let hold = Math.min(s.holdings || 0, c.maxHold);
            let frag = sc ? (s.fragHoldings || 0) : 0;
            let mult = (c.hasPass && s.passActive) ? c.passMultiplier : 1;
            const passEnd = (c.hasPass && s.passActive && s.passEndDate) ? new Date(s.passEndDate + 'T00:00:00') : null;
            const date = new Date(startDate);
            const advance = () => {
                while (idx < stages.length && hold >= stages[idx].need && (!sc || frag >= (stages[idx].fragNeed || 0))) {
                    hold -= stages[idx].need;
                    if (sc) frag -= (stages[idx].fragNeed || 0);
                    r.stageDates[stages[idx].id] = new Date(date);
                    idx++;
                }
            };
            const addBoss = (b) => {
                const g = gains[b.id];
                if (!g.main && !g.frag) return;
                if (idx >= stages.length) return;
                const add = g.main * mult;
                const room = c.maxHold - hold;
                if (add > room) r.lost += add - room;
                hold = Math.min(c.maxHold, hold + add);
                frag += g.frag;
                advance();
            };

            advance();
            // 開始日: 今週（今月）まだ倒していないボスを1回分
            c.bosses.forEach(b => { if (!s.schedule[b.id].breakingThisWeek) addBoss(b); });
            if (sc) { frag += dailyFrag; advance(); }

            const canMain = weekMain + monthMain > 0;
            const canFrag = !sc || weekFrag + monthFrag + dailyFrag > 0;
            const LIMIT = 365 * 20;
            let days = 0;
            while (idx < stages.length) {
                const needM = hold < stages[idx].need;
                const needF = sc && frag < (stages[idx].fragNeed || 0);
                if ((needM && !canMain) || (needF && !canFrag) || days >= LIMIT) { r.never = true; r.tooLong = days >= LIMIT; break; }
                date.setDate(date.getDate() + 1);
                days++;
                if (passEnd && date.getTime() > passEnd.getTime()) mult = 1;
                if (date.getDay() === 4) c.bosses.forEach(b => { if (!b.monthly) addBoss(b); });
                if (date.getDate() === 1) c.bosses.forEach(b => { if (b.monthly) addBoss(b); });
                if (sc) { frag += dailyFrag; advance(); }
            }
            if (!r.never) {
                r.days = days;
                r.endDate = idx > startIdx ? r.stageDates[stages[stages.length - 1].id] : new Date(startDate);
            }
            return r;
        },

        recalc() {
            const c = this.cfg;
            const sc = c.secondaryCurrency;
            const num = n => (n || 0).toLocaleString();
            c.bosses.forEach(b => {
                const g = this.bossGain(b);
                const cell = this.root.querySelector(`.lc-gain-cell[data-boss="${b.id}"]`);
                if (cell) cell.textContent = num(g.main);
                const fcell = this.root.querySelector(`.lc-frag-cell[data-boss="${b.id}"]`);
                if (fcell) fcell.textContent = b.fragRates ? num(g.frag) : '—';
            });

            const r = this.simulate();
            const fmt = new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
            const fmtShort = new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' });

            let gainTxt = `週 ${num(r.weekMain)}`;
            if (r.monthMain) gainTxt += ` + 月 ${num(r.monthMain)}`;
            this.root.querySelector('#lc-out-gain').textContent = gainTxt;
            if (sc) {
                this.root.querySelector('#lc-out-gain').innerHTML = `${c.currencyLabel} ${gainTxt}<br>${sc.label} 週 ${num(r.weekFrag)} + 日 ${num(r.dailyFrag)}`;
                this.root.querySelector('#lc-out-frag-need').textContent = num(r.remainFrag);
            }
            this.root.querySelector('#lc-out-need').textContent = num(r.remainMain);

            const dateEl = this.root.querySelector('#lc-out-date');
            const remainEl = this.root.querySelector('#lc-out-remain');
            const nothingLeft = r.remainMain <= 0 && (!sc || r.remainFrag <= 0);
            if (r.never) {
                dateEl.textContent = r.tooLong ? '20年以上先' : '—';
                remainEl.textContent = '—';
            } else if (nothingLeft && r.days === 0) {
                dateEl.textContent = '達成済み';
                remainEl.textContent = '—';
            } else {
                dateEl.textContent = fmt.format(r.endDate);
                const weeks = Math.floor(r.days / 7);
                const restDays = r.days % 7;
                remainEl.textContent = `${num(r.days)}日（${weeks}週${restDays ? restDays + '日' : ''}）`;
            }

            const startIdx = this.stageIndex();
            c.stages.forEach((st, i) => {
                const tr = this.root.querySelector(`.lc-stage-table tr[data-stage="${st.id}"]`);
                if (!tr) return;
                tr.classList.toggle('done', i < startIdx);
                tr.classList.toggle('cur', i === startIdx);
                const d = r.stageDates[st.id];
                tr.querySelector('.lc-stage-date').textContent = i < startIdx ? '完了' : (d ? fmtShort.format(d) : '—');
            });

            const notes = [];
            if (c.hasPass) {
                notes.push(this.state.passActive && this.state.passEndDate
                    ? `${c.passLabel}は ${this.state.passEndDate} まで${c.passMultiplier}倍で計算します。`
                    : `${c.passLabel}を使うと獲得量が${c.passMultiplier}倍になります。`);
            }
            if (r.lost > 0) notes.push(`上限 ${num(c.maxHold)} を超えて消える ${c.currencyLabel}: 完了までに計 ${num(r.lost)}`);
            this.root.querySelector('#lc-note').textContent = notes.join(' ');
        }
    };
}
