# Quanah Tools の Maps（public/quanah_maps.js）で、スキル範囲がモンスターに当たるかを見るためのデータを作る。
# Quanah の狩場画像（maplemaps.net の original_fh_hb）から、モンスターの当たり判定（ミント色の四角）を拾う。
# 1) 4辺のそろった四角から、そのマップの四角の大きさ（モンスターの種類ごと）を決める
# 2) その大きさの四角の周りにミント色（下の辺は足場の赤線も可）がどれだけ乗っているかで、全部の位置を探す
import sys, json
from collections import Counter
from PIL import Image
import numpy as np
def runs(row, minlen=24, gap=4):
    xs = np.flatnonzero(row); out = []
    if not len(xs): return out
    s = p = xs[0]
    for x in xs[1:]:
        if x - p > gap + 1:
            if p - s + 1 >= minlen: out.append((s, p))
            s = x
        p = x
    if p - s + 1 >= minlen: out.append((s, p))
    return out
def rough(path):
    a = np.array(Image.open(path).convert('RGB')).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = (g >= 180) & (g - r >= 90) & (b >= 120) & (g >= b - 30)
    red = (r >= 150) & (r - g >= 70) & (r - b >= 40)
    H, W = m.shape
    segs = []
    for y in range(H):
        for x0, x1 in runs(m[y]): segs.append((y, x0, x1))
    # 2px の線は2行に出るので、すぐ下の同じ線はまとめる
    segs.sort(); merged = []
    for s in segs:
        if merged and s[0] - merged[-1][0] <= 2 and abs(s[1] - merged[-1][1]) <= 3 and abs(s[2] - merged[-1][2]) <= 3: continue
        merged.append(s)
    def vcov(x, y0, y1):
        col = m[y0:y1, max(0, x - 2):x + 3].any(1); return col.mean() if len(col) else 0
    out = []
    used = set()
    for i, (y, x0, x1) in enumerate(merged):
        if i in used or x1 - x0 > 600: continue
        # 下の辺: 同じ幅の線が下にあればそれ、なければ足場の赤線（下の辺が隠れている）
        bot = None
        for j in range(i + 1, len(merged)):
            y2, a0, a1 = merged[j]
            if y2 - y > 600: break
            if y2 - y >= 24 and abs(a0 - x0) <= 4 and abs(a1 - x1) <= 4: bot = (y2, j); break
        if bot is None:
            cx = (x0 + x1) // 2
            for yy in range(y + 24, min(H, y + 600)):
                if red[yy, x0 + 3:x1 - 2].mean() > 0.6: bot = (yy, None); break
        if bot is None: continue
        y2 = bot[0]
        if min(vcov(x0, y + 3, y2 - 2), vcov(x1, y + 3, y2 - 2)) < 0.45: continue
        if bot[1] is not None: used.add(bot[1])
        out.append([int(x0), int(y), int(x1 - x0 + 1), int(y2 - y + 1)])
    return out
def find(path):
    a = np.array(Image.open(path).convert('RGB')).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = (g >= 170) & (g - r >= 60) & (b >= 120) & (g >= b - 40)
    red = (r >= 150) & (r - g >= 70) & (r - b >= 40)
    H, W = m.shape
    # 線の太さ・位置のずれを1px 許す
    mh = m.copy(); mh[1:] |= m[:-1]; mh[:-1] |= m[1:]
    mv = m.copy(); mv[:, 1:] |= m[:, :-1]; mv[:, :-1] |= m[:, 1:]
    bh = mh | red | np.roll(red, 1, 0) | np.roll(red, -1, 0)
    ch = np.pad(mh.cumsum(1), ((0, 0), (1, 0))); cb = np.pad(bh.cumsum(1), ((0, 0), (1, 0)))
    cv = np.pad(mv.cumsum(0), ((1, 0), (0, 0)))
    sizes = Counter((round(w / 2) * 2, round(h / 2) * 2) for x, y, w, h in rough(path))
    out = []; U = np.zeros_like(m); TH = 0.4
    for (w, h), n in sizes.most_common(4):
        if n < 2: continue
        ys = np.arange(0, H - h); xs = np.arange(0, W - w)
        T = ch[ys][:, xs + w] - ch[ys][:, xs]
        B = cb[ys + h - 1][:, xs + w] - cb[ys + h - 1][:, xs]
        L = cv[ys + h][:, xs] - cv[ys][:, xs]
        R = cv[ys + h][:, xs + w - 1] - cv[ys][:, xs + w - 1]
        S = (T + B + L + R) / (2 * w + 2 * h)
        S = np.where(np.minimum(T, B) / w > 0.15, S, 0) * np.where(np.minimum(L, R) / h > 0.15, 1, 0)
        cand = np.argwhere(S >= TH)
        order = np.argsort(-S[cand[:, 0], cand[:, 1]])
        for k in order:
            y, x = cand[k]
            # すでに拾った四角の線は数えない（隣り合う四角の線を借りた偽物を消す）
            t = (mh[y, x:x + w] & ~U[y, x:x + w]).sum()
            bb = (bh[y + h - 1, x:x + w] & ~(U[y + h - 1, x:x + w] & ~red[y + h - 1, x:x + w])).sum()
            l = (mv[y:y + h, x] & ~U[y:y + h, x]).sum(); rr = (mv[y:y + h, x + w - 1] & ~U[y:y + h, x + w - 1]).sum()
            if min(t, bb) / w <= 0.15 or min(l, rr) / h <= 0.15 or (t + bb + l + rr) / (2 * w + 2 * h) < TH: continue
            out.append([int(x), int(y), int(w), int(h)])
            for yy in (y, y + h - 1): U[max(0, yy - 2):yy + 3, x:x + w] = True
            for xx in (x, x + w - 1): U[y:y + h, max(0, xx - 2):xx + 3] = True
    return sorted(out, key=lambda o: (o[1], o[0]))
if __name__ == '__main__':
    # python3 tools/quanah_maps_mobs.py public/quanah_maps_mobs.js public/assets/quanah/maps/*.webp
    res = {}
    for p in sys.argv[2:]:
        k = p.rsplit('/', 1)[1].split('.')[0]; res[k] = find(p); print(k, len(res[k]), Counter((o[2], o[3]) for o in res[k]).most_common(), file=sys.stderr)
    js = '// tools/quanah_maps_mobs.py で作ったデータ（Quanah Maps のモンスターの当たり判定）。マップID → [x, y, w, h]（ゲームの px）\n'
    js += 'window.QUANAH_MAP_MOBS = {\n' + ''.join(f'  "{k}": {json.dumps(v, separators=(",", ":"))},\n' for k, v in res.items()) + '};\n'
    open(sys.argv[1], 'w').write(js)
