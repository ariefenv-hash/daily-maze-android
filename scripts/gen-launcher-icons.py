#!/usr/bin/env python3
"""生成「每日一盘」应用图标（方案 D · 最短解轨迹）。

设计 = 无棋盘框的一条阶梯折线（4 段 = par 语义）+ 起点值 token「5」
+ 拐点节点圆 + 末端虚线终点环 + 底部三道步数刻度。
不画 24 门盘面，只讲「带着值走最短步数到目标」这一件事。

M3 primary #6750A4 背景 / #FDF7FF 前景，与 widget 的 values/colors.xml 同源。
输出：
  mipmap-{mdpi..xxxhdpi}/ic_launcher.png          legacy 方形
  mipmap-{mdpi..xxxhdpi}/ic_launcher_round.png    legacy 圆形
  mipmap-{mdpi..xxxhdpi}/ic_launcher_foreground.png  adaptive 前景（108dp 基准）

依赖仅 Pillow。生成时需要一个系统 bold 字体画 token 里的「5」；
CI 只跑 --check（不重新渲染），因此不对 runner 提字体要求。
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont
import math

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
BG = (103, 80, 164, 255)        # #6750A4  M3 primary
FG = (253, 247, 255, 255)       # #FDF7FF  surface
CONTAINER = (234, 221, 255, 255)  # #EADDFF  primary-container（次级刻度）
SS = 4                           # 超采样倍率

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
LEGACY = 48                      # mdpi 48dp
ADAPTIVE = 108                   # adaptive foreground 108dp

# ── 方案 D 几何常量（归一化 1000×1000 坐标系，中心 500）─────────────
# adaptive 108dp 前景的中心 72dp (=66.7%) 是保底可见区 → 归一化 [167, 833]
SCHEME = dict(
    path=[(250, 720), (250, 500), (500, 500), (500, 270), (660, 270)],
    path_w=40,
    joint_r=26,
    token=(190, 660, 310, 780, 34),      # 左 上 右 下 圆角
    token_text=(250, 720, '5', 92),      # 中心 x y 内容 字号
    goal=(735, 270, 86, 20, 18),         # 环心 x y 半径 段数 段宽
    par=[(365, 810), (500, 810), (635, 810)],
    par_r=12,
)
SAFE_LO, SAFE_HI = 1000/6, 1000*5/6      # 166.67 / 833.33

FONT_CANDIDATES = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
]


def rr(d, box, r, **kw):
    d.rounded_rectangle(box, radius=r, **kw)


def bold_font(px):
    for f in FONT_CANDIDATES:
        if Path(f).exists():
            return ImageFont.truetype(f, max(1, int(px)))
    return ImageFont.load_default()


def motif(size):
    """在 size×size 透明画布上画前景图形；坐标由 SCHEME 的 1000 系等比映射。"""
    S = size * SS
    u = S / 1000
    P = lambda x, y: (x*u, y*u)
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # 1) 最短解轨迹：4 段阶梯，圆角关节
    d.line([P(*p) for p in SCHEME['path']], fill=FG,
           width=int(SCHEME['path_w']*u), joint='curve')
    for x, y in SCHEME['path'][1:-1]:
        r = SCHEME['joint_r']*u
        d.ellipse(((x*u-r), (y*u-r), (x*u+r), (y*u+r)), fill=FG)

    # 2) 起点值 token：全场唯一实心圆角方块（语义 = 当前携带值）
    l, t, rrgt, bot, rad = SCHEME['token']
    rr(d, (l*u, t*u, rrgt*u, bot*u), rad*u, fill=FG)
    tx, ty, txt, fs = SCHEME['token_text']
    d.text(P(tx, ty), txt, font=bold_font(fs*u), fill=BG, anchor='mm')

    # 3) 终点虚线环：与实心 token 形成「目标 / 当前」对比
    gx, gy, gr, seg, gw = SCHEME['goal']
    for i in range(seg):
        a0 = i*2*math.pi/seg
        a1 = a0 + 0.16
        d.arc(((gx-gr)*u, (gy-gr)*u, (gx+gr)*u, (gy+gr)*u),
              start=a0*180/math.pi, end=a1*180/math.pi,
              fill=FG, width=int(gw*u))

    # 4) 底部三道步数刻度（次级元素，低对比不抢主体）
    pr = SCHEME['par_r']*u
    for x, y in SCHEME['par']:
        d.ellipse(((x*u-pr), (y*u-pr), (x*u+pr), (y*u+pr)), fill=CONTAINER)

    return im.resize((size, size), Image.LANCZOS)


def legacy(size, round_=False):
    S = size * SS
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if round_:
        d.ellipse((0, 0, S, S), fill=BG)
    else:
        rr(d, (0, 0, S, S), S*0.22, fill=BG)
    im.alpha_composite(motif(int(size*1.58)).resize((S, S), Image.LANCZOS))
    if round_:
        mask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, S, S), fill=255)
        im.putalpha(Image.composite(im.getchannel('A'), Image.new('L', (S, S), 0), mask))
    return im.resize((size, size), Image.LANCZOS)


def check_scheme():
    """纯数学校验方案 D 的几何：不渲染、不依赖字体，CI 可跑。"""
    path = SCHEME['path']
    if len(path) != 5:
        raise SystemExit('  ✗ 轨迹应为 5 点 / 4 段（par 语义）')
    for (x0, y0), (x1, y1) in zip(path, path[1:]):
        if x0 != x1 and y0 != y1:
            raise SystemExit('  ✗ 轨迹出现斜线，方案 D 要求阶梯折线')
    if len(set(path)) != len(path):
        raise SystemExit('  ✗ 轨迹有重合点')
    gx, gy, gr, seg, gw = SCHEME['goal']
    ex, ey = path[-1]
    if not (gx > ex and abs(gy-ey) < 1):
        raise SystemExit('  ✗ 终点环未处在轨迹末端的右前方')
    if seg < 12 or gw < 8:
        raise SystemExit('  ✗ 终点环虚线参数退化')

    # 所有元素（含次级刻度）都必须在 adaptive 保底可见区内。
    # 外溢量按元素分别算：线宽/关节只作用于轨迹，虚线环段宽只作用于环。
    ext = max(SCHEME['path_w']/2, SCHEME['joint_r'])
    l, t, rrgt, bot, _ = SCHEME['token']
    pr = SCHEME['par_r']
    xs, ys = [], []
    def add(box):
        x0, y0, x1, y1 = box
        xs.extend((x0, x1)); ys.extend((y0, y1))
    for x, y in path: add((x-ext, y-ext, x+ext, y+ext))
    add((l, t, rrgt, bot))
    add((gx-gr-gw/2, gy-gr-gw/2, gx+gr+gw/2, gy+gr+gw/2))
    for x, y in SCHEME['par']: add((x-pr, y-pr, x+pr, y+pr))
    if min(xs) < SAFE_LO or max(xs) > SAFE_HI \
       or min(ys) < SAFE_LO or max(ys) > SAFE_HI:
        raise SystemExit(f'  ✗ 方案 D 元素超出 adaptive 安全区 '
                         f'x[{min(xs):.0f},{max(xs):.0f}] y[{min(ys):.0f},{max(ys):.0f}]')
    if abs((min(xs)+max(xs))/2 - 500) > 12 or abs((min(ys)+max(ys))/2 - 500) > 12:
        raise SystemExit('  ✗ 方案 D 构图不居中')
    print('  ✓ 方案 D 几何：4 段阶梯 / 终点环在前方 / 全元素在 adaptive 安全区 / 居中')


def main(check=False):
    if check:
        check_scheme()
    for name, scale in DENS.items():
        out = RES / f'mipmap-{name}'
        out.mkdir(parents=True, exist_ok=True)
        ls, fs = int(LEGACY*scale), int(ADAPTIVE*scale)
        expect = {'ic_launcher.png': (ls, ls),
                  'ic_launcher_round.png': (ls, ls),
                  'ic_launcher_foreground.png': (fs, fs)}
        for fn, want in expect.items():
            f = out / fn
            if check:
                if not f.exists(): raise SystemExit(f'  ✗ 缺失 {f}')
                old = Image.open(f).convert('RGBA')
                if old.size != want: raise SystemExit(f'  ✗ 尺寸不符 {f}: {old.size} != {want}')
                # 纯 PIL 组合通道阈值成白前景掩码（CI 只装 pillow，不用 numpy）
                r, g, b, al = old.split()
                def over(ch, th): return ch.point(lambda v: 255 if v > th else 0)
                white = ImageChops.multiply(ImageChops.multiply(
                    over(r, 230), over(g, 230)), ImageChops.multiply(over(b, 230), over(al, 128)))
                bb = white.getbbox()
                if bb is None: raise SystemExit(f'  ✗ 无前景 {f}')
                l, t, rrgt, bot = bb; W, H = old.size
                if l == 0 or t == 0 or rrgt == W or bot == H:
                    raise SystemExit(f'  ✗ 前景贴边（会被遮罩裁切）{f}')
                if fn == 'ic_launcher_foreground.png':
                    lo, lim = W/6, W*5/6
                    if l < lo or rrgt > lim or t < lo or bot > lim:
                        raise SystemExit(f'  ✗ 超出 adaptive 安全区 {f}')
                    if abs((l + rrgt)/2 - W/2) > max(2, W*0.012):
                        raise SystemExit(f'  ✗ 前景水平不居中 {f}')
                    if abs((t + bot)/2 - H/2) > max(2, H*0.012):
                        raise SystemExit(f'  ✗ 前景垂直不居中 {f}')
            else:
                img = (legacy(ls, fn == 'ic_launcher_round.png')
                       if fn != 'ic_launcher_foreground.png' else motif(fs))
                img.save(f)
        print(f'  {name}: {ls}px / foreground {fs}px')
    print('  ✓ 图标可复跑校验通过 (--check)' if check else '  ✓ 全套图标已生成')


if __name__ == '__main__':
    import sys
    main(check='--check' in sys.argv)
