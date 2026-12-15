#!/usr/bin/env node
// Writes the provisional Final Damage weights of the 3rd HEXA Skill Node into
// public/hexa_third.js (the block between the <gen:third-fd> markers).
//
//   node tools/gen_hexa_third_fd.js
//
// GMS added the node on 2026-12-16 (v.273), but gms-upgrade-tracker — where
// every other FD weight in hexa_data.js comes from — has no value for it yet.
// Until it does, the weight is estimated from the KMS build order in
// public/hexa_kms.js (MapleScouter, bi 決定 2026-12-15):
//
//   scale = Σ GMS FD of the other nodes / Σ KMS gain of the same nodes
//   fd    = scale × KMS gain of the 3rd node (Lv.0 → 30)
//   curve = the KMS gain of the 3rd node level by level
//
// KMS gains are 100·ln(1 + gain) along the order, as hexa_tracker.kmsGain
// builds them. Classes KMS has no 3rd node for (Hayato, Kanna, Lynn, Mo Xuan)
// get the median share and the average curve. Once the generator of
// hexa_data.js emits a Skill Node slot 2, hexa_third.js steps aside and this
// table is no longer used.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO = path.join(__dirname, '..');
const PUB = path.join(REPO, 'public');
const TARGET = path.join(PUB, 'hexa_third.js');

const ctx = {
    console,
    localStorage: { getItem() { return null; }, setItem() {} },
    document: { getElementById() { return null; }, addEventListener() {} },
};
ctx.window = ctx;
vm.createContext(ctx);
// hexa_third.js runs with its current table; the node's own fd never enters the
// scale (it is left out below), so the old values do not leak into the new.
for (const f of ['hexa_data.js', 'hexa_lethe.js', 'hexa_third.js', 'hexa_kms.js', 'hexa_tracker.js']) {
    vm.runInContext(fs.readFileSync(path.join(PUB, f), 'utf8'), ctx, { filename: f });
}
const H = vm.runInContext('hexaTracker', ctx);
const CLASSES = vm.runInContext('HEXA_CLASS_SKILLS', ctx);
const MAX = H.MAX_LEVEL;

const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const rows = {}, shares = [], curves = [], missing = [];
for (const cls of CLASSES) {
    if (cls.provisional) continue;                 // Lethe: provisional board, no GMS FD at all
    const third = cls.skills.find(s => s.type === 'third');
    if (!third) continue;                          // Sia, Erel Light, or the source already has it
    const others = cls.skills.filter(s => s !== third && s.fd > 0);
    const gmsTotal = others.reduce((a, s) => a + H.fdAt(s, MAX) - H.fdAt(s, H.minLevel(s)), 0);
    const k = ctx.HEXA_KMS.classes[cls.id];
    const gain = k && k.order.some(o => o[0] === 'skill3') ? H.kmsGain(cls.id) : null;
    if (!gain) { missing.push({ cls, gmsTotal }); continue; }
    let kmsTotal = 0;
    for (const s of others) if (gain[s.key]) kmsTotal += gain[s.key][MAX] - gain[s.key][H.minLevel(s)];
    const g3 = gain.skill3;
    const fd = gmsTotal / kmsTotal * g3[MAX];
    const curve = [];
    for (let n = 1; n <= MAX; n++) curve.push((g3[n] - g3[n - 1]) / g3[MAX]);
    rows[cls.id] = { fd, curve };
    shares.push(fd / gmsTotal);
    curves.push(curve);
}
const share = median(shares);
const avgCurve = curves[0].map((_, i) => curves.reduce((a, c) => a + c[i], 0) / curves.length);
for (const { cls, gmsTotal } of missing) rows[cls.id] = { fd: share * gmsTotal, curve: avgCurve, guess: true };

const lines = Object.keys(rows).sort().map(id => {
    const r = rows[id];
    return `        ${id}: { fd: ${round(r.fd, 4)}, curve: [${r.curve.map(v => round(v, 5)).join(',')}] },${r.guess ? ' // KMS にない職: 中央値の比と平均の曲線' : ''}`;
});
const block = [
    '    // <gen:third-fd> — written by tools/gen_hexa_third_fd.js, do not hand-edit.',
    `    // KMS order fetched ${ctx.HEXA_KMS.fetchedAt}. fd = Lv.30 FD weight, curve = share per level (Lv.1..30).`,
    '    const THIRD_FD = {',
    ...lines,
    '    };',
    '    // </gen:third-fd>',
].join('\n');

const src = fs.readFileSync(TARGET, 'utf8');
const re = /    \/\/ <gen:third-fd>[\s\S]*?\/\/ <\/gen:third-fd>/;
if (!re.test(src)) { console.error('hexa_third.js has no <gen:third-fd> block'); process.exit(1); }
fs.writeFileSync(TARGET, src.replace(re, block));
console.log(`wrote ${Object.keys(rows).length} classes (${missing.length} by median share ${round(share * 100, 2)}%)`);
for (const id of Object.keys(rows).sort()) console.log(id.padEnd(16), round(rows[id].fd, 2), 'Lv1', round(rows[id].curve[0] * 100, 1) + '%');
