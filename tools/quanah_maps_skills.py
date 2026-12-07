# Quanah Tools の Maps（public/quanah_maps.js）のスキル範囲データとアイコンを作る。
#   python3 tools/quanah_maps_skills.py public/assets/quanah/skills public/quanah_maps_skills.js
# エルダファウンテン（400001064）の範囲は maplestory.io の /api/wz/GMS/270/Skill/40000.img/skill/400001064/summon/attack1/info/range。
# 入力: /tmp/dl/msio/*.json = maplestory.io の GMS v.270 のスキルブック（/api/GMS/270/job/<職ID>/skillbook）と
#       個別スキル（/api/GMS/270/job/skill/<スキルID>）を保存したもの。/tmp/dl/mb/icons/*.webp = maplebuild.kr の Skillicon。
# GMS の職は lt/rb から [w, h, 前, 足元から下] を出す。レテ（GMS v.272〜で maplestory.io に未収録）とエヴァン（取得に失敗）は maplebuild.kr の値（KMS）。
import json, base64, re, os, sys, glob, io
from PIL import Image
OUT_ICON = sys.argv[1]; OUT_JS = sys.argv[2]
os.makedirs(OUT_ICON, exist_ok=True)
SK = {}
for f in glob.glob('/tmp/dl/msio/*.json'):
    if os.path.getsize(f) < 2000: continue
    try: d = json.load(open(f))
    except Exception: continue
    lst = d.get('skills') if isinstance(d, dict) and 'skills' in d else [d]
    for s in lst:
        if isinstance(s, dict) and s.get('id') is not None: SK.setdefault(int(s['id']), s)
def pt(v):
    m = re.search(r'X=(-?\d+), Y=(-?\d+)', v); return int(m.group(1)), int(m.group(2))
def box(sid, which=''):
    p = SK[sid]['properties']; lt = pt(p['lt' + which]); rb = pt(p['rb' + which])
    return [rb[0] - lt[0], rb[1] - lt[1], -lt[0], rb[1]]
def icon_gms(sid, key):
    b = SK[sid].get('icon')
    if not b: return None
    Image.open(io.BytesIO(base64.b64decode(b))).save(f'{OUT_ICON}/{key}.png'); return f'{key}.png'
def icon_mb(name, key):
    Image.open(f'/tmp/dl/mb/icons/{name}.webp').save(f'{OUT_ICON}/{key}.png'); return f'{key}.png'
G = lambda key, name, b, v, **kw: dict(key=key, name=name, b=b, v=v, **kw)
JOBS = [
  ('lethe', 'Lethe', 'maplebuild', None),
  ('hero', 'Hero', 'gms', [G('ragingBlow', 'Raging Blow', 1120017, 1141001), G('puncture', 'Puncture', 1121015, 1141008),
      G('risingRage', 'Rising Rage', 1121052, 1141002), G('worldreaver', 'Worldreaver', 400011027, 400011027)]),
  ('bishop', 'Bishop', 'gms', [G('bigBang', 'Big Bang', 2321001, 2341003), G('genesis', 'Genesis', 2321008, 2341009),
      G('heavensDoor', "Heaven's Door", 2321052, 2341011), G('angelicWrath', 'Angelic Wrath', 2301010, 2341007),
      G('fountain', 'Fountain of Vengeance', 2311014, 2311014), G('triumphFeather', 'Triumph Feather', 2311017, 2341005, search=True)]),
  ('evan', 'Evan', 'maplebuild', None),
  ('angelicbuster', 'Angelic Buster', 'gms', [G('trinity', 'Trinity', 65121101, 65141000), G('celestialRoar', 'Celestial Roar', 65121100, 65141006),
      G('finaleRibbon', 'Finale Ribbon', 65121002, 65121002), G('supernova', 'Supreme Supernova', 65121052, 65141005),
      G('soulSeeker', 'Soul Seeker', 65111100, 65141001, search=True)]),
  ('lynn', 'Lynn', 'gms', [G('strike', 'Strike', 172121000, 172141000), G('roar', 'Roar', 172121001, 172121001),
      G('whirlwind', 'Whirlwind', 172121004, 172121004), G('sneakAttack', 'Sneak Attack', 172111007, 172141002),
      G('raid', 'Raid', 172121041, 172141003), G('peck', 'Peck', 172121003, 172141004, search=True)]),
  ('hayato', 'Hayato', 'gms', [G('mistSlash', '[Shinsoku] Mist Slash IV', 41121000, 41141000), G('afterimage', '[Shinsoku] Afterimage Slash', 41121002, 41141001),
      G('crescent', '[Shinsoku] Crescent Moon Cut', 41111003, 41141004), G('darkMoon', '[Battou] Dark Moon Cut', 41111002, 41141006),
      G('fullMoon', "[Battou] Full Moon's Rage", 41121006, 41141008), G('silentArc', '[Shinsoku] Silent Arc', 41121052, 41141005)]),
  ('erellight', 'Erel Light', 'gms', [G('spearOfLugh', 'Spear of Lugh', 181121000, 181141000), G('furyOfRoan', 'Fury of Roan', 181121004, 181141002),
      G('stingOfRoan', 'Sting of Roan', 181121001, 181141004), G('impulse', 'Impulse of Chulainn', 181121041, 181121041),
      G('stellarStrike', 'Stellar Strike', None, 181141001), G('sentinel', 'Shining Sentinel', 181121003, 181121003)]),
]
# maplebuild.kr skills.js の値 [w, h, offsetX, offsetY]（offsetX 省略は左右対称）
MB = {
  'lethe': [('majeure', 'Majeure', [470, 270, 420, 80], [510, 270, 460, 80], 'lethe_impel', 'lethe_impelVI'),
            ('advance', 'Edict: Dread Advance', [430, 410, 350, 90], [460, 430, 380, 90], 'lethe_templarArts', 'lethe_templarArtsVI'),
            ('rampage', 'Edict: Rampage', [480, 330, 400, 80], [520, 350, 440, 80], 'lethe_rampage', 'lethe_rampageVI'),
            ('knight', 'Beckon: Dread Knight', [800, 500, 400, 250], [800, 500, 400, 250], 'lethe_templar', 'lethe_templarVI'),
            ('vargr', 'Beckon: Vargr', [1150, 500, 575, 250], [1150, 500, 575, 250], 'lethe_vargar', 'lethe_vargarVI'),
            ('felstorm', 'Edict: Fel Storm', [1480, 1010, 740, 485], [1480, 1010, 740, 485], 'lethe_felStorm', 'lethe_felStormVI')],
  'evan': [('manaBurst', 'Mana Burst', [367, 221, 365, 66], [540, 310, 500, 70], 'circleOfMana', 'circleOfManaVI'),
           ('windFlash', 'Wind Flash', [1000, 600, 500, 150], [1000, 600, 500, 150], 'swiftOfWind', 'swiftOfWindVI'),
           ('thunderFlash', 'Thunder Flash', [610, 535, 680, 110], [650, 535, 700, 110], 'swiftOfThunder', 'swiftOfThunderVI'),
           ('dragonBreath', 'Dragon Breath', [642, 242, 641, 33], [655, 260, 645, 40], 'dragonBreath', 'dragonBreathVI'),
           ('earthBreath', 'Earth Breath', [689, 626, 650, 292], [690, 640, 650, 300], 'breathOfEarth', 'breathOfEarthVI'),
           ('darkFog', 'Dark Fog', [800, 600, 400, 0], [800, 600, 400, 0], 'darkFog', 'darkFog')],
}
out = []
for jid, jname, src, sk in JOBS:
    skills = []
    if src == 'maplebuild':
        for key, name, b, v, ib, iv in MB[jid]:
            skills.append(dict(id=key, name=name, base=b, vi=v, icon=icon_mb(ib, f'{jid}-{key}'), iconVi=icon_mb(iv, f'{jid}-{key}-vi') if iv != ib else None))
    else:
        for g in sk:
            e = dict(id=g['key'], name=g['name'], base=box(g['b']) if g['b'] else None, vi=box(g['v']))
            e['icon'] = icon_gms(g['b'] or g['v'], f"{jid}-{g['key']}")
            if g['v'] != g['b'] and g['b']:
                e['iconVi'] = icon_gms(g['v'], f"{jid}-{g['key']}-vi")
            if g.get('search'): e['search'] = True
            skills.append(e)
    out.append(dict(id=jid, name=jname, src=src, skills=skills))
# ソル ヤヌス
icon_gms(500001002, 'common-janusDawn'); icon_gms(500001001, 'common-janusDusk'); icon_gms(400001064, 'common-erdaFountain')
common = [dict(id='janusDawn', name='Sol Janus: Dawn', icon='common-janusDawn.png', tiers=[['Lv 1〜9', [560, 560, 280, 145]], ['Lv 10〜19', [510, 510, 255, 120]], ['Lv 20〜30', [470, 470, 235, 100]]]),
          dict(id='janusDusk', name='Sol Janus: Dusk', icon='common-janusDusk.png', base=box(500001001, '2'), vi=box(500001001, '2')),
          # エルダファウンテン（5次の共通）: 範囲は召喚物の攻撃 summon/attack1/info/range（lt -290,-350 rb 290,120）。スキルブックの API には出ないので WZ の値を直接書く
          dict(id='erdaFountain', name='Erda Fountain', icon='common-erdaFountain.png', base=[580, 470, 290, 120], vi=[580, 470, 290, 120])]
js = '// tools/ で作ったデータ（Quanah Maps のスキル範囲）。[w, h, 前, 足元から下]（左向き、ゲームの px）\n'
def jl(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':'))
js += 'window.QUANAH_MAP_SKILLS = {\n  jobs: [\n'
for j in out:
    js += f"    {{ id: {jl(j['id'])}, name: {jl(j['name'])}, src: {jl(j['src'])}, skills: [\n"
    js += ''.join(f'      {jl(s)},\n' for s in j['skills']) + '    ] },\n'
js += '  ],\n  common: [\n' + ''.join(f'    {jl(c)},\n' for c in common) + '  ],\n};\n'
open(OUT_JS, 'w').write(js)
for j in out: print(j['id'], [(s['id'], s['base'], s['vi']) for s in j['skills']])
print(common)
