// Destiny Weapon transcendence date calculator.
// GMS の値。1次超越（Chosen Seren → Kalos the Guardian → Kaling）は v.263、
// 2次超越（First Adversary → Limbo → Baldrix）と Adversary's Determination の表・上限 15,000 は
// v.270 パッチノート（g.nexonstatic.com の記事 31006・42415）。
const destinyCalc = createLiberationCalc({
    storageKey: 'gms-destiny-liberation-calc',
    titleJa: 'デスティニー武器 解放計算機',
    subtitleJa: '対抗者の決意（Adversary\'s Determination）を集めてデスティニー武器を超越させよう',
    currencyLabel: 'Adversary\'s Determination',
    maxHold: 15000,
    hasPass: false,
    stages: [
        { id: 'chosen-seren', label: '1次 Chosen Seren', need: 2000 },
        { id: 'kalos-the-guardian', label: '1次 Kalos the Guardian', need: 2500 },
        { id: 'kaling', label: '1次 Kaling', need: 3000 },
        { id: 'first-adversary-2', label: '2次 First Adversary', need: 10000 },
        { id: 'limbo-2', label: '2次 Limbo', need: 12500 },
        { id: 'baldrix-2', label: '2次 Baldrix', need: 15000 }
    ],
    bosses: [
        { id: 'chosen-seren', label: 'Chosen Seren', rates: { hard: 6, extreme: 80 }, partyMax: 6 },
        { id: 'kalos-the-guardian', label: 'Kalos the Guardian', rates: { normal: 10, chaos: 70, extreme: 400 }, partyMax: 6 },
        { id: 'the-first-adversary', label: 'First Adversary', rates: { normal: 15, hard: 120, extreme: 500 }, partyMax: 3 },
        { id: 'kaling', label: 'Kaling', rates: { normal: 20, hard: 160, extreme: 1200 }, partyMax: 6 },
        { id: 'radiant-ominous-star', label: 'Malefic Star', rates: { normal: 20, hard: 380 }, partyMax: 3 },
        { id: 'limbo', label: 'Limbo', rates: { normal: 120, hard: 360 }, partyMax: 3 },
        { id: 'baldrix', label: 'Baldrix', rates: { normal: 150, hard: 450 }, partyMax: 3 },
        { id: 'jupiter', label: 'Jupiter', rates: { normal: 160, hard: 500 }, partyMax: 3 }
    ]
});
