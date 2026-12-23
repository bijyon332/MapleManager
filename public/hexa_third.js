// 3rd HEXA Skill Node (KMS 1.2.417 on 2026-07-23, GMS v.273 on 2026-12-16).
//
// hexa_data.js (from gms-upgrade-tracker) carries the node itself for every class
// since the source's 2026-12-19 update: name, Final Damage and icon. This file
// keeps what the source does not publish, and runs after hexa_data.js:
//   - the cost table HEXA_COST.skill3 (the source uses the same numbers);
//   - a fallback node (Skill Node slot 2, no Final Damage) for any class the
//     source lacks it for. It stays out of the FD and the order until the
//     source has a value; the GMS side does not borrow the KMS data
//     (GMS版と KMS版は別管理, bi 2026-12-23).
//
// Cost: KMS values, cumulative to reach each level (index 0..30).
//   Per-level table: Orange Mushroom "KMS ver. 1.2.417 – 3rd HEXA Skill Core"
//   (orangemushroom.net/2026/07/31/...), the same table on MapleStory Wiki
//   (HEXA Matrix, "3rd Skill Node") and the KMS fixture of jini520/maple-routine
//   (sourced from namu.wiki HEXA 매트릭스). Total Lv0→30: 117 Sol Erda, 3,442 fragments.
//
// Names: GMS v.273 names (GMS_SKILL below). A class missing there shows
// "3rd Skill Core".
//
// Icons (fallback only): KMS skill icons from the Nexon Open API static path
// (open.api.nexon.com/static/maplestory/skill/icon/<code>, code = skill id
// encoded), saved under assets/hexa_icons/kms3rd/<classId>.png.

(function () {
    if (typeof HEXA_COST === 'undefined' || typeof HEXA_CLASS_SKILLS === 'undefined') return;

    // Per-level cost (Lv.n-1 → Lv.n), n = 1..30.
    const STEP_ERDA = [7, 1, 1, 1, 1, 2, 2, 2, 2, 8, 2, 2, 3, 3, 3, 3, 3, 3, 3, 12, 4, 4, 4, 4, 4, 4, 5, 5, 5, 14];
    const STEP_FRAG = [140, 21, 26, 30, 34, 38, 43, 47, 51, 142, 62, 69, 77, 83, 91, 98, 105, 112, 120, 252, 128, 136, 145, 152, 161, 168, 177, 184, 193, 357];
    const cumulative = steps => steps.reduce((acc, v) => { acc.push(acc[acc.length - 1] + v); return acc; }, [0]);
    HEXA_COST.skill3 = { frag: cumulative(STEP_FRAG), erda: cumulative(STEP_ERDA) };

    // classId -> KMS skill name (unofficial English, as in the Journal column
    // 「3次HEXAスキルの歴史」). Only says which classes have an icon file now.
    const KMS_SKILL = {
        hero: 'Rage Explosion', paladin: 'Divine Convergence', darkknight: 'Darkness of Grace',
        archmagefp: 'Infernal Wave', archmageil: 'Subzero Fulmination', bishop: 'Angels Pledge',
        bowmaster: 'Eye of Aquila', marksman: 'Lethal Punisher', pathfinder: 'Material Burst',
        nightlord: 'Shadow Ritual', shadower: 'Void Trance', dualblade: 'Dark Shadow Slash',
        buccaneer: 'Neptunus Advent', corsair: 'Aerial Bombardment', cannoneer: 'Mega Cannon Bombard',
        mihile: 'Radiance of Valor', dawnwarrior: 'Celestial Cleave', blazewizard: 'Ignis Requiem',
        windarcher: "Sylph's Breath", nightwalker: 'Singularity Throw', thunderbreaker: 'Sea Emperor Smash',
        aran: 'Maha Unleashed', evan: 'Dragon Soar / Vertical Finisher', luminous: 'Absolute Space',
        mercedes: 'Varian Surge', phantom: 'Fleche Retour', shade: 'Tempest of Love',
        blaster: 'Overheat Punch', battlemage: 'Mortis Edge', wildhunter: 'Resonance: Wild Pierce',
        xenon: 'Rail Gun Cannonade', mechanic: 'Buster Station', demonslayer: 'Wrath of Satan',
        demonavenger: 'Rabid Carnage', kaiser: 'Draconic Extinction', kain: 'Strike Impact / Phantom Requiem',
        cadena: 'Chain Arts: Torrent', angelicbuster: 'Popping Heart', zero: 'Time Authority',
        kinesis: 'Gravity Object', adele: 'Aether Ruefe', illium: 'Glory Wings: Splendor',
        khali: 'Hex: Dune Burst', ark: 'Primal Torrent', ren: 'Thousandfold Slash',
        lara: 'Embracing Breath', hoyoung: 'Four Perils Taotie',
    };

    // GMS skill names (v.273, 2026-12-16; list from bi). Several skills in one
    // node are joined with " / ", as hexa_data.js does for the other nodes.
    // Corsair is written as Nexon's page has it ("Tern the Tide"); recheck once
    // the GMS v.273 data is out.
    const GMS_SKILL = {
        hero: 'Exquisite Wrath', darkknight: "Darkness's Grace / Darkness's Grace: Evil Eye of Devastation",
        paladin: 'Divine Convergence', archmageil: 'Subzero Flash', archmagefp: 'Infernal Wave',
        bishop: 'Vow of Angels', bowmaster: 'Eye of Aquila', marksman: 'Lethal Barrage / Lethal Burst',
        pathfinder: 'Quintessence Burst / Ancient Burst', nightlord: 'Shadow Ritual',
        shadower: 'Silent Void / Assassinate: Annihilation / Pulverize: Annihilation', dualblade: 'Whirlwind of Steel',
        corsair: 'Tern the Tide', buccaneer: 'Advent of Scylla', cannoneer: 'Bombastic Bombard',
        mihile: 'Radiant Valor', dawnwarrior: 'Celestial Cleave', blazewizard: 'Ignis Requiem',
        windarcher: 'Sylvan Breath', nightwalker: 'Umbral Throw', thunderbreaker: 'Sea Emperor Smash',
        aran: 'Maha Unleashed / Beyond Blade Absolute / Final Beyond Blade Absolute', luminous: 'Absolute Gravity',
        evan: 'Dragon Soar / Vertical Plummet / Return Soar', mercedes: 'Glory of Belit / Stampede of Belit',
        phantom: 'Fleche Retour', shade: 'Loving Downpour', blaster: 'Overheat Punch', battlemage: 'Mortis Edge',
        wildhunter: 'Resonance: Wild Pierce', mechanic: 'Barrage Base', xenon: 'Railgun Cannonade',
        demonslayer: 'Underworld Wrath', demonavenger: 'Total Carnage', kaiser: 'Draconic Devastation',
        angelicbuster: 'Hearts in Harmony',
        kain: '[Possess] Strike Impact / HEXA [Possess] Strike Arrow / [Execute] Phantom Requiem / HEXA [Execute] Phantom Requiem',
        cadena: 'Chain Arts: Cyclone', zero: "Time's Dominion", adele: 'Aether Torrent', illium: 'Brilliant Wingbeat',
        khali: 'Hex: Dune Burst', ark: 'Primal Tide', ren: 'Rising Azure Dragon: Creation Asunder',
        lara: 'Harmonious Rhythm', hoyoung: 'Sage: Taotie the Peril Unleashed', kinesis: 'Gravitation',
        hayato: 'Misty Echo', kanna: 'Order: Fly Heavenly Arrow', lynn: 'Tooth and Claw',
        moxuan: 'Supreme Divine Assault / Divine Art: Sky-Shattering Strike',
    };

    // Sia and Erel Light level through Erda Link, not the HEXA Matrix.
    const SKIP = new Set(['sia', 'erellight']);

    for (const cls of HEXA_CLASS_SKILLS) {
        if (SKIP.has(cls.id)) continue;
        if (cls.skills.some(s => s.tier === 'skillNodes' && s.slot === 2)) continue;
        cls.skills.push({
            key: 'skill3', type: 'third', tier: 'skillNodes', slot: 2,
            name: GMS_SKILL[cls.id] || '3rd Skill Core', fd: 0, c: -1, icon: null,
            iconSrc: KMS_SKILL[cls.id] ? 'assets/hexa_icons/kms3rd/' + cls.id + '.png' : null,
        });
    }
})();
