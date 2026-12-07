# Quanah Tools の Enhance（潜在のゴール）用に、ブライトキューブ（KMS ブラック相当）の
# ユニーク・レジェンダリーの行ごとの確率を public/quanah_pot_rates.js に書き出す。
#   python3 -I tools/quanah_pot_rates.py <brendonmay の cubeRates.js>
# 元データ: brendonmay.github.io/cubingCalculator/cubeRates.js（KMS 公式の表、Lv120〜200）。JS は実行せず文字列として読む。
# 防具・アクセは main=STR%（メインステの代表）・all=オールステ%、武器・補助・エンブレムは main=攻撃力%・all=ボスダメ%。
import json, re, sys
t = open(sys.argv[1], encoding='utf8').read()
t = re.sub(r'^\s*//.*$', '', t, flags=re.M)
body = re.sub(r',(\s*[\]}])', r'\1', t[t.index('{'):t.rindex('}') + 1])
d = json.loads(body)['lvl120to200']
SLOTS = ['weapon', 'secondary', 'emblem', 'hat', 'top', 'overall', 'bottom', 'shoes', 'gloves', 'cape', 'shoulder', 'belt', 'ring', 'heart']
WEAPONISH = {'weapon', 'secondary', 'emblem'}
out = {}
for s in SLOTS:
    m = {'ATT %': 'main', 'Boss Damage': 'all'} if s in WEAPONISH else {'STR %': 'main', 'All Stats %': 'all'}
    out[s] = {}
    for tier in ['unique', 'legendary']:
        lines = []
        for ln in ['first_line', 'second_line', 'third_line']:
            agg = {}
            for name, val, pct in d[s]['black'][tier][ln]:
                if name in m:
                    k = (m[name], val)
                    agg[k] = agg.get(k, 0) + pct / 100
            lines.append([[k[0], k[1], round(p, 6)] for k, p in sorted(agg.items())])
        out[s][tier] = lines
js = ('// ブライトキューブ（KMS ブラック相当）のユニーク・レジェンダリーの行ごとの確率。tools/quanah_pot_rates.py で作る。\n'
      '// 出典: brendonmay.github.io/cubingCalculator/cubeRates.js（KMS 公式の表、Lv120〜200。Lv160 以上は％の値に +1 して使う）。\n'
      '// 形: 部位 → unique / legendary → [1行目, 2行目, 3行目] → [種類, 値, 確率]。\n'
      '// 種類: 防具・アクセは main=メインステ%・all=オールステ%、武器・補助・エンブレムは main=攻撃力%・all=ボスダメ%。載っていない行は 1 − 合計。\n'
      'window.QUANAH_POT_RATES = ' + json.dumps(out, separators=(',', ':')) + ';\n')
open('public/quanah_pot_rates.js', 'w').write(js)
print(len(js))
