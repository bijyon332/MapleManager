/**
 * Quanah Tools の「Maps」タブ: Event World: Quanah の狩場9マップに、レテのスキル範囲を重ねて見る（2026-12-07 bi 依頼）。
 * マップ画像は maplemaps.net の原寸画像（足場の線とモンスターの当たり判定入り、1px = ゲームの 1px）を
 * public/assets/quanah/maps/<マップID>.webp に置いたもの。
 * スキル範囲は maplebuild.kr の skills.js（KMS 1.2.419 時点、WZ の lt/rb をゲームの px で持つ）の値。
 * 範囲は左向きの値で持ち、w×h の箱の左端から offsetX 右がキャラの位置、下端から offsetY 上が足元。
 * 右向きは左右を反転する。召喚獣の範囲（Vargr・Dread Knight）は召喚獣がキャラの位置にいるとみなす。
 */
const quanahMaps = (() => {
    const LS = 'quanah-maps-v1';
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
    // レテのスキル（GMS 名）。base = 4次・5次の値、vi = 6次（VI）の値。[w, h, offsetX, offsetY]
    const SKILLS = [
        { id: 'majeure', name: 'Majeure', color: '#facc15', base: [470, 270, 420, 80], vi: [510, 270, 460, 80] },
        { id: 'advance', name: 'Edict: Dread Advance', color: '#fb923c', base: [430, 410, 350, 90], vi: [460, 430, 380, 90] },
        { id: 'rampage', name: 'Edict: Rampage', color: '#f472b6', base: [480, 330, 400, 80], vi: [520, 350, 440, 80] },
        { id: 'knight', name: 'Beckon: Dread Knight', color: '#22d3ee', base: [800, 500, 400, 250], vi: [800, 500, 400, 250] },
        { id: 'vargr', name: 'Beckon: Vargr', color: '#4ade80', base: [1150, 500, 575, 250], vi: [1150, 500, 575, 250] },
        { id: 'felstorm', name: 'Edict: Fel Storm', color: '#a78bfa', base: [1480, 1010, 740, 485], vi: [1480, 1010, 740, 485] },
    ];
    const CHAR_H = 90; // 立ち絵の高さ（ゲームの px、目安）

    let rootEl = null;
    let st = null;
    const fhCache = {}; // マップID → 足場の判定用の画素（canvas の ImageData）

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const mapOf = (id) => MAPS.find((m) => m.id === Number(id)) || MAPS[0];
    const src = (m) => `assets/quanah/maps/${m.id}.webp`;

    function load() {
        let s = null;
        try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { s = null; }
        s = s && typeof s === 'object' ? s : {};
        st = {
            map: mapOf(s.map).id,
            vi: s.vi !== false,
            dir: s.dir === 'right' ? 'right' : 'left',
            on: Array.isArray(s.on) ? s.on.filter((id) => SKILLS.some((k) => k.id === id)) : SKILLS.map((k) => k.id),
            pos: s.pos && typeof s.pos === 'object' ? s.pos : {},
            zoom: [0.5, 1].includes(s.zoom) ? s.zoom : 'fit',
        };
    }
    function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { /* 何もしない */ } }

    // 立ち位置。まだ置いていないマップは、真ん中の真下の足場に立たせる
    function posOf(m) {
        const p = st.pos[m.id];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return p;
        return null;
    }
    // 箱の位置（ゲームの px）。左向きの値を、右向きなら反転する
    function boxOf(k, p) {
        const [w, h, ox, oy] = st.vi ? k.vi : k.base;
        const left = st.dir === 'left' ? p.x - ox : p.x - (w - ox);
        return { left, top: p.y - (h - oy), w, h, ox, oy };
    }
    // 前・後ろ・上・下の届く距離
    function reach(k) {
        const [w, h, ox, oy] = st.vi ? k.vi : k.base;
        return { front: ox, back: w - ox, up: h - oy, down: oy, w, h };
    }

    /* ---------- 足場に合わせる ---------- */
    // 画像の足場の線（赤）を、クリックした所から下に探す。縄（縦の赤線）に吸われないよう、左右にも赤があるかを見る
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
    function ensurePos(m) {
        if (posOf(m)) return Promise.resolve();
        return fhData(m).then((fd) => {
            if (posOf(m)) return;
            const x = Math.round(m.w / 2);
            st.pos[m.id] = { x, y: snapY(fd, x, Math.round(m.h * 0.35)) };
            render(true);
        });
    }

    /* ---------- 描画 ---------- */
    function sideHTML(m) {
        const tierRows = TIERS.map(([t, lv]) => `<div class="qm-tier">
                <span class="qm-tier-k">${t}<small>Lv ${lv}</small></span>
                <div class="join">${MAPS.filter((x) => x.tier === t).map((x) => `<button type="button" class="btn btn-sm join-item font-mono w-11 ${x.id === m.id ? 'btn-primary' : ''}" data-qm="map" data-id="${x.id}" aria-pressed="${x.id === m.id}">${x.n}</button>`).join('')}</div>
            </div>`).join('');
        const skillRows = SKILLS.map((k) => {
            const on = st.on.includes(k.id);
            return `<button type="button" class="qm-skill ${on ? 'qm-on' : ''}" data-qm="skill" data-id="${k.id}" aria-pressed="${on}" style="--qm-c:${k.color}">
                    <span class="qm-sw"></span><span class="truncate">${esc(k.name)}${st.vi ? ' VI' : ''}</span></button>`;
        }).join('');
        const seg = (key, val, label) => `<button type="button" class="btn btn-xs join-item ${st[key] === val ? 'btn-active btn-primary' : ''}" data-qm="${key}" data-v="${val}">${label}</button>`;
        return `<div class="mm-face">
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>狩場</h3><span>Proving Fields</span></div>
                <div class="flex flex-col gap-2">${tierRows}</div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>スキル</h3><span>Lethe</span>
                    <div class="mm-sec-r join">${seg('vi', false, '5次まで')}${seg('vi', true, 'VI')}</div></div>
                <div class="flex flex-col gap-1">${skillRows}</div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>向き</h3>
                    <div class="mm-sec-r join">${seg('dir', 'left', '← 左')}${seg('dir', 'right', '右 →')}</div></div>
            </section>
            <section class="mm-sec">
                <p class="mm-note">スキル範囲: <a href="https://maplebuild.kr/" target="_blank" rel="noreferrer" class="link link-hover">maplebuild.kr</a>（KMS の値）<br>マップ: <a href="https://maplemaps.net/quanah" target="_blank" rel="noreferrer" class="link link-hover">maplemaps.net</a></p>
            </section>
        </div>`;
    }

    function mapHTML(m) {
        const p = posOf(m);
        const pct = (v, total) => `${(v / total * 100).toFixed(3)}%`;
        const boxes = p ? SKILLS.filter((k) => st.on.includes(k.id))
            .map((k) => ({ k, b: boxOf(k, p) }))
            .sort((a, b) => b.b.w * b.b.h - a.b.w * a.b.h)
            .map(({ k, b }) => `<div class="qm-box" style="--qm-c:${k.color};left:${pct(b.left, m.w)};top:${pct(b.top, m.h)};width:${pct(b.w, m.w)};height:${pct(b.h, m.h)}"></div>`).join('') : '';
        const ch = p ? `<img class="qm-char ${st.dir === 'left' ? 'qm-flip' : ''}" src="assets/ASMODIAN_Lethe/CharacterIcon.png" alt="Lethe"
                style="left:${pct(p.x, m.w)};top:${pct(p.y, m.h)};height:${pct(CHAR_H, m.h)}">
            <div class="qm-feet" style="left:${pct(p.x, m.w)};top:${pct(p.y, m.h)}"></div>` : '';
        const zoomBtn = (v, label) => `<button type="button" class="btn btn-xs join-item ${st.zoom === v ? 'btn-active btn-primary' : ''}" data-qm="zoom" data-v="${v}">${label}</button>`;
        const rows = SKILLS.map((k) => {
            const r = reach(k), on = st.on.includes(k.id);
            return `<tr class="${on ? '' : 'qm-off'}"><td><span class="qm-dot" style="--qm-c:${k.color}"></span>${esc(k.name)}${st.vi ? ' VI' : ''}</td>
                <td class="text-right font-mono">${r.front}</td><td class="text-right font-mono">${r.back}</td>
                <td class="text-right font-mono">${r.up}</td><td class="text-right font-mono">${r.down}</td>
                <td class="text-right font-mono">${r.w}×${r.h}</td></tr>`;
        }).join('');
        return `<div class="mm-face">
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>Proving Fields: ${m.tier} ${m.n}</h3><span>Lv ${m.lv}・${esc(m.mob)}</span>
                    <div class="mm-sec-r join">${zoomBtn('fit', '全体')}${zoomBtn(0.5, '50%')}${zoomBtn(1, '100%')}</div></div>
                <div class="qm-stage ${st.zoom === 'fit' ? '' : 'qm-zoomed'}">
                    <div class="qm-map" data-qm-map style="aspect-ratio:${m.w} / ${m.h};--qm-ar:${(m.w / m.h).toFixed(4)}${st.zoom === 'fit' ? '' : `;width:${Math.round(m.w * st.zoom)}px`}">
                        <img src="${src(m)}" alt="" draggable="false">${boxes}${ch}
                    </div>
                </div>
            </section>
            <section class="mm-sec">
                <div class="mm-sec-h"><h3>届く距離</h3><span>ゲーム内の px</span></div>
                <div class="overflow-x-auto"><table class="table table-sm qm-table">
                    <thead><tr><th>スキル</th><th class="text-right">前</th><th class="text-right">後ろ</th><th class="text-right">上</th><th class="text-right">下</th><th class="text-right">範囲</th></tr></thead>
                    <tbody>${rows}</tbody></table></div>
            </section>
        </div>`;
    }

    function html() {
        if (!st) load();
        const m = mapOf(st.map);
        ensurePos(m);
        return `<div class="qm-grid">${sideHTML(m)}${mapHTML(m)}</div>`;
    }
    // center: 拡大表示のとき、立ち位置が見える所へスクロールする（マップ・倍率を変えたとき）。
    // それ以外の描き直し（立ち位置・スキルの切り替え）はスクロール位置を保つ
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
        const m = mapOf(st.map), p = posOf(m);
        if (!p || st.zoom === 'fit') return;
        stage.scrollLeft = p.x * st.zoom - stage.clientWidth / 2;
        stage.scrollTop = p.y * st.zoom - stage.clientHeight / 2;
    }

    /* ---------- 操作 ---------- */
    function onClick(ev) {
        const btn = ev.target.closest('[data-qm]');
        if (btn && rootEl.contains(btn)) {
            const act = btn.dataset.qm;
            if (act === 'map') st.map = Number(btn.dataset.id);
            else if (act === 'skill') { const id = btn.dataset.id; st.on = st.on.includes(id) ? st.on.filter((x) => x !== id) : st.on.concat(id); }
            else if (act === 'vi') st.vi = btn.dataset.v === 'true';
            else if (act === 'dir') st.dir = btn.dataset.v === 'right' ? 'right' : 'left';
            else if (act === 'zoom') st.zoom = btn.dataset.v === 'fit' ? 'fit' : Number(btn.dataset.v);
            else return;
            save(); render(act === 'map' || act === 'zoom');
            return;
        }
        const mapEl = ev.target.closest('[data-qm-map]');
        if (!mapEl || !rootEl.contains(mapEl)) return;
        const m = mapOf(st.map);
        const r = mapEl.getBoundingClientRect();
        const x = Math.round((ev.clientX - r.left) / r.width * m.w);
        const y = Math.round((ev.clientY - r.top) / r.height * m.h);
        fhData(m).then((fd) => { st.pos[m.id] = { x, y: snapY(fd, x, y) }; save(); render(); });
    }
    function bind(root) {
        rootEl = root;
        root.addEventListener('click', (ev) => { if (root.querySelector('[data-qm-root]')) onClick(ev); });
    }
    // libae_gear.js の render から呼ぶ。外側の枠だけ返し、中身は html() で入れる
    function shell() {
        if (!st) load();
        requestAnimationFrame(() => { const stage = rootEl && rootEl.querySelector('[data-qm-root] .qm-stage'); if (stage) centerOn(stage); });
        return `<div data-qm-root>${html()}</div>`;
    }

    return { bind, shell, render, MAPS, SKILLS };
})();
window.quanahMaps = quanahMaps;
