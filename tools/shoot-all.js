// 全アプリ・全タブの画面を仮のキャラで撮る（UI を直す前と後を同じ条件で比べる用。docs/ui-guide.md）。
//   node tools/shoot-all.js <出力先> [ファイル名の正規表現]   （DSF=2 で2倍の細かさ、W=1280 H=900 で画面の大きさ）
// 事前に public/ を 127.0.0.1:8787 で配信しておく（cd public && python3 -m http.server 8787 --bind 127.0.0.1）。
// Playwright はグローバルに入っているものを使う。CDN（Tailwind・daisyUI・lucide）は curl で取って差し替え、
// /api・/kinoko などの Worker の中継は 403 にする（本番のデータには触らない）。
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/opt/node22/lib/node_modules/playwright'); } })();
const { execFileSync } = require('child_process'); const fs = require('fs');
const path = require('path'); const os = require('os'); const crypto = require('crypto');
const OUT = process.argv[2];
// CDN とフォントは一時フォルダに置いて使い回す。何枚かずつ並列に撮れるよう（正規表現で分けて同時に起動）、
// 書き込みは別名で書いてから改名する（書きかけを別のプロセスが読むと、CDN の JS が壊れて崩れた画面が撮れる）。
const CACHE = path.join(os.tmpdir(), 'mm-shoot-cache'); fs.mkdirSync(CACHE, { recursive: true });
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';  // Google Fonts は UA で返す形式を変える
function curl(url) { const f = path.join(CACHE, crypto.createHash('sha1').update(url).digest('hex')); const tmp = `${f}.${process.pid}`;
  if (!fs.existsSync(f + '.json')) {
    const hdr = execFileSync('curl', ['-sSL', '-A', UA, '-D', '-', '-o', tmp, url], { maxBuffer: 1e8 }).toString();
    const blocks = hdr.trim().split(/\r?\n\r?\n/); const last = blocks[blocks.length - 1]; const status = parseInt(last.split(' ')[1]);
    if (status !== 200) throw new Error(`${status} ${url}`);
    fs.renameSync(tmp, f);
    fs.writeFileSync(tmp, JSON.stringify({ contentType: (last.match(/content-type: *([^\r\n]+)/i) || [])[1] || 'application/octet-stream' })); fs.renameSync(tmp, f + '.json');
  }
  return { status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: JSON.parse(fs.readFileSync(f + '.json')).contentType, body: fs.readFileSync(f) }; }
const B = ['b_kalos_normal','b_kaling_normal','b_seren_hard','b_fa_normal','b_limbo_normal','b_vhilla_hard','b_darknell_hard','b_will_hard','b_lucid_easy'];
const ch = (id, name, job, lv, server, cls, role, n) => ({ id, name, job, level: lv, server, classImage: `assets/${cls}/CharacterIcon.png`, image: '', role, hidden: false, settings: { boss_ids: B.slice(B.length - n), boss_party_sizes: {} }, progress: {} });
const planner = { config: { activeServer: 'KRONOS' }, memo: '', resetCheckedAt: Date.now(), characters: [
  ch('c1', 'BijyonHero', 'Hero', 268, 'KRONOS', 'EXPLORER_Hero', 'SUB', 5),
  ch('c2', 'BijyonMain', 'Bishop', 287, 'KRONOS', 'EXPLORER_Bishop', 'MAIN', 9),
  ch('c3', 'ChalMain', 'Night Lord', 282, 'CHALLENGER', 'EXPLORER_NightLord', 'MAIN', 9),
  ch('c4', 'BijyonDB', 'Dual Blade', 261, 'KRONOS', 'EXPLORER_DualBlade', 'SUB', 3),
  ch('c5', 'BijyonCorsair', 'Corsair', 276, 'KRONOS', 'EXPLORER_Corsair', 'SUB', 7),
  ch('c6', 'BijyonBM', 'Bowmaster', 245, 'KRONOS', 'EXPLORER_BowMaster', 'SUB', 2),
] };
// 値の入った画面を作る式。Party Builder と Community Members は共有データなので、保存を止めてから入れる（/api も 403 にしてある）。
const FILL_RANKS = `(() => { const mk = (n, l, b) => { const labels = [], values = [], expDaily = [];
  for (let i = 39; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); labels.push((d.getUTCMonth() + 1) + '/' + d.getUTCDate()); values.push(l + (39 - i) * b); expDaily.push(1e12 * (1 + (i % 5) / 3)); }
  return { labels, values, expDaily, charInfo: { name: n, level: Math.floor(l + 39 * b), expPct: 42.1, job: 'Hero', world: 'Kronos' }, importedAt: Date.now() }; };
  if (!ranks.roster.length) [['Alpha', 280, .05], ['Beta', 270, .1], ['Gamma', 285, .02]].forEach(([n, l, b]) => { ranks.roster.push({ name: n, region: 'na' }); ranks.cache['na:' + n.toLowerCase()] = mk(n, l, b); });
  ranks.renderAll(); })();`;
const FILL_COMMUNITY = `(() => { const ch = (name, level, job, guild, isMain) => ({ id: 'c' + name, name, level, job, guild, imgURL: '', isMain, updatedAt: '2026-12-20T00:00:00Z' });
  community.save = () => {};
  community.state.members = [
    { id: 'm1', discordName: 'd1', displayName: 'テスト1', colorIdx: 0, isActive: true, characters: [ch('Alpha', 287, 'Hero', 'Yoglet', true), ch('Beta', 265, 'Bishop', '', false)] },
    { id: 'm2', discordName: 'd2', displayName: 'テスト2', colorIdx: 2, isActive: true, characters: [ch('Gamma', 0, '', 'Yoglet', true)] }];
  community.render(); })();`;
// Dashboard の状態違い（消し込み済み・月ボスあり・ボスが多い・長い名前・Lv 未取得）。保存は止めてある
const FILL_DASHBOARD = `(() => { app.saveData = () => {}; const c = app.data.characters, k = c.filter(x => x.server === 'KRONOS');
  const ids = (t) => app.data.masterBosses.filter(b => b.type === t).map(b => b.id), mo = ids('MONTHLY');
  k[0].settings.boss_ids.push(mo[0]); k[0].progress = { charMonthlyDone: true };
  k[1].settings.boss_ids.push(mo[0]); k[1].progress = { charDone: true, charMonthlyDone: true };
  k[2].name = 'WWMMWWMMWWMM'; k[2].progress = { charDone: true };
  Object.assign(k[3], { job: 'Arch Mage (F/P)', role: 'MULE' }); k[3].settings.boss_ids = ids('WEEKLY').slice(0, 16).concat(mo.slice(0, 2));
  Object.assign(k[4], { name: 'NoDataYet', job: '', level: 0, classImage: '', role: '' }); k[4].settings.boss_ids = [];
  app.navigate('dashboard'); })();`;
// Party Builder は自前の「テストデータ」ボタンで入れる（iframe の中）
const FILL_SCHEDULER = `var pb = [...document.querySelectorAll('iframe')].find((f) => /boss_scheduler/.test(f.src)).contentDocument;
  if (!pb.querySelector('.member-card')) { pb.querySelector('#btn-data').click(); pb.querySelector('#btn-sample').click(); pb.querySelector('#confirm-ok').click(); pb.querySelector('[data-close-data]').click(); }`;
// Quanah の装備・ピース・ジュエルは「データ」の読み込みから入れる（このブラウザの保存だけ）
const FILL_QUANAH = `(() => { const S = ['Dimensional Leap', 'Registry', 'White Hole', 'Attack Power & Magic ATT Enhancement', 'Warrior Attack Skill', 'Magician Attack Skill', 'Critical Damage Enhancement'];
  const slots = ['hat', 'cape', 'top', 'bottom', 'gloves', 'shoes'], gear = {};
  document.querySelectorAll('#view-quanah [id^=lg-cell-]').forEach((c, i) => { gear[c.id.slice(8)] = { skillLines: [S[i % 7], S[(i + 2) % 7], S[(i + 4) % 7]],
    sockets: [{ color: ['red', 'blue', 'purple', 'green', 'gray', 'prismatic'][i % 6], jewelLevel: 1 + i % 5, abilities: ['', ''] }, { color: 'red', jewelLevel: 2, abilities: ['', ''] }] }; });
  const ownedPieces = Object.keys(gear).flatMap((slot, i) => [{ slot, skillLines: gear[slot].skillLines, own: i % 2 === 0 }, { slot, skillLines: [S[(i + 1) % 7], S[(i + 3) % 7]], own: false }]);
  document.querySelector('#mm-hl .mm-hl-act').click(); const inp = document.querySelector('#view-quanah [data-act=import]'), dt = new DataTransfer();
  dt.items.add(new File([JSON.stringify({ app: 'libae-gear', version: 1, gear, ownedPieces })], 'x.json')); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); })();`;
const FILL_PLAN = (ns) => `(() => { const p = ${ns}; p.fetchLevel = () => {}; ['c2', 'c5', 'c3'].forEach((id) => { if (!p.cfg(id).on) p.toggleChar(id); const c = p.cfg(id);
  c.target = Math.min(300, (c.lv || 270) + 10); c.dailyOn = id === 'c5' ? [] : ['r1', 'r2', 'r3']; c.hunt = { kills: 20000, hours: 2, pct: 100 }; c.burn = 'none'; });
  if (p.state.quanah) { p.state.quanah.char = 'c3'; p.state.quanah.lv = 284; p.state.pass.mp.buy.prime = true; } p.commit(); })();`;
// [ファイル名, アプリ, 開いたあとに実行する式]
const SHOTS = [
  ['01-updates', 'updates', ''],
  ['02-guide', 'guide', ''],
  ['03-quanah-gear', 'quanah', ''],
  ['03-quanah-pieces', 'quanah', "libaeGear.setTab('pieces')"],
  ['03-quanah-jewel', 'quanah', "libaeGear.setTab('jewel')"],
  ['03-quanah-enhance', 'quanah', "libaeGear.setTab('enhance')"],
  ['03-quanah-takehome', 'quanah', "libaeGear.setTab('takehome')"],
  ['03-quanah-battlesim', 'quanah', "libaeGear.setTab('battlesim')"],
  ['03-quanah-maps', 'quanah', "libaeGear.setTab('maps')"],
  ['03-quanah-hexa', 'quanah', "libaeGear.setTab('hexa')"],
  ['03-quanah-reference', 'quanah', "libaeGear.setTab('reference')"],
  ['04-ultima', 'ultima', ''],
  ['05-planner-dashboard', 'planner', ''],
  ['05-planner-characters', 'planner', "app.navigate('characters')"],
  ['05-planner-system', 'planner', "app.navigate('system')"],
  ['05-planner-edit', 'planner', "app.navigate('dashboard'); app.openCharModal && app.openCharModal('c2')"],
  ['06-hexa-ranking', 'hexa', "hexaTracker.setPage('ranking')"],
  ['06-hexa-tracker', 'hexa', "hexaTracker.setPage('tracker')"],
  ['07-gear', 'gear', ''],
  ['08-scouter-input', 'scouter', "scouter.setTab('input')"],
  ['08-scouter-result', 'scouter', "scouter.setTab('result')"],
  ['08-scouter-quick', 'scouter', "scouter.setTab('quick')"],
  ['08-scouter-hyper', 'scouter', "scouter.setTab('hyper')"],
  ['08-scouter-hstat', 'scouter', "scouter.setTab('hstat')"],
  ['09-ptscouter', 'ptscouter', ''],
  ['10-exp-sim', 'exp', "expPlan.setTab('sim')"],
  ['10-exp-plan', 'exp', "expPlan.setTab('plan')"],
  ['10-exp-buffs', 'exp', "expPlan.setTab('buffs')"],
  ['11-symbol-progress', 'symbol', "symbolPlanner.setTab('progress')"],
  ['11-symbol-timeline', 'symbol', "symbolPlanner.setTab('timeline')"],
  ['11-symbol-events', 'symbol', "symbolPlanner.setTab('events')"],
  ['11-familiar-empty', 'familiar', ''],
  ['11-familiar-picked', 'familiar', "const fb = (k, id) => document.querySelector(`#view-familiar [data-fb=${k}][data-id='${id}']`); [0, 2, 9, 30].forEach((id) => fb('badge', id)?.click()); fb('all', 0)?.click(); fb('all', 2)?.click(); fb('fam', 9960014)?.click(); fb('fam', 9961020)?.click();"],
  ['11-familiar-showgot', 'familiar', "document.querySelector('#view-familiar [data-fb=showgot]').click()"],
  ['12-cheatsheet', 'cheatsheet', ''],
  ['13-kmsvideos', 'kmsvideos', ''],
  ['14-ranks-board', 'ranks', ''],
  ['14-ranks-trend', 'ranks', "document.querySelector('.ranks-tab-btn[data-tab=trend]').click()"],
  ['15-scheduler-members', 'scheduler', "app.schedulerTab('members')"],
  ['15-scheduler-builder', 'scheduler', "app.schedulerTab('builder')"],
  ['15-scheduler-dashboard', 'scheduler', "app.schedulerTab('dashboard')"],
  ['16-community-roster', 'community', "community.setTab('roster')"],
  ['16-community-list', 'community', "community.setTab('list')"],
  ['16-community-guild', 'community', "community.setTab('guild')"],
  ['16-community-todo', 'community', "community.setTab('todo')"],
  // DEV
  ['17-cost', 'cost', ''],
  ['17-liberation', 'liberation', ''],
  ['17-jobart', 'jobart', ''],
  // ここから下は、値の入った画面と小窓（仮のデータ。保存は止めてある）
  ['19-planner-states', 'planner', FILL_DASHBOARD],
  ['20-ranks-filled', 'ranks', FILL_RANKS],
  ['20-ranks-trend-filled', 'ranks', `${FILL_RANKS} document.querySelector('.ranks-tab-btn[data-tab=trend]').click(); ranks.toggleSelect('na:beta');`],
  ['20-ranks-detail', 'ranks', `${FILL_RANKS} ranks.openDetail('na:alpha');`],
  ['21-community-filled', 'community', `${FILL_COMMUNITY} community.setTab('roster');`],
  ['21-community-list-filled', 'community', `${FILL_COMMUNITY} community.setTab('list');`],
  ['21-community-confirm', 'community', `${FILL_COMMUNITY} community.setTab('roster'); document.querySelector('[data-cm=del-char]').click();`],
  ['22-scheduler-members-filled', 'scheduler', `${FILL_SCHEDULER} app.schedulerTab('members');`],
  ['22-scheduler-builder-filled', 'scheduler', `${FILL_SCHEDULER} app.schedulerTab('builder');`],
  ['22-scheduler-dashboard-filled', 'scheduler', `${FILL_SCHEDULER} app.schedulerTab('dashboard');`],
  ['23-quanah-gear-filled', 'quanah', `libaeGear.setTab('gear'); ${FILL_QUANAH}`],
  ['23-quanah-pieces-filled', 'quanah', "libaeGear.setTab('pieces')"],
  ['23-quanah-jewel-filled', 'quanah', "libaeGear.setTab('jewel')"],
  ['24-ultima-filled', 'ultima', FILL_PLAN('expUltima')],
  ['24-ultima-open', 'ultima', "expUltima.toggleOpen('c2')"],
  ['24-exp-plan-filled', 'exp', `expPlan.setTab('plan'); ${FILL_PLAN('expPlan')}`],
  ['25-ptscouter-filled', 'ptscouter', "[['sec', 900], ['level', 285], ['arcane', 1350], ['sacred', 600]].forEach(([k, v]) => { const el = document.querySelector(`#view-ptscouter [data-ps=${k}]`); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); })"],
  // テストデータを入れた直後の描き直しで一覧に戻るので、少し待ってから開く
  ['22-scheduler-member-detail', 'scheduler', `${FILL_SCHEDULER} app.schedulerTab('members'); setTimeout(() => pb.querySelector('.member-card').click(), 400);`],
];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.W) || 1920, height: Number(process.env.H) || 1080 }, deviceScaleFactor: Number(process.env.DSF) || 1 });
  await ctx.route('**/*', async route => { const req = route.request(); const u = new URL(req.url());
    if (u.hostname === '127.0.0.1') { if (/^\/(api|maplehub|scouter|kinoko)(\/|$)/.test(u.pathname)) return route.fulfill({ status: 403, body: '' }); return route.continue(); }
    if (/nexon/.test(u.hostname)) return route.fulfill({ status: 200, body: '' });
    if (req.method() !== 'GET') return route.abort();
    try { route.fulfill(curl(req.url())); } catch (e) { console.log('fail', req.url()); route.abort(); } });
  await ctx.addInitScript((planner) => { if (!localStorage.getItem('gms_v24_data')) localStorage.setItem('gms_v24_data', JSON.stringify(planner)); }, planner);
  const page = await ctx.newPage(); page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto('http://127.0.0.1:8787/'); await page.waitForTimeout(4000);
  const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
  for (const [file, appName, js] of SHOTS) {
    if (only && !only.test(file)) continue;
    try {
      await page.evaluate(() => document.querySelectorAll('.mm-toast').forEach(t => t.remove()));  // 前の画面の知らせを写さない
      await page.evaluate(a => app.switchApp(a), appName); await page.waitForTimeout(1500);
      if (js) { await page.evaluate(js); await page.waitForTimeout(1000); }
      await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('main, [id^=view-], .overflow-auto, .overflow-y-auto').forEach(e => e.scrollTop = 0); });
      await page.screenshot({ path: `${OUT}/${file}.png` });
      if (file === '05-planner-edit') await page.evaluate(() => app.closeCharModal());
      console.log('ok', file);
    } catch (e) { console.log('NG', file, e.message.split('\n')[0]); }
  }
  await browser.close(); })();
