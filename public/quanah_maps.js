/**
 * Quanah Tools の「Maps」タブ: Event World: Quanah の狩場9マップに、パーティー（最大3職）のスキル範囲を1つずつ置いて見る
 * （2026-12-07 bi 依頼。PT狩りの配置決め用）。
 * マップ画像は maplemaps.net の原寸画像（足場の赤線とモンスターの当たり判定入り、1px = ゲームの 1px）を
 * public/assets/quanah/maps/<マップID>.webp に置いたもの。
 * スキル範囲とアイコンは public/quanah_maps_skills.js（tools/quanah_maps_skills.py で作る。GMS の職は maplestory.io の v.270 の
 * lt/rb、レテ・エヴァンは maplebuild.kr の値）。範囲は左向きの値 [w, h, 前, 足元から下] で持ち、右向きは左右を反転する。
 * search: true のスキル（Triumph Feather など、敵を追いかける攻撃）は当たり判定ではなく探す範囲なので点線で描く。
 * 蝉（はしごにつかまってアイテムだけ拾う人）はスキルなしのプレイヤー。置くと近くのはしご・ロープに寄せる。
 */
const quanahMaps = (() => {
    const LS = 'quanah-maps-v2';
    const MAPS = [
        { id: 693106101, tier: 'Basic', n: 1, lv: 270, w: 3522, h: 1201, mob: 'Training Orange Mushroom' },
        { id: 693106401, tier: 'Basic', n: 2, lv: 270, w: 1459, h: 2012, mob: 'Training Star Pixie' },
        { id: 693106701, tier: 'Basic', n: 3, lv: 270, w: 2636, h: 1583, mob: 'Training Bellflower Root' },
        { id: 693107001, tier: 'Intermediate', n: 1, lv: 280, w: 3522, h: 1239, mob: 'Training Gallina' },
        { id: 693107301, tier: 'Intermediate', n: 2, lv: 280, w: 1740, h: 2589, mob: 'Training Anguished Spirit' },
        { id: 693107601, tier: 'Intermediate', n: 3, lv: 280, w: 3522, h: 1501, mob: 'Training Aranya' },
        { id: 693107901, tier: 'Advanced', n: 1, lv: 290, w: 3522, h: 1208, mob: 'Training Flora Foot Soldier' },
        { id: 693108201, tier: 'Advanced', n: 2, lv: 290, w: 1459, h: 2076, mob: 'Training Angler Electro Tester' },
        { id: 693108501, tier: 'Advanced', n: 3, lv: 290, w: 2636, h: 2071, mob: 'Training Abyssal Hunter' },
    ];
    const TIERS = [['Basic', 270], ['Intermediate', 280], ['Advanced', 290]];
    const SLOT_COLORS = ['#818cf8', '#fbbf24', '#34d399'];
    const COMMON_COLOR = '#e2e8f0';
    const CHAR_ICON = { lethe: 'ASMODIAN_Lethe', hero: 'EXPLORER_Hero', bishop: 'EXPLORER_Bishop', evan: 'HERO_Evan', angelicbuster: 'NOVA_AngericBuster', lynn: 'JIANGHU_Lynn', hayato: 'SENGOKU_Hayato', erellight: 'SHINE_ErelLight' };
    const CHAR_H = 90; // 立ち絵の高さ（ゲームの px、目安）
    // 蝉のアイコン（はしごにつかまる虫）
    const SEMI_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12.6 14h6.8l-.8 9.5c-.2 1.6-1.3 2.5-2.6 2.5s-2.4-.9-2.6-2.5z" fill="#292524"/>
<path d="M15.2 12.5C12 13 9.3 15.5 9 20.5c-.2 4 .8 7.6 2.6 9.3.9.8 1.9.4 2.3-.7l1.7-6.6z" fill="#e0f2fe" fill-opacity=".55" stroke="#d6d3d1" stroke-width=".9"/>
<path d="M16.8 12.5c3.2.5 5.9 3 6.2 8 .2 4-.8 7.6-2.6 9.3-.9.8-1.9.4-2.3-.7l-1.7-6.6z" fill="#e0f2fe" fill-opacity=".55" stroke="#d6d3d1" stroke-width=".9"/>
<path d="M14.8 14.5c-2.4 1.2-3.6 3.6-3.7 6.6M17.2 14.5c2.4 1.2 3.6 3.6 3.7 6.6" stroke="#a8a29e" stroke-width=".6" fill="none"/>
<path d="M10.2 8.6h11.6c.9 0 1.4.8 1.1 1.6l-1.3 3.4c-.3.7-1 1.1-1.7 1.1h-7.8c-.7 0-1.4-.4-1.7-1.1l-1.3-3.4c-.3-.8.2-1.6 1.1-1.6z" fill="#3f3f46"/>
<path d="M11.3 10.4l1.3 3.1M20.7 10.4l-1.3 3.1M14.6 9.6v2.2M17.4 9.6v2.2" stroke="#84cc16" stroke-width="1" stroke-linecap="round" fill="none"/>
<path d="M11.2 5.6c1.4-.9 3-1.3 4.8-1.3s3.4.4 4.8 1.3l.8 2.2c.2.5-.2 1-.7 1H11.1c-.5 0-.9-.5-.7-1z" fill="#27272a"/>
<circle cx="10.2" cy="6.9" r="1.7" fill="#9a3412"/><circle cx="21.8" cy="6.9" r="1.7" fill="#9a3412"/>
<circle cx="10" cy="6.6" r=".45" fill="#fed7aa"/><circle cx="21.6" cy="6.6" r=".45" fill="#fed7aa"/></svg>`;

    let rootEl = null;
    let st = null;
    const fhCache = {}; // マップID → 足場・はしごの判定用の画素

    const DATA = () => window.QUANAH_MAP_SKILLS || { jobs: [], common: [] };
    const jobOf = (id) => DATA().jobs.find((j) => j.id === id) || null;
    const skillOf = (jobId, id) => (jobOf(jobId)?.skills || []).find((s) => s.id === id) || null;
    const commonOf = (id) => DATA().common.find((c) => c.id === id) || null;
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const mapOf = (id) => MAPS.find((m) => m.id === Number(id)) || MAPS[0];
    const src = (m) => `assets/quanah/maps/${m.id}.webp`;
    const iconSrc = (f) => `assets/quanah/skills/${f}`;
    const useVi = (s) => (st.vi && s.vi) || !s.base;
    const skIcon = (s) => iconSrc(useVi(s) && s.iconVi ? s.iconVi : s.icon);
    const skName = (s) => `${s.name}${st.vi && s.base && JSON.stringify(s.vi) !== JSON.stringify(s.base) ? ' VI' : ''}`;
    const sameTool = (a, b) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

    function load() {
        let s = null;
        try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { s = null; }
        s = s && typeof s === 'object' ? s : {};
        const party = Array.isArray(s.party) ? s.party.slice(0, 3) : ['lethe'];
        while (party.length < 3) party.push(null);
        const items = {};
        if (s.items && typeof s.items === 'object') {
            for (const [k, list] of Object.entries(s.items)) if (Array.isArray(list)) items[k] = list.filter((it) => it && Number.isFinite(it.x) && Number.isFinite(it.y));
        }
        st = {
            map: mapOf(s.map).id,
            vi: s.vi !== false,
            dir: s.dir === 'right' ? 'right' : 'left',
            zoom: [0.5, 1].includes(s.zoom) ? s.zoom : 'fit',
            party: party.map((j) => (jobOf(j) ? j : null)),
            tool: s.tool && typeof s.tool === 'object' ? s.tool : null,
            dawnTier: [0, 1, 2].includes(s.dawnTier) ? s.dawnTier : 2,
            items,
        };
        if (!st.tool && st.party[0]) st.tool = { t: 'skill', slot: 0, id: jobOf(st.party[0]).skills[0].id };
    }
    function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { /* 何もしない */ } }
    const itemsOf = (m) => st.items[m.id] || (st.items[m.id] = []);

    // 置いたものの範囲 [w, h, 前, 足元から下]。範囲の無いもの（キャラ・蝉）は null
    function rangeOf(it) {
        if (it.t === 'skill') { const s = skillOf(it.job, it.id); return s ? (useVi(s) ? s.vi : s.base) : null; }
        if (it.t === 'janusDawn') { const c = commonOf('janusDawn'); return c ? c.tiers[it.tier ?? 2][1] : null; }
        if (it.t === 'janusDusk') { const c = commonOf('janusDusk'); return c ? c.base : null; }
        return null;
    }
    function boxOf(it, r) {
        const [w, h, ox, oy] = r;
        const left = it.dir === 'right' ? it.x - (w - ox) : it.x - ox;
        return { left, top: it.y - (h - oy), w, h };
    }
    const colorOf = (it) => (it.t === 'skill' || it.t === 'char' ? SLOT_COLORS[it.slot] || COMMON_COLOR : COMMON_COLOR);
    function labelOf(it) {
        if (it.t === 'skill') { const s = skillOf(it.job, it.id); return s ? skName(s) : '?'; }
        if (it.t === 'char') return `${jobOf(it.job)?.name || '?'}（キャラ）`;
        if (it.t === 'janusDawn') { const c = commonOf('janusDawn'); return `${c.name}（${c.tiers[it.tier ?? 2][0]}）`; }
        if (it.t === 'janusDusk') return commonOf('janusDusk').name;
        return '蝉';
    }
    function iconOf(it) {
        if (it.t === 'skill') { const s = skillOf(it.job, it.id); return s ? `<img src="${skIcon(s)}" alt="">` : ''; }
        if (it.t === 'char') return `<img src="assets/${CHAR_ICON[it.job]}/CharacterIcon.png" alt="" class="qm-ci">`;
        if (it.t === 'janusDawn' || it.t === 'janusDusk') return `<img src="${iconSrc(commonOf(it.t).icon)}" alt="">`;
        return SEMI_SVG;
    }
    // 選んでいる道具を、置いたときの形にする
    function toolItem() {
        const t = st.tool;
        if (!t) return null;
        if (t.t === 'skill') return st.party[t.slot] && skillOf(st.party[t.slot], t.id) ? { t: 'skill', slot: t.slot, job: st.party[t.slot], id: t.id } : null;
        if (t.t === 'char') return st.party[t.slot] ? { t: 'char', slot: t.slot, job: st.party[t.slot] } : null;
        if (t.t === 'janusDawn') return { t: 'janusDawn', tier: st.dawnTier };
        return { t: t.t };
    }

    /* ---------- 足場・はしごに合わせる ---------- */
    function fhData(m) {
        if (fhCache[m.id] !== undefined) return Promise.resolve(fhCache[m.id]);
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                try {
                    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
                    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
                    fhCache[m.id] = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data };
                } catch (e) { fhCache[m.id] = null; }
                resolve(fhCache[m.id]);
            };
            img.onerror = () => { fhCache[m.id] = null; resolve(null); };
            img.src = src(m);
        });
    }
    function isRed(fd, x, y) {
        if (x < 0 || y < 0 || x >= fd.w || y >= fd.h) return false;
        const i = (y * fd.w + x) * 4, r = fd.d[i], g = fd.d[i + 1], b = fd.d[i + 2];
        return r >= 150 && r - g >= 70 && r - b >= 40;
    }
    // クリックした所から下に足場（横の赤線）を探す。縄（縦の赤線）に吸われないよう、左右にも赤があるかを見る
    function snapY(fd, x, y) {
        if (!fd) return y;
        const y0 = Math.max(0, y - 30), y1 = Math.min(fd.h - 1, y + 600);
        for (let yy = y0; yy <= y1; yy++) {
            let n = 0;
            for (const dx of [-10, -5, 0, 5, 10]) if (isRed(fd, x + dx, yy) || isRed(fd, x + dx, yy + 1)) n++;
            if (n >= 4) return yy;
        }
        return y;
    }
    // 蝉: 左右 60px 以内のはしご・ロープ（縦の赤線）に寄せる
    function snapRope(fd, x, y) {
        if (!fd) return x;
        for (let d = 0; d <= 60; d++) {
            for (const xx of [x - d, x + d]) {
                let n = 0;
                for (const dy of [-16, -8, 0, 8, 16]) if (isRed(fd, xx, y + dy)) n++;
                if (n >= 4) return xx;
            }
        }
        return x;
    }

    /* ---------- 描画 ---------- */
    function toolBtn(tool, inner, title, color) {
        const on = sameTool(st.tool, tool);
        return `<button type="button" class="qm-tool ${on ? 'qm-tool-on' : ''}" data-qm="tool" data-tool='${esc(JSON.stringify(tool))}' title="${esc(title)}" aria-label="${esc(title)}" aria-pressed="${on}" style="--qm-c:${color}">${inner}</button>`;
    }
    function sideHTML(m) {
        const tierRows = TIERS.map(([t, lv]) => `<div class="qm-tier">
                <span class="qm-tier-k">${t}<small>Lv ${lv}</small></span>
                <div class="join">${MAPS.filter((x) => x.tier === t).map((x) => `<button type="button" class="btn btn-sm join-item font-mono w-11 ${x.id === m.id ? 'btn-primary' : ''}" data-qm="map" data-id="${x.id}" aria-pressed="${x.id === m.id}">${x.n}</button>`).join('')}</div>
            </div>`).join('');
        const jobOpts = (cur) => `<option value="">—</option>${DATA().jobs.map((j) => `<option value="${j.id}"${j.id === cur ? ' selected' : ''}>${esc(j.name)}</option>`).join('')}`;
        const slots = st.party.map((jid, i) => {
            const j = jid ? jobOf(jid) : null;
            const tools = j ? [toolBtn({ t: 'char', slot: i }, `<img src="assets/${CHAR_ICON[j.id]}/CharacterIcon.png" alt="" class="qm-ci">`, `${j.name}（キャラ）`, SLOT_COLORS[i])]
                .concat(j.skills.filter((s) => s.base || st.vi).map((s) => toolBtn({ t: 'skill', slot: i, id: s.id }, `<img src="${skIcon(s)}" alt="">`, skName(s) + (s.search ? '（探す範囲）' : ''), SLOT_COLORS[i]))).join('') : '';
            return `<div class="flex flex-col gap-1.5">
                    <div class="flex items-center gap-2"><span class="qm-slot-mark" style="background:${SLOT_COLORS[i]}"></span>
                        <select class="select select-sm flex-1" data-qm="job" data-slot="${i}" aria-label="${i + 1}人目の職業">${jobOpts(jid)}</select></div>
                    ${j ? `<div class="qm-tools">${tools}</div>` : ''}
                </div>`;
        }).join('');
        const dawn = commonOf('janusDawn'), dusk = commonOf('janusDusk');
        const seg = (key, val, label) => `<button type="button" class="btn btn-xs join-item ${st[key] === val ? 'btn-active btn-primary' : ''}" data-qm="${key}" data-v="${val}">${label}</button>`;
        return `<div class="mm-face">
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>狩場</h3><span>Proving Fields</span></div>
                <div class="flex flex-col gap-2">${tierRows}</div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>パーティー</h3>
                    <div class="mm-sec-r join">${seg('vi', false, '5次まで')}${seg('vi', true, 'VI')}</div></div>
                <div class="flex flex-col gap-3">${slots}</div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>共通</h3></div>
                <div class="qm-tools">
                    ${dawn ? toolBtn({ t: 'janusDawn' }, `<img src="${iconSrc(dawn.icon)}" alt="">`, `${dawn.name}（設置）`, COMMON_COLOR) : ''}
                    ${dusk ? toolBtn({ t: 'janusDusk' }, `<img src="${iconSrc(dusk.icon)}" alt="">`, dusk.name, COMMON_COLOR) : ''}
                    ${toolBtn({ t: 'semi' }, SEMI_SVG, '蝉（はしごで拾う人）', COMMON_COLOR)}
                </div>
                ${dawn ? `<div class="flex items-center gap-2"><span class="lg-k w-10">Dawn</span><div class="join">${dawn.tiers.map((t, i) => `<button type="button" class="btn btn-xs join-item ${st.dawnTier === i ? 'btn-active btn-primary' : ''}" data-qm="dawnTier" data-v="${i}">${t[0]}</button>`).join('')}</div></div>` : ''}
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>向き</h3>
                    <div class="mm-sec-r join">${seg('dir', 'left', '← 左')}${seg('dir', 'right', '右 →')}</div></div>
            </section>
            <section class="mm-sec">
                <p class="mm-note">マップ: <a href="https://maplemaps.net/quanah" target="_blank" rel="noreferrer" class="link link-hover">maplemaps.net</a><br>
                    スキル範囲: GMS v.270 のデータ（<a href="https://maplestory.io/" target="_blank" rel="noreferrer" class="link link-hover">maplestory.io</a>）。Lethe・Evan・Sol Janus: Dawn は <a href="https://maplebuild.kr/" target="_blank" rel="noreferrer" class="link link-hover">maplebuild.kr</a>（KMS の値）</p>
            </section>
        </div>`;
    }

    function toolLabel() {
        const it = toolItem();
        if (!it) return '左で置くものを選ぶ';
        return labelOf(it);
    }

    function mapHTML(m) {
        const pct = (v, total) => `${(v / total * 100).toFixed(3)}%`;
        const items = itemsOf(m);
        const withR = items.map((it) => ({ it, r: rangeOf(it) }));
        const boxes = withR.filter((x) => x.r).map((x) => ({ ...x, b: boxOf(x.it, x.r) }))
            .sort((a, b) => b.b.w * b.b.h - a.b.w * a.b.h)
            .map(({ it, b }) => {
                const s = it.t === 'skill' ? skillOf(it.job, it.id) : null;
                return `<div class="qm-box ${s && s.search ? 'qm-search' : ''}" style="--qm-c:${colorOf(it)};left:${pct(b.left, m.w)};top:${pct(b.top, m.h)};width:${pct(b.w, m.w)};height:${pct(b.h, m.h)}"></div>`;
            }).join('');
        const marks = items.map((it) => {
            const pos = `left:${pct(it.x, m.w)};top:${pct(it.y, m.h)}`;
            if (it.t === 'char') return `<img class="qm-char ${it.dir === 'left' ? 'qm-flip' : ''}" src="assets/${CHAR_ICON[it.job]}/CharacterIcon.png" alt="" style="${pos};height:${pct(CHAR_H, m.h)}"><div class="qm-feet" style="${pos};--qm-c:${colorOf(it)}"></div>`;
            if (it.t === 'semi') return `<div class="qm-semi" style="${pos}">${SEMI_SVG}</div>`;
            return `<div class="qm-pin" style="${pos};--qm-c:${colorOf(it)}">${iconOf(it)}</div>`;
        }).join('');
        const zoomBtn = (v, label) => `<button type="button" class="btn btn-xs join-item ${st.zoom === v ? 'btn-active btn-primary' : ''}" data-qm="zoom" data-v="${v}">${label}</button>`;
        const dash = '<span class="text-base-content/30">—</span>';
        const rows = items.length ? items.map((it, i) => {
            const r = rangeOf(it);
            const s = it.t === 'skill' ? skillOf(it.job, it.id) : null;
            const n = (v) => (r ? v : dash);
            return `<tr><td><span class="qm-li" style="--qm-c:${colorOf(it)}">${iconOf(it)}</span></td>
                <td><span class="text-white">${esc(labelOf(it))}</span>${s && s.search ? '<span class="qm-tag">探す範囲</span>' : ''}</td>
                <td>${it.t === 'skill' ? esc(jobOf(it.job)?.name || '') : ''}</td>
                <td>${r || it.t === 'char' ? `<button type="button" class="btn btn-xs btn-ghost px-1.5" data-qm="flip" data-i="${i}" title="向きを変える">${it.dir === 'right' ? '右 →' : '← 左'}</button>` : ''}</td>
                <td class="text-right font-mono">${n(r && r[2])}</td><td class="text-right font-mono">${n(r && r[0] - r[2])}</td>
                <td class="text-right font-mono">${n(r && r[1] - r[3])}</td><td class="text-right font-mono">${n(r && r[3])}</td>
                <td class="text-right"><button type="button" class="btn btn-xs btn-ghost btn-square" data-qm="del" data-i="${i}" aria-label="消す"><i data-lucide="x" class="w-3.5 h-3.5"></i></button></td></tr>`;
        }).join('') : `<tr><td></td><td>${dash}</td><td></td><td></td><td class="text-right font-mono">${dash}</td><td class="text-right font-mono">${dash}</td><td class="text-right font-mono">${dash}</td><td class="text-right font-mono">${dash}</td><td></td></tr>`;
        const ti = toolItem();
        return `<div class="mm-face">
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>Proving Fields: ${m.tier} ${m.n}</h3><span>Lv ${m.lv}・${esc(m.mob)}</span>
                    <div class="mm-sec-r join">${zoomBtn('fit', '全体')}${zoomBtn(0.5, '50%')}${zoomBtn(1, '100%')}</div></div>
                <div class="qm-now"><span class="lg-k">置くもの</span>${ti ? `<span class="qm-li" style="--qm-c:${colorOf(ti)}">${iconOf(ti)}</span>` : ''}<b class="${ti ? 'text-white' : 'text-base-content/40'}">${esc(toolLabel())}</b>
                    <span class="ml-auto text-base-content/40">クリックで置く・右クリックで消す</span></div>
                <div class="qm-stage ${st.zoom === 'fit' ? '' : 'qm-zoomed'}">
                    <div class="qm-map ${ti ? '' : 'qm-idle'}" data-qm-map style="aspect-ratio:${m.w} / ${m.h};--qm-ar:${(m.w / m.h).toFixed(4)}${st.zoom === 'fit' ? '' : `;width:${Math.round(m.w * st.zoom)}px`}">
                        <img src="${src(m)}" alt="" draggable="false">${boxes}${marks}
                    </div>
                </div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>置いたもの</h3><span>届く距離はゲーム内の px</span>
                    <div class="mm-sec-r"><button type="button" class="btn btn-xs btn-ghost" data-qm="clear" ${items.length ? '' : 'disabled'}><i data-lucide="trash-2" class="w-3 h-3"></i>全部消す</button></div></div>
                <div class="overflow-x-auto"><table class="table table-sm qm-table">
                    <thead><tr><th class="w-10"></th><th>スキル</th><th>職業</th><th>向き</th><th class="text-right">前</th><th class="text-right">後ろ</th><th class="text-right">上</th><th class="text-right">下</th><th class="w-8"></th></tr></thead>
                    <tbody>${rows}</tbody></table></div>
            </section>
        </div>`;
    }

    function html() {
        if (!st) load();
        const m = mapOf(st.map);
        return `<div class="qm-grid">${sideHTML(m)}${mapHTML(m)}</div>`;
    }
    // center: 拡大表示のとき、最初に置いたもの（無ければ真ん中）が見える所へスクロールする（マップ・倍率を変えたとき）。
    // それ以外の描き直しはスクロール位置を保つ
    function render(center) {
        if (!rootEl) return;
        const host = rootEl.querySelector('[data-qm-root]');
        if (!host) return;
        const old = host.querySelector('.qm-stage');
        const keep = old ? [old.scrollLeft, old.scrollTop] : null;
        host.innerHTML = html();
        if (window.lucide) lucide.createIcons();
        const stage = host.querySelector('.qm-stage');
        if (!stage) return;
        if (center || !keep) centerOn(stage); else [stage.scrollLeft, stage.scrollTop] = keep;
    }
    function centerOn(stage) {
        if (st.zoom === 'fit') return;
        const m = mapOf(st.map), it = itemsOf(m)[0];
        stage.scrollLeft = (it ? it.x : m.w / 2) * st.zoom - stage.clientWidth / 2;
        stage.scrollTop = (it ? it.y : m.h / 2) * st.zoom - stage.clientHeight / 2;
    }

    /* ---------- 操作 ---------- */
    function mapPoint(ev, mapEl) {
        const m = mapOf(st.map), r = mapEl.getBoundingClientRect();
        return { m, x: Math.round((ev.clientX - r.left) / r.width * m.w), y: Math.round((ev.clientY - r.top) / r.height * m.h), scale: r.width / m.w };
    }
    function onClick(ev) {
        const btn = ev.target.closest('[data-qm]');
        if (btn && rootEl.contains(btn)) {
            const act = btn.dataset.qm, m = mapOf(st.map);
            if (act === 'map') st.map = Number(btn.dataset.id);
            else if (act === 'tool') { const t = JSON.parse(btn.dataset.tool); st.tool = sameTool(st.tool, t) ? null : t; }
            else if (act === 'vi') st.vi = btn.dataset.v === 'true';
            else if (act === 'dir') st.dir = btn.dataset.v === 'right' ? 'right' : 'left';
            else if (act === 'dawnTier') { st.dawnTier = Number(btn.dataset.v); st.tool = { t: 'janusDawn' }; }
            else if (act === 'zoom') st.zoom = btn.dataset.v === 'fit' ? 'fit' : Number(btn.dataset.v);
            else if (act === 'flip') { const it = itemsOf(m)[Number(btn.dataset.i)]; if (it) it.dir = it.dir === 'right' ? 'left' : 'right'; }
            else if (act === 'del') itemsOf(m).splice(Number(btn.dataset.i), 1);
            else if (act === 'clear') st.items[m.id] = [];
            else return;
            save(); render(act === 'map' || act === 'zoom');
            return;
        }
        const mapEl = ev.target.closest('[data-qm-map]');
        if (!mapEl || !rootEl.contains(mapEl)) return;
        const base = toolItem();
        if (!base) return;
        const { m, x, y } = mapPoint(ev, mapEl);
        fhData(m).then((fd) => {
            const it = Object.assign(base, { x, y, dir: st.dir });
            if (it.t === 'semi') it.x = snapRope(fd, x, y);
            else it.y = snapY(fd, x, y);
            itemsOf(m).push(it); save(); render();
        });
    }
    // 右クリック: いちばん近い置いたもの（画面で 40px 以内）を消す
    function onContext(ev) {
        const mapEl = ev.target.closest('[data-qm-map]');
        if (!mapEl || !rootEl.contains(mapEl)) return;
        ev.preventDefault();
        const { m, x, y, scale } = mapPoint(ev, mapEl);
        const list = itemsOf(m);
        let best = -1, bd = 40 / scale;
        list.forEach((it, i) => { const d = Math.hypot(it.x - x, it.y - y); if (d < bd) { bd = d; best = i; } });
        if (best >= 0) { list.splice(best, 1); save(); render(); }
    }
    function onChange(ev) {
        const el = ev.target.closest('[data-qm="job"]');
        if (!el || !rootEl.contains(el)) return;
        const i = Number(el.dataset.slot);
        st.party[i] = jobOf(el.value) ? el.value : null;
        // 職を変えたら、その枠で置いていたものは消す（同じ色のまま別の職になるため）
        for (const k of Object.keys(st.items)) st.items[k] = st.items[k].filter((it) => !((it.t === 'skill' || it.t === 'char') && it.slot === i));
        const j = jobOf(st.party[i]);
        if (j) st.tool = { t: 'skill', slot: i, id: j.skills[0].id };
        else if (st.tool && st.tool.slot === i) st.tool = null;
        save(); render();
    }
    function bind(root) {
        rootEl = root;
        root.addEventListener('click', (ev) => { if (root.querySelector('[data-qm-root]')) onClick(ev); });
        root.addEventListener('contextmenu', (ev) => { if (root.querySelector('[data-qm-root]')) onContext(ev); });
        root.addEventListener('change', (ev) => { if (root.querySelector('[data-qm-root]')) onChange(ev); });
    }
    // libae_gear.js の render から呼ぶ。外側の枠だけ返し、中身は html() で入れる
    function shell() {
        if (!st) load();
        requestAnimationFrame(() => { const stage = rootEl && rootEl.querySelector('[data-qm-root] .qm-stage'); if (stage) centerOn(stage); });
        return `<div data-qm-root>${html()}</div>`;
    }

    return { bind, shell, render, MAPS };
})();
window.quanahMaps = quanahMaps;
