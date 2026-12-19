from draw import SCHEMES, compose, label, zh
from PIL import Image, ImageDraw
C=120;P=16;W=6*(C+P)+P;H=330
out=Image.new('RGB',(W,H),(243,245,248));d=ImageDraw.Draw(out)
label(d,(P,10),'换底色表现：上=暗色 surface / 下=模拟系统动态色（同一白色前景，只换底）',18,(25,22,32))
for i,(k,name,sub,fn) in enumerate(SCHEMES):
    x=P+i*(C+P)
    for yy,bg,tag in ((50,(33,31,38,255),'暗'),(190,(27,110,79,255),'动态色')):
        im=compose(fn(),'square',bg=bg).resize((C,C),__import__('PIL').Image.LANCZOS)
        tile=Image.new('RGB',(C,C),(243,245,248));tile.paste(im.convert('RGBA'),(0,0),im.convert('RGBA'))
        out.paste(tile,(x,yy))
        label(d,(x,yy+C+4),f'{k} · {tag}',12,(100,100,115))
out.save('图标方案_暗色与动态色.png');print('  saved',out.size)
