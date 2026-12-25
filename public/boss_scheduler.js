/* =========================================================
 *  Boss Scheduler v4 — 週ボスPT編成（シーズン制）
 *
 *  画面は3つ:
 *    ① メンバーと希望  … メンバー一覧を入口に、キャラ登録と参加希望を編集
 *    ② 編成編集        … ボス×難易度を選び、希望者をPT枠へ配置
 *    ③ ダッシュボード  … 公開された編成の周知（自分のPT / 全体 / 空き / テキスト）
 *
 *  希望は Boss × 難易度 の粒度。優先度は持たず、難易度の高さで代替する。
 *  難易度の高さはボス内の相対順位（BOSS_DATA.difficulties の並び）で決まる。
 *
 *  配置ルール:
 *    R1 同一PT内に同じメンバーのキャラを2体以上入れない
 *    R2 同一キャラは同じボスの複数PTに入れない（難易度が違っても不可）
 *    R3 PT人数の上限はボスの maxMembers（下限は設けない）
 * ========================================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "boss-scheduler-v4";
    const VERSION = 4;

    const MEMBER_COLORS = [
        "#a5b4fc", "#67e8f9", "#fda4af", "#fcd34d", "#86efac",
        "#c4b5fd", "#f9a8d4", "#5eead4", "#fdba74", "#93c5fd"
    ];

    // 難易度アクセント（PTカード・所属PTカードの左端）
    const DIFF_COLOR = Object.fromEntries(["EASY", "NORMAL", "HARD", "CHAOS", "EXTREME"].map(d => [d, `var(--mm-diff-${d.toLowerCase()})`]));

    // ---- tiny helpers ---------------------------------------------------
    const $  = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const uid = (p) => p + "_" + Math.random().toString(36).slice(2, 9);
    const now = () => new Date().toISOString();

    function el(tag, attrs, ...children) {
        const n = document.createElement(tag);
        if (attrs) for (const [k, v] of Object.entries(attrs)) {
            if (v === null || v === undefined || v === false) continue;
            if (k === "class") n.className = v;
            else if (k === "text") n.textContent = v;
            else if (k === "style") n.setAttribute("style", v);
            else if (k.startsWith("on")) n.addEventListener(k.slice(2).toLowerCase(), v);
            else if (v === true) n.setAttribute(k, "");
            else n.setAttribute(k, v);
        }
        for (const c of children.flat()) {
            if (c === null || c === undefined || c === false || c === "") continue;
            n.appendChild(typeof c === "object" ? c : document.createTextNode(String(c)));
        }
        return n;
    }
    const icon = (name, cls) => el("i", { "data-lucide": name, class: cls || "w-3.5 h-3.5" });

    // ホストのiframe内では window.confirm が抑止されて常に false を返すため、
    // 取り返しのつかない操作は自前のモーダルで確認する。
    function confirmDialog(message, okLabel) {
        return new Promise((resolve) => {
            const bg = $("#confirm-modal");
            const ok = $("#confirm-ok");
            const cancel = $("#confirm-cancel");
            $("#confirm-text").textContent = message;
            ok.textContent = okLabel || "削除する";
            // 聞くのは取り返しのつかない操作だけなので、最後のボタンはいつも赤のベタ塗り

            const close = (v) => {
                bg.classList.add("hidden");
                ok.removeEventListener("click", onOk);
                cancel.removeEventListener("click", onCancel);
                bg.removeEventListener("click", onBackdrop);
                document.removeEventListener("keydown", onKey);
                resolve(v);
            };
            const onOk = () => close(true);
            const onCancel = () => close(false);
            const onBackdrop = (e) => { if (e.target === bg) close(false); };
            const onKey = (e) => {
                if (e.key === "Escape") close(false);
                else if (e.key === "Enter") close(true);
            };

            ok.addEventListener("click", onOk);
            cancel.addEventListener("click", onCancel);
            bg.addEventListener("click", onBackdrop);
            document.addEventListener("keydown", onKey);
            bg.classList.remove("hidden");
            ok.focus();
        });
    }

    // お知らせは本体と同じ部品（ui.js）。undo を渡すと数秒「戻す」が出る
    const toast = (msg, kind, undo) => mmUI.toast(msg, { kind: kind || "", undo: undo || null });

    // 空のとき: 表の形（「—」の行か、PTカードの形）を出し、下に案内を1行だけ書く
    function emptyNode(text, shape) {
        const box = el("div");
        if (shape === "cards") {
            box.appendChild(el("div", { class: "party-grid" }, [1, 2, 3].map((n) => el("div", { class: "mm-ghost-card", text: "PT" + n }))));
        } else if (shape === "rows") {
            box.appendChild(el("div", { class: "gap-list" }, [1, 2, 3].map(() => el("div", { class: "gap-row mm-ghost-row" }, el("span", { text: "—" }), el("span", { class: "spacer" }), el("span", { text: "—" })))));
        }
        box.appendChild(el("div", { class: "mm-empty", text }));
        return box;
    }

    // 戦闘力の整形と解釈（「1.2億」「9800万」「120000000」を受け付ける）
    function formatCp(n) {
        if (n == null || isNaN(n) || n <= 0) return "—";
        if (n >= 100000000) {
            const oku = n / 100000000;
            return (oku >= 10 ? oku.toFixed(1) : oku.toFixed(2)).replace(/\.?0+$/, "") + "億";
        }
        // 万に丸めるのは100万以上だけ。HEXAは10万前後の値なので、
        // 1万単位に丸めると 102,773 と 98,861 がどちらも「10万」になってしまう。
        if (n >= 1000000) return Math.round(n / 10000).toLocaleString() + "万";
        return Math.round(n).toLocaleString();
    }
    function parseCp(str) {
        if (str == null) return 0;
        const s = String(str).trim().replace(/[,\s]/g, "");
        if (!s) return 0;
        let m = s.match(/^([\d.]+)億(?:([\d.]+)万)?$/);
        if (m) return Math.round(parseFloat(m[1]) * 1e8 + (m[2] ? parseFloat(m[2]) * 1e4 : 0));
        m = s.match(/^([\d.]+)万$/);
        if (m) return Math.round(parseFloat(m[1]) * 1e4);
        const n = parseFloat(s);
        return isNaN(n) ? 0 : Math.round(n);
    }

    // ---- class lookup ---------------------------------------------------
    function allClasses() {
        const out = [];
        Object.entries(window.CLASS_DATA || {}).forEach(([group, list]) => {
            list.forEach((c) => out.push({ ...c, group }));
        });
        return out;
    }
    function classById(id) {
        if (!id) return null;
        return allClasses().find((c) => c.id === id) || null;
    }

    // ============================================================
    //  STATE
    // ============================================================
    let state = null;
    let drag = null;   // { charId, fromPartyId }

    // 名簿（メンバーとキャラ）はコミュニティ名簿 community_store.js が持つ共有データで、
    // Community / GMS Planner / EXP Leaderboard と同じものを見ている。編成側はそれを
    // 参照するだけで、共有DBへ保存するのは シーズン / 希望 / PT編成 だけ。
    // 名簿を読み込んでいない環境（このページを単体で開いた場合など）では
    // 下の localMembers がその代わりになり、今までどおりここで登録できる。
    const CS = () => window.communityStore;
    let localMembers = [];

    function attachMembers(s) {
        Object.defineProperty(s, "members", {
            // enumerable:false … localStorage と共有DBのスナップショットには入れない。
            // 名簿の持ち主は名簿側なので、こちらで二重に持たない。
            enumerable: false,
            configurable: true,
            get: () => (CS() ? CS().members() : localMembers),
            set: (v) => { if (CS()) CS().replaceAll(v || []); else localMembers = v || []; }
        });
        return s;
    }

    function emptyState() {
        return attachMembers({
            version: VERSION,
            seasons: [{ id: uid("s"), name: "シーズン1", isCurrent: true, note: "", createdAt: now() }],
            wishes: [],    // { characterId, bossId, difficulty, note, updatedBy, updatedAt }
            parties: [],   // { id, seasonId, bossId, difficulty, label, slots:[charId], status, memo, createdAt }
            ui: {
                screen: "dashboard",
                editorMemberId: null,
                editorCharId: null,
                viewerMemberId: null,
                bossId: (window.BOSS_DATA || [{}])[0].id,
                difficulty: null,
                selectedCharId: null,
                sortKey: "combatPower",
                candSearch: "",
                dashBossIds: [],
                includeCp: true,
                includeDraft: false,
                outBossId: ""
            }
        });
    }

    function loadState() {
        state = emptyState();
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === "object") {
                    state.seasons = Array.isArray(parsed.seasons) && parsed.seasons.length
                        ? parsed.seasons : state.seasons;
                    // 名簿ができる前の保存データには members が入っている。
                    // 名簿がまだ空のときだけ、キャラのidごと引き継ぐ（希望とPT編成が
                    // そのidを指しているので、振り直すと参照が切れる）。
                    if (Array.isArray(parsed.members) && parsed.members.length && !state.members.length) {
                        state.members = parsed.members;
                    }
                    state.wishes  = Array.isArray(parsed.wishes) ? parsed.wishes : [];
                    state.parties = Array.isArray(parsed.parties) ? parsed.parties : [];
                    if (parsed.ui) state.ui = Object.assign(state.ui, parsed.ui);
                }
            }
        } catch (e) { /* 壊れた保存データは無視して空で始める */ }
        normalize();
    }

    function saveState() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
        catch (e) { /* 容量超過などは無視 */ }
        // メンバーやキャラをこの画面から触った場合は名簿側にも保存させる。
        // 中身が変わっていなければ名簿側も送信しないので、呼びっぱなしでよい。
        if (CS()) CS().commit();
        schedulePush();   // 共有DBが使えるときは少し遅らせてまとめて送る
    }

    // ============================================================
    //  共有DB（Cloudflare D1）との同期
    //
    //  ローカル保存はそのまま残し、その上に同期を重ねている。
    //  APIが無い環境（静的に開いた場合など）でも今までどおり動く。
    //  競合は「読んだ version を送り、サーバ側で一致した時だけ更新」で防ぐ。
    // ============================================================
    // 閲覧専用モード。?view=1 付きのURLで開くと編集の導線を一切出さず、
    // 共有DBへの書き込みもしない。これはあくまで画面上の制限なので、
    // 本当に書き換えられたくない場合はサーバ側で SCHEDULER_EDIT_KEY を設定する
    // （キーが無ければ保存はサーバが401で弾く）。
    const VIEW_ONLY = new URLSearchParams(location.search).get("view") === "1";
    const shareUrl = () => location.origin + location.pathname + "?view=1";

    const API = "/api/scheduler";
    const EDIT_KEY_STORAGE = "boss-scheduler-edit-key";
    const PUSH_DELAY = 1200;      // 連続操作をまとめる
    const POLL_INTERVAL = 60000;  // 他の人の更新を拾う間隔

    const sync = {
        mode: "local",     // local | synced | saving | conflict | needkey | error
        version: 0,
        updatedAt: null,
        updatedBy: null,
        message: "",
        timer: 0,
        inFlight: false,
        pending: false,
        lastPushed: null
    };

    const editKey = () => { try { return localStorage.getItem(EDIT_KEY_STORAGE) || ""; } catch (e) { return ""; } };
    const whoAmI = () => {
        const m = memberById(state.ui.viewerMemberId);
        return m ? displayName(m) : "";
    };

    function setSyncMode(mode, message) {
        sync.mode = mode;
        sync.message = message || "";
        renderAppBar();
    }

    // 起動時に一度だけ。サーバに何かあればそれを正とする。
    async function pullRemote(opts) {
        const silent = opts && opts.silent;
        let res;
        try {
            res = await fetch(API, { headers: { "Accept": "application/json" } });
        } catch (e) {
            setSyncMode("local", "共有DBに接続できません");
            return false;
        }
        // 501=D1未バインド、404/405=そもそもAPIが無い（静的に開いた場合）。
        // どちらも「ローカルのみ」で今までどおり動かす。
        if (res.status === 501 || res.status === 404 || res.status === 405) {
            setSyncMode("local", "共有DBが未設定です（この端末にのみ保存されます）");
            return false;
        }
        if (!res.ok) { setSyncMode("error", "読み込みに失敗しました (" + res.status + ")"); return false; }

        const body = await res.json();
        sync.version = body.version || 0;
        sync.updatedAt = body.updatedAt;
        sync.updatedBy = body.updatedBy;

        // 名簿を分離したので、こちらの中身は 希望 / PT編成 / シーズン で判断する。
        // 旧いスナップショット（members入り）も引き続き「中身あり」とみなす。
        const d = body.data || {};
        const len = (a) => (Array.isArray(a) ? a.length : 0);
        const remoteHasData = !!(len(d.wishes) || len(d.parties) || len(d.members));
        const localHasData = state.wishes.length || state.parties.length;

        if (remoteHasData) {
            adoptSnapshot(body.data);
            setSyncMode("synced");
            if (!silent) toast("共有データを読み込みました", "ok");
            render();
            return true;
        }
        // サーバが空。手元にデータがあれば、それを最初の内容として上げる。
        setSyncMode("synced");
        if (localHasData && !VIEW_ONLY) pushRemote();
        else render();
        return true;
    }

    function adoptSnapshot(data) {
        state.seasons = Array.isArray(data.seasons) && data.seasons.length ? data.seasons : state.seasons;
        // 名簿を分ける前のスナップショットには members が残っている。名簿がまだ
        // 空のときだけ移行する（idを保つので希望とPT編成の参照は生きたまま）。
        // 名簿に中身があるなら、そちらが正。ここで上書きしてはいけない。
        if (Array.isArray(data.members) && data.members.length && !state.members.length) {
            state.members = data.members;
        }
        state.wishes  = Array.isArray(data.wishes) ? data.wishes : [];
        state.parties = Array.isArray(data.parties) ? data.parties : [];
        normalize();
        sync.lastPushed = JSON.stringify(sharedPayload());
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    }

    // 画面の切り替えや候補の選択でも saveState は走るが、共有するのは
    // シーズン・メンバー・希望・PTだけ。中身が変わっていなければ送らない。
    function schedulePush() {
        if (VIEW_ONLY) return;
        if (sync.mode === "local" || sync.mode === "conflict") return;
        const snapshot = JSON.stringify(sharedPayload());
        if (snapshot === sync.lastPushed) return;
        clearTimeout(sync.timer);
        sync.timer = setTimeout(() => { sync.timer = 0; pushRemote(); }, PUSH_DELAY);
    }

    async function pushRemote() {
        if (VIEW_ONLY) return;
        if (sync.mode === "local" || sync.mode === "conflict") return;
        if (sync.inFlight) { sync.pending = true; return; }
        sync.inFlight = true;
        setSyncMode("saving");

        const payload = JSON.stringify(sharedPayload());
        const key = editKey();
        let res;
        try {
            res = await fetch(API, {
                method: "PUT",
                headers: Object.assign(
                    { "Content-Type": "application/json" },
                    key ? { "X-Edit-Key": key } : {}),
                body: JSON.stringify({ version: sync.version, data: JSON.parse(payload), updatedBy: whoAmI() })
            });
        } catch (e) {
            sync.inFlight = false;
            setSyncMode("error", "保存できませんでした（通信エラー）");
            return;
        }

        sync.inFlight = false;

        if (res.ok) {
            const body = await res.json();
            sync.version = body.version;
            sync.updatedAt = body.updatedAt;
            sync.updatedBy = body.updatedBy;
            sync.lastPushed = payload;
            setSyncMode("synced");
            if (sync.pending) { sync.pending = false; schedulePush(); }
            return;
        }
        if (res.status === 401) {
            setSyncMode("needkey", "編集キーが必要です（データ画面で設定）");
            toast("編集キーが違います。データ画面で設定してください", "warn");
            return;
        }
        if (res.status === 409) {
            const body = await res.json().catch(() => ({}));
            sync.version = body.version || sync.version;
            sync.updatedBy = body.updatedBy;
            sync.updatedAt = body.updatedAt || sync.updatedAt;
            setSyncMode("conflict", "他の人が先に保存しています" + (sync.updatedAt ? "（" + formatStamp(sync.updatedAt, true) + "）" : ""));
            toast("他の人が先に保存しました。「共有」を押して読み直してください", "warn");
            return;
        }
        setSyncMode("error", "保存に失敗しました (" + res.status + ")");
    }

    // 競合したときは、こちらの変更を捨ててサーバ側を読み直す。
    async function resolveConflict() {
        if (!await confirmDialog(
            "共有データを読み直します。この端末でまだ保存できていない変更は失われます。よろしいですか？",
            "読み直す")) return;
        sync.mode = "synced";
        await pullRemote();
    }

    function startPolling() {
        setInterval(() => {
            if (document.hidden) return;
            if (sync.mode !== "synced") return;
            if (sync.inFlight || sync.timer) return;
            // 自分が編集していないときだけ、他の人の更新を拾いに行く
            fetch(API, { headers: { "Accept": "application/json" } })
                .then((r) => (r.ok ? r.json() : null))
                .then((body) => {
                    if (!body || body.version === sync.version) return;
                    if (!body.data || !Array.isArray(body.data.members)) return;
                    sync.version = body.version;
                    sync.updatedAt = body.updatedAt;
                    sync.updatedBy = body.updatedBy;
                    adoptSnapshot(body.data);
                    render();
                    toast("更新を読み込みました" + (body.updatedAt ? "（" + formatStamp(body.updatedAt) + "）" : ""));
                })
                .catch(() => { /* 一時的な失敗は無視 */ });
        }, POLL_INTERVAL);
    }

    // 参照切れ・欠損フィールドの掃除。読み込み直後と JSON 取り込み後に通す。
    function normalize() {
        const bosses = window.BOSS_DATA || [];
        const bossIds = new Set(bosses.map((b) => b.id));
        const season = currentSeason();

        state.members.forEach((m, i) => {
            if (!m.id) m.id = uid("m");
            if (m.isActive == null) m.isActive = true;
            if (m.colorIdx == null) m.colorIdx = i % MEMBER_COLORS.length;
            if (!Array.isArray(m.characters)) m.characters = [];
            m.characters.forEach((c) => {
                if (!c.id) c.id = uid("c");
                if (c.combatPower == null) c.combatPower = 0;
                if (c.hexa == null) c.hexa = 0;
                if (c.isActive == null) c.isActive = true;
                if (c.isMain == null) c.isMain = false;
                if (!c.updatedAt) c.updatedAt = now();
            });
            // メインは1人1体。複数立っていたら先頭だけ残し、1体も無ければ先頭をメインにする。
            const mains = m.characters.filter((c) => c.isMain);
            if (mains.length > 1) mains.slice(1).forEach((c) => { c.isMain = false; });
            if (!mains.length && m.characters.length) m.characters[0].isMain = true;
        });

        const charIds = new Set(allChars().map((c) => c.id));
        state.wishes = state.wishes.filter((w) =>
            charIds.has(w.characterId) && bossIds.has(w.bossId) &&
            (bossById(w.bossId).difficulties || []).includes(w.difficulty));

        state.parties = state.parties.filter((p) => bossIds.has(p.bossId) && (!p.isSolo || p.slots.length));
        state.parties.forEach((p) => {
            if (!p.id) p.id = uid("p");
            if (!p.seasonId) p.seasonId = season.id;
            if (!p.status) p.status = "draft";
            if (p.isSolo) p.label = SOLO_LABEL;   // 保存済みの古いラベルも揃える
            if (!Array.isArray(p.slots)) p.slots = [];
            const b = bossById(p.bossId);
            if (!b.difficulties.includes(p.difficulty)) p.difficulty = b.difficulties[b.difficulties.length - 1];
            p.slots = p.slots.filter((id) => charIds.has(id)).slice(0, b.maxMembers);
        });

        // UI 参照の整合
        const ui = state.ui;
        if (!bossIds.has(ui.bossId)) ui.bossId = bosses.length ? bosses[0].id : null;
        const cur = bossById(ui.bossId);
        if (cur && !cur.difficulties.includes(ui.difficulty)) {
            ui.difficulty = cur.difficulties[cur.difficulties.length - 1];
        }
        if (ui.editorMemberId && !memberById(ui.editorMemberId)) ui.editorMemberId = null;
        if (ui.viewerMemberId && !memberById(ui.viewerMemberId)) ui.viewerMemberId = null;
        if (!ui.viewerMemberId && state.members.length) ui.viewerMemberId = state.members[0].id;
        ui.dashBossIds = (ui.dashBossIds || []).filter((id) => bossIds.has(id));
        if (ui.outBossId && !bossIds.has(ui.outBossId)) ui.outBossId = "";
    }

    // ---- 参照ヘルパ ------------------------------------------------------
    const bossList = () => window.BOSS_DATA || [];
    const bossById = (id) => bossList().find((b) => b.id === id) || bossList()[0];
    const memberById = (id) => state.members.find((m) => m.id === id) || null;
    const allChars = () => state.members.flatMap((m) => m.characters.map((c) => ({ ...c, memberId: m.id })));
    function charById(id) {
        for (const m of state.members) {
            const c = m.characters.find((x) => x.id === id);
            if (c) return { ...c, memberId: m.id };
        }
        return null;
    }
    const currentSeason = () => state.seasons.find((s) => s.isCurrent) || state.seasons[0];
    const seasonParties = () => state.parties.filter((p) => p.seasonId === currentSeason().id);
    // PTを組まずに消化する人の置き場。ソロで行く人と、サブキャラで行く人が入る。
    const SOLO_LABEL = "ソロもしくはサブキャラ";
    const SOLO_SHORT = "ソロ/サブ";

    // この枠は Party として持つが、PTではないので数にも並びにも混ぜない。
    // isSolo の枠は定員なし・同じメンバーの複数キャラ可（各自が単独で行くため）。
    const partiesOf = (bossId, difficulty) => seasonParties().filter((p) =>
        !p.isSolo && p.bossId === bossId && (difficulty == null || p.difficulty === difficulty));
    const soloOf = (bossId, difficulty) => seasonParties().find((p) =>
        p.isSolo && p.bossId === bossId && p.difficulty === difficulty) || null;

    // ソロ枠は必要になった時点で作る（空の枠を全ボス分持たないため）
    function ensureSolo(bossId, difficulty) {
        let p = soloOf(bossId, difficulty);
        if (p) return p;
        p = {
            id: uid("p"), seasonId: currentSeason().id, bossId, difficulty,
            label: SOLO_LABEL, slots: [], status: "published", memo: "",
            isSolo: true, createdAt: now()
        };
        state.parties.push(p);
        return p;
    }
    const wishOf = (characterId, bossId, difficulty) => state.wishes.find((w) =>
        w.characterId === characterId && w.bossId === bossId && w.difficulty === difficulty);
    const displayName = (m) => (m ? (CS() ? CS().label(m) : (m.displayName || "?")) : "?");
    const memberColor = (m) => (m ? MEMBER_COLORS[(m.colorIdx || 0) % MEMBER_COLORS.length] : "var(--mm-tx-off)");

    const diffLabel   = (d) => (window.DIFFICULTY_LABEL || {})[d] || d || "";
    const diffLabelEn = (d) => (window.DIFFICULTY_LABEL || {})[d] || d || "";
    const diffClass   = (d) => (window.DIFFICULTY_BADGE_CLASS || {})[d] || "badge-easy";
    const diffColor   = (d) => DIFF_COLOR[d] || "var(--mm-line-strong)";

    // 難易度の高さはボス内の相対順位。ボスをまたいだ比較はしない。
    const diffRank = (bossId, d) => (bossById(bossId).difficulties || []).indexOf(d);
    function hardestWish(characterId, bossId) {
        const ds = (bossById(bossId).difficulties || []).filter((d) => wishOf(characterId, bossId, d));
        return ds.length ? ds[ds.length - 1] : null;
    }

    // ============================================================
    //  配置ルール（R1〜R3）
    // ============================================================
    function canPlace(charId, party) {
        const ch = charById(charId);
        if (!ch) return { ok: false, reason: "キャラが見つかりません" };
        if (party.slots.includes(charId)) return { ok: false, reason: "すでにこのPTにいます" };

        const b = bossById(party.bossId);
        // ソロ枠は各自が単独で行く名簿なので、定員(R3)も同一メンバー禁止(R1)も効かない。
        // 週間討伐制限の R2 だけは同じように効く。
        if (!party.isSolo) {
            // R3: 定員
            if (party.slots.length >= b.maxMembers) {
                return { ok: false, reason: "定員に達しています（最大" + b.maxMembers + "人）" };
            }
            // R1: 同一PT内に同じメンバーのキャラを2体以上入れない
            for (const sid of party.slots) {
                const other = charById(sid);
                if (other && other.memberId === ch.memberId) {
                    return { ok: false, reason: displayName(memberById(ch.memberId)) + " は既にこのPTにいます（" + other.name + "）" };
                }
            }
        }
        // R2: 同一キャラは同じボスの複数PTに入れない（難易度が違っても不可）
        const conflict = seasonParties().find((p) =>
            p.id !== party.id && p.bossId === party.bossId && p.slots.includes(charId));
        if (conflict) {
            return { ok: false, reason: bossById(conflict.bossId).name + " " + diffLabelEn(conflict.difficulty)
                + (conflict.isSolo ? " の" + SOLO_LABEL + " に入っています" : " に配置済みです") };
        }
        return { ok: true };
    }

    function placeChar(charId, partyId, fromPartyId) {
        const party = state.parties.find((p) => p.id === partyId);
        if (!party) return;
        const from = fromPartyId && fromPartyId !== partyId
            ? state.parties.find((p) => p.id === fromPartyId) : null;
        const fromIndex = from ? from.slots.indexOf(charId) : -1;
        if (from && fromIndex >= 0) from.slots.splice(fromIndex, 1);

        const v = canPlace(charId, party);
        if (!v.ok) {
            if (from && fromIndex >= 0) from.slots.splice(fromIndex, 0, charId);   // 移動が通らなければ元の位置に戻す
            toast(v.reason, "warn");
            render();
            return;
        }
        party.slots.push(charId);
        state.ui.selectedCharId = null;
        saveState();
        render();
    }

    function removeFromParty(charId, partyId) {
        const p = state.parties.find((x) => x.id === partyId);
        if (p) p.slots = p.slots.filter((id) => id !== charId);
        // 誰もいなくなったソロ枠は消す（空の枠を持ち歩かない）
        if (p && p.isSolo && !p.slots.length) state.parties = state.parties.filter((x) => x !== p);
        saveState();
        render();
    }

    // ============================================================
    //  共通パーツ
    // ============================================================
    function bossIconNode(b, size) {
        const wrap = el("div", { class: "boss-icon" + (size === "sm" ? " sm" : "") });
        if (b) wrap.style.setProperty("--boss-color", b.color || "var(--mm-accent)");
        const url = b && window.bossImageUrl ? window.bossImageUrl(b) : "";
        const fallback = () => icon((b && b.icon) || "flame", size === "sm" ? "w-3 h-3" : "w-4 h-4");
        if (url) {
            wrap.title = bossHint(b);
            const img = el("img", { src: url, alt: b.name });
            img.addEventListener("error", () => {
                wrap.textContent = "";
                wrap.appendChild(fallback());
                if (window.lucide) window.lucide.createIcons();
            });
            wrap.appendChild(img);
        } else {
            wrap.appendChild(fallback());
        }
        return wrap;
    }

    function charIconNode(c, cls) {
        const job = classById(c && c.jobId);
        const wrap = el("div", { class: cls || "icon" });
        if (job) {
            const img = el("img", { src: job.path, alt: "" });
            img.addEventListener("error", () => { img.style.display = "none"; });
            wrap.appendChild(img);
        } else {
            wrap.appendChild(icon("user", "w-3 h-3 text-slate-600"));
        }
        return wrap;
    }

    // ボス名は英語で出し、日本語名はホバーに残す（bi 決定 2026-12-22）。
    const bossHint = (b) => (b && b.nameJa ? b.nameJa : "");

    // メンバーの表示名は、決めていなければメインキャラの名前になる。同じ名前を2つ並べると
    // 幅が足りずに両方とも切れるので、キャラ名と違うときだけ出す。
    function ownerName(c, m) {
        const n = displayName(m);
        return c && c.name === n ? "" : n;
    }
    const withOwner = (c) => {
        if (!c) return "(不明)";
        const o = ownerName(c, memberById(c.memberId));
        return c.name + (o ? "（" + o + "）" : "");
    };

    // 名前の左の線の意味。線を使う画面の見出しの横に置く
    const lineLegend = () => el("span", { class: "line-legend" },
        el("i", { class: "main" }), "メイン", el("i", { class: "sub" }), "サブ");

    const diffBadge = (d) => el("span", { class: "badge " + diffClass(d), text: diffLabel(d) });

    function cpBlock(c, cls) {
        return el("div", { class: cls || "cand-cp" },
            el("div", { class: "cp", text: formatCp(c && c.combatPower) }),
            el("div", { class: "hx", text: "H " + formatCp(c && c.hexa) }));
    }

    function jobSelect(value, onChange) {
        const sel = el("select", { onchange: onChange });
        sel.appendChild(el("option", { value: "", text: "職業なし" }));
        Object.entries(window.CLASS_DATA || {}).forEach(([group, list]) => {
            const grp = el("optgroup", { label: group });
            list.forEach((c) => grp.appendChild(el("option", { value: c.id, selected: c.id === value, text: c.name })));
            sel.appendChild(grp);
        });
        sel.value = value || "";
        return sel;
    }

    // ============================================================
    //  やり残し（行き先が決まっていない人・希望を出していない人）
    // ============================================================
    // 未配置の希望者（キャラ×ボス単位、難易度は希望の最上位）
    function unplacedList() {
        const placedKeys = new Set(seasonParties().flatMap((p) => p.slots.map((id) => id + "|" + p.bossId)));
        const seen = new Set();
        const out = [];
        state.wishes.forEach((w) => {
            const key = w.characterId + "|" + w.bossId;
            if (seen.has(key)) return;
            seen.add(key);
            if (placedKeys.has(key)) return;
            const c = charById(w.characterId);
            if (!c || !c.isActive) return;
            // サブは出さない。ここは「行き先が決まっていないメイン」を数える場所で、
            // 予備のキャラまで並べると取りこぼしの実数が読めなくなる。
            if (!c.isMain) return;
            const m = memberById(c.memberId);
            if (!m || !m.isActive) return;
            const top = hardestWish(c.id, w.bossId);
            if (!top) return;
            out.push({ c, m, bossId: w.bossId, difficulty: top });
        });
        return out.sort((a, b) =>
            bossList().findIndex((x) => x.id === a.bossId) - bossList().findIndex((x) => x.id === b.bossId) ||
            diffRank(b.bossId, b.difficulty) - diffRank(a.bossId, a.difficulty) ||
            (b.c.combatPower || 0) - (a.c.combatPower || 0));
    }

    // ボス×難易度ごとにまとめる（1人1行だと、同じボスの行が何十も続くため）
    function groupUnplaced(list) {
        const groups = [];
        list.forEach((u) => {
            const g = groups[groups.length - 1];
            if (g && g.bossId === u.bossId && g.difficulty === u.difficulty) g.rows.push(u);
            else groups.push({ bossId: u.bossId, difficulty: u.difficulty, rows: [u] });
        });
        return groups;
    }

    const hasWish = (m) => m.characters.some((c) => state.wishes.some((w) => w.characterId === c.id));
    const noWishMembers = () => state.members.filter((m) => m.isActive && !hasWish(m));

    // Discord に貼る声かけ用の文。見出しと名前だけにして、宛名や文面は貼る人が足す
    function todoText(unplaced, noWish) {
        const lines = [];
        const season = currentSeason().name ? "（" + currentSeason().name + "）" : "";
        if (unplaced.length) {
            lines.push("■ 週ボスの行き先が決まっていない人" + season);
            groupUnplaced(unplaced).forEach((g) => lines.push(
                "【" + bossById(g.bossId).name + " " + diffLabelEn(g.difficulty) + "】" + g.rows.map((u) => withOwner(u.c)).join("、")));
        }
        if (noWish.length) {
            if (lines.length) lines.push("");
            lines.push("■ 参加希望をまだ出していない人" + season, noWish.map(displayName).join("、"));
        }
        return lines.join("\n");
    }

    // 警告の帯＋コピーのボタン。やり残しが無ければ出さない。閲覧用のリンクでは出さない（組む人向けなので）
    function todoBand(unplaced, noWish) {
        if (VIEW_ONLY || (!unplaced.length && !noWish.length)) return null;
        const people = new Set(unplaced.map((u) => u.c.memberId)).size;
        return el("div", { class: "mm-warn todo-band" },
            unplaced.length > 0 && el("span", { text: "行き先が決まっていない人 " + people + "人（" + unplaced.length + "件）" }),
            noWish.length > 0 && el("span", {}, "参加希望をまだ出していない人 " + noWish.length + "人",
                el("small", { text: noWish.map(displayName).join("、") })),
            el("span", { class: "spacer" }),
            el("button", { class: "btn btn-xs", title: "名前の一覧を Discord に貼れる形でコピーします",
                onclick: () => copyText(todoText(unplaced, noWish)) }, icon("copy", "w-3 h-3"), "Discord用にコピー"));
    }

    // ============================================================
    //  ① メンバーと希望
    // ============================================================
    function renderMembers() {
        const root = $("#members-root");
        root.textContent = "";
        root.appendChild(state.ui.editorMemberId ? memberDetail() : memberListView());
    }

    function memberListView() {
        const wrap = el("div", { class: "mm-face pb-face fade-in" });
        const band = state.members.length ? todoBand([], noWishMembers()) : null;
        const panel = el("section", { class: "panel" });

        // 追加はインライン入力。ダイアログはiframe内で出せないため使わない。
        const nameInput = el("input", {
            type: "text", id: "new-member", placeholder: "Discord名", style: "width:160px",
            onkeydown: (e) => { if (e.key === "Enter") addMember(e.target.value); }
        });
        panel.appendChild(el("div", { class: "panel-head" },
            el("h2", { text: "メンバー" }),
            el("span", { class: "spacer" }),
            nameInput,
            el("button", {
                class: "btn btn-sm btn-primary", onclick: () => addMember(nameInput.value)
            }, icon("user-plus"), "メンバーを追加")
        ));
        if (band) panel.appendChild(band);

        const body = el("div", { class: "panel-body" });
        if (!state.members.length) {
            body.appendChild(emptyNode(CS()
                ? "名簿にメンバーがいません。Community（名簿）で登録するか、ここで「メンバーを追加」してください。"
                : "メンバーがいません。「メンバーを追加」から始めてください。", "rows"));
        } else {
            const grid = el("div", { class: "member-grid" });
            state.members.forEach((m) => {
                const ids = m.characters.map((c) => c.id);
                const wishCount = state.wishes.filter((w) => ids.includes(w.characterId)).length;
                const placed = seasonParties().filter((p) => p.slots.some((id) => ids.includes(id))).length;
                const top = m.characters.reduce((mx, c) => Math.max(mx, c.combatPower || 0), 0);

                const card = el("button", {
                    class: "member-card" + (m.isActive ? (wishCount ? "" : " no-wish") : " inactive"),
                    onclick: () => { state.ui.editorMemberId = m.id; state.ui.editorCharId = null; saveState(); render(); }
                },
                    el("div", { class: "mc-name" },
                        el("span", { class: "player-dot", style: "background:" + memberColor(m) + ";color:" + memberColor(m) }),
                        displayName(m),
                        !m.isActive && el("span", { class: "badge badge-soft", text: "休止中" })),
                    el("div", { class: "mc-stats" },
                        el("span", { text: "キャラ " + m.characters.length }),
                        el("span", { class: wishCount ? "" : "warn", text: "希望 " + wishCount }),
                        el("span", { text: "配置 " + placed + "PT" })),
                    el("div", { class: "mc-cp", text: m.characters.length ? "最高 " + formatCp(top) : "キャラが未登録です" })
                );
                grid.appendChild(card);
            });
            body.appendChild(grid);
        }
        panel.appendChild(body);
        wrap.appendChild(panel);
        return wrap;
    }

    function addMember(name) {
        const v = (name || "").trim();
        if (!v) { toast("Discord名を入力してください", "warn"); return; }
        if (state.members.some((m) => m.discordName === v)) { toast("同じDiscord名が既にあります", "warn"); return; }
        const m = {
            id: uid("m"), discordName: v, displayName: "", isActive: true, note: "",
            colorIdx: state.members.length % MEMBER_COLORS.length, characters: []
        };
        state.members.push(m);
        state.ui.editorMemberId = m.id;
        state.ui.editorCharId = null;
        if (!state.ui.viewerMemberId) state.ui.viewerMemberId = m.id;
        saveState();
        render();
    }

    function memberDetail() {
        const me = memberById(state.ui.editorMemberId);
        if (!me) { state.ui.editorMemberId = null; return memberListView(); }
        const wrap = el("div", { class: "mm-face pb-face fade-in" });

        // 1段目: 一覧へ戻る・誰の画面か・その人の設定
        wrap.appendChild(el("div", { class: "crumb" },
            el("button", {
                class: "btn btn-sm", onclick: () => { state.ui.editorMemberId = null; saveState(); render(); }
            }, icon("arrow-left"), "メンバー一覧"),
            el("span", { class: "player-dot", style: "background:" + memberColor(me) + ";color:" + memberColor(me) }),
            el("span", { class: "who", text: displayName(me) }),
            // Discord名は誰でも見られるため欄に出さない（暫定対応）。空欄なら今のまま。
            el("label", { class: "field" }, "Discord名（識別用・非表示）",
                el("input", {
                    type: "text", value: "", placeholder: "変えるときだけ入力", style: "width:170px",
                    onchange: (e) => {
                        const v = e.target.value.trim();
                        if (!v) return;
                        if (state.members.some((x) => x.id !== me.id && x.discordName === v)) {
                            toast("同じDiscord名が既にあります", "warn"); render(); return;
                        }
                        me.discordName = v; saveState(); render();
                    }
                })),
            el("label", { class: "field" }, "表示名（画面に出る名前）",
                el("input", {
                    type: "text", value: me.displayName || "", placeholder: "未設定ならメインキャラ名", style: "width:150px",
                    onchange: (e) => { me.displayName = e.target.value.trim(); saveState(); render(); }
                })),
            el("label", { class: "check", style: "align-self:flex-end;padding-bottom:6px" },
                el("input", {
                    type: "checkbox", class: "checkbox checkbox-xs", checked: me.isActive,
                    onchange: (e) => { me.isActive = e.target.checked; saveState(); render(); }
                }), "活動中"),
            el("span", { class: "spacer" }),
            el("button", {
                class: "btn btn-sm btn-error btn-outline", onclick: async () => {
                    if (!await confirmDialog(displayName(me) + " と、そのキャラ・希望・PT配置をすべて削除します。よろしいですか？")) return;
                    const ids = me.characters.map((c) => c.id);
                    state.wishes = state.wishes.filter((w) => !ids.includes(w.characterId));
                    state.parties.forEach((p) => { p.slots = p.slots.filter((id) => !ids.includes(id)); });
                    state.members = state.members.filter((x) => x.id !== me.id);
                    state.ui.editorMemberId = null;
                    normalize(); saveState(); render();
                }
            }, icon("trash-2"), "このメンバーを削除")
        ));

        // ---- キャラクター ----
        const panel = el("section", { class: "panel" });
        panel.appendChild(el("div", { class: "panel-head" },
            el("h2", { text: "キャラクター" }),
            el("span", { class: "sub", text: "戦闘力とHEXAは「1.2億」「9800万」のような入力を受け付けます" }),
            el("span", { class: "spacer" }),
            el("button", {
                class: "btn btn-sm btn-primary", onclick: () => {
                    const c = {
                        id: uid("c"), name: "新しいキャラ", jobId: "",
                        combatPower: 0, hexa: 0, note: "", isActive: true, updatedAt: now()
                    };
                    me.characters.push(c);
                    state.ui.editorCharId = c.id;
                    saveState(); render();
                }
            }, icon("plus"), "キャラを追加")
        ));

        const body = el("div", { class: "panel-body" });

        if (!me.characters.length) {
            body.appendChild(emptyNode("キャラがまだありません。「キャラを追加」すると、下に参加希望の入力欄が出ます。", "rows"));
        } else {
            const grid = el("div", { class: "char-grid" });
            me.characters.forEach((c) => grid.appendChild(charCard(me, c)));
            body.appendChild(grid);
        }
        panel.appendChild(body);
        wrap.appendChild(panel);

        // ---- 参加希望 ----
        if (me.characters.length) {
            if (!me.characters.some((c) => c.id === state.ui.editorCharId)) {
                state.ui.editorCharId = me.characters[0].id;
            }
            const target = me.characters.find((c) => c.id === state.ui.editorCharId);

            const wp = el("section", { class: "panel" });
            wp.appendChild(el("div", { class: "panel-head" },
                el("h2", { text: "参加希望" }),
                el("span", { class: "sub", text: "ボスごとに行きたい難易度を選びます。押すたびに入／切が変わり、複数選べます" })
            ));
            const wb = el("div", { class: "panel-body" });

            const tabs = el("div", { class: "char-tabs" });
            me.characters.forEach((c) => {
                const n = state.wishes.filter((w) => w.characterId === c.id).length;
                tabs.appendChild(el("button", {
                    class: "mm-pick char-tab", "aria-pressed": String(c.id === state.ui.editorCharId),
                    onclick: () => { state.ui.editorCharId = c.id; saveState(); render(); }
                },
                    charIconNode(c, "icon"),
                    c.name,
                    el("span", { class: "ct-sub", text: n ? "希望 " + n : "希望なし" })));
            });
            wb.appendChild(tabs);
            wb.appendChild(wishRows(me, target));
            wp.appendChild(wb);
            wrap.appendChild(wp);
        }
        return wrap;
    }

    function charCard(member, c) {
        const card = el("div", { class: "char-card" + (c.isActive ? "" : " inactive") + (c.isMain ? " main" : " sub") });
        const touch = () => { c.updatedAt = now(); };

        card.appendChild(el("div", { class: "cc-top" },
            charIconNode(c, "char-icon"),
            el("input", {
                class: "cc-name", type: "text", value: c.name, "aria-label": "キャラ名",
                onchange: (e) => { c.name = e.target.value.trim() || c.name; touch(); saveState(); render(); }
            }),
            // メインは1人1体。押すとこのキャラがメインになり、他はサブへ落ちる。
            el("button", {
                class: "role-pill" + (c.isMain ? " main" : ""),
                title: c.isMain ? "このメンバーのメインキャラです" : "押すとメインキャラにします",
                onclick: () => {
                    if (c.isMain) return;
                    member.characters.forEach((x) => { x.isMain = false; });
                    c.isMain = true;
                    touch(); saveState(); render();
                }
            }, c.isMain ? "メイン" : "サブ"),
            el("label", { class: "check" },
                el("input", {
                    type: "checkbox", class: "checkbox checkbox-xs", checked: c.isActive,
                    onchange: (e) => { c.isActive = e.target.checked; saveState(); render(); }
                }), "使用中"),
            el("button", {
                class: "btn btn-ghost btn-xs btn-square pb-del", title: "このキャラを削除",
                onclick: async () => {
                    if (!await confirmDialog(c.name + " を削除します。希望とPT配置も消えます。")) return;
                    state.wishes = state.wishes.filter((w) => w.characterId !== c.id);
                    state.parties.forEach((p) => { p.slots = p.slots.filter((id) => id !== c.id); });
                    member.characters = member.characters.filter((x) => x.id !== c.id);
                    saveState(); render();
                }
            }, icon("x", "w-3.5 h-3.5"))
        ));

        card.appendChild(el("div", { class: "cc-fields" },
            el("label", { class: "field wide" }, "職業",
                jobSelect(c.jobId, (e) => { c.jobId = e.target.value; touch(); saveState(); render(); })),
            el("label", { class: "field" }, "戦闘力",
                el("input", {
                    type: "text", value: c.combatPower ? formatCp(c.combatPower) : "", placeholder: "例: 1.2億",
                    onchange: (e) => { c.combatPower = parseCp(e.target.value); touch(); saveState(); render(); }
                })),
            el("label", { class: "field" }, "HEXA",
                el("input", {
                    type: "text", value: c.hexa ? formatCp(c.hexa) : "", placeholder: "例: 4200万",
                    onchange: (e) => { c.hexa = parseCp(e.target.value); touch(); saveState(); render(); }
                })),
            el("label", { class: "field wide" }, "備考",
                el("input", {
                    type: "text", value: c.note || "", placeholder: "例: 火力枠 / 練習中",
                    onchange: (e) => { c.note = e.target.value; saveState(); render(); }
                }))
        ));

        const wishCount = state.wishes.filter((w) => w.characterId === c.id).length;
        card.appendChild(el("div", { class: "cc-foot" },
            el("span", { class: "badge badge-soft", text: "希望 " + wishCount }),
            el("span", { class: "cc-ranks" },
                el("a", { href: "https://mapleranks.com/u/" + encodeURIComponent(c.name), target: "_blank", rel: "noopener noreferrer", text: "MapleRanks" })),
            el("span", { class: "spacer" }),
            el("span", { class: "cc-ranks", text: "更新 " + (c.updatedAt || "").slice(0, 10) })
        ));
        return card;
    }

    function wishRows(member, c) {
        const wrap = el("div");
        const mine = state.wishes.filter((w) => w.characterId === c.id);
        const bossCount = bossList().filter((b) => b.difficulties.some((d) => wishOf(c.id, b.id, d))).length;

        wrap.appendChild(el("div", { class: "wish-summary" },
            el("span", { text: c.name + " の希望： " + bossCount + "ボス / " + mine.length + "件" }),
            el("span", { class: "spacer" }),
            mine.length > 0 && el("button", {
                class: "btn btn-ghost btn-xs", onclick: () => {
                    state.wishes = state.wishes.filter((w) => w.characterId !== c.id);
                    toast(c.name + " の希望をすべて消しました", "", () => {
                        // 戻すまでの間に付け直した希望や、読み直しで消えたキャラは重ねない
                        if (!charById(c.id)) return;
                        mine.forEach((w) => { if (!wishOf(w.characterId, w.bossId, w.difficulty)) state.wishes.push(w); });
                        saveState(); render();
                    });
                    saveState(); render();
                }
            }, "すべて解除")
        ));

        const half = Math.ceil(bossList().length / 2);
        const rows = el("div", { class: "wish-rows", style: "--n:" + half });
        bossList().forEach((b, i) => {
            const row = el("div", { class: "wish-row" + (i >= half ? " col2" : "") });
            row.appendChild(el("div", { class: "wr-boss" },
                bossIconNode(b, "sm"),
                el("div", {},
                    el("div", { class: "wr-boss-name", title: bossHint(b), text: b.name }),
                    el("span", { class: "wr-cap", text: "最大 " + b.maxMembers + "人" }))
            ));

            const chips = el("div", { class: "wr-chips" });
            b.difficulties.forEach((d) => {
                const on = !!wishOf(c.id, b.id, d);
                chips.appendChild(el("button", {
                    class: "chip" + (on ? " on" : ""), "data-d": d, "aria-pressed": String(on),
                    title: b.name + " " + diffLabelEn(d) + (on ? "：行きたい" : "：希望なし"),
                    onclick: () => { toggleWish(member, c.id, b.id, d); saveState(); render(); }
                }, diffLabelEn(d), on && el("span", { class: "mark", text: "✓" })));
            });
            row.appendChild(chips);

            // この難易度のPTに既に入っているかを右端に出す（希望と配置のずれが見える）
            const placed = seasonParties().find((p) => p.bossId === b.id && p.slots.includes(c.id));
            const picked = b.difficulties.some((d) => wishOf(c.id, b.id, d));
            row.appendChild(el("div", {
                class: "wr-state" + (placed ? " placed" : (picked ? " on" : "")),
                text: placed ? diffLabelEn(placed.difficulty) + " に配置" : (picked ? "希望あり" : "—")
            }));
            rows.appendChild(row);
        });
        wrap.appendChild(rows);
        return wrap;
    }

    function toggleWish(member, characterId, bossId, difficulty) {
        const ex = wishOf(characterId, bossId, difficulty);
        if (ex) { state.wishes = state.wishes.filter((w) => w !== ex); return; }
        state.wishes.push({
            characterId, bossId, difficulty, note: "",
            updatedBy: member ? member.id : null, updatedAt: now()
        });
    }

    // ============================================================
    //  ② 編成編集
    // ============================================================
    function renderBuilder() {
        renderBuilderBar();
        renderCandidatePane();
        renderPartyPane();
    }

    function renderBuilderBar() {
        const bar = $("#builder-bar");
        bar.textContent = "";
        const b = bossById(state.ui.bossId);

        const chips = el("div", { class: "boss-chip-list" });
        bossList().forEach((x) => {
            const n = partiesOf(x.id, null).length;
            const chip = el("button", {
                class: "mm-chip is-ico boss-chip", "aria-pressed": String(x.id === state.ui.bossId), title: bossHint(x),
                onclick: () => {
                    state.ui.bossId = x.id;
                    // 難しい方から組めるよう、初期選択は最も難しい難易度にする
                    state.ui.difficulty = x.difficulties[x.difficulties.length - 1];
                    state.ui.selectedCharId = null;
                    saveState(); render();
                }
            }, bossIconNode(x, "sm"), x.name, n ? el("span", { class: "chip-count", text: String(n) }) : null);
            chip.style.setProperty("--boss-color", x.color || "#6366f1");
            chips.appendChild(chip);
        });
        bar.appendChild(chips);

        const diffs = el("div", { class: "mm-seg diff-select" });
        b.difficulties.forEach((d) => {
            // 他の難易度に入っている人は今は入れられないので、数に入れない
            const cands = candidateRows(b.id, d).filter((x) => !x.elsewhere).length;
            diffs.appendChild(el("button", {
                "aria-pressed": String(d === state.ui.difficulty),
                title: "PT " + partiesOf(b.id, d).length + " / 希望していて、まだどのPTにも入っていない人 " + cands + "人",
                onclick: () => { state.ui.difficulty = d; state.ui.selectedCharId = null; saveState(); render(); }
            }, diffLabelEn(d), el("span", { class: "dcount", text: partiesOf(b.id, d).length + "PT" + (cands ? " 残り" + cands + "人" : "") })));
        });
        bar.appendChild(diffs);
    }

    // 右の列の見出し。何を組んでいるかと、その場で使うボタンをPTの真上に置く
    // （上の帯はボスと難易度を選ぶだけにして、1段に収める）
    function partyPaneHead() {
        const b = bossById(state.ui.bossId);
        const list = partiesOf(state.ui.bossId, state.ui.difficulty);
        return el("div", { class: "pane-head" },
            el("h2", { title: bossHint(b), text: b.name }), diffBadge(state.ui.difficulty),
            el("span", { class: "sub", text: "最大 " + b.maxMembers + "人" }),
            lineLegend(),
            el("span", { class: "spacer" }),
            el("button", {
                class: "btn btn-sm btn-primary", onclick: () => {
                    state.parties.push({
                        id: uid("p"), seasonId: currentSeason().id,
                        bossId: state.ui.bossId, difficulty: state.ui.difficulty,
                        label: "PT" + (list.length + 1), slots: [], status: "draft", memo: "", createdAt: now()
                    });
                    saveState(); render();
                }
            }, icon("plus"), "PT枠を追加"));
    }

    // 候補（選択中の Boss × 難易度 に希望を出しているキャラ）
    function candidateRows(bossId, difficulty) {
        const here = partiesOf(bossId, difficulty);
        const placedHere = new Set(here.flatMap((p) => p.slots));
        const q = (state.ui.candSearch || "").trim().toLowerCase();
        const rows = [];
        allChars().forEach((c) => {
            if (!c.isActive) return;
            const m = memberById(c.memberId);
            if (!m || !m.isActive) return;
            if (!wishOf(c.id, bossId, difficulty)) return;
            if (placedHere.has(c.id)) return;              // R6: この難易度のPTに入れたら候補から消す
            if (q && !(c.name.toLowerCase().includes(q) || displayName(m).toLowerCase().includes(q))) return;
            // R2: 同じボスの別難易度に配置済みなら、掴めない形で残す（理由が見える）
            const elsewhere = seasonParties().find((p) => p.bossId === bossId && p.slots.includes(c.id));
            const top = hardestWish(c.id, bossId);
            const upper = (!elsewhere && top && diffRank(bossId, top) > diffRank(bossId, difficulty)) ? top : null;
            rows.push({ c, m, elsewhere, upper });
        });
        // 並びは4段階:
        //   1. 同じボスの別難易度に配置済みの人は最後尾へ（R2で今は入れられないため）
        //   2. メインが先、サブは後ろ（まずメインで埋める運用に合わせる）
        //   3. 上位難易度にも希望を出している人を先に（難しい方から埋めるため）
        //   4. 戦闘力（またはHEXA）の降順
        rows.sort((a, b) =>
            (a.elsewhere ? 1 : 0) - (b.elsewhere ? 1 : 0) ||
            (b.c.isMain ? 1 : 0) - (a.c.isMain ? 1 : 0) ||
            (b.upper ? 1 : 0) - (a.upper ? 1 : 0) ||
            ((b.c[state.ui.sortKey] || 0) - (a.c[state.ui.sortKey] || 0)));
        return rows;
    }

    function renderCandidatePane() {
        const pane = $("#cand-pane");
        pane.textContent = "";
        const b = bossById(state.ui.bossId);
        const d = state.ui.difficulty;

        pane.appendChild(el("div", { class: "pane-head" }, el("h2", { text: "希望を出している人" }), lineLegend()));

        // 検索欄はここで作り直されるため、入力中だったらフォーカスとカーソル位置を戻す
        const searchWasFocused = document.activeElement && document.activeElement.id === "cand-search";
        pane.appendChild(el("div", { class: "row", style: "margin-bottom:7px" },
            el("input", {
                type: "text", id: "cand-search", value: state.ui.candSearch || "",
                placeholder: "名前で検索", "aria-label": "キャラ名・メンバー名で検索",
                style: "flex:1;min-width:110px",
                oninput: (e) => { state.ui.candSearch = e.target.value; renderCandidatePane(); if (window.lucide) window.lucide.createIcons(); }
            }),
            el("select", {
                title: "並べ替え",
                onchange: (e) => { state.ui.sortKey = e.target.value; saveState(); render(); }
            },
                el("option", { value: "combatPower", selected: state.ui.sortKey === "combatPower", text: "戦闘力順" }),
                el("option", { value: "hexa", selected: state.ui.sortKey === "hexa", text: "HEXA順" }))
        ));

        const rows = candidateRows(b.id, d);
        const list = el("div", { class: "cand-list" });
        if (!rows.length) {
            list.appendChild(emptyNode(b.name + " " + diffLabelEn(d) + " に希望を出している人がいません。", "rows"));
        }
        // 同じボスの別の難易度に入っている人は、今は入れられないので下に1行ずつまとめる（理由は右に）
        const free = rows.filter((x) => !x.elsewhere), taken = rows.filter((x) => x.elsewhere);
        free.forEach(({ c, m, elsewhere, upper }) => {
            const card = el("div", {
                class: "cand " + (c.isMain ? "main" : "sub")
                    + (state.ui.selectedCharId === c.id ? " selected" : "") + (elsewhere ? " placed-elsewhere" : ""),
                draggable: elsewhere ? null : "true",
                title: (c.isMain ? "メイン" : "サブ") + "："
                    + ([(classById(c.jobId) || {}).name, c.note].filter(Boolean).join(" / ") || c.name)
            });
            if (!elsewhere) {
                card.addEventListener("click", () => {
                    state.ui.selectedCharId = state.ui.selectedCharId === c.id ? null : c.id;
                    render();
                });
                card.addEventListener("dragstart", (e) => {
                    drag = { charId: c.id, fromPartyId: null };
                    try { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; } catch (_) {}
                    card.classList.add("dragging");
                    renderPartyPane();
                });
                card.addEventListener("dragend", () => { drag = null; card.classList.remove("dragging"); render(); });
            }
            card.appendChild(charIconNode(c, "icon"));
            card.appendChild(el("div", { class: "cand-main" },
                el("div", { class: "cand-name" },
                    c.name,
                    !c.isMain && el("span", { class: "role-tag", text: "サブ" })),
                el("div", { class: "cand-meta", text: [ownerName(c, m), (classById(c.jobId) || {}).name].filter(Boolean).join(" / ") || "職業なし" }),
                upper && el("div", { class: "cand-meta" }, el("b", { style: "color:" + diffColor(upper), text: diffLabelEn(upper) }), " にも希望")
            ));
            card.appendChild(cpBlock(c));
            list.appendChild(card);
        });
        if (taken.length) {
            list.appendChild(el("div", { class: "cand-sep", text: "別の難易度に配置済み（" + taken.length + "）" }));
            taken.forEach(({ c, m, elsewhere }) => list.appendChild(el("div", {
                class: "cand-taken", title: withOwner(c) + " は " + diffLabelEn(elsewhere.difficulty) + " の " + (elsewhere.label || "PT") + " に入っています"
            }, el("span", { class: "ct-name" }, c.name, !c.isMain && el("span", { class: "role-tag", text: "サブ" })),
                el("span", { class: "ct-to" }, el("b", { style: "color:" + diffColor(elsewhere.difficulty), text: diffLabelEn(elsewhere.difficulty) }),
                    " " + (elsewhere.isSolo ? SOLO_SHORT : (elsewhere.label || "PT"))))));
        }
        pane.appendChild(list);

        const back = el("div", { class: "drop-back", text: "PTから外すにはここへドラッグ" });
        back.addEventListener("dragover", (e) => {
            if (drag && drag.fromPartyId) { e.preventDefault(); back.classList.add("hot"); }
        });
        back.addEventListener("dragleave", () => back.classList.remove("hot"));
        back.addEventListener("drop", (e) => {
            e.preventDefault(); back.classList.remove("hot");
            if (drag && drag.fromPartyId) removeFromParty(drag.charId, drag.fromPartyId);
            drag = null;
        });
        pane.appendChild(back);

        if (searchWasFocused) {
            const input = $("#cand-search");
            if (input) {
                input.focus();
                const n = input.value.length;
                try { input.setSelectionRange(n, n); } catch (_) { /* 型によっては未対応 */ }
            }
        }
    }

    function renderPartyPane() {
        const pane = $("#party-pane");
        pane.textContent = "";
        const list = partiesOf(state.ui.bossId, state.ui.difficulty);
        pane.appendChild(partyPaneHead());
        if (!list.length) {
            pane.appendChild(emptyNode("PT枠がありません。右上の「PT枠を追加」から作ります。", "cards"));
        } else {
            const grid = el("div", { class: "party-grid" });
            list.forEach((p) => grid.appendChild(partyCard(p)));
            pane.appendChild(grid);
        }
        pane.appendChild(soloCard());
        if (window.lucide) window.lucide.createIcons();
    }

    // PTに割り振れなかった人を置く枠。人数の上限はなく、同じメンバーの
    // 複数キャラも入る（各自が単独で行くだけなので、PTの制約は当たらない）。
    // ここに入れた人は「どのPTにも入っていない人」から外れ、あの一覧が
    // 「まだ行き先が決まっていない人」だけを指すようになる。
    function soloCard() {
        const bossId = state.ui.bossId, difficulty = state.ui.difficulty;
        const existing = soloOf(bossId, difficulty);
        const slots = existing ? existing.slots : [];
        const active = state.ui.selectedCharId || (drag && drag.charId);
        const check = active && existing ? canPlace(active, existing) : null;

        const card = el("div", { class: "solo-card" + (check && !check.ok ? " blocked" : "") });

        const add = () => {
            const id = state.ui.selectedCharId;
            if (!id) return;
            const solo = ensureSolo(bossId, difficulty);
            placeChar(id, solo.id, null);
        };

        card.appendChild(el("div", { class: "solo-head" },
            icon("user", "w-3.5 h-3.5"),
            el("span", { class: "solo-title", text: SOLO_LABEL }),
            el("span", { class: "solo-count", text: slots.length + "人" }),
            el("span", { class: "spacer" }),
            state.ui.selectedCharId && el("button", { class: "btn btn-xs add-here", onclick: add }, "ここに追加")
        ));

        if (!slots.length) {
            card.appendChild(el("div", { class: "solo-empty", text: "ソロ・サブキャラで行く人はここへ" }));
        } else {
            const listEl = el("div", { class: "solo-list" });
            slots.forEach((id) => {
                const c = charById(id);
                const m = c ? memberById(c.memberId) : null;
                const chip = el("div", {
                    class: "solo-chip" + (c && !c.isMain ? " sub" : ""), draggable: "true",
                    title: (c && !c.isMain ? "サブ：" : "") + (c ? c.name : "")
                });
                chip.addEventListener("dragstart", (e) => {
                    drag = { charId: id, fromPartyId: existing.id };
                    try { e.dataTransfer.setData("text/plain", id); e.dataTransfer.effectAllowed = "move"; } catch (_) {}
                    chip.classList.add("dragging");
                });
                chip.addEventListener("dragend", () => { drag = null; chip.classList.remove("dragging"); render(); });
                chip.appendChild(charIconNode(c, "icon"));
                chip.appendChild(el("div", { class: "solo-body" },
                    el("div", { class: "solo-name" }, c ? c.name : "(不明)",
                        c && !c.isMain && el("span", { class: "role-tag", text: "サブ" })),
                    ownerName(c, m) && el("div", { class: "solo-owner", text: ownerName(c, m) })));
                chip.appendChild(el("span", { class: "solo-cp", text: formatCp(c && c.combatPower) }));
                chip.appendChild(el("button", {
                    class: "slot-x", title: SOLO_LABEL + "から外す",
                    onclick: () => removeFromParty(id, existing.id)
                }, icon("x", "w-3 h-3")));
                listEl.appendChild(chip);
            });
            card.appendChild(listEl);
        }

        if (check && !check.ok) card.appendChild(el("div", { class: "block-reason", text: check.reason }));

        // ドロップ先
        card.addEventListener("dragover", (e) => {
            if (!drag) return;
            const solo = soloOf(bossId, difficulty);
            if (solo && drag.fromPartyId === solo.id) return;
            if (solo) { const v = canPlace(drag.charId, solo); if (!v.ok) return; }
            e.preventDefault();
            card.classList.add("hot");
        });
        card.addEventListener("dragleave", () => card.classList.remove("hot"));
        card.addEventListener("drop", (e) => {
            e.preventDefault(); card.classList.remove("hot");
            if (!drag) return;
            const d = drag; drag = null;
            const solo = ensureSolo(bossId, difficulty);
            if (d.fromPartyId === solo.id) { render(); return; }
            placeChar(d.charId, solo.id, d.fromPartyId);
        });
        return card;
    }

    function partyCard(p) {
        const b = bossById(p.bossId);
        const active = state.ui.selectedCharId || (drag && drag.charId);
        const check = active ? canPlace(active, p) : null;
        const blocked = check && !check.ok && !(drag && drag.fromPartyId === p.id);

        const card = el("div", { class: "party-card" + (blocked ? " blocked" : "") });
        card.style.setProperty("--diff-color", diffColor(p.difficulty));

        const total = p.slots.reduce((s, id) => s + ((charById(id) || {}).combatPower || 0), 0);

        card.appendChild(el("div", { class: "party-head" },
            el("input", {
                class: "party-name-input", type: "text", value: p.label || "", "aria-label": "PT名",
                onchange: (e) => { p.label = e.target.value; saveState(); render(); }
            }),
            diffBadge(p.difficulty),
            el("span", {
                class: "party-count" + (p.slots.length >= b.maxMembers ? " full" : ""),
                text: p.slots.length + " / " + b.maxMembers
            }),
            el("span", { class: "spacer" }),
            el("button", {
                class: "pill" + (p.status === "published" ? " published" : ""),
                title: "押すと公開／下書きが切り替わります",
                onclick: () => {
                    p.status = p.status === "published" ? "draft" : "published";
                    toast(p.status === "published" ? "公開しました。ダッシュボードに出ます" : "下書きに戻しました",
                        p.status === "published" ? "ok" : null);
                    saveState(); render();
                }
            }, p.status === "published" ? "公開中" : "下書き")
        ));

        const ul = el("ul", { class: "slots" });
        for (let i = 0; i < b.maxMembers; i++) {
            const id = p.slots[i];
            if (id) {
                const c = charById(id);
                const m = c ? memberById(c.memberId) : null;
                const li = el("li", {
                    class: "slot filled " + (c && c.isMain ? "main" : "sub"), draggable: "true",
                    title: c ? (c.isMain ? "メイン" : "サブ") + "：" + c.name : ""
                });
                li.addEventListener("dragstart", (e) => {
                    drag = { charId: id, fromPartyId: p.id };
                    try { e.dataTransfer.setData("text/plain", id); e.dataTransfer.effectAllowed = "move"; } catch (_) {}
                    li.classList.add("dragging");
                });
                li.addEventListener("dragend", () => { drag = null; li.classList.remove("dragging"); render(); });
                li.appendChild(el("span", { class: "slot-no", text: String(i + 1) }));
                li.appendChild(charIconNode(c, "icon"));
                li.appendChild(el("div", { class: "slot-body" },
                    el("div", { class: "slot-name" },
                        el("a", {
                            href: "https://mapleranks.com/u/" + encodeURIComponent(c ? c.name : ""),
                            target: "_blank", rel: "noopener noreferrer", text: c ? c.name : "(不明)"
                        }),
                        c && !c.isMain && el("span", { class: "role-tag", text: "サブ" })),
                    el("div", { class: "slot-owner", text: ownerName(c, m) || (classById(c && c.jobId) || {}).name || "" })));
                li.appendChild(cpBlock(c, "slot-cp"));
                li.appendChild(el("button", {
                    class: "slot-x", title: "PTから外す", onclick: () => removeFromParty(id, p.id)
                }, icon("x", "w-3 h-3")));
                ul.appendChild(li);
            } else {
                const li = el("li", { class: "slot empty" },
                    el("span", { class: "slot-no", text: String(i + 1) }),
                    el("span", { class: "slot-body", text: "空き" }));
                if (state.ui.selectedCharId && check && check.ok) {
                    li.appendChild(el("button", {
                        class: "btn btn-xs add-here",
                        onclick: () => placeChar(state.ui.selectedCharId, p.id, null)
                    }, "ここに追加"));
                }
                ul.appendChild(li);
            }
        }
        card.appendChild(ul);

        if (blocked) card.appendChild(el("div", { class: "block-reason", text: check.reason }));

        card.appendChild(el("div", { class: "party-foot" },
            el("span", {}, "合計 ", el("strong", { text: formatCp(total) }),
                p.slots.length ? " / 平均 " + formatCp(Math.round(total / p.slots.length)) : ""),
            el("input", {
                class: "party-memo", type: "text", value: p.memo || "", placeholder: "周知メモ（集合場所・時間など）", "aria-label": "周知メモ",
                onchange: (e) => { p.memo = e.target.value; saveState(); render(); }
            }),
            el("button", {
                class: "btn btn-ghost btn-xs btn-square pb-del", title: "このPTを削除",
                onclick: async () => {
                    if (p.slots.length && !await confirmDialog((p.label || "このPT") + " を削除します。よろしいですか？")) return;
                    state.parties = state.parties.filter((x) => x.id !== p.id);
                    saveState(); render();
                }
            }, icon("trash-2", "w-3 h-3"))
        ));

        // ---- drop target ----
        card.addEventListener("dragover", (e) => {
            if (!drag) return;
            if (drag.fromPartyId !== p.id) {
                const v = canPlace(drag.charId, p);
                if (!v.ok) return;
            }
            e.preventDefault();
            card.classList.add("hot");
        });
        card.addEventListener("dragleave", () => card.classList.remove("hot"));
        card.addEventListener("drop", (e) => {
            e.preventDefault(); card.classList.remove("hot");
            if (!drag) return;
            const d = drag; drag = null;
            if (d.fromPartyId === p.id) { render(); return; }
            placeChar(d.charId, p.id, d.fromPartyId);
        });
        return card;
    }

    // ============================================================
    //  ③ ダッシュボード
    // ============================================================
    function renderDashboard() {
        const dash = $("#dash-root");
        dash.textContent = "";
        const root = dash.appendChild(el("div", { class: "mm-face pb-face" }));
        const ui = state.ui;
        const viewer = memberById(ui.viewerMemberId) || state.members[0] || null;
        ui.viewerMemberId = viewer ? viewer.id : null;

        const shown = seasonParties().filter((p) => ui.includeDraft || p.status === "published");

        // ---- A. 自分の所属PT ----
        const hero = el("section", { class: "dash-hero" });
        const head = el("div", { class: "dash-hero-head" },
            el("h2", { text: "自分の所属PT" }),
            el("span", { class: "spacer" }));
        if (state.members.length) {
            head.appendChild(el("select", {
                onchange: (e) => { ui.viewerMemberId = e.target.value; saveState(); render(); }
            }, state.members.map((m) => el("option", { value: m.id, selected: viewer && m.id === viewer.id, text: displayName(m) }))));
        }
        hero.appendChild(head);

        if (!viewer) {
            hero.appendChild(el("div", { class: "hero-empty", text: "メンバーがまだ登録されていません。" }));
        } else {
            const myIds = viewer.characters.map((c) => c.id);
            const mine = shown.filter((p) => p.slots.some((id) => myIds.includes(id)))
                .sort((a, b) => bossList().findIndex((x) => x.id === a.bossId) - bossList().findIndex((x) => x.id === b.bossId));
            if (!mine.length) {
                hero.appendChild(el("div", { class: "hero-empty", text: "公開されている編成に、あなたのキャラはまだ入っていません。希望を出しておくと、空きが出たときに声がかかります。" }));
            } else {
                const g = el("div", { class: "mine-grid" });
                mine.forEach((p) => {
                    const b = bossById(p.bossId);
                    const myChar = charById(p.slots.find((id) => myIds.includes(id)));
                    const mates = p.slots.filter((id) => id !== myChar.id).map((id) => {
                        return withOwner(charById(id));
                    });
                    const box = el("div", { class: "mine" },
                        el("div", { class: "mine-boss" }, bossIconNode(b, "sm"), el("span", { title: bossHint(b), text: b.name }), diffBadge(p.difficulty),
                            p.status === "draft" ? el("span", { class: "badge badge-soft", text: "下書き" }) : null),
                        el("div", { class: "mine-who", text: (p.isSolo ? SOLO_LABEL : (p.label || "PT")) + " / " + myChar.name + " で参加" }),
                        el("div", { class: "mine-mates", text: p.isSolo ? "PTを組まずに消化する予定です" : (mates.length ? "一緒に行く人: " + mates.join("、") : "他のメンバーは未定") }),
                        p.memo && el("div", { class: "mine-memo", text: "メモ: " + p.memo }));
                    box.style.setProperty("--diff-color", diffColor(p.difficulty));
                    g.appendChild(box);
                });
                hero.appendChild(g);
            }
        }
        root.appendChild(hero);

        const unplaced = unplacedList();
        const band = todoBand(unplaced, noWishMembers());
        if (band) root.appendChild(band);

        // ---- B. 編成全体 ----
        const all = el("section", { class: "panel" });
        const allHead = el("div", { class: "panel-head" },
            el("h2", { text: "編成全体" }),
            lineLegend(),
            el("span", { class: "spacer" }),
            !VIEW_ONLY && el("label", { class: "check" },
                el("input", {
                    type: "checkbox", class: "checkbox checkbox-xs", checked: ui.includeDraft,
                    onchange: (e) => { ui.includeDraft = e.target.checked; saveState(); render(); }
                }), "下書きも表示"),
            !VIEW_ONLY && el("button", { class: "btn btn-xs", onclick: copyShareLink },
                icon("link", "w-3 h-3"), "共有リンク"),
            el("button", { class: "btn btn-xs", onclick: openImageModal },
                icon("image", "w-3 h-3"), "画像で出力"));
        all.appendChild(allHead);

        const allBody = el("div", { class: "panel-body" });
        // ボス絞り込みチップ（既存ダッシュボードのフィルタを踏襲）
        const filter = el("div", { class: "boss-chip-list", style: "margin-bottom:10px" });
        const allChip = el("button", {
            class: "mm-chip is-ico boss-chip is-all", "aria-pressed": String(!ui.dashBossIds.length),
            onclick: () => { ui.dashBossIds = []; saveState(); render(); }
        }, "すべて");
        filter.appendChild(allChip);
        bossList().forEach((b) => {
            const n = shown.filter((p) => p.bossId === b.id && !p.isSolo).length;
            const chip = el("button", {
                class: "mm-chip is-ico boss-chip", "aria-pressed": String(ui.dashBossIds.includes(b.id)), title: bossHint(b),
                onclick: () => {
                    ui.dashBossIds = ui.dashBossIds.includes(b.id)
                        ? ui.dashBossIds.filter((x) => x !== b.id)
                        : ui.dashBossIds.concat(b.id);
                    saveState(); render();
                }
            }, bossIconNode(b, "sm"), b.name, n ? el("span", { class: "chip-count", text: String(n) }) : null);
            chip.style.setProperty("--boss-color", b.color || "var(--mm-accent)");
            filter.appendChild(chip);
        });
        allBody.appendChild(filter);

        const visibleBosses = bossList().filter((b) => !ui.dashBossIds.length || ui.dashBossIds.includes(b.id));
        if (!shown.length) {
            allBody.appendChild(emptyNode("表示できる編成がありません。Builder でPTを組み、「下書き」を押して公開してください。", "cards"));
        } else {
            const grid = el("div", { class: "boss-grid" });
            visibleBosses.forEach((b) => {
                const all = shown.filter((p) => p.bossId === b.id)
                    .sort((x, y) => b.difficulties.indexOf(y.difficulty) - b.difficulties.indexOf(x.difficulty));
                grid.appendChild(dashBossCard(b, all.filter((p) => !p.isSolo), all.filter((p) => p.isSolo), viewer));
            });
            allBody.appendChild(grid);
        }
        all.appendChild(allBody);
        root.appendChild(all);

        // ---- C. 空き枠と未配置の希望者 ----
        root.appendChild(gapPanel(shown, unplaced));

        // ---- D. テキスト出力 ----
        root.appendChild(textPanel());
    }

    // ============================================================
    //  ダッシュボードの画像出力
    //
    //  DOMをそのまま画像化せず、canvasに描き直している。ボス画像が別ドメイン
    //  （MapleHub CDN）にあるため、DOMごと変換するとcanvasが汚染されて
    //  PNGとして取り出せなくなる。職業アイコンは同一オリジンなので描ける。
    //  表示対象はダッシュボードの絞り込み（ボス・下書き・戦闘力）に従う。
    // ============================================================
    const IMG = {
        scale: 2,              // 端末に依らず等倍2倍で描き、Discordでも粗くならないように
        pad: 22,
        cardW: 262,
        cardGap: 12,
        cols: 4,
        rowH: 27,
        cardHead: 30,
        cardFoot: 22,
        bossHead: 40,
        bg: mmColor("bg"),
        panel: mmColor("face"),
        card: mmColor("bg"),
        line: mmColor("line"),
        text: mmColor("tx"),
        muted: mmColor("tx-faint"),
        cp: mmColor("accent-soft"),
        vacant: mmColor("danger-soft"),
        sub: mmColor("tx-off"),
        subText: mmColor("tx-sub")
    };
    const DIFF_FILL = { EASY: "#374151", NORMAL: "#0e7490", HARD: "#991b1b", CHAOS: "#7c5e05", EXTREME: "#7f1d1d" };

    function imageFont(size, weight) {
        return (weight || "") + " " + size + 'px "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif';
    }

    // 職業アイコンを先に読み込む。読めなかったものは描かずに飛ばす。
    function loadJobIcons(charIds) {
        const paths = {};
        charIds.forEach((id) => {
            const c = charById(id);
            const job = c && classById(c.jobId);
            if (job) paths[job.path] = true;
        });
        return Promise.all(Object.keys(paths).map((p) => new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve([p, img]);
            img.onerror = () => resolve(null);
            img.src = p;
        }))).then((pairs) => {
            const map = {};
            pairs.forEach((pair) => { if (pair) map[pair[0]] = pair[1]; });
            return map;
        });
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    function clipText(ctx, text, maxWidth) {
        if (ctx.measureText(text).width <= maxWidth) return text;
        let s = text;
        while (s.length > 1 && ctx.measureText(s + "…").width > maxWidth) s = s.slice(0, -1);
        return s + "…";
    }

    async function buildDashboardImage() {
        const ui = state.ui;
        const shown = seasonParties().filter((p) => ui.includeDraft || p.status === "published");
        const bosses = bossList().filter((b) =>
            (!ui.dashBossIds.length || ui.dashBossIds.includes(b.id)) && shown.some((p) => p.bossId === b.id));
        if (!bosses.length) return null;

        // ---- 先に配置を決める（高さが確定してから描く） ----
        const cols = (() => {
            const most = Math.max.apply(null, bosses.map((b) => shown.filter((p) => p.bossId === b.id && !p.isSolo).length));
            return Math.min(IMG.cols, Math.max(1, most));   // PTが少ないボスばかりなら横幅も詰める
        })();

        const blocks = bosses.map((b) => {
            const all = shown.filter((p) => p.bossId === b.id)
                .sort((x, y) => b.difficulties.indexOf(y.difficulty) - b.difficulties.indexOf(x.difficulty));
            const ps = all.filter((p) => !p.isSolo);
            // ソロ/サブ枠はPT枠ではないので、ボス見出しの下に1行の名簿として書く
            const soloLines = all.filter((p) => p.isSolo && p.slots.length).map((p) =>
                diffLabelEn(p.difficulty) + " " + SOLO_SHORT + ": " + p.slots.map((id) => {
                    return withOwner(charById(id));
                }).join("、"));
            const rows = Math.ceil(ps.length / cols);
            const cardH = IMG.cardHead + b.maxMembers * IMG.rowH + IMG.cardFoot
                + (ps.some((p) => p.memo) ? 16 : 0);
            const soloH = soloLines.length ? soloLines.length * 16 + 6 : 0;
            return {
                boss: b, parties: ps, soloLines, rows, cardH, soloH,
                h: IMG.bossHead + soloH + rows * (cardH + IMG.cardGap)
            };
        });

        const width = IMG.pad * 2 + cols * IMG.cardW + (cols - 1) * IMG.cardGap;
        const headerH = 62;
        const footerH = 26;
        const height = headerH + blocks.reduce((s, bl) => s + bl.h, 0) + footerH + IMG.pad;

        const icons = await loadJobIcons(shown.flatMap((p) => p.slots));

        const canvas = document.createElement("canvas");
        canvas.width = width * IMG.scale;
        canvas.height = height * IMG.scale;
        const ctx = canvas.getContext("2d");
        ctx.scale(IMG.scale, IMG.scale);
        ctx.textBaseline = "middle";

        ctx.fillStyle = IMG.bg;
        ctx.fillRect(0, 0, width, height);

        // ---- 見出し ----
        const season = currentSeason();
        ctx.fillStyle = IMG.text;
        ctx.font = imageFont(19, "bold");
        ctx.fillText("週ボスPT編成", IMG.pad, 28);
        ctx.font = imageFont(12);
        ctx.fillStyle = IMG.muted;
        ctx.fillText(season.name || "", IMG.pad + ctx.measureText("週ボスPT編成").width + 90, 29);
        const stamp = new Date();
        const stampText = stamp.getFullYear() + "/" + (stamp.getMonth() + 1) + "/" + stamp.getDate() + " "
            + String(stamp.getHours()).padStart(2, "0") + ":" + String(stamp.getMinutes()).padStart(2, "0") + " 時点";
        ctx.textAlign = "right";
        ctx.fillText(stampText, width - IMG.pad, 29);
        ctx.textAlign = "left";
        ctx.strokeStyle = IMG.line;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(IMG.pad, 46); ctx.lineTo(width - IMG.pad, 46); ctx.stroke();

        // ---- ボスごと ----
        let y = headerH;
        blocks.forEach((bl) => {
            const b = bl.boss;
            const filled = bl.parties.reduce((s, p) => s + p.slots.length, 0);

            ctx.fillStyle = b.color || "#6366f1";
            roundRect(ctx, IMG.pad, y + 4, 4, 18, 2); ctx.fill();
            ctx.fillStyle = IMG.text;
            ctx.font = imageFont(15, "bold");
            ctx.fillText(b.name, IMG.pad + 12, y + 13);
            ctx.font = imageFont(11);
            ctx.fillStyle = IMG.muted;
            ctx.fillText(bl.parties.length + " PT ・ " + filled + "/" + bl.parties.length * b.maxMembers + "人",
                IMG.pad + 12 + ctx.measureText(b.name).width + 40, y + 13);

            let cy = y + IMG.bossHead;
            if (bl.soloLines.length) {
                ctx.font = imageFont(11);
                bl.soloLines.forEach((line, li) => {
                    ctx.fillStyle = IMG.subText;
                    ctx.fillText(clipText(ctx, line, width - IMG.pad * 2), IMG.pad + 12, cy + 2 + li * 16);
                });
                cy += bl.soloH;
            }
            bl.parties.forEach((p, i) => {
                const col = i % cols;
                const row = Math.floor(i / cols);
                const x = IMG.pad + col * (IMG.cardW + IMG.cardGap);
                const top = cy + row * (bl.cardH + IMG.cardGap);
                drawPartyCard(ctx, p, b, x, top, bl.cardH, icons);
            });
            y += bl.h;
        });

        // ---- 凡例 ----
        ctx.font = imageFont(11);
        ctx.fillStyle = IMG.muted;
        ctx.fillText("サブキャラは", IMG.pad, height - IMG.pad - 4);
        const legendX = IMG.pad + ctx.measureText("サブキャラは").width + 4;
        ctx.fillStyle = IMG.sub;
        roundRect(ctx, legendX, height - IMG.pad - 11, 22, 13, 3); ctx.fill();
        ctx.fillStyle = IMG.text;
        ctx.font = imageFont(9, "bold");
        ctx.fillText("サブ", legendX + 3, height - IMG.pad - 4);
        ctx.font = imageFont(11);
        ctx.fillStyle = IMG.muted;
        ctx.fillText("で表示 / 空きは補充募集中", legendX + 28, height - IMG.pad - 4);

        return canvas;
    }

    function drawPartyCard(ctx, p, b, x, y, h, icons) {
        const w = IMG.cardW;
        ctx.fillStyle = IMG.panel;
        roundRect(ctx, x, y, w, h, 7); ctx.fill();
        ctx.strokeStyle = IMG.line; ctx.lineWidth = 1;
        roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 7); ctx.stroke();

        // 見出し: 難易度バッジ + PT名（+ 下書き）
        const label = diffLabel(p.difficulty).toUpperCase();
        ctx.font = imageFont(9, "bold");
        const bw = ctx.measureText(label).width + 12;
        ctx.fillStyle = DIFF_FILL[p.difficulty] || "#374151";
        roundRect(ctx, x + 9, y + 8, bw, 15, 4); ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillText(label, x + 15, y + 16);

        ctx.font = imageFont(12, "bold");
        ctx.fillStyle = IMG.text;
        ctx.fillText(p.label || "PT", x + 15 + bw, y + 16);
        if (p.status === "draft") {
            ctx.font = imageFont(9, "bold");
            ctx.fillStyle = IMG.muted;
            ctx.textAlign = "right";
            ctx.fillText("下書き", x + w - 10, y + 16);
            ctx.textAlign = "left";
        }
        ctx.strokeStyle = IMG.line;
        ctx.beginPath(); ctx.moveTo(x + 8, y + 28.5); ctx.lineTo(x + w - 8, y + 28.5); ctx.stroke();

        // メンバー行
        for (let i = 0; i < b.maxMembers; i++) {
            const ry = y + IMG.cardHead + i * IMG.rowH + IMG.rowH / 2;
            const id = p.slots[i];
            if (!id) {
                ctx.font = imageFont(11);
                ctx.fillStyle = IMG.vacant;
                ctx.fillText("空き", x + 12, ry);
                continue;
            }
            const c = charById(id);
            const m = c ? memberById(c.memberId) : null;
            const job = c && classById(c.jobId);
            const icon = job && icons[job.path];
            if (icon) {
                ctx.drawImage(icon, x + 9, ry - 9, 18, 18);
            } else {
                ctx.fillStyle = IMG.line;
                roundRect(ctx, x + 9, ry - 9, 18, 18, 4); ctx.fill();
            }

            const isSub = c && !c.isMain;
            ctx.font = imageFont(12, isSub ? "bold" : "");
            ctx.fillStyle = isSub ? IMG.subText : IMG.text;
            const cpText = state.ui.includeCp ? formatCp(c && c.combatPower) : "";
            ctx.font = imageFont(11, "bold");
            const cpW = cpText ? ctx.measureText(cpText).width + 8 : 0;
            const owner = displayName(m);
            ctx.font = imageFont(10);
            const ownerW = ctx.measureText(owner).width + 8;

            ctx.font = imageFont(12);
            ctx.fillStyle = isSub ? IMG.subText : IMG.text;
            const nameMax = w - 34 - cpW - ownerW - 10 - (isSub ? 24 : 0);
            ctx.fillText(clipText(ctx, c ? c.name : "(不明)", nameMax), x + 32, ry);
            const nameW = ctx.measureText(clipText(ctx, c ? c.name : "(不明)", nameMax)).width;

            if (isSub) {
                ctx.fillStyle = IMG.sub;
                roundRect(ctx, x + 36 + nameW, ry - 6, 22, 12, 3); ctx.fill();
                ctx.fillStyle = IMG.text;
                ctx.font = imageFont(8, "bold");
                ctx.fillText("サブ", x + 39 + nameW, ry);
            }

            ctx.textAlign = "right";
            if (cpText) {
                ctx.font = imageFont(11, "bold");
                ctx.fillStyle = IMG.cp;
                ctx.fillText(cpText, x + w - 10, ry);
            }
            ctx.font = imageFont(10);
            ctx.fillStyle = IMG.muted;
            ctx.fillText(owner, x + w - 10 - cpW, ry);
            ctx.textAlign = "left";
        }

        // 合計とメモ
        const fy = y + h - 12;
        const total = p.slots.reduce((s, id) => s + ((charById(id) || {}).combatPower || 0), 0);
        ctx.font = imageFont(10);
        ctx.fillStyle = IMG.muted;
        ctx.fillText(p.slots.length + "/" + b.maxMembers + "人"
            + (state.ui.includeCp && total ? " ・ 合計 " + formatCp(total) : ""), x + 10, fy);
        if (p.memo) {
            ctx.textAlign = "right";
            ctx.fillStyle = "#94a3b8";
            ctx.fillText(clipText(ctx, p.memo, w - 120), x + w - 10, fy);
            ctx.textAlign = "left";
        }
    }

    function copyShareLink() {
        const url = shareUrl();
        const note = "編集できない閲覧用リンクをコピーしました";
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(
                () => toast(note, "ok"),
                () => toast(url, "warn"));
        } else {
            toast(url, "warn");
        }
    }

    let imageBlob = null;

    async function openImageModal() {
        const canvas = await buildDashboardImage();
        if (!canvas) { toast("画像にできる編成がありません", "warn"); return; }
        const bg = $("#image-modal");
        const img = $("#image-preview");
        img.src = canvas.toDataURL("image/png");
        canvas.toBlob((blob) => { imageBlob = blob; }, "image/png");
        $("#image-size").textContent = canvas.width + " × " + canvas.height + " px";
        bg.classList.remove("hidden");
        if (window.lucide) window.lucide.createIcons();
    }

    function dashBossCard(b, parties, solos, viewer) {
        const card = el("div", { class: "boss-card" + (parties.length || solos.length ? "" : " empty") });
        card.style.setProperty("--boss-color", b.color || "var(--mm-accent)");

        const filled = parties.reduce((s, p) => s + p.slots.length, 0);
        const cap = parties.length * b.maxMembers;
        card.appendChild(el("div", { class: "boss-head" },
            bossIconNode(b, "lg"),
            el("div", { class: "boss-head-info" },
                el("div", { class: "boss-title" }, el("span", { class: "boss-title-name", title: bossHint(b), text: b.name })),
                el("div", { class: "boss-subtitle" },
                    el("span", { text: parties.length + " PT · " + filled + "/" + cap + "人 · 上限 " + b.maxMembers + "人" }),
                    solos.length ? el("span", { text: SOLO_SHORT + " " + solos.reduce((s2, p) => s2 + p.slots.length, 0) + "人" }) : null)),
            !VIEW_ONLY && el("button", {
                class: "btn btn-xs", title: "このボスの編成を開く",
                onclick: () => {
                    state.ui.bossId = b.id;
                    state.ui.difficulty = parties.length ? parties[0].difficulty : b.difficulties[b.difficulties.length - 1];
                    switchScreen("builder");
                }
            }, icon("edit-3", "w-3 h-3"), "編成")
        ));

        const myIds = viewer ? viewer.characters.map((c) => c.id) : [];
        if (!parties.length && !solos.length) {
            card.appendChild(el("div", { class: "boss-empty-hint", text: "PT未設定" }));
            return card;
        }
        // 6人ボスはPTを1段、3人ボスは2段に並べる
        const strip = el("div", { class: "parties-strip" + (b.maxMembers <= 3 ? " rows-2" : "") });
        parties.forEach((p, idx) => {
            const wrap = el("div", { class: "party-mini" });
            const total = p.slots.reduce((s, id) => s + ((charById(id) || {}).combatPower || 0), 0);
            wrap.appendChild(el("div", { class: "party-mini-head" },
                el("span", { class: "party-mini-letter", text: String.fromCharCode(65 + idx) }),
                diffBadge(p.difficulty),
                el("span", { class: "party-mini-name", text: p.label || "PT" }),
                p.status === "draft" ? el("span", { class: "badge badge-soft", text: "下書き" }) : null
            ));

            const body = el("div", { class: "party-mini-members" });
            for (let i = 0; i < b.maxMembers; i++) {
                const id = p.slots[i];
                if (id) {
                    const c = charById(id);
                    const m = c ? memberById(c.memberId) : null;
                    const row = el("div", {
                        class: "party-mini-member " + (c && c.isMain ? "main" : "sub") + (myIds.includes(id) ? " me" : ""),
                        title: c ? (c.isMain ? "メイン" : "サブ") + "：" + c.name : ""
                    },
                        charIconNode(c, "mini-icon"),
                        // 名前と持ち主は1行に並べ、入りきらないときだけ持ち主を下の行へ送る（どちらも切らない）
                        el("span", { class: "pmm-who" },
                            el("span", { class: "pmm-name" }, c ? c.name : "(不明)", c && !c.isMain && el("span", { class: "role-tag", text: "サブ" })),
                            ownerName(c, m) && el("span", { class: "pmm-owner", text: ownerName(c, m) })),
                        state.ui.includeCp && el("span", { class: "pmm-cp", text: formatCp(c && c.combatPower) }));
                    body.appendChild(row);
                } else {
                    body.appendChild(el("div", { class: "party-mini-member vacant" },
                        el("span", { class: "mini-icon" }, icon("user-plus", "w-3 h-3")),
                        el("span", { class: "pmm-vacant", text: "空き" })));
                }
            }
            wrap.appendChild(body);
            if (p.memo) wrap.appendChild(el("div", { class: "party-mini-memo", text: p.memo }));
            wrap.appendChild(el("div", { class: "party-mini-total" },
                p.slots.length + "/" + b.maxMembers + "人 · 合計 ", el("strong", { text: formatCp(total) })));
            strip.appendChild(wrap);
        });
        if (parties.length) card.appendChild(strip);

        // ソロ/サブ枠はPTではないので、枠ではなく1行の名簿として出す
        solos.forEach((p) => {
            const row = el("div", { class: "solo-line" },
                diffBadge(p.difficulty),
                el("span", { class: "solo-line-title", text: SOLO_LABEL }));
            const names = el("div", { class: "solo-line-names" });
            p.slots.forEach((id) => {
                const c = charById(id);
                names.appendChild(el("span", {
                    class: "solo-name-chip" + (c && !c.isMain ? " sub" : "") + (myIds.includes(id) ? " me" : ""),
                    text: withOwner(c)
                }));
            });
            row.appendChild(names);
            card.appendChild(row);
        });
        return card;
    }

    function gapPanel(shown, unplaced) {
        const panel = el("section", { class: "panel" });
        panel.appendChild(el("div", { class: "panel-head" },
            el("h2", { text: "空き枠と、まだ入れていない人" })
        ));
        const body = el("div", { class: "panel-body" });
        const grid = el("div", { class: "gap-grid" });

        // --- 空きのあるPT ---
        const left = el("div");
        const vac = shown.filter((p) => !p.isSolo && p.slots.length < bossById(p.bossId).maxMembers);
        left.appendChild(el("div", { class: "col-header", text: "空きのあるPT（" + vac.length + "）" }));
        if (!vac.length) {
            left.appendChild(emptyNode("空き枠はありません。"));
        } else {
            const list = el("div", { class: "gap-list" });
            vac.forEach((p) => {
                const b = bossById(p.bossId);
                list.appendChild(el("div", { class: "gap-row" },
                    bossIconNode(b, "sm"),
                    el("span", { class: "gr-name", title: bossHint(b), text: b.name }),
                    diffBadge(p.difficulty),
                    el("span", { class: "gr-sub", text: (p.label || "PT") + " / あと " + (b.maxMembers - p.slots.length) + "人" }),
                    el("span", { class: "spacer" }),
                    !VIEW_ONLY && el("button", {
                        class: "btn btn-xs", onclick: () => {
                            state.ui.bossId = p.bossId; state.ui.difficulty = p.difficulty;
                            switchScreen("builder");
                        }
                    }, "開く")));
            });
            left.appendChild(list);
        }
        grid.appendChild(left);

        // --- 行き先が決まっていない人。ボス×難易度ごとに1行にまとめ、名前を押すとその人を選んだ状態で Builder が開く ---
        const right = el("div");
        right.appendChild(el("div", { class: "col-header",
            text: "希望を出しているのに、行き先が決まっていない人（" + unplaced.length + "）" }));
        if (!unplaced.length) {
            right.appendChild(emptyNode("取りこぼしはありません。"));
        } else {
            const list = el("div", { class: "gap-list" });
            groupUnplaced(unplaced).forEach((g) => {
                const b = bossById(g.bossId);
                list.appendChild(el("div", { class: "gap-row is-group" },
                    el("div", { class: "gr-head" },
                        bossIconNode(b, "sm"),
                        el("span", { class: "gr-name", title: bossHint(b), text: b.name }),
                        diffBadge(g.difficulty),
                        el("span", { class: "gr-sub", text: g.rows.length + "人" })),
                    el("div", { class: "gr-people" }, g.rows.map(({ c }) => {
                        const inner = [el("span", { text: withOwner(c) }), el("b", { text: formatCp(c.combatPower) })];
                        return VIEW_ONLY ? el("span", { class: "un-chip" }, inner) : el("button", {
                            class: "un-chip", title: "Builder でこの人を選んだ状態で開く", onclick: () => {
                                state.ui.bossId = g.bossId; state.ui.difficulty = g.difficulty;
                                switchScreen("builder");
                                state.ui.selectedCharId = c.id;   // switchScreen は選択を外すので、開いたあとに入れる
                                render();
                            }
                        }, inner);
                    }))));
            });
            right.appendChild(list);
        }
        grid.appendChild(right);

        body.appendChild(grid);
        panel.appendChild(body);
        return panel;
    }

    // 中身は長いので畳んでおく（コピーは畳んだままできる）。開いたかどうかは覚えない
    let textOpen = false;
    function textPanel() {
        const ui = state.ui;
        const panel = el("section", { class: "panel" });
        panel.appendChild(el("div", { class: "panel-head" },
            el("h2", { text: "Discord用のテキスト" }),
            el("span", { class: "spacer" }),
            el("select", {
                title: "出力するボス",
                onchange: (e) => { ui.outBossId = e.target.value; saveState(); render(); }
            },
                el("option", { value: "", selected: !ui.outBossId, text: "すべてのボス" }),
                bossList().map((b) => el("option", { value: b.id, selected: ui.outBossId === b.id, text: b.name }))),
            el("label", { class: "check" },
                el("input", {
                    type: "checkbox", class: "checkbox checkbox-xs", checked: ui.includeCp,
                    onchange: (e) => { ui.includeCp = e.target.checked; saveState(); render(); }
                }), "戦闘力・HEXAを含める"),
            !VIEW_ONLY && el("label", { class: "check" },
                el("input", {
                    type: "checkbox", class: "checkbox checkbox-xs", checked: ui.includeDraft,
                    onchange: (e) => { ui.includeDraft = e.target.checked; saveState(); render(); }
                }), "下書きも含める"),
            el("button", { class: "btn btn-sm", "aria-expanded": String(textOpen), onclick: () => { textOpen = !textOpen; render(); } },
                icon(textOpen ? "chevron-up" : "chevron-down"), textOpen ? "中身を閉じる" : "中身を見る"),
            el("button", { class: "btn btn-sm btn-primary", onclick: () => copyText(buildText()) }, icon("copy"), "コピー")
        ));
        if (textOpen) panel.appendChild(el("div", { class: "panel-body" },
            el("textarea", { class: "out-text", readonly: true, rows: String(buildText().split("\n").length + 1) }, buildText())));
        return panel;
    }

    function buildText() {
        const ui = state.ui;
        const ps = seasonParties().filter((p) =>
            (ui.includeDraft || p.status === "published") && (!ui.outBossId || p.bossId === ui.outBossId));
        const lines = ["■ 週ボスPT編成" + (currentSeason().name ? "（" + currentSeason().name + "）" : "")];
        bossList().forEach((b) => {
            b.difficulties.forEach((d) => {
                const list = ps.filter((p) => p.bossId === b.id && p.difficulty === d);
                if (!list.length) return;
                lines.push("");
                lines.push("【" + b.name + " " + diffLabelEn(d) + "】");
                list.forEach((p) => {
                    if (p.isSolo) {
                        // ソロは人数も空きも無いので、名前を並べるだけにする
                        const names = p.slots.map((id) => {
                            return withOwner(charById(id));
                        });
                        if (names.length) lines.push(SOLO_LABEL + ": " + names.join("、"));
                        return;
                    }
                    lines.push((p.label || "PT") + (p.status === "draft" ? "（下書き）" : ""));
                    for (let i = 0; i < b.maxMembers; i++) {
                        const id = p.slots[i];
                        if (!id) { lines.push(" " + (i + 1) + ". 空き"); continue; }
                        const c = charById(id);
                        let line = " " + (i + 1) + ". " + withOwner(c);
                        if (ui.includeCp && c && c.combatPower) {
                            line += " " + formatCp(c.combatPower) + (c.hexa ? " / H" + formatCp(c.hexa) : "");
                        }
                        lines.push(line);
                    }
                    if (p.memo) lines.push(" ※ " + p.memo);
                });
            });
        });
        if (lines.length === 1) lines.push("", "（表示できる編成がありません）");
        return lines.join("\n");
    }

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
                () => toast("コピーしました", "ok"),
                () => toast("コピーできませんでした。テキストを選んでコピーしてください", "warn"));
        } else {
            toast("コピーできませんでした。テキストを選んでコピーしてください", "warn");
        }
    }

    // ============================================================
    //  データ入出力
    // ============================================================
    // 共有する中身そのもの。時刻のような「毎回変わる値」を入れてはいけない。
    // 入れると「前回送った内容と同じか」の判定が常に不一致になり、
    // 画面を切り替えただけでもDBへ書きに行ってしまう。
    function sharedPayload() {
        return {
            version: VERSION,
            seasons: state.seasons,
            wishes: state.wishes,
            parties: state.parties
        };
    }

    // ファイルに書き出すときだけ、いつ出したかを添える。
    // 共有DBには名簿を入れないが、書き出したJSONは単体で復元できないと困るので
    // members も一緒に入れる。
    function serialize() {
        const d = sharedPayload();
        return {
            version: d.version,
            exportedAt: now(),
            seasons: d.seasons,
            members: state.members,
            wishes: d.wishes,
            parties: d.parties
        };
    }
    const exportJson = () => JSON.stringify(serialize(), null, 2);

    function loadJson(text) {
        let obj;
        try { obj = JSON.parse(text); }
        catch (e) { toast("JSONとして読めませんでした", "warn"); return; }
        if (!obj || !Array.isArray(obj.members)) {
            toast("形式が違います。members が必要です", "warn"); return;
        }
        state.seasons = Array.isArray(obj.seasons) && obj.seasons.length
            ? obj.seasons
            : [{ id: uid("s"), name: "シーズン1", isCurrent: true, note: "", createdAt: now() }];
        state.members = obj.members;
        state.wishes  = Array.isArray(obj.wishes) ? obj.wishes : [];
        state.parties = Array.isArray(obj.parties) ? obj.parties : [];
        state.ui.editorMemberId = null;
        state.ui.editorCharId = null;
        state.ui.selectedCharId = null;
        normalize(); saveState(); render();
        toast("読み込みました", "ok");
    }

    // テストデータ: コミュニティのスプレッドシートの転記（39キャラ）。
    //   job  … シートの「職」。キャラ名は「名前(職)」で組み立てる
    //   id   … 職業アイコンのクラスID。略称から判断できないものは空
    //   cp   … シートの「CP(ファミ有)」。m（百万）単位
    //   hexa … シートの「HEXA」の数値そのまま
    //   w    … 参加希望。"bossId:難易度" を空白区切り（難易度は E/N/H/C/X）
    // シートで PT のセルだけを希望として取り込み、「ソロ」と空欄は取り込まない。
    // PTの編成はシートに含まれないため、この転記には入れていない。
    const ROSTER = [
        { n: "ogatas", c: [
            { job: "CBM", id: "", cp: 350, hexa: 82659,
              w: "kalos:C kaling:N seren:X adversary:H kyousei:N limbo:N" },
            { job: "BaM", id: "", cp: 150, w: "kalos:N kalos:C kaling:N adversary:H" },
            { job: "BM", id: "", cp: 140, hexa: 56974, w: "kalos:N kalos:C kaling:N adversary:H" },
            { job: "DB", id: "dualblade", cp: 140, w: "" }
        ] },
        { n: "なるちゃ", c: [
            { job: "カーリー", id: "khali", cp: 150, w: "kalos:C kaling:N" }
        ] },
        { n: "鳳凰", c: [
            { job: "シア", id: "sia",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "ちゃちゃまる", c: [
            { job: "シャドー", id: "shadower", cp: 500, hexa: 102987, note: "N凶星はソロ",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "いんきゃ", c: [
            { job: "DK", id: "darkknight", cp: 430, note: "N凶星はソロ",
              w: "kalos:C kaling:N kaling:H seren:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "lalahsun", c: [
            { job: "ララ", id: "lara", cp: 424, hexa: 93468, note: "N凶星はソロ",
              w: "kalos:C kaling:N kaling:H seren:X adversary:H limbo:N limbo:H" }
        ] },
        { n: "もげぇ", c: [
            { job: "レン", id: "ren", cp: 487, hexa: 102773, note: "N凶星はソロ",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" },
            { job: "エヴァン", id: "evan", w: "kalos:C darknight:X adversary:N adversary:H" }
        ] },
        { n: "ぐるこ", c: [
            { job: "レン", id: "ren",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "サザメ", c: [
            { job: "リン", id: "lynn", cp: 510, hexa: 102369, note: "N凶星はソロ",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "えりあす", c: [
            { job: "レン/エリル", id: "", cp: 330, hexa: 87222,
              w: "kalos:C kaling:N seren:X adversary:H kyousei:N limbo:N" }
        ] },
        { n: "せれん", c: [
            { job: "エリル", id: "erellight", note: "CPはリープ後記載",
              w: "kalos:C kaling:N seren:X adversary:H kyousei:N limbo:N" },
            { job: "イリウム", id: "illium", cp: 190, w: "" }
        ] },
        { n: "ぜろく", c: [
            { job: "カイザー", id: "kaiser", cp: 480, hexa: 104282,
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" },
            { job: "リン", id: "lynn", cp: 234, w: "kalos:C darknight:X adversary:H" }
        ] },
        { n: "ぎすば", c: [
            { job: "リン", id: "lynn", cp: 400,
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "れもん", c: [
            { job: "ソルマス", id: "dawnwarrior", cp: 293, hexa: 88894, note: "N対敵者はソロ",
              w: "kalos:C kaling:N seren:X" }
        ] },
        { n: "やみ", c: [
            { job: "レン", id: "ren", cp: 376, hexa: 90537, note: "N対敵者はソロ",
              w: "kalos:C kaling:N seren:X kyousei:N limbo:N" }
        ] },
        { n: "るー", c: [
            { job: "カンナ", id: "kanna", cp: 581, hexa: 103943,
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N baldrix:H" },
            { job: "ミハエル", id: "mihile", cp: 309, w: "kalos:C limbo:H" }
        ] },
        { n: "key", c: [
            { job: "聖魔(カンナ)", id: "kanna",
              w: "kalos:C kaling:N seren:X adversary:H kyousei:H limbo:H" },
            { job: "カンナ", id: "kanna", cp: 284, w: "kalos:C kyousei:N" }
        ] },
        { n: "ビジョン", c: [
            { job: "レン", id: "ren", cp: 467, hexa: 104604, note: "N凶星はソロ",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N baldrix:H jupiter:N" },
            { job: "ハヤト", id: "hayato", cp: 200,
              w: "kalos:N kalos:C kaling:N kaling:H darknight:X adversary:H kyousei:H" }
        ] },
        { n: "いれあ", c: [
            { job: "シア", id: "sia", cp: 457, hexa: 98861, note: "N凶星はソロ",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "るい", c: [
            { job: "レン", id: "ren", cp: 333, hexa: 86670, note: "N対敵者はソロ",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:N limbo:N limbo:H baldrix:N" },
            { job: "カンナ", id: "kanna", cp: 105, w: "adversary:H" }
        ] },
        { n: "めるぐあむ", c: [
            { job: "ゼノン", id: "xenon", cp: 470, hexa: 95132, note: "N凶星はソロ",
              w: "kalos:C kalos:X kaling:N kaling:H seren:X darknight:X adversary:H kyousei:H limbo:H baldrix:N" }
        ] },
        { n: "butterfry", c: [
            { job: "バトルメイジ", id: "battlemage", w: "" }
        ] },
        { n: "MELZZ", c: [
            { job: "ゼロ", id: "zero", w: "kalos:C kaling:N seren:X adversary:H kyousei:N limbo:N" }
        ] },
        { n: "ゆぴお", c: [
            { job: "リン", id: "lynn", cp: 237, hexa: 57834, note: "チャレ鯖 / N対敵者はソロ",
              w: "kalos:C kaling:N seren:X adversary:H kyousei:N limbo:N" },
            { job: "キネシス", id: "kinesis", cp: 90, note: "チャレ鯖", w: "kalos:N kaling:N" }
        ] },
        { n: "ぱると", c: [
            { job: "AB", id: "angelicbuster", cp: 100, hexa: 42352, note: "チャレ鯖", w: "adversary:N" },
            { job: "カンナ", id: "kanna", cp: 113, hexa: 44603, note: "チャレ鯖", w: "kalos:N kaling:N" }
        ] },
        { n: "ぷりぷりおん", c: [
            { job: "エリル", id: "erellight", cp: 200, hexa: 59348, note: "チャレ鯖 / N対敵者はソロ",
              w: "kalos:C kaling:N adversary:H" }
        ] },
        { n: "yurulin", c: [
            { job: "リン", id: "lynn", cp: 100, note: "チャレ鯖", w: "kalos:C kaling:N" }
        ] }
    ];

    function sampleData() {
        const DIFF_CODE = { E: "EASY", N: "NORMAL", H: "HARD", C: "CHAOS", X: "EXTREME" };

        const members = ROSTER.map((r, i) => ({
            id: "m_" + i, discordName: r.n, displayName: "", isActive: true, note: "",
            colorIdx: i % MEMBER_COLORS.length,
            characters: r.c.map((c, k) => ({
                id: "c_" + i + "_" + k,
                name: r.n + "(" + c.job + ")",
                jobId: c.id || "",
                combatPower: Math.round((c.cp || 0) * 1e6),
                hexa: c.hexa || 0,
                note: c.note || "",
                isActive: true,
                isMain: k === 0,          // シートの1キャラ目をメインとして扱う
                updatedAt: now()
            }))
        }));

        const wishes = [];
        members.forEach((m, i) => m.characters.forEach((c, k) => {
            (ROSTER[i].c[k].w || "").split(/\s+/).filter(Boolean).forEach((code) => {
                const [bossId, short] = code.split(":");
                const difficulty = DIFF_CODE[short];
                const b = bossList().find((x) => x.id === bossId);
                if (!b || !b.difficulties.includes(difficulty)) return;   // マスタに無い組み合わせは捨てる
                wishes.push({ characterId: c.id, bossId, difficulty, note: "", updatedBy: m.id, updatedAt: now() });
            });
        }));

        const season = { id: "s_1", name: "2026年 夏シーズン", isCurrent: true, note: "", createdAt: now() };

        // 編成（PT）はシートに無いので作らない。空の状態から編成編集で組み始める。
        return { seasons: [season], members, wishes, parties: [] };
    }

    // ============================================================
    //  画面切り替え / レンダリング
    // ============================================================
    const SCREENS = ["members", "builder", "dashboard"];

    // ホスト（index.html）のトップバーのタブ表示を合わせる
    function syncHostTab(name) {
        try {
            const host = window.parent;
            if (host && host !== window && host.app && host.app.schedulerTabState) {
                host.app.schedulerTabState(name);
            }
        } catch (_) { /* 単体で開いた場合・cross-origin は無視 */ }
    }

    function switchScreen(name) {
        if (VIEW_ONLY) name = "dashboard";   // 閲覧専用は周知画面だけ
        if (!SCREENS.includes(name)) name = "members";
        state.ui.screen = name;
        state.ui.selectedCharId = null;
        saveState();
        syncHostTab(name);
        render();
    }

    function render() {
        const ui = state.ui;
        SCREENS.forEach((s) => {
            const sec = $("#view-" + s);
            if (sec) sec.classList.toggle("hidden", s !== ui.screen);
            const btn = $("#tab-" + s);
            if (btn) {
                btn.classList.toggle("tab-active", s === ui.screen);
                btn.classList.toggle("tab-inactive", s !== ui.screen);
            }
        });

        if (ui.screen === "members") renderMembers();
        else if (ui.screen === "builder") renderBuilder();
        else renderDashboard();

        renderAppBar();
        if (window.lucide) window.lucide.createIcons();
    }

    // ホスト（index.html）の中で開いているときは、人数・同期の状態・データをホストのヘッダーに出す（mmUI.headline）。
    // 単体で開いたとき（共有リンクの閲覧用など）は、この画面の上の帯に出す。
    const HOST_UI = (() => { try { return window.parent !== window && window.parent.mmUI || null; } catch (_) { return null; } })();

    function renderAppBar() {
        const season = currentSeason();
        const input = $("#season-name");
        if (input && document.activeElement !== input) input.value = season.name || "";
        const chars = allChars().length;
        const published = seasonParties().filter((p) => p.status === "published").length;
        const drafts = seasonParties().length - published;
        $("#app-stats").textContent =
            "メンバー " + state.members.length + " / キャラ " + chars +
            " / 希望 " + state.wishes.length +
            " / 公開PT " + published + (drafts ? "（下書き " + drafts + "）" : "");
        headItems = [
            { label: "シーズン", value: season.name || "—", title: "名前は「データ」で変えられます" },
            { label: "メンバー", value: String(state.members.length), sub: chars + "キャラ" },
            { label: "公開PT", value: String(published), sub: drafts ? "下書き " + drafts : "", title: "希望 " + state.wishes.length + "件" }
        ];

        renderSyncBadge();
    }

    let headItems = [];
    const SYNC_TONE = { synced: "ok", saving: "busy", conflict: "err", needkey: "warn", error: "err" };
    const SYNC_LABEL = {
        local:    { text: "ローカルのみ", icon: "hard-drive" },
        synced:   { text: "共有中",       icon: "cloud" },
        saving:   { text: "保存中…",      icon: "cloud-upload" },
        conflict: { text: "競合",         icon: "alert-triangle" },
        needkey:  { text: "編集キー",     icon: "key" },
        error:    { text: "同期エラー",   icon: "cloud-off" }
    };

    // 最終更新の時刻。今日なら時刻だけ、日をまたいでいれば月日も添える。
    // 更新者は出さない。ダッシュボードで選んでいるメンバーがそのまま入るため、
    // 実際に誰が保存したかを表しているとは限らない。
    function formatStamp(iso, withDate) {
        if (!iso) return "";
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";
        const hh = String(d.getHours()).padStart(2, "0");
        const mm = String(d.getMinutes()).padStart(2, "0");
        const sameDay = d.toDateString() === new Date().toDateString();
        return (!sameDay || withDate ? (d.getMonth() + 1) + "/" + d.getDate() + " " : "") + hh + ":" + mm;
    }

    function renderSyncBadge() {
        const host = $("#sync-status");
        if (!host) return;
        const s = SYNC_LABEL[sync.mode] || SYNC_LABEL.local;
        const stamp = formatStamp(sync.updatedAt);
        host.textContent = "";
        host.className = "sync-badge " + sync.mode;
        host.title = sync.message ||
            (sync.mode === "synced"
                ? "共有DBと同期しています" + (sync.updatedAt ? "（最終更新 " + formatStamp(sync.updatedAt, true) + "）" : "")
                : "");
        host.appendChild(icon(s.icon, "w-3 h-3"));
        const label = (VIEW_ONLY && sync.mode === "synced" ? "閲覧のみ" : s.text)
            + (sync.mode === "synced" && stamp ? " " + stamp : "");
        host.appendChild(document.createTextNode(label));
        host.onclick = () => {
            if (sync.mode === "conflict") return resolveConflict();
            if (sync.mode === "needkey") { $("#btn-data").click(); return; }
            pullRemote();
        };
        if (HOST_UI) HOST_UI.headline("scheduler", headItems, [
            { label, icon: s.icon, tone: SYNC_TONE[sync.mode] || "", title: host.title, onClick: () => host.click() },
            { label: "データ", icon: "database", title: "シーズン名・書き出し・読み込み・編集キー", onClick: () => $("#btn-data").click() }
        ]);
        if (window.lucide) window.lucide.createIcons();
    }

    // ============================================================
    //  WIRE
    // ============================================================
    // 画像出力モーダルの配線。閲覧専用でも使えるようにここだけ切り出している。
    function wireImageModal() {
        const imageModal = $("#image-modal");
        const closeImage = () => imageModal.classList.add("hidden");
        $$("[data-close-image]").forEach((b) => b.addEventListener("click", closeImage));
        imageModal.addEventListener("click", (e) => { if (e.target === imageModal) closeImage(); });
        $("#btn-image-save").addEventListener("click", () => {
            if (!imageBlob) { toast("画像を準備中です。少し待ってからもう一度押してください", "warn"); return; }
            const a = el("a", {
                href: URL.createObjectURL(imageBlob),
                download: "boss-party-" + new Date().toISOString().slice(0, 10) + ".png"
            });
            document.body.appendChild(a); a.click(); a.remove();
            toast("画像を保存しました", "ok");
        });
        $("#btn-image-copy").addEventListener("click", async () => {
            if (!imageBlob) { toast("画像を準備中です。少し待ってからもう一度押してください", "warn"); return; }
            try {
                // Discordなどにそのまま貼れるよう、PNGとしてクリップボードへ置く
                await navigator.clipboard.write([new ClipboardItem({ "image/png": imageBlob })]);
                toast("画像をコピーしました。Discordに貼り付けられます", "ok");
            } catch (e) {
                toast("コピーできませんでした。「画像を保存」から書き出してください", "warn");
            }
        });
    }

    function wire() {
        // ホストのトップバーから叩かれる隠しタブ
        SCREENS.forEach((s) => {
            const btn = $("#tab-" + s);
            if (btn) btn.addEventListener("click", () => switchScreen(s));
        });

        wireImageModal();
        // 閲覧専用ではデータ入出力・編集キーの導線を持たない（要素も外している）
        if (VIEW_ONLY) return;


        const keyInput = $("#edit-key");
        if (keyInput) {
            keyInput.value = editKey();
            keyInput.addEventListener("change", (e) => {
                const v = e.target.value.trim();
                try { v ? localStorage.setItem(EDIT_KEY_STORAGE, v) : localStorage.removeItem(EDIT_KEY_STORAGE); }
                catch (err) { /* ignore */ }
                toast(v ? "編集キーを保存しました" : "編集キーを消しました");
                if (sync.mode === "needkey") { setSyncMode("synced"); pushRemote(); }
            });
        }

        $("#season-name").addEventListener("change", (e) => {
            const s = currentSeason();
            s.name = e.target.value.trim() || "シーズン1";
            saveState(); render();
        });

        // ---- データモーダル ----
        const modal = $("#data-modal");
        const openData = () => {
            $("#json-out").value = exportJson();
            modal.classList.remove("hidden");
            if (window.lucide) window.lucide.createIcons();
        };
        const closeData = () => modal.classList.add("hidden");
        $("#btn-data").addEventListener("click", openData);
        $$("[data-close-data]").forEach((b) => b.addEventListener("click", closeData));
        modal.addEventListener("click", (e) => { if (e.target === modal) closeData(); });

        $("#btn-download").addEventListener("click", () => {
            const blob = new Blob([exportJson()], { type: "application/json" });
            const a = el("a", {
                href: URL.createObjectURL(blob),
                download: "boss-party-" + new Date().toISOString().slice(0, 10) + ".json"
            });
            document.body.appendChild(a); a.click(); a.remove();
            toast("ダウンロードしました", "ok");
        });
        $("#btn-copy-json").addEventListener("click", () => copyText(exportJson()));
        $("#btn-load-text").addEventListener("click", () => {
            const t = $("#json-in").value.trim();
            if (!t) { toast("JSONを貼り付けてください", "warn"); return; }
            loadJson(t); $("#json-out").value = exportJson();
        });
        $("#file-in").addEventListener("change", (e) => {
            const f = e.target.files && e.target.files[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => { loadJson(String(r.result)); $("#json-out").value = exportJson(); };
            r.readAsText(f);
        });
        $("#btn-sample").addEventListener("click", async () => {
            if (!await confirmDialog("今の内容を捨てて、テストデータを入れます。よろしいですか？", "入れる")) return;
            const s = sampleData();
            state.seasons = s.seasons; state.members = s.members;
            state.wishes = s.wishes; state.parties = s.parties;
            state.ui.editorMemberId = null; state.ui.viewerMemberId = s.members[0].id;
            normalize(); saveState(); render();
            $("#json-out").value = exportJson();
            toast("テストデータを入れました", "ok");
        });
        $("#btn-wipe").addEventListener("click", async () => {
            if (!await confirmDialog("メンバー・希望・編成をすべて削除します。元に戻せません。よろしいですか？")) return;
            const keep = state.ui;
            state = emptyState();
            state.ui = Object.assign(state.ui, { screen: keep.screen });
            normalize(); saveState(); render();
            $("#json-out").value = exportJson();
            toast("すべて削除しました");
        });

        // ドラッグ中にiframe外へ抜けた場合の後始末
        document.addEventListener("dragend", () => { if (drag) { drag = null; render(); } });

        // ドラッグ中の自動スクロール。候補リストが縦に長いと、掴んだまま
        // PT枠まで運べないため、カーソル位置に応じて内側の器から順に送る。
        // （preventDefault はしない = ドロップ可否の判定は各ドロップ先に任せる）
        document.addEventListener("dragover", (e) => {
            if (!drag) return;
            autoScroll.x = e.clientX; autoScroll.y = e.clientY;
            if (!autoScroll.raf) autoScroll.raf = requestAnimationFrame(autoScrollTick);
        });
    }

    const autoScroll = { x: 0, y: 0, raf: 0 };
    function autoScrollTick() {
        autoScroll.raf = 0;
        if (!drag) return;
        const EDGE = 56, STEP = 16;
        const { x, y } = autoScroll;
        const targets = [$(".cand-list"), $("main")].filter(Boolean);
        for (const box of targets) {
            if (box.scrollHeight <= box.clientHeight) continue;
            const r = box.getBoundingClientRect();
            if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
            if (y - r.top < EDGE) box.scrollTop -= STEP;
            else if (r.bottom - y < EDGE) box.scrollTop += STEP;
            break;   // カーソル直下の最も内側の器だけ動かす
        }
        autoScroll.raf = requestAnimationFrame(autoScrollTick);
    }

    // ============================================================
    //  INIT
    // ============================================================
    function init() {
        loadState();
        if (VIEW_ONLY) {
            // 周知だけの画面にする。下書きは編成中のものなので出さない。
            state.ui.screen = "dashboard";
            state.ui.includeDraft = false;
            document.body.classList.add("view-only");
            const dataBtn = $("#btn-data");
            if (dataBtn) dataBtn.remove();
            const season = $("#season-name");
            if (season) { season.readOnly = true; season.tabIndex = -1; }
        } else if (HOST_UI) {
            // 上の帯を出さないので、シーズン名の入力は「データ」の中へ移す
            $(".app-bar").hidden = true;
            $("#data-season").append($("#season-name"));
            $("#data-season").hidden = false;
        }
        wire();
        render();
        syncHostTab(state.ui.screen);   // 前回開いていた画面をホストのタブにも反映
        if (window.lucide) window.lucide.createIcons();

        // ローカルの内容で一度描いてから、名簿 → 編成 の順に共有DBを見に行く。
        // 名簿を先に読むのは、希望とPT編成が名簿のキャラidを指しているため。
        // APIが無ければ静かにローカルのみで動き続ける。
        const rosterReady = CS() ? CS().ready() : Promise.resolve();
        rosterReady.then(() => {
            if (CS()) {
                // 名簿が誰かに更新されたら、こちらの表示も追随する。
                CS().onChange(() => render());
                // 「自分」が名簿で選ばれていれば、それを既定の閲覧者にする。
                const me = CS().me();
                if (me && !memberById(state.ui.viewerMemberId)) state.ui.viewerMemberId = me.id;
            }
            normalize();
            render();
            return pullRemote({ silent: true });
        }).then((ok) => { if (ok) startPolling(); });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
