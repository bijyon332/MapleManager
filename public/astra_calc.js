// Astra Secondary Weapon growth date calculator.
// GMS の値（v.270 パッチノート、g.nexonstatic.com の記事 42415）。
// 段階ごとに Traces of Battle（Grandis の週ボス、上限 1,000、人数割り）と
// Vestige of Erion（Grandis のデイリー＋週ボスの Vestige of Erion Coupon）の両方が要る。
// Coupon のパーティーでの分け方はパッチノートに記載がなく、痕跡と同じく人数で割る（2026-12-01 bi 決定）。
const astraCalc = createLiberationCalc({
    storageKey: 'gms-astra-growth-calc',
    titleJa: 'アストラ副武器 成長計算機',
    subtitleJa: '激戦の痕跡（Traces of Battle）とエリオンの欠片（Vestige of Erion）を集めてアストラ副武器を成長させよう',
    currencyLabel: 'Traces of Battle',
    maxHold: 1000,
    hasPass: false,
    stages: [
        { id: '1', label: 'Astra I', need: 600, fragNeed: 3000 },
        { id: '2', label: 'Astra II', need: 600, fragNeed: 3000 },
        { id: '3', label: 'Astra III', need: 800, fragNeed: 4000 }
    ],
    bosses: [
        { id: 'chosen-seren', label: 'Chosen Seren', rates: { normal: 6, hard: 15, extreme: 180 }, fragRates: { extreme: 30 }, partyMax: 6 },
        { id: 'kalos-the-guardian', label: 'Kalos the Guardian', rates: { easy: 6, normal: 30, chaos: 100, extreme: 500 }, fragRates: { extreme: 180 }, partyMax: 6 },
        { id: 'the-first-adversary', label: 'First Adversary', rates: { easy: 10, normal: 40, hard: 180, extreme: 540 }, fragRates: { hard: 30, extreme: 240 }, partyMax: 3 },
        { id: 'kaling', label: 'Kaling', rates: { easy: 20, normal: 80, hard: 240, extreme: 1440 }, fragRates: { hard: 60, extreme: 480 }, partyMax: 6 },
        { id: 'radiant-ominous-star', label: 'Malefic Star', rates: { normal: 60, hard: 240 }, fragRates: { hard: 90 }, partyMax: 3 },
        { id: 'limbo', label: 'Limbo', rates: { normal: 80, hard: 240 }, fragRates: { hard: 60 }, partyMax: 3 },
        { id: 'baldrix', label: 'Baldrix', rates: { normal: 80, hard: 240 }, fragRates: { hard: 120 }, partyMax: 3 },
        { id: 'jupiter', label: 'Jupiter', rates: { normal: 210, hard: 630 }, fragRates: { normal: 45, hard: 360 }, partyMax: 3 }
    ],
    secondaryCurrency: {
        label: 'Vestige of Erion',
        // 1日に終えた中で一番上の Grandis デイリーの分だけ入る
        dailySources: [
            { id: 'cernium', label: 'Cernium', rate: 1 },
            { id: 'arcus', label: 'Arcus', rate: 3 },
            { id: 'odium', label: 'Odium', rate: 6 },
            { id: 'dowonkyeong', label: 'Shangri-La', rate: 10 },
            { id: 'arteria', label: 'Arteria', rate: 15 },
            { id: 'carcion', label: 'Carcion', rate: 25 },
            { id: 'tallahart', label: 'Tallahart', rate: 45 },
            { id: 'geardrak', label: 'Geardock', rate: 65 }
        ]
    }
});
