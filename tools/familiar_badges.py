# Familiar Badges（public/familiar_badges.js）のデータとアイコンを作る。
#   python3 -I tools/familiar_badges.py fetch /tmp/famdata          … maplestory.io から GMS v.270 のデータを取る（5〜10分）
#   python3 -I tools/familiar_badges.py build /tmp/famdata public   … public/familiar_data.js と public/assets/familiar/ を作る
# 出どころ（maplestory.io の WZ ブラウザ、/api/wz/GMS/270/...）:
#   Etc/FamiliarSet.img/<バッジ>          … setName・familiarList（ファミリアID）・stats/potential（潜在のオプションコード）
#   UI/UIFamiliar.img/main/viewPage/badge/@badge/<バッジ>/{complete,progress}/normal/0 … バッジの絵（完了・未完了、96px）。
#     Etc の iconComplete は Void（40）以降に無いのでこちらを使う。maplestory.io がときどき 500 を返すので何度か取り直す
#   Character/Familiar/<ファミリアID>.img/info/MobID → String/Mob.img/<MobID>/name・Mob/<MobID>.img/info/level
#   Item/ItemOption.img/<コード>/info/string と level/1 … バッジの効果（Lv1 の値が DigitalTQ の表と一致）
#   /api/GMS/270/mob/<MobID>/icon          … ファミリアの絵（モンスターの立ち絵）
# 取得は curl（Python の urllib は maplestory.io に弾かれる）。
import json, os, sys, time, base64, subprocess, urllib.parse, concurrent.futures as cf

VER = 'GMS/270'
W = f'https://maplestory.io/api/wz/{VER}'


def curl(url, out=None, tries=4):
    for i in range(tries):
        args = ['curl', '-s', '-w', '\n%{http_code}', url] if out is None else ['curl', '-s', '-o', out, '-w', '%{http_code}', url]
        r = subprocess.run(args, capture_output=True, text=True)
        body, _, code = r.stdout.rpartition('\n') if out is None else ('', '', r.stdout.strip())
        if code == '404':
            return None
        if code == '200':
            return json.loads(body) if out is None else True
        time.sleep(1 + i)
    return None


def get(p, tries=4):
    return curl(W + '/' + urllib.parse.quote(p), tries=tries)


def val(p):
    d = get(p)
    return d.get('value') if d else None


def tree(p, depth=6):
    d = get(p)
    if d is None:
        return None
    if not d.get('children') or depth == 0:
        return d.get('value')
    return {c: tree(p + '/' + c, depth - 1) for c in d['children']}


def fetch(cache):
    os.makedirs(cache + '/icons', exist_ok=True)
    os.makedirs(cache + '/mob', exist_ok=True)

    def one(sid):
        b = f'Etc/FamiliarSet.img/{sid}'
        s = {'id': int(sid), 'name': val(b + '/setName'), 'list': [], 'stats': tree(b + '/stats')}
        for slot in sorted(get(b + '/familiarList')['children'], key=int):
            alts = get(f'{b}/familiarList/{slot}')['children']
            s['list'].append([val(f'{b}/familiarList/{slot}/{a}') for a in sorted(alts, key=int)])
        for k in ('complete', 'progress'):
            d = get(f'UI/UIFamiliar.img/main/viewPage/badge/@badge/{sid}/{k}/normal/0', tries=10)
            if d and d.get('value'):
                open(f'{cache}/icons/{sid}_{k}.png', 'wb').write(base64.b64decode(d['value']))
        return s

    with cf.ThreadPoolExecutor(6) as ex:
        sets = sorted(ex.map(one, get('Etc/FamiliarSet.img')['children']), key=lambda s: s['id'])
    json.dump(sets, open(cache + '/sets.json', 'w'), ensure_ascii=False, indent=1)

    def fam(fid):
        i = tree(f'Character/Familiar/{fid}.img/info', 2) or {}
        mob = i.get('MobID')
        r = {'id': fid, 'mob': mob}
        if mob:
            r['name'] = val(f'String/Mob.img/{mob}/name')
            r['level'] = val(f'Mob/{int(mob):07d}.img/info/level')
        return r

    fids = sorted({f for s in sets for slot in s['list'] for f in slot})
    with cf.ThreadPoolExecutor(6) as ex:
        fams = list(ex.map(fam, fids))
    json.dump(fams, open(cache + '/fams.json', 'w'), ensure_ascii=False, indent=1)

    opts = {}
    codes = sorted({v for s in sets for k, v in ((s['stats'] or {}).get('potential') or {}).items() if k != 'info'})
    for c in codes:
        k = f'{int(c):06d}'
        lv = get(f'Item/ItemOption.img/{k}/level/1')
        opts[c] = {'string': val(f'Item/ItemOption.img/{k}/info/string'),
                   'lv': {'1': {ch: val(f'Item/ItemOption.img/{k}/level/1/{ch}') for ch in (lv or {}).get('children', [])}}}
    json.dump(opts, open(cache + '/opts.json', 'w'), ensure_ascii=False, indent=1)

    mobs = sorted({f['mob'] for f in fams if f.get('mob')})
    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda m: curl(f'https://maplestory.io/api/{VER}/mob/{m}/icon', f'{cache}/mob/{m}.png'), mobs))
    print(len(sets), 'badges', len(fams), 'familiars', len(mobs), 'mobs')


def stat_text(opt):
    import re
    s, v = opt['string'], opt['lv']['1']
    s = re.sub(r'#(\w+)', lambda m: str(v.get(m.group(1), m.group(0))), s)
    return s.replace(': +', ' +').rstrip('.')


def build(cache, pub):
    from PIL import Image
    sets = json.load(open(cache + '/sets.json'))
    fams = {f['id']: f for f in json.load(open(cache + '/fams.json'))}
    opts = json.load(open(cache + '/opts.json'))
    out_b = f'{pub}/assets/familiar/badge'
    out_m = f'{pub}/assets/familiar/mob'
    os.makedirs(out_b, exist_ok=True)
    os.makedirs(out_m, exist_ok=True)

    used = {}
    badges = []
    for s in sets:
        pot = (s['stats'] or {}).get('potential') or {}
        stats = [stat_text(opts[str(pot[k])]) for k in sorted((k for k in pot if k != 'info'), key=int)]
        ids = [f for slot in s['list'] for f in slot[:1]]   # GMS v.270 は1枠1体（別候補のある枠はない）
        ids.sort(key=lambda f: (fams[f].get('level') or 0, f))
        for f in ids:
            used[f] = fams[f]
        badges.append({'id': s['id'], 'name': s['name'], 'stats': stats, 'fams': ids})
        for src, dst in (('complete', f'{s["id"]}.webp'), ('progress', f'{s["id"]}_off.webp')):
            im = Image.open(f'{cache}/icons/{s["id"]}_{src}.png')
            im.thumbnail((80, 80), Image.LANCZOS)   # 画面では 40px
            im.save(f'{out_b}/{dst}', quality=90, method=6)

    # 絵は 80px の枠に収まるよう縮める（画面では 40px で出す）。大きなボスの絵でも軽くするため
    for f in used.values():
        im = Image.open(f'{cache}/mob/{f["mob"]}.png').convert('RGBA')
        bb = im.getbbox()
        if bb:
            im = im.crop(bb)
        im.thumbnail((80, 80), Image.LANCZOS)
        im.save(f'{out_m}/{f["mob"]}.webp', quality=90, method=6)

    fam_js = {str(f['id']): [f['name'].replace('[*]', '').strip(), f.get('level') or 0, f['mob']] for f in sorted(used.values(), key=lambda x: x['id'])}
    lines = [
        '// Familiar Badges のデータ。tools/familiar_badges.py で GMS v.270 のクライアントデータ（maplestory.io）から作る。手で直さない。',
        '// FAMILIAR_BADGES: [{ id, name, stats: [効果（Lv1 の値）], fams: [ファミリアID（モンスターの Lv 順）] }]',
        '// FAMILIARS: { ファミリアID: [名前, モンスターの Lv, MobID（絵は assets/familiar/mob/<MobID>.webp）] }',
        'const FAMILIAR_BADGES = [',
        *[f'    {json.dumps(b, ensure_ascii=False)},' for b in badges],
        '];',
        'const FAMILIARS = {',
        *[f'    {k}: {json.dumps(v, ensure_ascii=False)},' for k, v in fam_js.items()],
        '};',
        '',
    ]
    open(f'{pub}/familiar_data.js', 'w').write('\n'.join(lines))
    print(len(badges), 'badges', len(fam_js), 'familiars')


if __name__ == '__main__':
    if sys.argv[1] == 'fetch':
        fetch(sys.argv[2])
    else:
        build(sys.argv[2], sys.argv[3])
