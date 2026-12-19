#!/usr/bin/env python3
"""「每日一盘」图标方案绘制：6 套设计语言 × 3 种外壳 + 小尺寸对照。只出预览，不动仓库。"""
from PIL import Image, ImageDraw, ImageFont, ImageChops
import math, os

S = 1296                      # 超采样内部画布
U = S / 1000                  # 归一化单位
OUT = 432                     # xxxhdpi adaptive foreground 实际尺寸
PRIMARY = (103, 80, 164, 255) # #6750A4  M3 primary（与仓库同源）
PRIMARY_D = (79, 55, 139, 255) # #4F378B 暗色档
FG = (253, 247, 255, 255)     # #FDF7FF surface / 前景
CONTAINER = (234, 221, 255, 255) # #EADDFF primary-container
TR = (0, 0, 0, 0)

WQY = '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc'
DJB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(px, bold=True):
    return ImageFont.truetype(DJB if bold else WQY, max(1, int(px)))
def zh(px): return ImageFont.truetype(WQY, int(px))

def box(d, x0,y0,x1,y1, r, **kw):
    d.rounded_rectangle((x0*U,y0*U,x1*U,y1*U), radius=r*U, **kw)
def ell(d, cx,cy,r, **kw):
    d.ellipse(((cx-r)*U,(cy-r)*U,(cx+r)*U,(cy+r)*U), **kw)
def line(d, pts, w, **kw):
    d.line([(x*U,y*U) for x,y in pts], width=int(w*U), joint='curve', **kw)
def text(d, xy, s, px, fill, anchor='mm', f=None):
    d.text((xy[0]*U,xy[1]*U), s, font=f or font(px*U), fill=fill, anchor=anchor)
def dashed(d, p0, p1, w, dash=42, gap=30, **kw):
    (x0,y0),(x1,y1)=p0,p1; L=math.hypot(x1-x0,y1-y0); t=0
    while t < L:
        a=t/L; b=min(t+dash,L)/L
        d.line([(x0+(x1-x0)*a,y0+(y1-y0)*a),(x0+(x1-x0)*b,y0+(y1-y0)*b)],
               fill=kw.get('fill',FG), width=int(w*U))
        t += dash+gap

def cut_corner(im, size=120):
    """右上角 45° 直切（与 .toast 的 clip-path 同构）"""
    d = ImageDraw.Draw(im)
    x,y = S-size*U, S
    d.polygon([(S-size*U,0),(S,size*U),(S,0),(S-size*U,0)], fill=TR)

def shell(kind, bg=PRIMARY):
    im = Image.new('RGBA',(S,S),TR); d=ImageDraw.Draw(im)
    if kind=='circle': d.ellipse((0,0,S,S), fill=bg)
    elif kind=='cut':
        d.rounded_rectangle((0,0,S,S), radius=S*0.22, fill=bg); cut_corner(im)
    else: d.rounded_rectangle((0,0,S,S), radius=S*0.22, fill=bg)
    return im

def compose(motif, kind='square', bg=PRIMARY):
    base = shell(kind,bg)
    base.alpha_composite(motif)
    a = Image.new('L',(S,S),0); d=ImageDraw.Draw(a)
    if kind=='circle': d.ellipse((0,0,S,S), fill=255)
    elif kind=='cut':
        d.rounded_rectangle((0,0,S,S), radius=S*0.22, fill=255)
        d.polygon([(S-120*U,0),(S,120*U),(S,0)], fill=0)
    else: d.rounded_rectangle((0,0,S,S), radius=S*0.22, fill=255)
    base.putalpha(ImageChops.multiply(base.getchannel('A'), a))
    return base.resize((OUT,OUT), Image.LANCZOS)

def canvas(): return Image.new('RGBA',(S,S),TR)

# ── A 折角信号条：R53 考证过的品牌资产直接提到图标上 ──────────────
def A():
    im=canvas(); d=ImageDraw.Draw(im)
    box(d,170,225,830,775, 100, fill=FG)
    d.polygon([(725*U,225*U),(830*U,225*U),(830*U,330*U)], fill=TR)  # 卡片自身右上直切
    # 左侧轨道刻度虚线（3px 刻度语言）
    for y in (390,465,540,615):
        d.rounded_rectangle(((218)*U,(y-24)*U,(230)*U,(y+24)*U), radius=6*U, fill=PRIMARY)
    text(d,(560,505),'5→40', 172, PRIMARY)
    ell(d,762,700,22, fill=PRIMARY)          # 右侧信标呼吸点
    return im

# ── B 值 token / 终点环：复刻「实心圆角方块 vs 虚线描边圆」语义 ────
def B():
    im=canvas(); d=ImageDraw.Draw(im)
    dashed(d,(415,565),(635,395), 20, dash=40,gap=28, fill=FG)
    box(d,175,470,400,695, 62, fill=FG)
    text(d,(287,583),'5', 165, PRIMARY)
    # 终点虚线描边圆
    for i in range(24):
        a0=i*2*math.pi/24; a1=a0+0.13
        d.arc(((720-145)*U,(330-145)*U,(720+145)*U,(330+145)*U),
              start=a0*180/math.pi, end=a1*180/math.pi, fill=FG, width=int(20*U))
    text(d,(720,330),'40', 140, FG)
    # 边上的运算门胶囊
    box(d,470,405,590,515, 55, fill=FG)
    text(d,(530,460),'+3', 78, PRIMARY)
    return im

# ── C 单格运算门：把「一个动词」压进 2×2 网格切片 ────────────────
def C():
    im=canvas(); d=ImageDraw.Draw(im)
    line(d,[(230,230),(770,230)], 24, fill=FG); line(d,[(230,770),(770,770)], 24, fill=FG)
    line(d,[(230,230),(230,770)], 24, fill=FG); line(d,[(770,230),(770,770)], 24, fill=FG)
    line(d,[(500,230),(500,770)], 24, fill=FG); line(d,[(230,500),(770,500)], 24, fill=FG)
    # 高亮路径
    line(d,[(230,770),(500,770)], 44, fill=FG)
    ell(d,230,770,62, fill=FG); text(d,(230,770),'5', 78, PRIMARY)
    for i in range(12):
        a0=i*2*math.pi/12; a1=a0+0.24
        d.arc(((770-62)*U,(230-62)*U,(770+62)*U,(230+62)*U),
              start=a0*180/math.pi, end=a1*180/math.pi, fill=FG, width=int(18*U))
    # 门胶囊压在上边中部
    box(d,415,160,585,300, 70, fill=FG)
    text(d,(500,232),'+3', 105, PRIMARY)
    return im

# ── D 最短解轨迹：无棋盘框，只有 par 路径 ────────────────────────
def D():
    im=canvas(); d=ImageDraw.Draw(im)
    pts=[(225,745),(225,500),(500,500),(500,285),(680,285)]
    line(d,pts, 40, fill=FG)
    for x,y in pts[1:-1]: ell(d,x,y,26, fill=FG)
    box(d,160,680,290,810, 34, fill=FG)
    text(d,(225,745),'5', 92, PRIMARY)
    for i in range(20):
        a0=i*2*math.pi/20; a1=a0+0.16
        d.arc(((775-100)*U,(285-100)*U,(775+100)*U,(285+100)*U),
              start=a0*180/math.pi, end=a1*180/math.pi, fill=FG, width=int(18*U))
    for x in (365,500,635): ell(d,x,880,17, fill=CONTAINER)
    return im

# ── E 数字字标：极简但依赖小尺寸可读性 ───────────────────────────
def E():
    im=canvas(); d=ImageDraw.Draw(im)
    text(d,(500,455),'5→40', 260, FG)
    for x in (350,500,650):
        d.rounded_rectangle(((x-55)*U,715*U,(x+55)*U,745*U), radius=15*U, fill=CONTAINER)
    ell(d,790,220,26, fill=CONTAINER)
    return im

# ── F M3E 形状语言：9 瓣花形呼应 MaterialShapesGallery ───────────
def F():
    im=canvas(); d=ImageDraw.Draw(im)
    pts=[]
    for i in range(360):
        a=i*math.pi/180; r=350+38*math.cos(9*a)
        pts.append(((500+r*math.cos(a))*U,(500+r*math.sin(a))*U))
    d.polygon(pts, fill=FG)
    box(d,375,375,625,625, 85, fill=PRIMARY)
    text(d,(500,500),'5', 170, FG)
    for i in range(9):
        a=(i/9)*2*math.pi-math.pi/2; r=350+38
        ell(d, 500+r*math.cos(a), 500+r*math.sin(a), 16, fill=CONTAINER)
    return im

SCHEMES = [
    ('A','折角信号条','R53 品牌资产 · 右上直切 + 轨道刻度', A),
    ('B','值 token / 终点环','实心圆角方块 vs 虚线描边圆', B),
    ('C','单格运算门','一个动词：穿门改值', C),
    ('D','最短解轨迹','无框折线 · par 语义', D),
    ('E','数字字标','5→40 负形 + 步数刻度', E),
    ('F','M3E 9 瓣花形','形状语言呼应实验田', F),
]

def label(draw, xy, s, px, fill=(30,28,34), f=None, anchor='la'):
    draw.text(xy, s, font=f or zh(px), fill=fill, anchor=anchor)

def overview():
    CELL=182; LBL=300; PAD=26; HEAD=88
    W=LBL+3*(CELL+PAD)+PAD; H=HEAD+6*(CELL+58)+30
    out=Image.new('RGB',(W,H),(243,245,248)); d=ImageDraw.Draw(out)
    label(d,(PAD,22),'「每日一盘」图标方案对照',30,(25,22,32))
    label(d,(PAD,58),'每套方案 × 3 种外壳：方形 / 圆形 / 折角方形（右上角 45° 直切）',16,(95,99,110))
    for j,t in enumerate(['legacy 方形','adaptive 圆形','折角方形（同源 snackbar）']):
        label(d,(LBL+j*(CELL+PAD)+CELL/2,HEAD-24),t,15,(95,99,110),anchor='ma')
    for i,(k,name,sub,fn) in enumerate(SCHEMES):
        y=HEAD+i*(CELL+58)
        label(d,(PAD,y+34),f'{k}  {name}',22,(25,22,32))
        label(d,(PAD,y+66),sub,15,(105,105,120))
        m=fn()
        for j,kind in enumerate(['square','circle','cut']):
            im=compose(m,kind).resize((CELL,CELL),Image.LANCZOS)
            tile=Image.new('RGB',(CELL,CELL),(243,245,248))
            tile.paste(im.convert('RGBA'),(0,0),im.convert('RGBA'))
            out.paste(tile,(LBL+j*(CELL+PAD),y+16))
            d.rectangle((LBL+j*(CELL+PAD)-1,y+15,LBL+j*(CELL+PAD)+CELL,y+16+CELL),outline=(223,228,236))
    out.save('图标方案总览.png'); return out.size

def detail():
    C2=330; P=28; W=3*(C2+P)+P; H=2*(C2+72)+P+40
    out=Image.new('RGB',(W,H),(243,245,248)); d=ImageDraw.Draw(out)
    label(d,(P,14),'方案细看（每格 330px）',24,(25,22,32))
    for i,(k,name,sub,fn) in enumerate(SCHEMES):
        r,c=divmod(i,3); x=P+c*(C2+P); y=52+r*(C2+72)
        im=compose(fn(),'square').resize((C2,C2),Image.LANCZOS)
        tile=Image.new('RGB',(C2,C2),(243,245,248)); tile.paste(im.convert('RGBA'),(0,0),im.convert('RGBA'))
        out.paste(tile,(x,y))
        label(d,(x,y+C2+8),f'{k}  {name}',20,(25,22,32))
        label(d,(x,y+C2+36),sub,14,(105,105,120))
    out.save('图标方案细看.png'); return out.size

def small():
    W=6*130+30; H=250
    out=Image.new('RGB',(W,H),(243,245,248)); d=ImageDraw.Draw(out)
    label(d,(14,12),'真实尺寸对照：左 48px（mdpi 实际显示）/ 右 96px 放大',18,(25,22,32))
    for i,(k,name,sub,fn) in enumerate(SCHEMES):
        x=14+i*130
        im=compose(fn(),'square')
        for sz,yy in ((48,58),(96,120)):
            q=im.resize((sz,sz),Image.LANCZOS)
            tile=Image.new('RGB',(sz,sz),(243,245,248)); tile.paste(q.convert('RGBA'),(0,0),q.convert('RGBA'))
            out.paste(tile,(x,yy))
        label(d,(x,224),k+' '+name,14,(60,60,72))
    out.save('图标方案_小尺寸.png'); return out.size

if __name__=='__main__':
    print(' 总览',overview()); print(' 细看',detail()); print(' 小尺寸',small())
