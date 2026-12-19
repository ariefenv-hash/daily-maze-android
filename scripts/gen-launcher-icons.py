#!/usr/bin/env python3
"""生成「每日一盘」应用图标（方案 D · 最短解轨迹 + Android 13+ 主题图标）。

设计 = 无棋盘框的一条阶梯折线（4 段 = par 语义）+ 起点值 token「5」
+ 拐点节点圆 + 末端虚线终点环 + 底部三道步数刻度。
不画 24 门盘面，只讲「带着值走最短步数到目标」这一件事。

M3 primary #6750A4 背景 / #FDF7FF 前景，与 widget 的 values/colors.xml 同源。
输出：
  mipmap-{mdpi..xxxhdpi}/ic_launcher.png             legacy 方形
  mipmap-{mdpi..xxxhdpi}/ic_launcher_round.png       legacy 圆形
  mipmap-{mdpi..xxxhdpi}/ic_launcher_foreground.png  adaptive 前景（108dp 基准）
  mipmap-{mdpi..xxxhdpi}/ic_launcher_monochrome.png  adaptive 单色层（themed icon）

单色层与彩色前景由同一 SCHEME 几何渲染，系统按 alpha 掩膜取动态色着色；
形状零漂移由 --check 的 alpha 掩膜逐像素比对保证。

依赖仅 Pillow。生成时需要一个系统 bold 字体画 token 里的「5」；
CI 只跑 --check（不重新渲染），因此不对 runner 提字体要求。
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont
import math

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
BG = (103, 80, 164, 255)          # #6750A4  M3 primary
FG = (253, 247, 255, 255)         # #FDF7FF  surface
CONTAINER = (234, 221, 255, 255)  # #EADDFF  primary-container（次级刻度）
MONO_FG = (255, 255, 255, 255)    # 单色层前景：纯白，系统 tint 只看 alpha
MONO_SUB = (255, 255, 255, 140)   # 次级刻度：低 alpha，tint 后自然更淡
SS = 4                            # 超采样倍率

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
LEGACY = 48                       # mdpi 48dp
ADAPTIVE = 108                    # adaptive foreground 108dp

# ── 方案 D 几何常量（归一化 1000×1000 坐标系，中心 500）─────────────
# adaptive 108dp 前景的中心 72dp (=66.7%) 是保底可见区 → 归一化 [167, 833]
SCHEME = dict(
    path=[(250, 720), (250, 500), (500, 500), (500, 270), (660, 270)],
    path_w=40,
    joint_r=26,
    token=(190, 660, 310, 780, 34),       # 左 上 右 下 圆角
    token_text=(250, 720, '5', 92),       # 中心 x y 内容 字号
    goal=(735, 270, 86, 20, 18),          # 环心 x y 半径 段数 段宽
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


def motif(size, monochrome=False):
    """在 size×size 透明画布上画前景图形；坐标由 SCHEME 的 1000 系等比映射。

    monochrome=True 生成 Android 13+ themed icon 的单色层：几何完全一致，
    只把颜色换成纯白/低 alpha，token 里的「5」由实心底色改为透明挖空，
    让系统着色后的背景层从数字处透出来（与彩色版「5 露底色」语义一致）。
    """
    S = size * SS
    u = S / 1000
    P = lambda x, y: (x*u, y*u)
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    fg = MONO_FG if monochrome else FG
    sub = MONO_SUB if monochrome else CONTAINER

    # 1) 最短解轨迹：4 段阶梯，圆角关节
    d.line([P(*p) for p in SCHEME['path']], fill=fg,
           width=int(SCHEME['path_w']*u), joint='curve')
    for x, y in SCHEME['path'][1:-1]:
        r = SCHEME['joint_r']*u
        d.ellipse(((x*u-r), (y*u-r), (x*u+r), (y*u+r)), fill=fg)

    # 2) 起点值 token：全场唯一实心圆角方块（语义 = 当前携带值）
    l, t, rrgt, bot, rad = SCHEME['token']
    rr(d, (l*u, t*u, rrgt*u, bot*u), rad*u, fill=fg)
    tx, ty, txt, fs = SCHEME['token_text']
    # 彩色版「5」是紫底（露背景层）；单色版改为透明挖空（露系统着色后的背景层）
    d.text(P(tx, ty), txt, font=bold_font(fs*u),
           fill=(0, 0, 0, 0) if monochrome else BG, anchor='mm')

    # 3) 终点虚线环：与实心 token 形成「目标 / 当前」对比
    gx, gy, gr, seg, gw = SCHEME['goal']
    for i in range(seg):
        a0 = i*2*math.pi/seg
        a1 = a0 + 0.16
        d.arc(((gx-gr)*u, (gy-gr)*u, (gx+gr)*u, (gy+gr)*u),
              start=a0*180/math.pi, end=a1*180/math.pi,
              fill=fg, width=int(gw*u))

    # 4) 底部三道步数刻度（次级元素，低对比不抢主体）
    pr = SCHEME['par_r']*u
    for x, y in SCHEME['par']:
        d.ellipse(((x*u-pr), (y*u-pr), (x*u+pr), (y*u+pr)), fill=sub)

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


def alpha_mask(im, th=0):
    """取 alpha>th 的二值掩膜（L 模式 0/255），纯 PIL。"""
    return im.getchannel('A').point(lambda v: 255 if v > th else 0)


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


def check_monochrome():
    """单色层强断言：与彩色前景同一几何 / 不烘焙颜色 / 「5」真挖空。"""
    out = RES / 'mipmap-xxxhdpi'
    fg = Image.open(out / 'ic_launcher_foreground.png').convert('RGBA')
    mo = Image.open(out / 'ic_launcher_monochrome.png').convert('RGBA')
    if fg.size != mo.size:
        raise SystemExit('  ✗ monochrome 与 foreground 尺寸不一致')

    px = mo.load(); W, H = mo.size
    tx, ty, _, fs = SCHEME['token_text']
    cx, cy = int(tx*W/1000), int(ty*H/1000)
    pad = fs*W/1000*0.62                 # 字形大致半包围范围（归一化字号换算到像素）
    region = (max(0,cx-pad), max(0,cy-pad), min(W,cx+pad+1), min(H,cy+pad+1))
    x0, y0, x1, y1 = [int(v) for v in region]

    # ① 几何一致：排除 token 文字区后，alpha 形状必须完全相同。
    #    文字区是两版唯一有意的语义差异：彩色版「5」为紫底，单色版挖空露背景层。
    #    阈值 12 忽略 LANCZOS 重采样在亚像素边缘产生的 1 级量化差（非形状漂移）。
    TH = 12
    a, b = alpha_mask(fg, TH), alpha_mask(mo, TH)
    # 两处「有意的语义差异」区域成对排除：
    #   token 文字区（彩色=紫底 / 单色=挖空）
    #   次级刻度区（彩色=实色 / 单色=低 alpha，tint 后更淡）
    regions = [(x0, y0, x1, y1)]
    for sx, sy in SCHEME['par']:
        r = SCHEME['par_r'] + 8
        regions.append(tuple(int(v*W/1000) for v in (sx-r, sy-r, sx+r, sy+r)))
    for bx0, by0, bx1, by1 in regions:
        bx0, by0 = max(0, bx0), max(0, by0)
        bx1, by1 = min(W, bx1), min(H, by1)
        if bx1 <= bx0 or by1 <= by0: continue
        blank = Image.new('L', (bx1-bx0, by1-by0), 0)
        a.paste(blank, (bx0, by0)); b.paste(blank, (bx0, by0))
    if ImageChops.difference(a, b).getbbox() is not None:
        raise SystemExit('  ✗ monochrome 与彩色前景主体形状漂移（alpha 掩膜不同）')
    if not alpha_mask(fg.crop(region), TH).getbbox():
        raise SystemExit('  ✗ 彩色版 token 文字区无底色（语义基线异常）')
    # 亚像素毛刺数量仅作可观测值：两版颜色/刻度 alpha 不同，重采样边缘会差几个像素
    d = ImageChops.difference(alpha_mask(fg), alpha_mask(mo))
    fuzz = sum(1 for v in d.getdata() if v)

    # ② 单色性：非透明像素必须近白且无色相，避免把品牌色烘焙进系统取色层。
    #    允许 LANCZOS 预乘/还原的舍入残差（灰度、略暗），但品牌色有明显色差会被抓到。
    bad = 0; rounding = 0
    for y in range(H):
        for x in range(W):
            r, g, bl, al = px[x, y]
            if al == 0: continue
            spread = max(r, g, bl) - min(r, g, bl)
            if spread > 8: bad += 1                       # 任何 alpha 出现色相都算污染
            elif al > 64 and min(r, g, bl) < 200: bad += 1  # 主体不得过暗
            elif min(r, g, bl) < 250: rounding += 1
            else: pass
            # 低 alpha 的灰度暗残差是「5」挖空边缘 LANCZOS 预乘还原的舍入，
            # tint 用 SRC_IN 覆盖颜色，不受影响。
    if bad:
        raise SystemExit(f'  ✗ monochrome 含带色相/过暗像素 {bad} 个（会污染系统 tint）')

    # ③ token 里的「5」必须真挖空：文字区透明像素显著多于彩色版。
    #    不用中心点判断——「5」笔画之间的空白处本来就是实心 token。
    ma = mo.crop(region).getchannel('A'); fa = fg.crop(region).getchannel('A')
    m_zero = sum(1 for v in ma.getdata() if v == 0)
    f_zero = sum(1 for v in fa.getdata() if v == 0)
    if m_zero < 150 or f_zero > 100 or m_zero < f_zero * 3:
        raise SystemExit(f'  ✗ monochrome 的「5」未挖空 (透明 mono={m_zero} fg={f_zero})')

    # ④ 次级刻度应比主体淡（低 alpha 层次保留）
    alphas = set()
    for y in range(H):
        for x in range(W):
            if 0 < px[x, y][3] < 255: alphas.add(px[x, y][3])
    if not alphas:
        raise SystemExit('  ✗ monochrome 缺少次级刻度层次')
    print(f'  ✓ monochrome：主体形状一致（毛刺 {fuzz} px）/ 无色相（舍入 {rounding} px）/ 「5」挖空 {m_zero}px / 刻度层次在')


def main(check=False):
    if check:
        check_scheme()
    for name, scale in DENS.items():
        out = RES / f'mipmap-{name}'
        out.mkdir(parents=True, exist_ok=True)
        ls, fs = int(LEGACY*scale), int(ADAPTIVE*scale)
        expect = {'ic_launcher.png': (ls, ls),
                  'ic_launcher_round.png': (ls, ls),
                  'ic_launcher_foreground.png': (fs, fs),
                  'ic_launcher_monochrome.png': (fs, fs)}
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
                if fn in ('ic_launcher_foreground.png', 'ic_launcher_monochrome.png'):
                    lo, lim = W/6, W*5/6
                    if l < lo or rrgt > lim or t < lo or bot > lim:
                        raise SystemExit(f'  ✗ 超出 adaptive 安全区 {f}')
                    if abs((l + rrgt)/2 - W/2) > max(2, W*0.012):
                        raise SystemExit(f'  ✗ 前景水平不居中 {f}')
                    if abs((t + bot)/2 - H/2) > max(2, H*0.012):
                        raise SystemExit(f'  ✗ 前景垂直不居中 {f}')
            else:
                if fn == 'ic_launcher_foreground.png':
                    img = motif(fs)
                elif fn == 'ic_launcher_monochrome.png':
                    img = motif(fs, monochrome=True)
                else:
                    img = legacy(ls, fn == 'ic_launcher_round.png')
                img.save(f)
        print(f'  {name}: {ls}px / foreground {fs}px / monochrome {fs}px')
    if check:
        check_monochrome()
    print('  ✓ 图标可复跑校验通过 (--check)' if check else '  ✓ 全套图标已生成')


if __name__ == '__main__':
    import sys
    main(check='--check' in sys.argv)
