import sys;from PIL import Image
n=sys.argv[2:];w,h=800,450;c=2;r=(len(n)+1)//2;s=Image.new('RGB',(w*c,h*r))
for i,f in enumerate(n):s.paste(Image.open(f'shots/{f}.jpg').resize((w,h)),(i%c*w,i//c*h))
s.save(f'shots/{sys.argv[1]}.jpg',quality=85)
