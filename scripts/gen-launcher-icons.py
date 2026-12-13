#!/usr/bin/env python3
"""生成「每日一盘」应用图标（零外链、可复跑）。

设计 = 运算门迷宫：圆角棋盘 + 折线节点路径 + 末端箭头 + 中心值圆点。
M3 primary #6750A4 背景 / #FDF7FF 前景，与 widget 的 values/colors.xml 同源。
输出：
  mipmap-{mdpi..xxxhdpi}/ic_launcher.png          legacy 方形
  mipmap-{mdpi..xxxhdpi}/ic_launcher_round.png    legacy 圆形
  mipmap-{mdpi..xxxhdpi}/ic_launcher_foreground.png  adaptive 前景（108dp 基准）
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw
import math

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
BG = (103, 80, 164, 255)        # #6750A4  M3 primary
FG = (253, 247, 255, 255)       # #FDF7FF  surface
SS = 4                           # 超采样倍率

LAST_ARROW = None          # --check 用：最近一次生成的箭头三角几何

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
LEGACY = 48                      # mdpi 48dp
ADAPTIVE = 108                   # adaptive foreground 108dp


def rr(d, box, r, **kw):
    d.rounded_rectangle(box, radius=r, **kw)


def motif(size, pad_ratio=0.0):
    """在 size×size 透明画布上画前景图形，图形占中心约 62%（adaptive 安全区）。"""
    S = size * SS
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = S / 2
    k = S * (0.62 + pad_ratio)          # 图形外接尺寸
    x0, y0, x1, y1 = c-k/2, c-k/2, c+k/2, c+k/2
    line = max(2, int(S * 0.052))
    r = k * 0.22

    # 棋盘圆角外框
    rr(d, (x0, y0, x1, y1), r, outline=FG, width=line)
    # 内部折线路径上的三个节点（左下 → 中 → 右上），末端箭头
    p1 = (c-k*0.30, c+k*0.24)
    p2 = (c-k*0.02, c-k*0.06)
    tip = (c+k*0.30, c-k*0.28)
    ang = math.atan2(tip[1]-p2[1], tip[0]-p2[0])
    ux, uy = math.cos(ang), math.sin(ang)
    nx, ny = -uy, ux
    L = S*0.115                      # 箭头长度
    half = S*0.052                   # 底边半宽 ≈ 线宽，保证盖住线帽

    # 折线只画到箭头底盘内部，避免 butt 线帽从三角里戳出方块
    stem = (tip[0]-L*0.62*ux, tip[1]-L*0.62*uy)
    d.line([p1, p2, stem], fill=FG, width=line, joint='curve')
    # 实心等腰三角箭头：尖点干净，不再是两条粗线交汇的平顶
    base_c = (tip[0]-L*0.95*ux, tip[1]-L*0.95*uy)
    tri = [tip,
           (base_c[0]+half*nx, base_c[1]+half*ny),
           (base_c[0]-half*nx, base_c[1]-half*ny)]
    d.polygon(tri, fill=FG)
    global LAST_ARROW
    LAST_ARROW = dict(tip=tip, tri=tri, ang=ang, half=half, L=L, S=S)
    for (px, py) in (p1,):
        rad = S*0.055
        d.ellipse((px-rad, py-rad, px+rad, py+rad), fill=FG)
    # 中心「携带的值」圆点：紫底挖空 + 白描边，与路径形成节点感
    rad = S*0.085
    d.ellipse((c-rad, c-rad, c+rad, c+rad), fill=BG, outline=FG, width=max(2, int(S*0.026)))
    return im.resize((size, size), Image.LANCZOS)


def legacy(size, round_=False):
    S = size * SS
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if round_:
        d.ellipse((0, 0, S, S), fill=BG)
    else:
        rr(d, (0, 0, S, S), S*0.22, fill=BG)
    fg = motif(int(size*1.58)).resize((S, S), Image.LANCZOS)
    im.alpha_composite(fg)
    if round_:                       # 圆形裁切
        mask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, S, S), fill=255)
        im.putalpha(Image.composite(im.getchannel('A'), Image.new('L', (S, S), 0), mask))
    return im.resize((size, size), Image.LANCZOS)


def main(check=False):
    for name, scale in DENS.items():
        out = RES / f'mipmap-{name}'
        out.mkdir(parents=True, exist_ok=True)
        ls, fs = int(LEGACY*scale), int(ADAPTIVE*scale)
        targets = [
            ('ic_launcher.png', legacy(ls)),
            ('ic_launcher_round.png', legacy(ls, True)),
            ('ic_launcher_foreground.png', motif(fs)),
        ]
        for fn, img in targets:
            f = out / fn
            if check:
                if not f.exists(): raise SystemExit(f'  ✗ 缺失 {f}')
                old = Image.open(f).convert('RGBA')
                if old.size != img.size: raise SystemExit(f'  ✗ 尺寸不符 {f}')
                # 纯 PIL 组合通道阈值成前景掩码（CI 只装 pillow，不用 numpy）
                r, g, b, al = old.split()
                def over(ch, th): return ch.point(lambda v: 255 if v > th else 0)
                white = ImageChops.multiply(ImageChops.multiply(
                    over(r, 230), over(g, 230)), ImageChops.multiply(over(b, 230), over(al, 128)))
                bb = white.getbbox()
                if bb is None: raise SystemExit(f'  ✗ 无前景 {f}')
                l, t, rr, bo = bb; W, H = old.size
                if l == 0 or t == 0 or rr == W or bo == H:
                    raise SystemExit(f'  ✗ 前景贴边（会被遮罩裁切）{f}')
                if fn == 'ic_launcher_foreground.png':
                    # adaptive 108dp 前景的中心 72dp (=66.7%) 是保底可见区
                    lo, lim = W/6, W*5/6
                    if l < lo or rr > lim or t < lo or bo > lim:
                        raise SystemExit(f'  ✗ 超出 adaptive 安全区 {f}')
                    # 前景 bbox 必须居中对称，防止图形跑偏后被遮罩切掉一角
                    if abs((l + rr) / 2 - W/2) > max(2, W*0.012):
                        raise SystemExit(f'  ✗ 前景水平不居中 {f}')
                    if abs((t + bo) / 2 - H/2) > max(2, H*0.012):
                        raise SystemExit(f'  ✗ 前景垂直不居中 {f}')
            else:
                img.save(f)
        print(f'  {name}: {ls}px / foreground {fs}px')
    if check and LAST_ARROW is not None:
        a = LAST_ARROW
        ux, uy = math.cos(a['ang']), math.sin(a['ang'])
        dots = [t[0]*ux + t[1]*uy for t in a['tri']]
        if max(dots) - dots[0] > 1e-6:
            raise SystemExit('  ✗ 箭头尖不是沿路径方向的最前点')
        base = abs(a['tri'][1][0]*(-uy) + a['tri'][1][1]*ux
                   - (a['tri'][2][0]*(-uy) + a['tri'][2][1]*ux))
        if abs(base - 2*a['half']) > 1e-6:
            raise SystemExit('  ✗ 箭头三角底边宽度异常')
        # 叉积 != 0：三个顶点不共线（真三角，而非两条粗线拼出的 V）
        (x1,y1),(x2,y2),(x3,y3) = a['tri']
        cross = (x2-x1)*(y3-y1) - (y2-y1)*(x3-x1)
        if abs(cross) < a['S']**2 * 1e-5:
            raise SystemExit('  ✗ 箭头三角退化')
        print('  ✓ 箭头几何：实心等腰三角 / 尖角朝前 / 底边 %.1fpx' % base)
    print('  ✓ 图标可复跑校验通过 (--check)' if check else '  ✓ 全套图标已生成')


if __name__ == '__main__':
    import sys
    main(check='--check' in sys.argv)
