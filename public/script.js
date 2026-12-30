// 起動時に読むのは config / class_data / community_store とこのファイルだけ。
// 各アプリのHTML断片とJSは、そのアプリを初めて開いたときに読む（APPS / loadAppAssets）。
// Chart.js は EXP Leaderboard と HEXA だけが使う。
const CHART_JS = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';

const app = {
    data: { config: { charMaxCrystals: 14, worldMaxCrystals: 180, revenueMode: 'weekly', activeServer: 'KRONOS' }, characters: [], masterBosses: [], memo: "" },
    activeCharId: null,
    currentApp: 'planner',
    bcCharId: null, bcSelected: {}, bcParty: {}, bcDiff: {},
    DEFAULT_IMG_OFFSET_X: 50,
    DEFAULT_IMG_OFFSET_Y: 50,
    DEFAULT_IMG_SCALE: 100,

    // ランキングAPIの職名から CLASS_DATA のエントリを引く。改名された職は
    // CLASS_ALIASES で旧エントリへ読み替える（例: Blade Master → Dual Blade）。
    classByJobName(jobName) {
        if (typeof CLASS_DATA === 'undefined' || !jobName) return null;
        const t = String(jobName).toLowerCase().replace(/[^a-z0-9]/g, '');
        const aliasId = (window.CLASS_ALIASES || {})[t];
        return Object.values(CLASS_DATA).flat()
            .find(j => (aliasId ? j.id === aliasId : j.name.toLowerCase().replace(/[^a-z0-9]/g, '') === t)) || null;
    },

    // 職業の絵の透かしの位置と大きさ（job_art.js）。DEV の Job Art Position で調整中の値
    // （この端末の localStorage）があればそちらを優先して、ダッシュボードですぐ確かめられるようにする。
    JOB_ART_DRAFT_KEY: 'mm-jobart-draft',
    jobArtDraft() {
        try { return JSON.parse(localStorage.getItem(this.JOB_ART_DRAFT_KEY) || '{}'); } catch (e) { return {}; /* 読めなければ下書きなし */ }
    },
    // 職の透かしに使う絵（立ち絵 stand／イラスト illust）と、その絵用の位置。
    // 下書きのキーは 立ち絵の位置＝id、イラストの位置＝id:illust、どちらを使うか＝id:use
    jobArtOf(cls) {
        const d = this.jobArtDraft();
        const use = d[cls.id + ':use'] || (JOB_ART_USE_ILLUST.includes(cls.id) ? 'illust' : 'stand');
        const kind = cls.illust && use === 'illust' ? 'illust' : 'stand';
        const pos = kind === 'illust'
            ? { ...JOB_ART_ILLUST_DEFAULT, ...(JOB_ART_ILLUST_POS[cls.id] || {}), ...(d[cls.id + ':illust'] || {}) }
            : { ...JOB_ART_DEFAULT, ...(JOB_ART_POS[cls.id] || {}), ...(d[cls.id] || {}) };
        return { ...pos, id: cls.id, kind, src: kind === 'illust' ? cls.illust : cls.path };
    },
    jobArtFor(char) {
        const all = typeof CLASS_DATA === 'undefined' ? [] : Object.values(CLASS_DATA).flat();
        const cls = all.find(j => j.path === char.classImage) || this.classByJobName(char.job);
        return cls ? this.jobArtOf(cls) : null;
    },
    // f（左右反転）のときは透かしの欄ごと裏返すので、位置を left 基準にして見た目は右端からの距離のままにする。
    // --wm-face は右上の顔のあたりを濃くする範囲の中心（裏返すと左右も入れ替わる）
    JOB_ART_BASE_W: 304,
    jobArtVars(pos) {
        // 縁を薄くするマスクの大きさ（幅は絵と同じ%、高さは幅×縦横比）。KMS イラストは 960x540、立ち絵は 395x400
        const illust = pos.kind === 'illust';
        const edge = `;--wm-mw:${pos.z}%;--wm-zr:${+(pos.z / 100 * (illust ? 540 / 960 : 400 / 395)).toFixed(4)};--wm-ef:${illust ? '18%' : '0%'}`;
        // 位置は Job Art Position のカード（ボス欄の幅 304px）で合わせた px。カードの幅が変わっても
        // 同じ構図に見えるよう、欄の幅に対する割合に直す（100cqw は padding を除いた幅なので、左右の --mx-pad を足す）
        const at = (px) => `calc((100cqw + var(--mx-pad) * 2) * ${+(px / this.JOB_ART_BASE_W).toFixed(4)})`;
        // 上にメルの帯（36px）を敷いたので、顔が帯に隠れない分だけ絵を下げる
        const top = `calc((100cqw + var(--mx-pad) * 2) * ${+(pos.y / this.JOB_ART_BASE_W).toFixed(4)} + 28px)`;
        return (pos.f
            ? `;--wm-pos:left ${at(pos.x)} top ${top};--wm-size:${pos.z}% auto;--wm-flip:-1;--wm-mask:to left;--wm-face:20%`
            : `;--wm-pos:right ${at(pos.x)} top ${top};--wm-size:${pos.z}% auto;--wm-flip:1;--wm-mask:to right;--wm-face:80%`) + edge;
    },
    // カードの角の飾り線に使うサーバー色（Tailwind の色名 → 400 の値。既定の2色はトークンから読む。ほかは System で選ぶ人向けの色見本）
    SERVER_HEX: { emerald: 'var(--mm-kronos)', purple: 'var(--mm-challenger)', violet: '#a78bfa', indigo: '#818cf8', sky: '#38bdf8', cyan: '#22d3ee', teal: '#2dd4bf', amber: '#fbbf24', yellow: '#facc15', orange: '#fb923c', rose: '#fb7185', red: '#f87171', pink: '#f472b6', blue: '#60a5fa', lime: '#a3e635', green: '#4ade80' },
    getCharImgStyle(char) {
        // Slider value: 0 = image at left, 100 = image at right (intuitive).
        // CSS object-position is inverted, so we flip when applying.
        const x = char?.imgOffsetX ?? this.DEFAULT_IMG_OFFSET_X;
        const cssX = 100 - x;
        return `position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${cssX}% center;`;
    },

    // Nexon Ranking APIへのリクエスト: CORSプロキシ経由（フォールバック付き）
    async _fetchRanking(characterName, timeoutMs = 15000) {
        const nexonUrl = `https://www.nexon.com/api/maplestory/ranking/v1/no-auth/na/overall?id=legendary&reboot_index=0&page_index=1&character_name=${encodeURIComponent(characterName)}`;
        const endpoints = [
            `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(nexonUrl)}`,
            `/api?name=${encodeURIComponent(characterName)}`,
            `https://api.allorigins.win/raw?url=${encodeURIComponent(nexonUrl)}`,
            `https://corsproxy.io/?${encodeURIComponent(nexonUrl)}`
        ];
        const errors = [];
        for (const url of endpoints) {
            try {
                const controller = new AbortController();
                const tid = setTimeout(() => controller.abort(), timeoutMs);
                const res = await fetch(url, { signal: controller.signal });
                clearTimeout(tid);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (data && data.error) throw new Error(data.error);
                return { data, usedUrl: url };
            } catch (e) {
                const msg = e.name === 'AbortError' ? 'timeout' : e.message;
                errors.push(`${url.split('?')[0]}: ${msg}`);
                console.warn(`API attempt failed (${url}):`, msg);
            }
        }
        throw new Error('All API endpoints failed. ' + errors.join(' | '));
    },


    init() {
        this.loadData();
        // Ensure ALL is default if activeServer is invalid
        if (!['KRONOS', 'CHALLENGER', 'ALL'].includes(this.data.config.activeServer)) {
            this.data.config.activeServer = 'ALL';
        }
        this.startResetWatcher();
        this.startClock();
        this.markUnavailableApps();
        lucide.createIcons();
        this.syncConfigUI();
        this.updateServerUI();
        this.navigate('dashboard');
        this.loadJobSelect();
        this.initCommunity();
        this.prefetchHexa();
        this.initAppRouting();
    },
    // APPS の unavailable があるアプリは、サイドバーの項目に注意マークと説明を付ける。
    markUnavailableApps() {
        for (const [name, entry] of Object.entries(this.APPS)) {
            const btn = entry.unavailable && document.getElementById(`app-${name}`);
            if (!btn || btn.querySelector('.nav-alert')) continue;
            btn.title = `${btn.title}\n⚠ ${entry.unavailable}`;
            btn.insertAdjacentHTML('beforeend',
                `<span class="nav-alert" aria-label="${entry.unavailable}"><i data-lucide="triangle-alert"></i></span>`);
        }
    },
    loadJobSelect() {
        if (typeof CLASS_DATA === 'undefined') return;
        const sel = document.getElementById('char-job-select');
        if (!sel) return;
        sel.innerHTML = '<option value="">職業を選ぶ</option>';
        Object.keys(CLASS_DATA).forEach(group => {
            const grp = document.createElement('optgroup');
            grp.label = group;
            CLASS_DATA[group].forEach(cls => {
                const opt = document.createElement('option');
                opt.value = cls.id;
                opt.innerText = cls.name;
                opt.dataset.group = group;
                opt.dataset.path = cls.path;
                opt.dataset.name = cls.name;
                grp.appendChild(opt);
            });
            sel.appendChild(grp);
        });
    },
    onJobSelect(val) {
        const sel = document.getElementById('char-job-select');
        const opt = sel.options[sel.selectedIndex];
        const f = document.getElementById('char-form');
        if (val && opt) {
            f.job.value = opt.dataset.name;
            // 立ち絵の位置のプレビュー（カードは職業の画像を使う）
            const posImg = document.getElementById('pos-preview-img');
            if (posImg) { posImg.src = opt.dataset.path; posImg.style.display = ''; }
        }
        this.updateCharAvatar();
    },

    // 左上の画像: Fetch で取れたキャラ画像があればそれ、無ければ職業の画像。
    updateCharAvatar() {
        const f = document.getElementById('char-form');
        const img = document.getElementById('char-avatar-img');
        const ph = document.getElementById('char-avatar-ph');
        if (!f || !img) return;
        const sel = document.getElementById('char-job-select');
        const opt = sel && sel.value ? sel.options[sel.selectedIndex] : null;
        const src = (f.image.value && f.image.value.startsWith('http')) ? f.image.value : (opt ? opt.dataset.path : '');
        img.onerror = () => { img.classList.add('hidden'); if (ph) ph.classList.remove('hidden'); };
        if (src) { img.src = src; img.classList.remove('hidden'); if (ph) ph.classList.add('hidden'); }
        else { img.removeAttribute('src'); img.classList.add('hidden'); if (ph) ph.classList.remove('hidden'); }
    },

    togglePortraitPop(force) {
        const pop = document.getElementById('portrait-pop');
        if (!pop) return;
        const show = typeof force === 'boolean' ? force : pop.classList.contains('hidden');
        pop.classList.toggle('hidden', !show);
    },

    setCharRole(v) {
        const f = document.getElementById('char-form');
        f.role.value = v;
        document.querySelectorAll('#cm-role [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
    },

    setCharServer(v) {
        const f = document.getElementById('char-form');
        f.server.value = v;
        // 選択中の見た目は .mm-seg のまま。サーバー色は左の四角（--c）だけに付ける
        document.querySelectorAll('#cm-server [data-v]').forEach(b => {
            const col = b.dataset.v === 'KRONOS' ? (this.data.config.serverKColor || 'emerald') : (this.data.config.serverCColor || 'purple');
            b.style.setProperty('--c', this.SERVER_HEX[col] || 'var(--mm-tx-sub)');
            b.setAttribute('aria-pressed', b.dataset.v === v);
        });
    },

    // 編集中のキャラの HEXA / Upgrade Priority / Scouter を開く。保存前の新規キャラでは押せない。
    openLinkedFromModal(kind) {
        const cid = this.activeCharId;
        if (!cid) return;
        this.closeCharModal();
        if (kind === 'hexa' && typeof hexaTracker !== 'undefined') hexaTracker.openForCharacter(cid);
        if (kind === 'gear') this.openGearForCharacter(cid);
        if (kind === 'scouter') this.openScouterForCharacter(cid);
        if (kind === 'symbol') this.openSymbolForCharacter(cid);
    },

    onImagePosChange() {
        const x = parseInt(document.getElementById('pos-x-slider')?.value ?? this.DEFAULT_IMG_OFFSET_X);
        const cssX = 100 - x;
        const img = document.getElementById('pos-preview-img');
        if (img) img.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${cssX}% center;`;
        const xv = document.getElementById('pos-x-val'); if (xv) xv.innerText = `${x}%`;
    },

    resetImagePos() {
        const xs = document.getElementById('pos-x-slider');
        if (xs) xs.value = this.DEFAULT_IMG_OFFSET_X;
        this.onImagePosChange();
    },

    applyImagePosToUI(char) {
        const xs = document.getElementById('pos-x-slider');
        const img = document.getElementById('pos-preview-img');
        if (xs) xs.value = char?.imgOffsetX ?? this.DEFAULT_IMG_OFFSET_X;
        const cls = char ? (char.classImage || (this.classByJobName(char.job) || {}).path || '') : '';
        if (img) { img.src = cls; img.style.display = ''; }
        this.onImagePosChange();
    },
    // Planner のデータはこのブラウザだけのもの（共有DBには載せない）。
    // ただしコミュニティ名簿で「自分」を選んでいるときは、その人ごとに分けて持つ。
    // 1台のPCを何人かで使っても、名前を切り替えれば各自の週ボスが出てくる。
    //
    // キーに使うのは Discord名。メンバーidは名簿を共有DBから読み直すたびに
    // 振り直されることがあり、idをキーにすると「保存先が勝手に変わって
    // 前のデータが行方不明になる」事故が起きる。
    plannerKey() {
        const cs = window.communityStore;
        const me = cs && cs.me();
        return me ? `gms_v24_data::${me.discordName}` : 'gms_v24_data';
    },
    // 未保存の人に切り替えたときの初期値。既存の this.data を使い回すと
    // 前の人のキャラがそのまま残ってしまうので、必ず新しい入れ物を作る。
    emptyPlannerData() {
        return {
            config: { charMaxCrystals: 14, worldMaxCrystals: 180, revenueMode: 'weekly', activeServer: 'KRONOS' },
            characters: [], masterBosses: this.bossMaster([]), memo: '',
            resetCheckedAt: Date.now()
        };
    },
    // 「自分」を選ぶ前のデータや、旧いキー方式で保存されたデータを拾う。
    // 見つけた元のキーは消さずに残すので、取り違えても元に戻せる。
    findLegacyPlannerData(key) {
        const cs = window.communityStore;
        const me = cs && cs.me();
        if (me) {
            // 一時期この形式で保存していた（メンバーidをキーにしていた頃のもの）
            const byId = localStorage.getItem(`gms_v24_data::${me.id}`);
            if (byId) return byId;
        }
        // 「自分」を選ぶ前から使っていたデータ。最初に選んだ人だけが引き継ぐ。
        const claimedBy = localStorage.getItem('gms_v24_legacy_owner');
        if (!claimedBy || claimedBy === key) {
            const legacy = localStorage.getItem('gms_v24_data');
            if (legacy) { localStorage.setItem('gms_v24_legacy_owner', key); return legacy; }
        }
        return null;
    },
    // ボスの名前・難易度・結晶価格は保存データに持たず、毎回 config.js の DEFAULT_BOSSES から作る。
    // 以前は最初に開いたときの一覧をそのまま保存していたので、config.js で価格を直しても
    // 既存の利用者には届かなかった。DEFAULT_BOSSES に無いid（昔のタスク画面で足した自作ボス）だけは
    // 選択が消えないよう保存データから引き継ぐ。
    bossMaster(saved) {
        const out = DEFAULT_BOSSES.map(b => ({ ...b }));
        const have = new Set(out.map(b => b.id));
        (Array.isArray(saved) ? saved : []).forEach(b => { if (b && b.id && !have.has(b.id)) out.push({ ...b }); });
        return out;
    },
    loadData() {
        const key = this.plannerKey();
        this.dataKey = key;   // この this.data がどのキーの中身なのかを覚えておく
        try {
            let stored = localStorage.getItem(key);
            if (!stored && key !== 'gms_v24_data') stored = this.findLegacyPlannerData(key);
            if (stored) {
                this.data = JSON.parse(stored);
                this.data.masterBosses = this.bossMaster(this.data.masterBosses);
                if (!this.data.config) this.data.config = { charMaxCrystals: 14, worldMaxCrystals: 180, revenueMode: 'weekly', activeServer: 'KRONOS' };
            } else {
                this.data = this.emptyPlannerData();
            }
        } catch (e) {
            this.data = this.emptyPlannerData();
        }
        // どのデータ（「自分」ごと）を読み込んでも、その場でリセットを確かめる。
        this.checkResets();
    },
    // 保存先は「いま画面に出しているデータを読み込んだキー」でなければならない。
    // 名簿の読み込みは非同期なので、起動直後と読み込み後で plannerKey() の値が
    // 変わりうる。そのズレたまま書くと、別のキーを空データで潰してしまう。
    saveData(opts) {
        const key = this.plannerKey();
        if (this.dataKey && key !== this.dataKey) {
            console.warn('[Planner] 保存先が変わったため書き込みを見送り、読み直します:', this.dataKey, '→', key);
            this.loadData();
            this.renderDashboard();
            this.renderCharacters();
            return;
        }
        // 中身のある記録を空のデータで潰さない（キャラの全削除は allowEmpty で通す）。
        if (!(opts && opts.allowEmpty) && !this.data.characters.length) {
            const prev = localStorage.getItem(key);
            if (prev) {
                try {
                    const old = JSON.parse(prev);
                    if (old && Array.isArray(old.characters) && old.characters.length) {
                        console.warn('[Planner] 空のデータで既存の記録を上書きしようとしたので中止しました:', key);
                        return;
                    }
                } catch (e) { /* 壊れている記録なら上書きしてよい */ }
            }
        }
        localStorage.setItem(key, JSON.stringify(this.data));
    },

    // 名簿で「自分」を選び直したときに、その人の Planner データへ入れ替える。
    switchPlannerOwner(memberId) {
        const cs = window.communityStore;
        if (!cs) return;
        this.saveData();          // いま開いている人の分を確定させてから
        cs.setMe(memberId);
        this.loadData();
        this.syncConfigUI();
        this.updateServerUI();
        this.navigate('characters');
        this.renderCommunityBar();
    },

    setServer(s) {
        if (this.data.config.activeServer === s) {
            this.data.config.activeServer = 'ALL';
        } else {
            this.data.config.activeServer = s;
        }
        this.saveData();
        this.updateServerUI();
        this.renderDashboard();
        this.renderCharacters();
        this.syncConfigUI();
    },

    syncConfigUI() {
        const cmEl = document.getElementById('config-char-crystals');
        const wmEl = document.getElementById('config-world-crystals');
        if (cmEl) cmEl.value = this.data.config.charMaxCrystals || 14;
        if (wmEl) wmEl.value = this.data.config.worldMaxCrystals || 180;
    },

    updateServerUI() {
        const srv = this.data.config.activeServer;
        const kBtn = document.getElementById('btn-server-kronos');
        const cBtn = document.getElementById('btn-server-challenger');

        if (kBtn && cBtn) {
            const base = "px-2 py-0.5 text-[11px] font-bold transition-all border";

            const kActive = "bg-emerald-950/40 text-emerald-200 border-emerald-800 shadow-sm";
            const cActive = "bg-purple-950/40 text-purple-200 border-purple-800 shadow-sm";
            const inactive = "text-slate-500 border-transparent hover:text-slate-300";

            if (srv === 'KRONOS') {
                kBtn.className = `${base} ${kActive}`;
                cBtn.className = `${base} ${inactive}`;
            } else if (srv === 'CHALLENGER') {
                kBtn.className = `${base} ${inactive}`;
                cBtn.className = `${base} ${cActive}`;
            } else {
                kBtn.className = `${base} ${kActive}`;
                cBtn.className = `${base} ${cActive}`;
            }
        }

        // Quick-add server toggle on Characters view
        const qK = document.getElementById('btn-quick-srv-kronos');
        const qC = document.getElementById('btn-quick-srv-challenger');
        if (qK && qC) {
            // ALL のときは両方が対象なので、両方を選択中にする
            qK.setAttribute('aria-pressed', srv !== 'CHALLENGER');
            qC.setAttribute('aria-pressed', srv !== 'KRONOS');
            qK.style.setProperty('--c', this.SERVER_HEX[this.data.config.serverKColor || 'emerald']);
            qC.style.setProperty('--c', this.SERVER_HEX[this.data.config.serverCColor || 'purple']);
        }
    },
    saveConfig() {
        this.data.config.charMaxCrystals = parseInt(document.getElementById('config-char-crystals').value) || 14;
        this.data.config.worldMaxCrystals = parseInt(document.getElementById('config-world-crystals').value) || 180;
        this.saveData();
        this.renderDashboard();
    },
    setRevenueMode(mode) {
        if ((this.data.config.revenueMode || 'weekly') === mode) return;
        this.data.config.revenueMode = mode;
        this.saveData(); this.renderDashboard();
    },
    async fetchCharacterData(e) {
        if (e && e.preventDefault) e.preventDefault();
        const f = document.getElementById('char-form');
        const fetchBtn = document.getElementById('btn-fetch');
        const errMsg = document.getElementById('fetch-error-msg');

        if (!f) return;
        const name = f.name.value;
        if (!name) return;

        // エラーメッセージを非表示にリセット
        if (errMsg) { errMsg.classList.add('hidden'); errMsg.textContent = ''; }

        // Fetchボタンをスピナー状態にする
        if (fetchBtn) {
            fetchBtn.disabled = true;
            fetchBtn.innerHTML = `<svg class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg> `;
            fetchBtn.classList.add('opacity-70', 'cursor-not-allowed');
        }

        // コンソールログヘルパー
        const L = (step, status, msg) => console.log(`[Fetch][${status}] ${step}: ${msg}`);

        // Fetchボタンを元に戻す関数
        const resetBtn = () => {
            if (fetchBtn) {
                fetchBtn.disabled = false;
                fetchBtn.innerHTML = '<i data-lucide="download" class="w-3.5 h-3.5"></i>Fetch';
                if (window.lucide) lucide.createIcons();
                fetchBtn.classList.remove('opacity-70', 'cursor-not-allowed');
            }
        };

        try {
            L('API', 'INFO', `Fetching ranking data for "${name}"...`);
            const { data, usedUrl } = await this._fetchRanking(name);
            L('API', 'OK', `Source: ${usedUrl}`);
            L('RAW JSON', 'DATA', JSON.stringify(data));
            L('PARSE', 'INFO', `totalCount=${data.totalCount ?? 'N/A'}, ranks=${Array.isArray(data.ranks) ? data.ranks.length : 'missing'}`);

            if (data.ranks && data.ranks.length > 0) {
                const char = data.ranks.find(r => r.characterName.toLowerCase() === name.toLowerCase()) || data.ranks[0];

                L('MATCH', 'OK', `Found: ${char.characterName} Lv.${char.level} (${char.jobName})`);
                L('FIELDS', 'INFO', `imgURL=${char.characterImgURL ? 'present' : 'missing'}, worldID=${char.worldID}, rank=${char.rank}`);

                f.level.value = char.level;
                f.job.value = char.jobName;
                L('FORM', 'OK', `level=${char.level}, job=${char.jobName}`);

                // Job Mapping to CLASS_DATA
                let foundJobId = "";
                let foundJobImg = "";
                {
                    const matchedJob = this.classByJobName(char.jobName);
                    if (matchedJob) {
                        foundJobId = matchedJob.id;
                        foundJobImg = matchedJob.path;
                        L('JOB MAP', 'OK', `"${char.jobName}" → ${matchedJob.name} (id:${matchedJob.id})`);
                    } else {
                        L('JOB MAP', 'WARN', `No CLASS_DATA match for "${char.jobName}"`);
                    }
                }

                // Update Job Select Dropdown
                const jobSelect = document.getElementById('char-job-select');
                if (jobSelect && foundJobId) {
                    jobSelect.value = foundJobId;
                    this.onJobSelect(foundJobId);
                    L('DROPDOWN', 'OK', `Job select updated to: ${foundJobId}`);
                }

                // Image Handling
                if (char.characterImgURL) {
                    f.image.value = char.characterImgURL;
                    L('IMAGE', 'OK', `Set: ${char.characterImgURL.substring(0, 80)}...`);
                } else {
                    L('IMAGE', 'WARN', 'No characterImgURL in API response');
                }
                this.updateCharAvatar();

                L('DONE', 'OK', 'Fetch complete');
            } else {
                L('PARSE', 'FAIL', `No character found. ranks array is ${data.ranks ? 'empty' : 'missing'}`);
                if (errMsg) { errMsg.textContent = `Failed to fetch: No character found with name "${name}".`; errMsg.classList.remove('hidden'); }
            }
        } catch (error) {
            console.error("Failed to fetch character data:", error);
            if (errMsg) { errMsg.textContent = `Failed to fetch character data. Please try again later.`; errMsg.classList.remove('hidden'); }
        } finally {
            resetBtn();
        }
    },
    // Reset boundaries are UTC midnight, i.e. 09:00 JST.
    //   daily   : every day
    //   weekly  : Thursday
    //   monthly : the 1st
    // Each returns the most recent boundary at or before `now`, so the check is a
    // plain "did we cross it since the last check?" and works no matter how many
    // days the app went unopened.
    lastDailyReset(now) {
        return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    },
    lastWeeklyReset(now) {
        const back = (now.getUTCDay() - 4 + 7) % 7; // days since the last Thursday
        return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back);
    },
    lastMonthlyReset(now) {
        return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    },

    // Returns true if any progress was cleared, so callers can re-render.
    // 最後に確かめた時刻はデータ自身（「自分」ごと）に持たせる。ブラウザ共通の
    // 1つだけだと、起動直後に別のデータで確認済みになり、本人のデータが
    // 週をまたいでも消えなかった。時刻のない古いデータは一度リセットする。
    checkResets() {
        const now = new Date();
        const last = Number(this.data.resetCheckedAt) || 0;

        const daily = last < this.lastDailyReset(now);
        const weekly = last < this.lastWeeklyReset(now);
        const monthly = last < this.lastMonthlyReset(now);
        if (!daily && !weekly && !monthly) return false;

        const typeOf = {};
        this.data.masterBosses.forEach(b => { typeOf[b.id] = b.type; });
        // Drops ids that no longer exist in masterBosses as well.
        const keep = (ids, types) => (ids || []).filter(id => typeOf[id] && !types.includes(typeOf[id]));

        this.data.characters.forEach(c => {
            if (!c.progress) return;
            if (daily) {
                c.progress.boss = keep(c.progress.boss, ['DAILY']);
            }
            if (weekly) {
                c.progress.charDone = false;
                c.progress.boss = keep(c.progress.boss, ['WEEKLY']);
            }
            if (monthly) {
                c.progress.charMonthlyDone = false;
                c.progress.boss = keep(c.progress.boss, ['MONTHLY']);
            }
        });
        this.data.resetCheckedAt = now.getTime();
        this.saveData();
        return true;
    },
    // The tab can stay open across 09:00 JST, so keep checking while it runs.
    startResetWatcher() {
        setInterval(() => {
            if (this.checkResets() && this.currentApp === 'planner') {
                this.renderDashboard();
                this.renderCharacters();
            }
        }, 60000);
    },
    startClock() { setInterval(() => { const n = new Date(); document.getElementById('clock-jst').innerText = n.toLocaleTimeString('ja-JP', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }); document.getElementById('clock-utc').innerText = n.toISOString().split('T')[1].split('.')[0]; }, 1000); },
    navigate(view) {
        ['dashboard', 'characters', 'system'].forEach(v => {
            const el = document.getElementById(`view-${v}`);
            if (el) el.classList.add('hidden-page');
        });
        document.querySelectorAll('[id^="nav-"]').forEach(e => e.classList.remove('tab-active'));
        document.getElementById(`view-${view}`).classList.remove('hidden-page');
        document.querySelectorAll(`[id="nav-${view}"]`).forEach(e => e.classList.add('tab-active'));
        if (view === 'dashboard') this.renderDashboard(); if (view === 'characters') this.renderCharacters();
    },

    // ---------------------------------------------------------
    //  アプリの登録表
    // ---------------------------------------------------------
    // 左サイドバーのアイコン1つ = ここの1エントリ。switchApp はこの表しか見ない。
    //
    //   view    … 表示する #view-* の id
    //   nav     … 上部バーに出すアプリ専用サブナビの id
    //   html    … view の中身として初回に読み込むHTML断片
    //   cdn     … 同じく初回に読み込むが、外部CDN頼みなので失敗しても先に進むもの
    //   scripts … 初回に読み込むJS。上から順に読み、読み終わるまで init は呼ばない
    //   init    … 初回オープン時に1度だけ
    //   reopen  … 2回目以降オープンするたびに
    //   open    … 読み込みと関係なく、オープンのたびに同期で
    //   skel    … 読み終わるまで出す骨格の形（mmUI.skeleton: split / table / cards / read）。省くと table
    //
    // planner だけは navigate() が中の画面を持っているので view を持たない。
    // 上部バーの並びも planner のときだけ元に戻す（chrome: 'planner'）。
    APPS: {
        planner: {
            chrome: 'planner',
            open() { this.navigate('dashboard'); }
        },
        jobart: {
            noGuide: true,
            view: 'view-jobart',
            skel: 'split',
            scripts: ['job_art_tool.js'],
            init() { jobArtTool.init('view-jobart'); },
            reopen() { jobArtTool.render(); }
        },
        cheatsheet: {
            view: 'view-cheatsheet',
            skel: 'cards',
            scripts: ['cheatsheet.js'],
            init() { cheatsheet.init('view-cheatsheet'); }
        },
        scouter: {
            view: 'view-scouter',
            skel: 'split',
            nav: 'scouter-nav',
            scripts: ['hexa_data.js', 'hexa_third.js', 'hexa_tracker.js', 'hexa_reader.js', 'scouter_reader.js', 'scouter_bosscut.js', 'scouter_hyper.js', 'scouter_hexastat.js', 'scouter_kinoko.js', 'scouter.js'],
            init() { scouter.init('view-scouter'); },
            reopen() { scouter.render(); }
        },
        symbol: {
            view: 'view-symbol',
            nav: 'symbol-nav',
            scripts: ['symbol_planner.js'],
            init() { symbolPlanner.init('view-symbol'); },
            reopen() { symbolPlanner.render(); }
        },
        familiar: {
            view: 'view-familiar',
            skel: 'split',
            scripts: ['familiar_data.js', 'familiar_badges.js'],
            init() { familiarBadges.init('view-familiar'); }
        },
        ptscouter: {
            view: 'view-ptscouter',
            skel: 'split',
            // ボスカットの表と換算の曲線は Scouter と同じファイル（読み込み済みなら読み直さない）。
            scripts: ['scouter_bosscut.js', 'scouter_kinoko.js', 'party_scouter.js'],
            init() { partyScouter.init('view-ptscouter'); },
            reopen() { partyScouter.render(); }
        },
        // Quanah Tools（旧名 Libae's Gear）。ファイル名と保存キーは libae のまま
        quanah: {
            view: 'view-quanah',
            skel: 'split',
            nav: 'quanah-nav',
            // 6次進捗タブの HEXA のデータ（hexa_*.js）と Chart.js は、そのタブを開いたときに quanah_hexa.js が読む
            scripts: ['libae_battlesim.js', 'quanah_maps_skills.js', 'quanah_maps_mobs.js', 'quanah_maps.js', 'quanah_hexa.js', 'quanah_pot_rates.js', 'quanah_enhance.js', 'cube_rates.js', 'quanah_takehome.js', 'libae_gear.js'],
            init() { libaeGear.init('view-quanah'); },
            reopen() { libaeGear.render(); }
        },
        ultima: {
            view: 'view-ultima',
            skel: 'split',
            nav: 'ultima-nav',
            // 計算と画面は EXP Simulator のアカウント計画（exp_plan.js）と共通。イベントが終わったらこの項目とサイドバーの行を外す
            cdn: [CHART_JS],
            scripts: ['exp_data.js', 'exp_plan.js', 'exp_ultima.js'],
            init() { expUltima.init(); },
            reopen() { expUltima.render(); }
        },
        kmsvideos: {
            view: 'view-kmsvideos',
            scripts: ['kms_videos.js'],
            init() { kmsVideos.init('view-kmsvideos'); }
        },
        updates: {
            view: 'view-updates',
            skel: 'read',
            nav: 'updates-nav',
            scripts: ['gms_updates.js'],
            // 回ごとの URL（#updates/<id>、一覧は #updates/gms など）。中身は gms_updates.js
            init() { gmsUpdates.init('view-updates', this.hashRoute().sub); },
            reopen() { gmsUpdates.route(this.hashRoute().sub); },
            route(sub) { if (this._started.updates) gmsUpdates.route(sub); },
            subpath() { return typeof gmsUpdates !== 'undefined' ? gmsUpdates.subpath() : ''; }
        },
        guide: {
            view: 'view-guide',
            skel: 'split',
            nav: 'guide-nav',
            scripts: ['guide.js'],
            // #guide/<アプリのキー>（各アプリの「使い方」から来る）・#guide/basics・#guide/faq。中身は guide.js
            init() { guide.init('view-guide', this.hashRoute().sub); },
            reopen() { guide.route(this.hashRoute().sub); },
            route(sub) { if (this._started.guide) guide.route(sub); },
            subpath() { return typeof guide !== 'undefined' ? guide.subpath() : ''; }
        },
        ranks: {
            view: 'view-ranks',
            nav: 'ranks-nav',
            html: 'ranks.html',
            cdn: [CHART_JS],
            scripts: ['exp_data.js', 'ranks.js'],
            // 今うまく使えないアプリはサイドバーに注意マークを出す（直ったらこの行を消す）。
            init() { ranks.init(); lucide.createIcons(); }
        },
        scheduler: {
            view: 'view-scheduler',
            nav: 'scheduler-nav',
            // 中身は iframe（boss_scheduler.html）。初回に src を入れたら以降はそのまま。
            open() {
                const frame = document.getElementById('scheduler-frame');
                if (!frame || frame.getAttribute('src')) return;
                // iframe の中身が出るまで真っ黒になるので、上に骨格をかぶせておく
                const over = document.createElement('div');
                over.className = 'mm-skel-over';
                over.innerHTML = mmUI.skeleton('table');
                frame.parentElement.appendChild(over);
                frame.addEventListener('load', () => over.remove(), { once: true });
                frame.setAttribute('src', 'boss_scheduler.html');
            }
        },
        gear: {
            view: 'view-gear-priority',
            skel: 'split',
            scripts: ['gear_items.js', 'cube_rates.js', 'gear_reader.js', 'gear_priority.js'],
            init() { gearPriority.init('gear-priority-root'); }
        },
        community: {
            view: 'view-community',
            nav: 'community-nav',
            scripts: ['community.js', 'community_import.js'],
            init() { community.init('community-root'); lucide.createIcons(); }
        },
        exp: {
            view: 'view-exp-sim',
            skel: 'split',
            nav: 'exp-nav',
            html: 'exp_sim.html',
            // アカウント計画の Lv の推移グラフに使う（読めなくても表は出す）
            cdn: [CHART_JS],
            scripts: ['exp_data.js', 'exp_sim.js', 'exp_plan.js'],
            init() { expSim.init(); expPlan.init(); lucide.createIcons(); },
            // ダッシュボードでキャラを足したり「自分」を変えたりしたあとに開き直したとき
            reopen() { expPlan.render(); }
        },
        cost: {
            noGuide: true,
            view: 'view-cost-calc',
            skel: 'split',
            scripts: ['cost_calc.js'],
            init() { costCalc.init(); }
        },
        hexa: {
            view: 'view-hexa',
            nav: 'hexa-nav',
            cdn: [CHART_JS],
            scripts: ['hexa_data.js', 'hexa_third.js', 'hexa_tracker.js', 'hexa_reader.js'],
            init() { hexaTracker.init(); },
            reopen() { hexaTracker.syncPageNav(); }
        },
        usage: {
            noGuide: true,
            view: 'view-usage',
            scripts: ['usage_stats.js'],
            init() { usageStats.init('view-usage'); },
            reopen() { usageStats.load(); }
        },
        liberation: {
            noGuide: true,
            view: 'view-liberation-calc',
            skel: 'split',
            nav: 'liberation-nav',
            // liberation_calc.js の createLiberationCalc を3つが読み込み時点で使うので、
            // 必ずこの順で読む。
            scripts: ['liberation_calc.js', 'genesis_calc.js', 'destiny_calc.js', 'astra_calc.js'],
            init() {
                genesisCalc.init('genesis-calc-root');
                destinyCalc.init('destiny-calc-root');
                astraCalc.init('astra-calc-root');
            }
        }
    },

    // ---------------------------------------------------------
    //  URL とアプリの対応
    // ---------------------------------------------------------
    // アプリごとに共有できるよう、開いているアプリを URL のハッシュに出す
    // （/#hexa, /#scheduler …）。名前は APPS のキーそのまま。planner はハッシュ無し。
    // パス（/hexa）にしないのは、静的アセットが拡張子なしのURLを .html に解決するので
    // /ranks で断片の ranks.html が返ってしまうのと、Worker 側の振り分けが要るため。
    // ?view=1 などのクエリはそのまま残す。
    // アプリの中の画面も URL にしたいアプリは、/#<キー>/<中の画面> の形にする（今は Journal の回だけ）。
    // APPS の route(sub) が URL から画面を合わせ、subpath() が今の画面の名前を返す。
    // 改名したアプリの旧キー → 今のキー。共有済みの古い URL もそのアプリで開き、URL は今のキーに直す。
    // 利用状況（usage_stats.js）も旧キーの記録を今のキーにまとめて数える。
    APP_ALIASES: { libae: 'quanah' },

    hashRoute() {
        let hash = location.hash.slice(1);
        try { hash = decodeURIComponent(hash); } catch (e) { /* 壊れた %xx はそのまま照合して外れる */ }
        const i = hash.indexOf('/');
        let name = i < 0 ? hash : hash.slice(0, i);
        if (Object.hasOwn(this.APP_ALIASES, name)) {
            name = this.APP_ALIASES[name];
            history.replaceState(null, '', `${location.pathname}${location.search}#${name}${i < 0 ? '' : hash.slice(i)}`);
        }
        if (!Object.hasOwn(this.APPS, name)) return { name: 'planner', sub: '' };
        return { name, sub: i < 0 ? '' : hash.slice(i + 1) };
    },

    appFromHash() { return this.hashRoute().name; },

    appUrl(appName) {
        const base = location.pathname + location.search;
        if (appName === 'planner') return base;
        const sub = this.APPS[appName]?.subpath?.call(this);
        return sub ? `${base}#${appName}/${encodeURIComponent(sub)}` : `${base}#${appName}`;
    },

    initAppRouting() {
        // 戻る・進むと、アドレスバーでハッシュを書き換えたとき。
        // 両方来ることがあるが、同じアプリなら何もしないので二重には切り替わらない。
        // 同じアプリの中の画面だけ変わったとき（Journal の回から回へ戻るなど）は、そのアプリの route へ。
        const follow = () => {
            const { name, sub } = this.hashRoute();
            if (name !== this.currentApp) this.switchApp(name, { fromUrl: true });
            else this.APPS[name]?.route?.call(this, sub);
        };
        window.addEventListener('popstate', follow);
        window.addEventListener('hashchange', follow);

        const first = this.appFromHash();
        // 知らない名前のハッシュは、ダッシュボードを出したうえで URL からも消す。
        if (first === 'planner' && location.hash) history.replaceState(null, '', this.appUrl('planner'));
        if (first !== 'planner') this.switchApp(first, { fromUrl: true });
        else this.trackOpen('planner');

        // 利用状況（Usage）は管理用。?admin=1 のときだけサイドバーに出す。
        if (new URLSearchParams(location.search).get('admin') === '1') {
            const btn = document.getElementById('app-usage');
            if (btn) btn.closest('li').classList.remove('hidden');
        }
    },

    // アプリを開いた回数を数える（worker.js の /api/hit）。送るのはアプリ名と、
    // ブラウザごとのランダムなID（利用ブラウザ数を出すため。個人とは結び付かない）だけ。
    // 届かなくても何も困らないので、結果は見ない。
    // ?admin=1 で開いている間は管理する人の操作なので数えない（普段の URL での利用は数える）。
    trackOpen(appName) {
        if (appName === 'usage' || !navigator.sendBeacon) return;
        if (new URLSearchParams(location.search).get('admin') === '1') return;
        let vid = '';
        try {
            vid = localStorage.getItem('mm-usage-id') || '';
            if (!vid) localStorage.setItem('mm-usage-id', vid = crypto.randomUUID());
        } catch (e) { /* 保存できないブラウザは毎回別IDになるが、回数は数えられる */ }
        try { navigator.sendBeacon('/api/hit', JSON.stringify({ app: appName, vid: vid || crypto.randomUUID() })); } catch (e) {}
    },

    // サイドバーの開閉。起動時の状態は index.html の </aside> 直後で当てている。
    toggleSidebar() {
        const collapsed = document.getElementById('sidebar').classList.toggle('collapsed');
        try { localStorage.setItem('mm-sidebar-collapsed', collapsed ? '1' : '0'); } catch (e) {}
    },

    switchApp(appName, { fromUrl = false } = {}) {
        const entry = this.APPS[appName];
        if (!entry) return;
        this.currentApp = appName;
        mmUI.showHeadline(appName);
        this.trackOpen(appName);

        // サイドバーから切り替えたときは履歴に積む（ブラウザの戻るで前のアプリへ）。
        // URL から来たときは、URL の方が既に正しいので触らない。
        if (!fromUrl) {
            const url = this.appUrl(appName);
            if (url !== location.pathname + location.search + location.hash) history.pushState(null, '', url);
        }

        document.querySelectorAll('[id^="app-"]').forEach(e => e.classList.remove('menu-active'));
        const appBtn = document.getElementById(`app-${appName}`);
        // 縦に狭い画面ではサイドバーが送られるので、今のアプリが隠れていたら見える所まで動かす
        if (appBtn) { appBtn.classList.add('menu-active'); appBtn.scrollIntoView({ block: 'nearest' }); }

        document.querySelectorAll('[id^="view-"]').forEach(e => e.classList.add('hidden-page'));
        this.applyChrome(entry.chrome === 'planner');
        // Guide に説明があるアプリだけ「使い方」を出す（説明が無いアプリは APPS に noGuide）
        document.getElementById('header-help').classList.toggle('hidden', !!entry.noGuide || appName === 'guide');

        // アプリ専用サブナビ（APPS の nav）は、そのアプリのときだけ出す。
        Object.values(this.APPS).map(a => a.nav).filter(Boolean).forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            const on = (entry.nav === id);
            el.classList.toggle('hidden', !on);
            el.classList.toggle('flex', on);
        });

        if (entry.view) document.getElementById(entry.view).classList.remove('hidden-page');
        if (entry.open) entry.open.call(this);
        if (entry.html || entry.scripts || entry.cdn || entry.init || entry.reopen) {
            this.openApp(appName).catch(e => console.error(e));
        }
    },

    // 上部バー右の「使い方」。今のアプリの説明を Guide で開く（ブラウザの戻るで元のアプリに戻れる）
    openGuide() { location.hash = `guide/${this.currentApp}`; },

    // 上部バーの並び。planner は自前のサブナビとダッシュボード統計を出し、
    // 他のアプリはそれを畳む。
    applyChrome(isPlanner) {
        const display = isPlanner ? '' : 'none';
        const headerNav = document.querySelector('header nav');
        const dashStats = document.getElementById('dashboard-stats-container');
        if (headerNav) headerNav.style.display = display;
        if (dashStats) dashStats.style.display = display;
    },

    // ---------------------------------------------------------
    //  アプリの遅延読み込み
    // ---------------------------------------------------------
    // 起動時に読むのは config / class_data / community_store / script だけ。
    // 各アプリのHTML断片とJSは、そのアプリを初めて開いたときに読む。
    _scripts: {},   // src -> 読み込みの Promise
    _html: {},      // url -> 読み込みの Promise
    _assets: {},    // アプリ名 -> 断片とJSを読み終えた Promise
    _started: {},   // アプリ名 -> init を呼んだか

    loadScript(src) {
        if (this._scripts[src]) return this._scripts[src];
        const p = new Promise((resolve, reject) => {
            const el = document.createElement('script');
            el.src = src;
            el.onload = () => resolve();
            el.onerror = () => reject(new Error(`読み込めませんでした: ${src}`));
            document.head.appendChild(el);
        });
        // 失敗したものは覚えない。次に開いたときにもう一度試せるようにする。
        p.catch(() => { delete this._scripts[src]; });
        return this._scripts[src] = p;
    },

    loadHtml(url, targetId) {
        if (this._html[url]) return this._html[url];
        const p = (async () => {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`読み込めませんでした: ${url} (${res.status})`);
            const box = document.getElementById(targetId);
            const skel = box.querySelector(':scope > .mm-skel');
            box.innerHTML = await res.text();
            if (skel) box.prepend(skel);  // JS を読み終えるまでは骨格のまま（showSkeleton）
        })();
        p.catch(() => { delete this._html[url]; });
        return this._html[url] = p;
    },

    // HTML断片とJSを読むところまで。init は呼ばない。
    // 読み込み中にもう一度呼ばれても、同じ Promise を返すので二重には走らない。
    loadAppAssets(name) {
        if (this._assets[name]) return this._assets[name];
        const entry = this.APPS[name];
        const p = (async () => {
            if (entry.html) await this.loadHtml(entry.html, entry.view);
            // 外部CDNのものは、落ちていてもアプリごと死なせない。
            // Chart.js が無ければグラフだけ出ない、という形で済ませる。
            for (const src of entry.cdn || []) {
                await this.loadScript(src).catch(e => console.error(e));
            }
            // JSは順番に読む。前のファイルが定義したものを、次のファイルが
            // 読み込み時点で使うことがある（liberation_calc → genesis_calc など）。
            for (const src of entry.scripts || []) await this.loadScript(src);
        })();
        p.catch(() => { delete this._assets[name]; });
        return this._assets[name] = p;
    },

    // 初めて開いたアプリは JS を読み終えるまで何も出ないので、その間だけ骨格を出す。
    // is-loading の間は、先に入った HTML 断片（まだ動かない入力欄）を見せない。
    showSkeleton(name) {
        const entry = this.APPS[name];
        const box = entry.view && document.getElementById(entry.view);
        if (!box || this._started[name] || box.querySelector(':scope > .mm-skel')) return;
        box.insertAdjacentHTML('afterbegin', mmUI.skeleton(entry.skel));
        box.classList.add('is-loading');
    },
    hideSkeleton(name) {
        const box = document.getElementById(this.APPS[name].view);
        if (!box) return;
        box.classList.remove('is-loading');
        box.querySelector(':scope > .mm-skel')?.remove();
    },

    async openApp(name) {
        const entry = this.APPS[name];
        this.showSkeleton(name);
        try {
            await this.loadAppAssets(name);
            this.hideSkeleton(name);
        } catch (e) {
            this.hideSkeleton(name);
            console.error(e);
            const box = entry.view && document.getElementById(entry.view);
            if (box) {
                box.innerHTML = `<div class="text-center py-20 text-slate-500 text-xs">
                    読み込みに失敗しました。ページを再読み込みしてください。<br>
                    <span class="text-slate-600">${e.message}</span></div>`;
            }
            return;
        }
        if (!this._started[name]) {
            this._started[name] = true;
            if (entry.init) entry.init.call(this);
        } else if (entry.reopen) {
            entry.reopen.call(this);
        }
    },

    // HEXA は「アプリ」であると同時に、Planner のキャラカードに進捗バッジを出す側でもある
    // （renderCharacters / renderDashboard 内の hexaReady を参照）。開かれるまで待つと、
    // HEXAを一度も開かない人にはバッジが出ないままになるので、起動直後の空いたところで
    // 裏で読んでおき、読み終わったら描き直す。起動そのものからは外れる（約190KB）。
    // init は呼ばない。hexaTracker は ensureLoaded() で init 前でも動くようにしてある。
    prefetchHexa() {
        const start = () => this.loadAppAssets('hexa').then(() => {
            if (this.currentApp === 'planner') { this.renderDashboard(); this.renderCharacters(); }
        }).catch(e => console.error(e));
        if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 3000 });
        else setTimeout(start, 1000);
    },

    // Drives the Boss Scheduler's tabs from the top bar. The scheduler runs in
    // an iframe and keeps its own tab buttons (hidden), so we click those and
    // mirror the active state onto the header buttons.
    schedulerTab(tab) {
        const frame = document.getElementById('scheduler-frame');
        const doc = frame && frame.contentDocument;
        if (doc) {
            const btn = doc.getElementById(`tab-${tab}`);
            if (btn) btn.click();
        }
        this.schedulerTabState(tab);
    },

    // The scheduler can also switch screens on its own (e.g. "この編成を開く" on
    // the dashboard). It calls back here so the top-bar buttons stay in sync.
    schedulerTabState(tab) {
        ['members', 'builder', 'dashboard'].forEach(t => {
            const b = document.getElementById(`snav-${t}`);
            if (!b) return;
            b.classList.toggle('tab-active', t === tab);
        });
    },

    switchLiberationTab(tab) {
        ['genesis', 'destiny', 'astra'].forEach(t => {
            document.getElementById(`lib-content-${t}`).classList.toggle('hidden', t !== tab);
            const btn = document.getElementById(`lib-tab-btn-${t}`);
            btn.classList.toggle('tab-active', t === tab);
        });
    },

    getEmptyPlaceholderHTML(message = "None", colSpan = "") {
        return `<div class="bg-slate-900/30 border border-slate-800/50 rounded flex items-center justify-center min-h-[22px] ${colSpan}">
                    <span class="text-[9px] text-slate-600 font-mono italic tracking-wider">${message}</span>
                </div>`;
    },

    getBadgeClass(diff) {
        const d = diff?.toUpperCase();
        if (d === 'EASY') return 'badge-easy';
        if (d === 'NORMAL') return 'badge-normal';
        if (d === 'HARD') return 'badge-hard';
        if (d === 'CHAOS') return 'badge-chaos';
        if (d === 'EXTREME') return 'badge-extreme';
        return 'badge-normal';
    },


    // 上部バーの収入欄。左に「週 / 月」の切り替え、右寄せでサーバーごとの枠（左線がサーバー色）。
    // 枠の中は、上段にサーバー名と結晶の個数（上限で赤）、下段に収入（全桁）、下端に上限までの進み具合のバー。
    // Kronos / Challenger の枠はそのままサーバーの切り替えボタンを兼ねる（別の切り替えボタンを置くと上部バーに収まらない）。
    // 幅を固定して、桁が変わっても横の並びを動かさない。
    headerStatsHTML({ revMode, k, c, worldLimit }) {
        const full = n => Math.floor(n).toLocaleString();
        const srv = (key, name, color, s) => `
            <button type="button" onclick="app.setServer('${key}')" aria-pressed="${['ALL', key].includes(this.data.config.activeServer)}" title="${name} に切り替え（結晶 ${s.count}/${worldLimit}、残り ${Math.max(0, worldLimit - s.count)}）"
                class="mm-srv" style="--sc:${this.SERVER_HEX[color] || 'var(--mm-tx-sub)'}">
                <span class="mm-srv-n">${name}</span>
                <span class="mm-srv-c ${s.count >= worldLimit ? 'is-full' : ''}">結晶 ${s.count}/${worldLimit}</span>
                <span class="mm-srv-v">${full(s.rev)}</span>
                <span class="mm-srv-bar" style="width:${Math.min(100, s.count / worldLimit * 100)}%"></span>
            </button>`;
        const seg = (mode, label) => `<button type="button" aria-pressed="${revMode === mode}" onclick="app.setRevenueMode('${mode}')">${label}</button>`;
        return `
            <div class="flex items-center justify-end w-full min-w-0">
                <div class="mm-seg" title="収入の集計期間">${seg('weekly', '週')}${seg('monthly', '月')}</div>
                ${srv('KRONOS', 'Kronos', this.data.config.serverKColor || 'emerald', k)}
                ${srv('CHALLENGER', 'Challenger', this.data.config.serverCColor || 'purple', c)}
            </div>`;
    },

    renderDashboard() {
        const c = document.getElementById('dashboard-list');
        const e = document.getElementById('empty-state');
        const headerRev = document.getElementById('header-revenue');
        const headerCry = document.getElementById('header-crystals');
        const revenueLabel = document.getElementById('label-revenue');
        const labelParent = document.getElementById('revenue-label-container');
        if (!c) return;
        const charLimitForSort = this.data.config.charMaxCrystals || 14;
        const computeCharMesos = (char) => {
            const settings = char.settings || { boss_ids: [], boss_party_sizes: {} };
            const ps = settings.boss_party_sizes || {};
            const wk = this.data.masterBosses
                .filter(b => (settings.boss_ids || []).includes(b.id) && b.type === 'WEEKLY')
                .map(b => b.meso / (ps[b.id] || 1))
                .sort((a, b) => b - a)
                .slice(0, charLimitForSort)
                .reduce((s, v) => s + v, 0);
            const monthly = this.data.masterBosses
                .filter(b => (settings.boss_ids || []).includes(b.id) && b.type === 'MONTHLY')
                .map(b => b.meso / (ps[b.id] || 1))
                .reduce((s, v) => s + v, 0);
            return wk + monthly / 4 - rentalWeeklyCost(settings); // normalize monthly to weekly-equivalent
        };
        // カードの並び。既定は獲得メルの多い順、manual はキャラクタータブで並べた順（配列の順）。
        const dashSort = this.data.config.dashSort === 'manual' ? 'manual' : 'meso';
        const activeChars = this.data.characters
            .filter(char => (this.data.config.activeServer === 'ALL' || char.server === this.data.config.activeServer) && !char.hidden);
        if (dashSort === 'meso') activeChars.sort((a, b) => computeCharMesos(b) - computeCharMesos(a));

        const charLimit = this.data.config.charMaxCrystals || 14;
        const worldLimit = this.data.config.worldMaxCrystals || 180;
        const revMode = this.data.config.revenueMode || 'weekly';

        const calcStats = (chars) => {
            let allCrystals = [], monthlyRev = 0, rental = 0;
            chars.filter(c => !c.hidden).forEach(char => {
                const settings = char.settings || { boss_ids: [] };
                rental += rentalWeeklyCost(settings);
                const partySizes = settings.boss_party_sizes || {};
                const charWeekly = this.data.masterBosses
                    .filter(b => (settings.boss_ids || []).includes(b.id) && b.type === 'WEEKLY')
                    .map(b => ({ ...b, effectiveMeso: b.meso / (partySizes[b.id] || 1) }))
                    .sort((a, b) => b.effectiveMeso - a.effectiveMeso);
                allCrystals = allCrystals.concat(charWeekly.slice(0, charLimit));
                const charMonthly = this.data.masterBosses
                    .filter(b => (settings.boss_ids || []).includes(b.id) && b.type === 'MONTHLY')
                    .map(b => ({ ...b, effectiveMeso: b.meso / (partySizes[b.id] || 1) }));
                monthlyRev += charMonthly.reduce((sum, b) => sum + b.effectiveMeso, 0);
            });
            allCrystals.sort((a, b) => b.effectiveMeso - a.effectiveMeso);
            const valid = allCrystals.slice(0, worldLimit);
            // レンタル費は週の収入から引く（月表示では4週分）。
            const weeklyRev = valid.reduce((sum, b) => sum + b.effectiveMeso, 0) - rental;
            return { count: valid.length, weekly: weeklyRev, monthly: monthlyRev };
        };

        const kStats = calcStats(this.data.characters.filter(c => c.server === 'KRONOS'));
        const cStats = calcStats(this.data.characters.filter(c => c.server === 'CHALLENGER'));

        const rev = (s) => Math.floor(revMode === 'monthly' ? (s.weekly * 4 + s.monthly) : s.weekly);

        const activeSrv = this.data.config.activeServer;

        const statsContainer = document.getElementById('dashboard-stats-container');
        if (statsContainer) {
            statsContainer.innerHTML = this.headerStatsHTML({ revMode, k: { rev: rev(kStats), count: kStats.count }, c: { rev: rev(cStats), count: cStats.count }, worldLimit });
        }

        if (activeChars.length === 0) {
            c.innerHTML = ''; if (e) e.classList.remove('hidden');
            const lbl = e && e.querySelector('.server-label');
            if (lbl) lbl.textContent = { KRONOS: 'Kronos', CHALLENGER: 'Challenger' }[activeSrv] || 'Kronos / Challenger';
            lucide.createIcons();
            return;
        }
        if (e) e.classList.add('hidden');

        const addCardHTML = `
            <button type="button" onclick="app.openAddCharacterFromDashboard()" class="btn btn-dashed h-auto min-h-24 flex-col gap-1 font-normal text-slate-500 hover:text-indigo-300">
                <i data-lucide="plus" class="w-6 h-6"></i>
                <span class="text-sm font-bold">キャラを追加</span>
                <span class="text-[11px]">名前を入れるとランキングから Lv・職業を取得</span>
            </button>`;

        c.innerHTML = activeChars.map(char => {
            const p = char.progress || { daily: [], weekly: [], boss: [] };
            const settings = char.settings || { boss_ids: [] };
            const partySizes = settings.boss_party_sizes || {};
            const cB = this.data.masterBosses.filter(b => (settings.boss_ids || []).includes(b.id)).map(b => ({ ...b, pSize: partySizes[b.id] || 1, effectiveMeso: b.meso / (partySizes[b.id] || 1) })).sort((a, b) => b.effectiveMeso - a.effectiveMeso);
            const dB = cB.filter(b => b.type === 'DAILY'), wB = cB.filter(b => b.type === 'WEEKLY'), mB = cB.filter(b => b.type === 'MONTHLY');
            const rentCost = rentalWeeklyCost(settings);
            const localMaxTotal = wB.slice(0, charLimit).reduce((s, b) => s + b.effectiveMeso, 0) - rentCost;

            const isKronos = char.server === 'KRONOS';
            const sCol = isKronos ? (this.data.config.serverKColor || 'emerald') : (this.data.config.serverCColor || 'purple');
            const themeClass = `border-${sCol}-500/50`;
            const badgeClass = `text-${sCol}-400 bg-${sCol}-950/30 border-${sCol}-500/20`;
            const hexaReady = (typeof hexaTracker !== 'undefined');
            const hexaClassId = hexaReady ? hexaTracker.getCharClassId(char) : null;
            const hexaPct = hexaClassId ? hexaTracker.getProgress('char:' + char.id, hexaClassId).pct : 0;
            let scout = null;
            try { const sc = JSON.parse(localStorage.getItem('mapleManager_scouter_v1') || '{}')['char:' + char.id]; if (sc && sc.result && sc.result.b380h > 0) scout = sc.result; } catch (e) { /* 読めなければ未入力扱い */ }
            // Symbol Planner の進み具合（symbol_planner.js が保存のたびに入れる pct。読まなくても localStorage から読める）
            let symPct = null;
            try { const sp = JSON.parse(localStorage.getItem('mm-symbol-planner') || '{}')['char:' + char.id]; if (sp && typeof sp.pct === 'number') symPct = sp.pct; } catch (e) { /* 読めなければ未入力扱い */ }

            // Sort each section
            const wkSorted = wB.sort((a, b) => b.effectiveMeso - a.effectiveMeso);
            const isWeeklyDone = !!p.charDone;
            const isMonthlyDone = !!p.charMonthlyDone;
            // 分数は週ボス（結晶）だけ。月ボスは結晶の数に入らないので数えない。
            const countAll = isWeeklyDone ? wkSorted.length : 0;
            const allDone = (wkSorted.length + mB.length > 0) && (!wkSorted.length || isWeeklyDone) && (!mB.length || isMonthlyDone);

            // 月ボス1行・週ボス2行の枠は必ず取り、全カードの高さを揃える。
            // 枠に収まらない分は最後のマスを「+N and more」にする（中身はツールチップ）。
            // ボスは画像だけのマス（難易度は画像の下部に重ねてフル表記）。欄をクリックするとキャラ単位でまとめて消し込む。
            const tiles = (list, max) => {
                const shown = list.length > max ? list.slice(0, max - 1) : list;
                const rest = list.slice(shown.length);
                return shown.map(b => {
                    const img = this.getBossImageUrl(b.name);
                    const d = (b.difficulty || '').toLowerCase();
                    return `<div class="mx-boss mx-d-${d}" title="${b.difficulty} ${b.name}${b.pSize > 1 ? ` ×${b.pSize}` : ''}">
                        <div class="mx-boss-ic">${img ? `<img src="${img}" alt="" onerror="this.nextElementSibling.style.display='';this.remove()">` : ''}<span class="mx-boss-nm" ${img ? 'style="display:none"' : ''}>${(bossByEn(b.name) || {}).shortEn || b.name}</span>${b.pSize > 1 ? `<i class="mx-boss-ps">×${b.pSize}</i>` : ''}<span class="mx-boss-df">${b.difficulty}</span></div></div>`;
                }).join('') + (rest.length ? `<div class="mx-boss mx-boss-more" title="${rest.map(b => `${b.difficulty} ${b.name}`).join('\n')}"><div class="mx-boss-ic">+${rest.length}<span class="mx-boss-df">more</span></div></div>` : '');
            };
            // 消し込み済みは週・月とも「COMPLETE」（枠で囲み、中を沈める。週は紫、月は黄）
            const completeMark = (scope) => `<div class="mx-complete ${this._justDone === `${char.id}:${scope}` ? 'is-new' : ''}"><i data-lucide="check-circle-2"></i><span>COMPLETE</span></div>`;
            const art = char.classImage ? this.jobArtFor(char) : null;

            return `
            <div class="mx-card ${allDone ? 'mx-done' : ''}" style="--sc:${this.SERVER_HEX[sCol] || 'var(--mm-tx-sub)'}${char.classImage ? `;--wm:url('${(art && art.src) || char.classImage}')${this.jobArtVars(art || JOB_ART_DEFAULT)}` : ''}">
                <div class="mx-art" onclick="app.openCharModal('${char.id}')" title="${char.name} を編集">
                    ${char.image ? `
                    <img class="mx-avatar" src="${char.image}" alt="${char.name}" onerror="this.remove()">` : (char.classImage ? `<img src="${char.classImage}" style="${this.getCharImgStyle(char)}">` : '<span class="mx-noart"><i data-lucide="user-round"></i></span>')}
                    ${char.role ? `<span class="mx-role badge badge-xs font-mono font-bold mm-role-${char.role.toLowerCase()}">${char.role}</span>` : ''}
                    <div class="mx-id">
                        <div class="mx-lvjob"><span class="mx-lv">Lv.${char.level || '—'}</span><span class="mx-job ${char.job ? '' : 'is-none'}" title="${char.job || ''}">${char.job || '職業未設定'}</span></div>
                        <h3 class="mx-name" title="${char.name}">${char.name}</h3>
                        <div class="mx-scout" title="Scouter の HEXA換算（防御率380%）">${scout ? `HEXA換算 <b>${scout.b380h.toLocaleString()}</b>` : 'HEXA換算 <i>—</i>'}</div>
                    </div>
                </div>
                <div class="mx-main">
                    <div class="mx-top">
                        <div class="mx-meso ${wkSorted.length || rentCost ? '' : 'is-none'}" title="週の収入（上位${charLimit}体）${rentCost ? `\nレンタル費 −${Math.floor(rentCost).toLocaleString()} を引いた額` : ''}">${wkSorted.length || rentCost ? `${Math.floor(localMaxTotal).toLocaleString()}<small>メル</small>` : '—'}</div>
                        <div class="mx-count">週ボス<b>${wkSorted.length ? `${countAll}/${wkSorted.length}` : '—'}</b></div>
                    </div>
                    ${mB.length ? `
                    <div class="mx-mo ${isMonthlyDone ? 'is-done' : ''}" onclick="app.toggleCharDone('${char.id}','monthly')" title="${isMonthlyDone ? 'クリックで消し込みを解除' : 'クリックで月ボスを消し込む'}">
                        <div class="mx-grid mx-grid-mo">${tiles(mB, 2)}</div>
                        ${isMonthlyDone ? completeMark('monthly') : ''}
                    </div>` : `<div class="mx-mo mx-mo-none"><div class="mx-grid mx-grid-mo"><span>月ボスなし</span></div></div>`}
                    <div class="mx-wk ${isWeeklyDone ? 'is-done' : ''}" ${wkSorted.length ? `onclick="app.toggleCharDone('${char.id}','weekly')" title="${isWeeklyDone ? 'クリックで消し込みを解除' : 'クリックで週ボスをまとめて消し込む'}"` : ''}>
                        <div class="mx-grid">${tiles(wkSorted, 14)}</div>${wkSorted.length ? (isWeeklyDone ? completeMark('weekly') : '') : '<div class="mx-none mx-none-wk">週ボスなし</div>'}
                    </div>
                </div>
                <!-- カード下の帯は横幅いっぱい。HEXA は立ち絵の列と同じ幅、残りの3つで右の幅を3等分 -->
                <div class="mx-tools">
                    <button onclick="hexaTracker.openForCharacter('${char.id}')" class="mx-tool mx-tool-hexa" ${hexaReady ? '' : 'disabled'}><span class="mx-bar" style="width:${hexaPct}%"></span>${hexaClassId ? `HEXA <b>${hexaPct}%</b>` : 'HEXA 登録'}</button>
                    <button onclick="app.openGearForCharacter('${char.id}')" class="mx-tool mx-tool-up">UPGRADE</button>
                    <button onclick="app.openScouterForCharacter('${char.id}')" class="mx-tool mx-tool-scout">SCOUTER</button>
                    <button onclick="app.openSymbolForCharacter('${char.id}')" class="mx-tool mx-tool-sym">${symPct !== null ? `<span class="mx-bar" style="width:${symPct}%"></span>SYMBOL <b>${symPct}%</b>` : 'SYMBOL'}</button>
                </div>
            </div>`;
        }).join('') + addCardHTML;
        this.fitCardNames();
        lucide.createIcons();
    },
    // カードの名前と職業は「…」で切らない。入りきらないときだけ幅の狭い書体に替え、
    // それでも足りなければ字を小さくし（下限 11px）、最後に字間を詰める。
    // 列の幅はどのカードも同じなので、描いた直後・フォントが届いたとき・窓の幅が変わったときに測る。
    fitCardNames() {
        const over = (n) => n.scrollWidth > n.clientWidth;
        const fit = () => document.querySelectorAll('#dashboard-list .mx-name, #dashboard-list .mx-job').forEach(n => {
            n.style.fontSize = n.style.letterSpacing = '';
            n.classList.remove('is-tight');
            if (!over(n)) return;
            n.classList.add('is-tight');
            for (let px = parseFloat(getComputedStyle(n).fontSize) - 1; px >= 11 && over(n); px--) n.style.fontSize = px + 'px';
            for (let sp = 1; sp <= 8 && over(n); sp++) n.style.letterSpacing = -sp / 10 + 'px';
        });
        if (!this._fitBound) { this._fitBound = true; window.addEventListener('resize', fit); }
        fit();
        if (document.fonts) document.fonts.load('700 16px "Saira Extra Condensed"').then(() => document.fonts.ready).then(fit).catch(() => {});
    },
    // カードの UPGRADE から、そのキャラの Upgrade Priority をモーダルで開く（HEXA と同じ形）。
    // Upgrade Priority のJSは遅延読み込みなので、先に読み込む。
    async openGearForCharacter(cid) {
        try { await this.loadAppAssets('gear'); } catch (e) { console.error(e); return; }
        gearPriority.openForCharacter(cid);
    },
    // カードの SCOUTER から、そのキャラの Scouter をモーダルで開く（HEXA・UPGRADE と同じ形）。
    async openScouterForCharacter(cid) {
        try { await this.loadAppAssets('scouter'); } catch (e) { console.error(e); return; }
        scouter.openForCharacter(cid);
    },
    // カードの SYMBOL から、そのキャラの Symbol Planner をモーダルで開く（SCOUTER と同じ形）。
    async openSymbolForCharacter(cid) {
        try { await this.loadAppAssets('symbol'); } catch (e) { console.error(e); return; }
        symbolPlanner.openForCharacter(cid);
    },
    toggleCharDone(cid, scope = 'weekly') {
        const c = this.data.characters.find(x => x.id === cid); if (!c) return;
        if (!c.progress) c.progress = { daily: [], weekly: [], boss: [] };
        const key = scope === 'monthly' ? 'charMonthlyDone' : 'charDone';
        c.progress[key] = !c.progress[key];
        this._justDone = c.progress[key] ? `${cid}:${scope}` : '';   // 今押した所だけ、ふわっと出す
        this.saveData(); this.renderDashboard();
        this._justDone = '';
    },

    renderCharacters() {
        const c = document.getElementById('char-list-container');
        const activeChars = this.data.characters.filter(char => this.data.config.activeServer === 'ALL' || char.server === this.data.config.activeServer);
        const countBadge = document.getElementById('roster-count-badge');
        if (countBadge) countBadge.innerText = `${activeChars.length}キャラ`;

        // 表計算調の一覧。1行1キャラで、Lv・週ボス数・HEXA進捗を横に並べる。
        const charLimit = this.data.config.charMaxCrystals || 14;
        const hexaReady = (typeof hexaTracker !== 'undefined');
        const rows = activeChars.map((x, idx) => {
            const settings = x.settings || { boss_ids: [] };
            const sCol = x.server === 'KRONOS' ? (this.data.config.serverKColor || 'emerald') : (this.data.config.serverCColor || 'purple');
            const charWeekly = this.data.masterBosses.filter(b => (settings.boss_ids || []).includes(b.id) && b.type === 'WEEKLY').length;
            const hexaClassId = hexaReady ? hexaTracker.getCharClassId(x) : null;
            const hexaPct = hexaClassId ? hexaTracker.getProgress('char:' + x.id, hexaClassId).pct : null;
            const roleCls = `mm-role-${(x.role || 'MULE').toLowerCase()}`;
            const act = (fn, icon, label, hover) => `<button onclick="${fn}" title="${label}" class="btn btn-ghost btn-xs font-normal text-base-content/60 ${hover}"><i data-lucide="${icon}" class="w-3 h-3"></i>${label}</button>`;
            return `
            <tr data-cid="${x.id}" class="mm-char-row hover:bg-base-200/60 ${x.hidden ? 'opacity-45' : ''}">
                <td class="text-right font-mono text-base-content/40 whitespace-nowrap">
                    <span class="mm-drag-handle inline-flex items-center gap-1 cursor-grab active:cursor-grabbing hover:text-base-content/80" title="ドラッグで並べ替え"><i data-lucide="grip-vertical" class="w-3.5 h-3.5"></i><span class="w-4 inline-block">${idx + 1}</span></span>
                </td>
                <td>
                    <div class="flex items-center gap-2.5 min-w-0 cursor-pointer" onclick="app.openCharModal('${x.id}')" title="${x.name} を編集">
                        <span class="w-8 h-8 shrink-0 border-l-[3px] border-${sCol}-500 bg-base-300 relative overflow-hidden">${x.image
                            ? `<img src="${x.image}" alt="" class="absolute left-1/2 top-[66%] w-[52px] max-w-none -translate-x-1/2 -translate-y-1/2" onerror="this.remove()">`
                            : (x.classImage ? `<img src="${x.classImage}" style="${this.getCharImgStyle(x)}">` : '')}</span>
                        <span class="font-bold text-white truncate">${x.name}</span>
                        ${x.hidden ? '<span class="badge badge-xs badge-ghost gap-0.5"><i data-lucide="eye-off" class="w-3 h-3"></i>非表示</span>' : ''}
                    </div>
                </td>
                <td class="text-right font-mono font-bold text-${sCol}-300">${x.level || '?'}</td>
                <td class="text-base-content/80 truncate">${x.job || '—'}</td>
                <td class="font-mono text-[11px] text-${sCol}-400">${x.server === 'KRONOS' ? 'Kronos' : 'Challenger'}</td>
                <td><span class="badge badge-xs font-mono font-bold bg-transparent ${roleCls}">${x.role || '—'}</span></td>
                <td class="text-right font-mono ${charWeekly > charLimit ? 'text-warning font-bold' : 'text-base-content/80'}" title="週ボスの数 / 上限">${charWeekly}/${charLimit}</td>
                <td>${hexaPct === null ? '<span class="text-base-content/30">—</span>'
                    : `<div class="flex items-center gap-2"><progress class="progress progress-secondary w-16 h-1.5" value="${hexaPct}" max="100"></progress><span class="font-mono text-violet-300 w-9 text-right">${hexaPct}%</span></div>`}</td>
                <td>
                    <div class="flex items-center gap-0.5 justify-end">
                        ${act(`app.openCharModal('${x.id}')`, 'pencil', '編集', 'hover:text-white')}
                        ${act(`app.refreshCharacter('${x.id}')`, 'refresh-cw', '更新', 'hover:text-emerald-300')}
                        ${act(`app.toggleCharHidden('${x.id}')`, x.hidden ? 'eye' : 'eye-off', x.hidden ? '表示' : '隠す', 'hover:text-white')}
                        ${act(`app.deleteCharacter('${x.id}')`, 'trash-2', '削除', 'hover:text-rose-400')}
                    </div>
                </td>
            </tr>`;
        }).join('');
        // Dashboard のカードの並べ方。「この表の順」はここで並べ直した順なので、選ぶ所もここに置く
        const dashSort = this.data.config.dashSort === 'manual' ? 'manual' : 'meso';
        const sortOpt = (key, label, title) => `<button type="button" onclick="app.setDashSort('${key}')" title="${title}" aria-pressed="${dashSort === key}">${label}</button>`;
        if (c) c.innerHTML = activeChars.length ? `
            <div class="flex items-center gap-2 px-4 py-2">
                <span class="text-[11px] text-base-content/50 font-bold">並べ直す</span>
                <div class="flex gap-1">
                    <button type="button" onclick="app.sortCharacters('level')" title="Lv の高い順に並べ直す（あとからドラッグで手直しできます）" class="btn btn-xs gap-1"><i data-lucide="arrow-down-wide-narrow" class="w-3 h-3"></i>Lv順</button>
                    <button type="button" onclick="app.sortCharacters('job')" title="職業のグループ順（冒険家・シグナス…）に並べ直す" class="btn btn-xs gap-1"><i data-lucide="swords" class="w-3 h-3"></i>職業順</button>
                </div>
                <span class="ml-auto text-[11px] text-base-content/50 font-bold">Dashboard の並び</span>
                <div class="mm-seg is-xs">${sortOpt('meso', '獲得メル順', 'Dashboard のカードを、週の獲得メルが多い順に並べる')}${sortOpt('manual', 'この表の順', 'Dashboard のカードを、この表と同じ順に並べる')}</div>
            </div>
            <div class="overflow-x-auto border-t border-base-content/10">
                <table class="table table-sm [&_td]:py-1">
                    <thead><tr class="text-[11px] text-base-content/50">
                        <th class="w-14 text-right">#</th><th>キャラ</th><th class="w-12 text-right">Lv</th><th>職業</th><th class="w-24">サーバー</th>
                        <th class="w-16">役割</th><th class="w-16 text-right">週ボス</th><th class="w-32">HEXA</th><th class="w-72"></th>
                    </tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>` : `<div class="overflow-x-auto border-t border-base-content/10">
                <table class="table table-sm">
                    <thead><tr class="text-[11px] text-base-content/50">
                        <th class="w-14 text-right">#</th><th>キャラ</th><th class="w-12 text-right">Lv</th><th>職業</th><th class="w-24">サーバー</th>
                        <th class="w-16">役割</th><th class="w-16 text-right">週ボス</th><th class="w-32">HEXA</th>
                    </tr></thead>
                    <tbody>${`<tr class="mm-ghost-row">${'<td>—</td>'.repeat(8)}</tr>`.repeat(3)}</tbody>
                </table>
            </div>
            <div class="mm-empty">このサーバーにはキャラがいません。
                <button type="button" onclick="document.getElementById('quick-add-name').focus()" class="btn btn-sm">キャラを追加</button></div>`;
        lucide.createIcons();
        this.bindCharRowDrag(c);
    },

    // キャラクタータブの行を # 列の取っ手でドラッグして並べ替える。
    // 並び順は data.characters の配列の順そのもの（保存され、Dashboard の並びで「この表の順」を選ぶとこれを使う）。
    bindCharRowDrag(root) {
        if (!root) return;
        const tbody = root.querySelector('tbody');
        if (!tbody) return;
        let dragId = null;
        const clearMarks = () => tbody.querySelectorAll('.mm-drop-before, .mm-drop-after').forEach(r => r.classList.remove('mm-drop-before', 'mm-drop-after'));
        tbody.querySelectorAll('tr.mm-char-row').forEach(tr => {
            const handle = tr.querySelector('.mm-drag-handle');
            // 取っ手を押したときだけ行をドラッグできるようにする（名前のクリックや文字選択はそのまま）
            if (handle) handle.addEventListener('mousedown', () => { tr.draggable = true; });
            tr.addEventListener('mouseup', () => { if (!dragId) tr.draggable = false; });
            tr.addEventListener('dragstart', ev => {
                dragId = tr.dataset.cid;
                tr.classList.add('mm-dragging');
                ev.dataTransfer.effectAllowed = 'move';
                try { ev.dataTransfer.setData('text/plain', dragId); } catch (e) { /* 一部ブラウザは setData 必須 */ }
            });
            tr.addEventListener('dragend', () => {
                tr.draggable = false; tr.classList.remove('mm-dragging'); clearMarks(); dragId = null;
            });
            tr.addEventListener('dragover', ev => {
                if (!dragId || tr.dataset.cid === dragId) return;
                ev.preventDefault(); ev.dataTransfer.dropEffect = 'move';
                const r = tr.getBoundingClientRect();
                const after = ev.clientY > r.top + r.height / 2;
                clearMarks(); tr.classList.add(after ? 'mm-drop-after' : 'mm-drop-before');
            });
            tr.addEventListener('drop', ev => {
                if (!dragId || tr.dataset.cid === dragId) return;
                ev.preventDefault();
                const after = tr.classList.contains('mm-drop-after');
                this.moveCharacter(dragId, tr.dataset.cid, after);
            });
        });
        tbody.addEventListener('dragleave', ev => { if (!tbody.contains(ev.relatedTarget)) clearMarks(); });
    },

    // id のキャラを targetId のキャラの前（after なら後ろ）へ動かす。
    moveCharacter(id, targetId, after) {
        const list = this.data.characters;
        const from = list.findIndex(x => x.id === id);
        if (from < 0) return;
        const [moved] = list.splice(from, 1);
        let to = list.findIndex(x => x.id === targetId);
        if (to < 0) { list.splice(from, 0, moved); return; }
        if (after) to++;
        list.splice(to, 0, moved);
        this.saveData();
        this.renderCharacters();
        this.renderDashboard();
    },

    // 表示中のサーバーのキャラだけを並べ直す（他サーバーのキャラの位置はそのまま）。同じ値は今の順を保つ。
    sortCharacters(key) {
        const srv = this.data.config.activeServer;
        const inView = x => srv === 'ALL' || x.server === srv;
        const list = this.data.characters;
        const slots = [], subset = [];
        list.forEach((x, i) => { if (inView(x)) { slots.push(i); subset.push(x); } });
        let rank;
        if (key === 'level') {
            rank = x => -(Number(x.level) || 0);
        } else {
            const order = (typeof CLASS_DATA !== 'undefined') ? Object.values(CLASS_DATA).flat().map(j => j.id) : [];
            rank = x => { const cls = this.classByJobName(x.job); const i = cls ? order.indexOf(cls.id) : -1; return i < 0 ? 1e6 : i; };
        }
        const sorted = subset.map((x, i) => ({ x, i, r: rank(x) })).sort((a, b) => (a.r - b.r) || (a.i - b.i)).map(o => o.x);
        slots.forEach((slot, k) => { list[slot] = sorted[k]; });
        this.saveData();
        this.renderCharacters();
        this.renderDashboard();
    },

    setDashSort(key) {
        this.data.config.dashSort = key === 'manual' ? 'manual' : 'meso';
        this.saveData();
        this.renderCharacters();
        this.renderDashboard();
    },

    openAddCharacterFromDashboard() {
        this.navigate('characters');
        setTimeout(() => {
            const input = document.getElementById('quick-add-name');
            if (input) { input.focus(); input.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        }, 50);
    },

    toggleCharHidden(id) {
        const c = this.data.characters.find(x => x.id === id);
        if (!c) return;
        c.hidden = !c.hidden;
        this.saveData();
        this.renderCharacters();
        this.renderDashboard();
    },

    async refreshCharacter(id) {
        const c = this.data.characters.find(x => x.id === id);
        if (!c) return;
        try {
            const { data } = await this._fetchRanking(c.name, 10000);
            if (data && data.ranks && data.ranks.length) {
                const info = data.ranks.find(r => r.characterName.toLowerCase() === c.name.toLowerCase()) || data.ranks[0];
                c.level = info.level;
                c.job = info.jobName || c.job;
                if (info.characterImgURL) c.image = info.characterImgURL;
                {
                    const m = this.classByJobName(info.jobName);
                    if (m) c.classImage = m.path;
                }
                this.saveData();
                this.renderCharacters();
                this.renderDashboard();
            }
        } catch (e) { console.error(e); mmUI.toast('ランキングから取り直せませんでした', { kind: 'err' }); }
    },

    async quickAddCharacter(e) {
        if (e && e.preventDefault) e.preventDefault();
        const input = document.getElementById('quick-add-name');
        const btn = document.getElementById('btn-quick-add');
        const msg = document.getElementById('quick-add-msg');
        const name = (input?.value || '').trim();
        if (!name) return;
        if (this.data.characters.some(c => c.name.toLowerCase() === name.toLowerCase())) {
            if (msg) { msg.textContent = `「${name}」はもう入っています。`; msg.className = 'text-[11px] font-medium text-warning'; msg.classList.remove('hidden'); }
            return;
        }

        if (btn) { btn.disabled = true; btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i>`; lucide.createIcons(); }
        if (msg) { msg.textContent = `「${name}」を取得中…`; msg.className = 'text-[11px] font-medium text-slate-400'; msg.classList.remove('hidden'); }

        let level = 0, job = '', classImage = '', image = '';
        try {
            const { data } = await this._fetchRanking(name, 10000);
            if (data && data.ranks && data.ranks.length) {
                const info = data.ranks.find(r => r.characterName.toLowerCase() === name.toLowerCase()) || data.ranks[0];
                level = info.level;
                job = info.jobName || '';
                image = info.characterImgURL || '';
                {
                    const m = this.classByJobName(job);
                    if (m) classImage = m.path;
                }
            } else {
                if (msg) { msg.textContent = `「${name}」がランキングに見つからないため、Lv・職業なしで追加しました。`; msg.className = 'text-[11px] font-medium text-warning'; }
            }
        } catch (err) {
            console.error(err);
            if (msg) { msg.textContent = `ランキングを取得できなかったため、「${name}」を Lv・職業なしで追加しました。`; msg.className = 'text-[11px] font-medium text-warning'; }
        }

        const server = this.data.config.activeServer === 'CHALLENGER' ? 'CHALLENGER' : 'KRONOS';
        const newChar = {
            id: 'c' + Date.now(),
            name, job, classImage, image,
            level, role: 'MAIN', server, hidden: false, memo: '',
            settings: { boss_ids: [], boss_party_sizes: {} },
            progress: { daily: [], weekly: [], boss: [] }
        };
        this.data.characters.push(newChar);
        this.saveData();
        if (input) input.value = '';
        if (btn) { btn.disabled = false; btn.innerHTML = `<i data-lucide="plus" class="w-4 h-4"></i>`; lucide.createIcons(); }
        if (msg) { msg.textContent = `「${name}」を追加しました${level ? `（Lv.${level} ${job}）` : ''}`; msg.className = 'text-[11px] font-medium text-emerald-400'; setTimeout(() => msg.classList.add('hidden'), 3000); }
        this.renderCharacters();
        this.renderDashboard();
    },

    // ================= コミュニティ名簿との連携 =================
    // 名簿があれば、自分のキャラは名簿から取り込むだけで済む（週ボスの設定に専念できる）。
    // 名簿が無い環境ではこの行ごと隠れ、上の手動追加だけで今までどおり使える。
    // 名簿との紐づけ（「自分」の選択・名簿からの取り込み・レベル/職/画像の追随）は一旦止めている。
    // Discord 連携でユーザーとキャラが結び付いたら true に戻して使う。
    // 止めていても、以前「自分」を選んだ人のデータは今までどおりその人の保存先から読む。
    ROSTER_LINK: false,
    initCommunity() {
        const cs = window.communityStore;
        if (!cs) return;
        const sel = document.getElementById('planner-me');
        if (sel) sel.addEventListener('change', () => this.switchPlannerOwner(sel.value));
        const btn = document.getElementById('btn-planner-import');
        if (btn) btn.addEventListener('click', () => this.importFromCommunity());
        const autoBox = document.getElementById('planner-auto-import');
        if (autoBox) autoBox.addEventListener('change', () => {
            this.data.config.autoRosterImport = autoBox.checked;
            this.saveData();
            if (autoBox.checked) this.applyRosterSync(true);
            this.renderCommunityBar();
        });
        cs.ready().then(() => {
            // 名簿が変わったら（自分で直した / 他の人が直した / 定期取得）追随する。
            cs.onChange(() => { this.applyRosterSync(); this.renderCommunityBar(); });
            // 名前ごとの保存に切り替わるので、名簿を読み終えてからもう一度読み直す。
            this.loadData();
            this.syncFromRoster();
            this.renderCommunityBar();
            this.renderCharacters();
            this.renderDashboard();
        });
    },

    // 名簿の変更を Planner に反映して、変化があれば描き直す。
    applyRosterSync(force) {
        const r = this.syncFromRoster();
        if (force || r.updated || r.added) {
            this.renderCharacters();
            this.renderDashboard();
        }
        return r;
    },

    // 名簿に自動で追随するか（人ごとの設定。既定はON）
    autoRosterImport() { return this.data.config.autoRosterImport !== false; },

    // 名簿のキャラ1体から Planner のキャラを作る。週ボスの設定は空。
    plannerCharFromRoster(c, i) {
        const cls = this.classByJobName(c.job);
        return {
            id: 'c' + Date.now() + '_' + (i || 0),
            name: c.name, job: c.job || '', classImage: cls ? cls.path : '', image: c.imgURL || '',
            level: c.level || 0, role: c.isMain ? 'MAIN' : 'SUB',
            server: this.data.config.activeServer === 'CHALLENGER' ? 'CHALLENGER' : 'KRONOS',
            hidden: false, memo: '',
            communityCharId: c.id,   // 名簿のどのキャラか（週ボスの設定はこちらだけが持つ）
            settings: { boss_ids: [], boss_party_sizes: {} },
            progress: { daily: [], weekly: [], boss: [] }
        };
    },

    // 名簿の内容を Planner のキャラに反映する。
    //   - 名簿と結び付いたキャラは 名前 / レベル / 職 / 画像 を追随させる
    //   - 結び付いていないキャラも、名前が一致すればここで結び付ける
    //   - 名簿にあって Planner に無いキャラは、自動取り込みがONなら足す
    // 週ボスの設定と進捗はこの端末だけのものなので、絶対に触らない。
    // 名簿から消えたキャラは Planner に残す（設定を巻き添えで消さないため）。
    syncFromRoster() {
        const cs = window.communityStore;
        const me = cs && cs.me();
        const none = { updated: 0, added: 0 };
        if (!this.ROSTER_LINK || !me) return none;
        // 保存先が確定していないうちは触らない（キーずれで別の記録を壊さないため）
        if (this.dataKey && this.dataKey !== this.plannerKey()) return none;

        const byId = new Map(me.characters.map(c => [c.id, c]));
        const byName = new Map(me.characters.map(c => [(c.name || '').toLowerCase(), c]));
        let updated = 0, added = 0;

        this.data.characters.forEach(pc => {
            let rc = pc.communityCharId ? byId.get(pc.communityCharId) : null;
            if (!rc) {
                rc = byName.get((pc.name || '').toLowerCase());
                if (rc) pc.communityCharId = rc.id;   // 手で登録していた分もここで結び付く
            }
            if (!rc) return;
            const cls = this.classByJobName(rc.job);
            const next = {
                name: rc.name,
                level: rc.level || pc.level,
                job: rc.job || pc.job,
                image: rc.imgURL || pc.image,
                classImage: cls ? cls.path : pc.classImage
            };
            Object.keys(next).forEach(k => {
                if (next[k] && pc[k] !== next[k]) { pc[k] = next[k]; updated++; }
            });
        });

        if (this.autoRosterImport()) {
            const haveId = new Set(this.data.characters.map(c => c.communityCharId).filter(Boolean));
            const haveName = new Set(this.data.characters.map(c => (c.name || '').toLowerCase()));
            me.characters.forEach((rc, i) => {
                if (haveId.has(rc.id) || haveName.has((rc.name || '').toLowerCase())) return;
                this.data.characters.push(this.plannerCharFromRoster(rc, i));
                added++;
            });
        }
        if (updated || added) this.saveData();
        return { updated, added };
    },

    renderCommunityBar() {
        const cs = window.communityStore;
        const bar = document.getElementById('planner-community-bar');
        const sel = document.getElementById('planner-me');
        const note = document.getElementById('planner-community-note');
        if (!cs || !bar || !sel) return;

        const members = cs.members();
        if (!this.ROSTER_LINK || !members.length) { bar.classList.add('hidden'); bar.classList.remove('flex'); return; }
        bar.classList.remove('hidden');
        bar.classList.add('flex');

        const me = cs.me();
        sel.innerHTML = '<option value="">（名簿を使わない）</option>' +
            members.map(m => `<option value="${m.id}" ${me && me.id === m.id ? 'selected' : ''}>${cs.labelWithHandle(m)}</option>`).join('');

        const autoBox = document.getElementById('planner-auto-import');
        if (autoBox) autoBox.checked = this.autoRosterImport();
        const autoWrap = document.getElementById('planner-auto-import-wrap');
        if (autoWrap) autoWrap.style.display = me ? '' : 'none';

        if (note) {
            if (!me) {
                note.textContent = '自分を選ぶと、その人のキャラが自動で入ります（データも名前ごとに分かれます）';
            } else {
                const have = new Set(this.data.characters.map(c => c.name.toLowerCase()));
                const left = me.characters.filter(c => c.name && !have.has(c.name.toLowerCase())).length;
                note.textContent = left
                    ? (this.autoRosterImport() ? `名簿に未取り込みのキャラが${left}体あります` : `名簿に未取り込みが${left}体（自動取り込みはOFF）`)
                    : '名簿のキャラはすべて取り込み済み・自動で追随します';
            }
        }
    },

    // 名簿にある自分のキャラを Planner に取り込む。既にあるものは触らない。
    // 週ボスの設定は空のまま作るので、あとはボスを選ぶだけ。
    importFromCommunity() {
        const cs = window.communityStore;
        const me = cs && cs.me();
        if (!me) { this.showQuickMsg('先に「自分」のDiscord名を選んでください。', 'warn'); return; }

        const have = new Set(this.data.characters.map(c => c.name.toLowerCase()));
        const targets = me.characters.filter(c => c.name && !have.has(c.name.toLowerCase()));
        if (!targets.length) { this.showQuickMsg('名簿のキャラはすべて取り込み済みです。', 'warn'); return; }

        targets.forEach((c, i) => this.data.characters.push(this.plannerCharFromRoster(c, i)));
        this.saveData();
        this.renderCommunityBar();
        this.renderCharacters();
        this.renderDashboard();
        this.showQuickMsg(`名簿から${targets.length}体を取り込みました。各キャラの週ボスを設定してください。`, 'ok');
    },

    showQuickMsg(text, kind) {
        const msg = document.getElementById('quick-add-msg');
        if (!msg) return;
        const color = kind === 'ok' ? 'text-emerald-400' : kind === 'warn' ? 'text-warning' : 'text-slate-400';
        msg.textContent = text;
        msg.className = `text-[11px] font-medium ${color}`;
        msg.classList.remove('hidden');
        clearTimeout(this._quickMsgTimer);
        this._quickMsgTimer = setTimeout(() => msg.classList.add('hidden'), 4000);
    },

    openCharModal(cid = null) {
        const m = document.getElementById('char-modal'), f = document.getElementById('char-form');
        if (!m || !f) return;

        f.reset();
        this.togglePortraitPop(false);
        const err = document.getElementById('fetch-error-msg');
        if (err) { err.classList.add('hidden'); err.textContent = ''; }
        m.classList.remove('hidden');
        this.activeCharId = cid;
        const c = cid ? this.data.characters.find(x => x.id === cid) : null;

        document.getElementById('modal-title').innerText = c ? 'キャラを編集' : 'キャラを追加';
        document.getElementById('modal-subtitle').innerText = c ? c.name : '';
        f.id.value = c ? c.id : '';
        f.name.value = c ? c.name : '';
        f.level.value = c ? (c.level || '') : '';
        f.job.value = c ? (c.job || '') : '';
        f.image.value = c ? (c.image || '') : '';
        f.memo.value = c ? (c.memo || '') : '';

        const jobSel = document.getElementById('char-job-select');
        if (jobSel) {
            const match = c ? Array.from(jobSel.options).find(o => o.dataset.name === c.job) : null;
            jobSel.value = match ? match.value : '';
        }
        this.setCharRole(c ? (c.role || 'MAIN') : 'MAIN');
        const defServer = this.data.config.activeServer === 'ALL' ? 'KRONOS' : this.data.config.activeServer;
        this.setCharServer(c ? (c.server || 'KRONOS') : defServer);
        ['cm-link-hexa', 'cm-link-gear', 'cm-link-scouter', 'cm-link-symbol'].forEach(id => {
            const b = document.getElementById(id);
            if (b) { b.disabled = !c; b.title = c ? '' : '保存すると使えます'; }
        });

        if (c) this.initBossConfigState(c);
        else { this.bcCharId = null; this.bcSelected = {}; this.bcParty = {}; this.bcDiff = {}; this.bcRental = { ids: [], cross: false }; }

        this.applyImagePosToUI(c);
        this.updateCharAvatar();
        this.renderRentalRow();
        this.renderBossConfigGrid();
        lucide.createIcons();
    },
    closeCharModal() { this.togglePortraitPop(false); document.getElementById('char-modal').classList.add('hidden'); },
    async updateAllCharacters() {
        if (!confirm(`${this.data.characters.length}キャラの Lv・職業・画像をランキングから取り直します。1キャラに1秒ほどかかります。`)) return;
        const btn = document.getElementById('btn-update-all');
        const originalContent = btn ? btn.innerHTML : '';
        if (btn) { btn.disabled = true; btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> 更新中`; lucide.createIcons(); }

        let count = 0;
        const total = this.data.characters.length;

        for (let i = 0; i < total; i++) {
            const c = this.data.characters[i];
            if (btn) btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> ${i + 1}/${total}`;
            try {
                const { data } = await this._fetchRanking(c.name, 10000);

                if (data) {
                    if (data.ranks && data.ranks.length > 0) {
                        const info = data.ranks.find(r => r.characterName.toLowerCase() === c.name.toLowerCase()) || data.ranks[0];
                        c.level = info.level;
                        if (info.characterImgURL) c.image = info.characterImgURL;
                        count++;
                    }
                }
            } catch (err) {
                console.error(`Failed to update ${c.name}:`, err);
            }
            await new Promise(r => setTimeout(r, 800)); // Throttling
        }

        this.saveData();
        this.renderCharacters();
        this.renderDashboard(); // Update dashboard too for sorting
        if (btn) { btn.disabled = false; btn.innerHTML = originalContent; }
        mmUI.toast(`${total}キャラのうち ${count}キャラを更新しました`, { kind: count === total ? 'ok' : 'warn' });
    },

    saveCharacter(e) {
        e.preventDefault();
        const f = e.target, id = f.id.value || 'c' + Date.now(), pc = this.data.characters.find(x => x.id === id);

        // Find class image from CLASS_DATA
        const classImgPath = (this.classByJobName(f.job.value) || {}).path || "";

        // Derive boss_ids/party_sizes from boss-config state (bcSelected/bcDiff/bcParty)
        const boss_ids = [], boss_party_sizes = {};
        Object.keys(this.bcSelected || {}).filter(k => this.bcSelected[k]).forEach(key => {
            const [type, ...rest] = key.split(':');
            const name = rest.join(':');
            const group = this.getBossGroups(type).find(g => g.name === name);
            if (!group) return;
            const diff = this.bcDiff[key] || group.variants[0].difficulty;
            const variant = group.variants.find(v => v.difficulty === diff);
            if (!variant) return;
            boss_ids.push(variant.id);
            const ps = this.bcParty[key] || 1;
            if (ps > 1) boss_party_sizes[variant.id] = ps;
        });

        const hiddenInput = f.querySelector('input[name="hidden"]');
        const hiddenVal = hiddenInput?.type === 'checkbox' ? hiddenInput.checked : (pc?.hidden || false);

        const offX = parseInt(document.getElementById('pos-x-slider')?.value);
        const defX = this.DEFAULT_IMG_OFFSET_X;

        const nd = {
            id: id,
            name: f.name.value,
            job: f.job.value,
            classImage: classImgPath,
            role: f.role.value,
            image: f.image.value,
            level: f.level.value,
            memo: f.memo.value,
            imgOffsetX: Number.isFinite(offX) ? offX : defX,
            hidden: hiddenVal,
            server: f.server.value || 'KRONOS',
            // 画面に無い項目（旧タスク機能の選択など）は消さずに引き継ぐ。
            settings: { ...(pc?.settings || {}), boss_ids, boss_party_sizes, rental: { ids: [...(this.bcRental?.ids || [])], cross: !!this.bcRental?.cross } },
            // 週・月の消し込み（charDone / charMonthlyDone）も引き継ぐ。以前は編集して保存すると外れていた。
            progress: { daily: [], weekly: [], boss: [], ...(pc?.progress || {}) }
        };
        const idx = this.data.characters.findIndex(x => x.id === id);
        if (idx >= 0) this.data.characters[idx] = nd; else this.data.characters.push(nd);
        this.saveData(); this.closeCharModal(); this.renderCharacters(); this.renderDashboard();
    },
    // 確認は出さず、数秒のあいだ「戻す」で元の位置に戻せるようにする。
    // 最後の1体を消したときも保存する必要があるので、空データを許可して呼ぶ。
    deleteCharacter(id) {
        const at = this.data.characters.findIndex(x => x.id === id);
        if (at < 0) return;
        const [gone] = this.data.characters.splice(at, 1);
        const list = this.data.characters;
        const draw = () => { this.renderCharacters(); this.renderDashboard(); };
        this.saveData({ allowEmpty: true }); draw();
        mmUI.toast(`${gone.name} を削除しました`, {
            undo: () => {
                // 「自分」を切り替えると別の人のデータになる。混ざらないよう、そのときは戻さない
                if (this.data.characters !== list) { mmUI.toast('表示している人が変わったので戻せません', { kind: 'warn' }); return; }
                list.splice(Math.min(at, list.length), 0, gone);
                this.saveData(); draw();
            }
        });
    },
    // 消すのは「いま開いている人」の分だけ。他の人の記録は残す。
    resetAllData() { if (confirm('Character Manager のキャラ・ボス設定を消して初期状態に戻しますか？')) { localStorage.removeItem(this.plannerKey()); location.reload(); } },

    // ========== Boss Config Modal (MapleHub style) ==========
    DIFF_ORDER: ['EASY', 'NORMAL', 'HARD', 'CHAOS', 'EXTREME'],

    // マスが狭いので、長いボス名は画像が読めないときの表示用に縮める。
    // ボスの画像は boss_master.js の image（public/assets/bosses/ のファイル名）。無ければ英語名から作る。
    getBossImageUrl(bossName) {
        const m = bossByEn(bossName);
        const slug = (m && m.image) || (bossName || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        return slug ? `assets/bosses/${slug}.webp` : '';
    },

    getBossGroups(type) {
        const groups = {};
        this.data.masterBosses.filter(b => b.type === type).forEach(b => {
            if (!groups[b.name]) groups[b.name] = { name: b.name, kana: b.kana, variants: [] };
            groups[b.name].variants.push(b);
        });
        Object.values(groups).forEach(g => {
            g.variants.sort((a, b) => this.DIFF_ORDER.indexOf(a.difficulty) - this.DIFF_ORDER.indexOf(b.difficulty));
        });
        // 並びは boss_master.js の BOSS_REGISTER_ORDER。無いボスは結晶価格の高い順で後ろへ。
        const order = (typeof BOSS_REGISTER_ORDER !== 'undefined') ? BOSS_REGISTER_ORDER : [];
        const rank = n => { const i = order.indexOf(n); return i < 0 ? Infinity : i; };
        const top = g => Math.max(...g.variants.map(v => v.meso));
        return Object.values(groups).sort((a, b) => (rank(a.name) - rank(b.name)) || (top(b) - top(a)));
    },

    openBossConfigModal(charId) {
        this.openCharModal(charId);
    },

    initBossConfigState(c) {
        this.bcCharId = c.id;
        this.bcSelected = {};
        this.bcParty = {};
        this.bcDiff = {};
        const settings = c.settings || { boss_ids: [], boss_party_sizes: {} };
        const partySizes = settings.boss_party_sizes || {};
        const r = settings.rental || {};
        this.bcRental = { ids: (r.ids || []).filter(id => RENTAL_ITEMS.some(x => x.id === id)), cross: !!r.cross };
        (settings.boss_ids || []).forEach(bid => {
            const b = this.data.masterBosses.find(x => x.id === bid);
            if (!b) return;
            const key = `${b.type}:${b.name}`;
            this.bcSelected[key] = true;
            this.bcDiff[key] = b.difficulty;
            this.bcParty[key] = partySizes[bid] || 1;
        });
    },

    // 難易度の枠。ハードとカオスは同じボスに両方あることがないので同じ列にする。
    BC_DIFF_COLS: [['EASY'], ['NORMAL'], ['HARD', 'CHAOS'], ['EXTREME']],
    BC_DIFF_COLOR: { EASY: 'var(--mm-diff-easy)', NORMAL: 'var(--mm-diff-normal)', HARD: 'var(--mm-diff-hard)', CHAOS: 'var(--mm-diff-chaos)', EXTREME: 'var(--mm-diff-extreme)' },

    bcVariant(key) {
        const [type, ...rest] = key.split(':');
        const group = this.getBossGroups(type).find(g => g.name === rest.join(':'));
        if (!group) return null;
        const diff = this.bcDiff[key] || group.variants[0].difficulty;
        return group.variants.find(v => v.difficulty === diff) || null;
    },

    bcMaxParty(variant, name) {
        return (variant && variant.max) || ((typeof bossByEn === 'function' && bossByEn(name)) || {}).maxMembers || 6;
    },

    // ボス一覧。週ボス → 月ボスの順に並べ、行数の半分で左右2列に分ける（スクロールせずに全行が見える）。
    renderBossConfigGrid() {
        const body = document.getElementById('bc-grid');
        if (!body) return;
        const label = d => d.charAt(0) + d.slice(1).toLowerCase();
        const items = [];
        ['WEEKLY', 'MONTHLY'].forEach(type => this.getBossGroups(type).forEach(g => items.push({ type, g })));
        if (!items.length) { body.innerHTML = '<div class="text-center text-slate-500 text-xs py-8">No bosses</div>'; this.updateBossConfigCounter(); return; }
        const row = ({ type, g }) => {
            const key = `${type}:${g.name}`;
            const on = !!this.bcSelected[key];
            const v = on ? this.bcVariant(key) : null;
            const max = this.bcMaxParty(v, g.name);
            const p = on ? Math.min(this.bcParty[key] || 1, max) : 1;
            const img = this.getBossImageUrl(g.name);
            const diffs = this.BC_DIFF_COLS.map(ds => {
                const x = g.variants.find(y => ds.includes(y.difficulty));
                if (!x) return '<span class="ed-db-na"></span>';
                const sel = on && v && v.difficulty === x.difficulty;
                return `<button type="button" onclick="app.bcPickDiff('${key}','${x.difficulty}')" aria-pressed="${sel}" class="btn btn-xs btn-ghost ed-db" style="--c:${this.BC_DIFF_COLOR[x.difficulty] || 'var(--mm-tx-sub)'}">${label(x.difficulty)}</button>`;
            }).join('');
            // 人数は難易度ごとの上限を超える数は押せない（スウ Extreme は2人）
            const pts = Array.from({ length: this.bcMaxParty(null, g.name) }, (_, i) => i + 1)
                .map(i => `<button type="button" onclick="app.bcSetParty('${key}',${i})" aria-pressed="${!!on && p === i}" ${!on || i > max ? 'disabled' : ''}>${i}</button>`).join('');
            const ini = g.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('');
            return `<tr class="${on ? 'ed-sel' : ''}">
                <td class="pl-2 pr-1 w-8"><span class="ed-ic ${on ? '' : 'opacity-40'}">${img ? `<img src="${img}" alt="" onerror="this.replaceWith('${ini}')">` : ini}</span></td>
                <td class="max-w-0 w-full pr-2"><div class="flex items-baseline gap-1.5 overflow-hidden whitespace-nowrap">
                    <span class="shrink-0 text-[13px] ${on ? 'font-bold text-white' : 'text-slate-400'}">${g.name}</span>
                    ${g.kana ? `<span class="text-[10px] text-slate-500 truncate">${g.kana}</span>` : ''}</div></td>
                <td class="px-2 text-right font-mono text-[11px] whitespace-nowrap ${on ? 'text-slate-400' : 'text-slate-700'}">${v ? v.meso.toLocaleString() : '—'}</td>
                <td class="px-2 text-right font-mono text-[12px] whitespace-nowrap ${on ? 'text-meso font-bold' : 'text-slate-700'}">${v ? Math.floor(v.meso / p).toLocaleString() : '—'}</td>
                <td class="px-1.5 whitespace-nowrap"><div class="flex gap-0.5">${diffs}</div></td>
                <td class="pl-1.5 pr-3 whitespace-nowrap"><div class="w-[154px]"><span class="ed-ps">${pts}</span></div></td></tr>`;
        };
        const table = part => {
            let last = null;
            const rows = part.map(it => {
                let head = '';
                if (it.type !== last) {
                    last = it.type;
                    head = `<tr><td colspan="6" class="pt-1.5 pb-0.5 px-2"><div class="flex items-center gap-2 text-[11px] font-bold ${it.type === 'WEEKLY' ? 'text-week' : 'text-month'}">${it.type === 'WEEKLY' ? '週ボス' : '月ボス'}<span class="flex-1 h-px bg-current opacity-30"></span></div></td></tr>`;
                }
                return head + row(it);
            }).join('');
            return `<table class="ed-boss"><thead><tr><th></th><th class="text-left">ボス</th><th class="text-right px-2 whitespace-nowrap min-w-[96px]">結晶</th><th class="text-right px-2 whitespace-nowrap min-w-[110px]">獲得メル</th><th class="text-left px-1.5">難易度</th><th class="text-left pl-1.5">人数</th></tr></thead><tbody>${rows}</tbody></table>`;
        };
        body.innerHTML = table(items);
        this.updateBossConfigCounter();
    },

    // 難易度を押すと登録、同じ難易度をもう一度押すと解除。
    bcPickDiff(key, diff) {
        if (this.bcSelected[key] && this.bcDiff[key] === diff) {
            this.bcSelected[key] = false;
        } else {
            this.bcSelected[key] = true;
            this.bcDiff[key] = diff;
            if (!this.bcParty[key]) this.bcParty[key] = 1;
            // 難易度で人数の上限が変わるボス（スウ Extreme は2人）は上限に合わせる。
            const max = this.bcMaxParty(this.bcVariant(key), key.split(':').slice(1).join(':'));
            if (this.bcParty[key] > max) this.bcParty[key] = max;
        }
        this.renderBossConfigGrid();
    },

    bcSetParty(key, n) {
        if (!this.bcSelected[key]) return;
        this.bcParty[key] = n;
        this.renderBossConfigGrid();
    },

    updateBossConfigCounter() {
        const charLimit = this.data.config.charMaxCrystals || 14;
        const weekly = [];
        Object.keys(this.bcSelected).filter(k => this.bcSelected[k] && k.startsWith('WEEKLY:')).forEach(key => {
            const v = this.bcVariant(key);
            if (v) weekly.push(v.meso / (this.bcParty[key] || 1));
        });
        const capped = weekly.sort((a, b) => b - a).slice(0, charLimit).reduce((s, x) => s + x, 0);
        const counter = document.getElementById('bc-counter');
        const earnEl = document.getElementById('bc-weekly-earnings');
        if (counter) {
            counter.innerText = `${weekly.length}/${charLimit}`;
            counter.className = `font-mono text-sm ml-1 ${weekly.length > charLimit ? 'text-rose-400' : 'text-white'}`;
        }
        const rent = rentalWeeklyCost({ rental: this.bcRental });
        if (earnEl) earnEl.innerText = Math.floor(capped - rent).toLocaleString();
        const note = document.getElementById('bc-rental-note');
        if (note) note.textContent = rent ? `レンタル −${Math.floor(rent).toLocaleString()}` : '';
    },

    // レンタル装備の列。アイコンを押すと借りる／外す。週跨ぎにチェックすると費用は半分（2週で割る）。
    fmtMesoShort(n) {
        if (n >= 1e9) return `${+(n / 1e9).toFixed(2)}B`;
        if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
        return n.toLocaleString();
    },
    renderRentalRow() {
        const el = document.getElementById('bc-rental');
        if (!el) return;
        const r = this.bcRental || (this.bcRental = { ids: [], cross: false });
        const rent = rentalWeeklyCost({ rental: r });
        const items = RENTAL_ITEMS.map(it => {
            const on = r.ids.includes(it.id);
            return `<button type="button" onclick="app.toggleRental('${it.id}')" aria-pressed="${on}" class="ed-rt" title="${it.ja}\n${it.en}\n1回目 ${it.price.toLocaleString()} メル（2日間）">
                <span class="ed-rt-ic"><img src="assets/rental/${it.image}.png" alt=""></span>
                <span class="ed-rt-p">${this.fmtMesoShort(it.price)}</span></button>`;
        }).join('');
        el.innerHTML = `<span class="text-[11px] font-bold text-rose-400 w-[52px] shrink-0">レンタル</span>
            <div class="flex gap-1">${items}</div>
            <label class="flex items-center gap-1.5 ml-2 cursor-pointer select-none text-[12px] ${r.cross ? 'text-rose-300 font-bold' : 'text-slate-400'}" title="週リセットをまたいで借りたとき（2日間を2週で使う）は費用を半分にして引きます">
                <input type="checkbox" class="checkbox checkbox-xs" ${r.cross ? 'checked' : ''} onchange="app.setRentalCross(this.checked)">週跨ぎ（½）</label>
            <div class="ml-auto text-right leading-tight">
                <div class="text-[10px] text-slate-500">週のレンタル費</div>
                <div class="font-mono text-[15px] tabular-nums ${rent ? 'text-rose-400 font-bold' : 'text-slate-600'}">${rent ? '−' + Math.floor(rent).toLocaleString() : '—'}</div>
            </div>`;
    },
    toggleRental(id) {
        const r = this.bcRental || (this.bcRental = { ids: [], cross: false });
        r.ids = r.ids.includes(id) ? r.ids.filter(x => x !== id) : RENTAL_ITEMS.map(x => x.id).filter(x => x === id || r.ids.includes(x));
        this.renderRentalRow();
        this.updateBossConfigCounter();
    },
    setRentalCross(on) {
        (this.bcRental || (this.bcRental = { ids: [], cross: false })).cross = !!on;
        this.renderRentalRow();
        this.updateBossConfigCounter();
    },

};
window.app = app;
window.onload = () => app.init();