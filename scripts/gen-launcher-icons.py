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
from PIL import Image, ImageDraw
import math

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
BG = (103, 80, 164, 255)        # #6750A4  M3 primary
FG = (253, 247, 255, 255)       # #FDF7FF  surface
SS = 4                           # 超采样倍率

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
    p3 = (c+k*0.30, c-k*0.28)
    d.line([p1, p2, p3], fill=FG, width=line, joint='curve')
    for (px, py) in (p1, p2):
        rad = S*0.055
        d.ellipse((px-rad, py-rad, px+rad, py+rad), fill=FG)
    # 箭头头部
    ang = math.atan2(p3[1]-p2[1], p3[0]-p2[0])
    L = S*0.115
    for s in (-1, 1):
        a = ang + math.pi + s*0.52
        d.line([p3, (p3[0]+L*math.cos(a), p3[1]+L*math.sin(a))], fill=FG, width=line)
    # 中心「携带的值」圆点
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
                if Image.open(f).size != img.size: raise SystemExit(f'  ✗ 尺寸不符 {f}')
            else:
                img.save(f)
        print(f'  {name}: {ls}px / foreground {fs}px')
    print('  ✓ 图标可复跑校验通过 (--check)' if check else '  ✓ 全套图标已生成')


if __name__ == '__main__':
    import sys
    main(check='--check' in sys.argv)
