import cairocffi as cairo, math, random
W,H=2400,1350
random.seed(7)
s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); c=cairo.Context(s)
def lg(x0,y0,x1,y1,stops):
    g=cairo.LinearGradient(x0,y0,x1,y1)
    for o,col in stops: g.add_color_stop_rgba(o,*col)
    return g
def hexc(h,a=1):
    h=h.lstrip('#'); return (int(h[0:2],16)/255,int(h[2:4],16)/255,int(h[4:6],16)/255,a)
# sky
c.set_source(lg(0,0,0,700,[(0,hexc('#7fa9c9')),(0.55,hexc('#e9c9a0')),(1,hexc('#f7d9a8'))])); c.paint()
# sun glow
sx,sy=1820,470
g=cairo.RadialGradient(sx,sy,0,sx,sy,700); g.add_color_stop_rgba(0,*hexc('#fff3d6',.95)); g.add_color_stop_rgba(.08,*hexc('#ffe2a8',.8)); g.add_color_stop_rgba(.4,*hexc('#ffc77a',.25)); g.add_color_stop_rgba(1,*hexc('#ffc77a',0))
c.set_source(g); c.paint()
c.arc(sx,sy,46,0,2*math.pi); c.set_source_rgba(*hexc('#fff8e6')); c.fill()

def dune_row(base, amp, period, phase, lit, shade, top_alpha=1, jitter=0.25, n=None):
    # crest line as sum of sines; slip face shading on right of each peak (sun from left)
    pts=[]
    for x in range(-50,W+60,6):
        y=base-amp*(0.55*math.sin(x/period+phase)+0.3*math.sin(x/(period*0.47)+phase*1.7)+0.15*math.sin(x/(period*0.21)+phase*3.1))
        pts.append((x,y))
    # body
    c.move_to(pts[0][0],H); 
    for p in pts: c.line_to(*p)
    c.line_to(pts[-1][0],H); c.close_path()
    c.set_source(lg(0,base-amp,0,base+260,[(0,hexc(lit,top_alpha)),(1,hexc(shade,top_alpha))])); c.fill()
    # slip-face shading from slope (sun from the left: faces sloping down to the right are darker)
    for i in range(1,len(pts)):
        x0,y0=pts[i-1]; x1,y1=pts[i]
        sl=(y1-y0)/(x1-x0)
        if sl>0.05:
            k=min(1,(sl-0.05)/0.9)
            depth=60+200*k
            c.move_to(x0,y0); c.line_to(x1,y1); c.line_to(x1,y1+depth); c.line_to(x0,y0+depth); c.close_path()
            c.set_source(lg(0,y0,0,y0+depth,[(0,(0.55,0.25,0.1,0.30*k*top_alpha)),(1,(0.55,0.25,0.1,0))])); c.fill()
        elif sl<-0.05:
            k=min(1,(-sl-0.05)/0.9)
            c.move_to(x0,y0); c.line_to(x1,y1); c.line_to(x1,y1+120); c.line_to(x0,y0+120); c.close_path()
            c.set_source(lg(0,y0,0,y0+120,[(0,(1,0.9,0.7,0.16*k*top_alpha)),(1,(1,0.9,0.7,0))])); c.fill()
    # crest highlight
    c.move_to(*pts[0])
    for p in pts: c.line_to(*p)
    c.set_source_rgba(1,0.93,0.8,0.35*top_alpha); c.set_line_width(2.2); c.stroke()

dune_row(640, 70, 260, 0.4, '#f0c495', '#e7a873', .85)
dune_row(700, 95, 330, 2.1, '#eeb47e', '#de8f52')
dune_row(780, 110, 420, 4.0, '#e9a468', '#d07a3c')
# foreground interdune plain
pl=[]
for x in range(-50,W+60,6):
    pl.append((x, 860-40*math.sin(x/700+1.2)-18*math.sin(x/260+0.3)))
c.move_to(-50,H)
for p in pl: c.line_to(*p)
c.line_to(W+60,H); c.close_path()
c.set_source(lg(0,840,0,H,[(0,hexc('#efbd86')),(0.5,hexc('#e7ab70')),(1,hexc('#d99257'))])); c.fill()
# ripples
for k in range(260):
    y=random.uniform(900,H); x=random.uniform(-100,W)
    L=random.uniform(60,220)*(0.5+(y-880)/600)
    c.move_to(x,y); c.curve_to(x+L*.3,y-6,x+L*.7,y+6,x+L,y)
    c.set_source_rgba(0.6,0.33,0.14,random.uniform(.05,.12)); c.set_line_width(1.2+(y-880)/300); c.stroke()

def P(t):
    # perspective helper not needed; screen-space
    return t

def bush(x,y,r):
    c.save(); c.translate(x-r*1.2,y+r*0.1); c.scale(2.0,0.38); c.arc(0,0,r*0.9,0,2*math.pi); c.restore()
    c.set_source_rgba(0.38,0.18,0.06,0.25); c.fill()
    base=random.choice([(0.47,0.55,0.38),(0.42,0.5,0.34),(0.55,0.6,0.42),(0.5,0.52,0.36)])
    # dense core of small leaf clumps, wider than tall, irregular
    n=int(10+r*0.8)
    for i in range(n):
        a=random.uniform(math.pi,2*math.pi); d=random.uniform(0.15,1)*r
        cx=x+math.cos(a)*d*1.15; cy=y+math.sin(a)*d*0.75
        rr=r*random.uniform(0.16,0.3)
        sh=random.uniform(-0.08,0.12)+(0.12 if cy<y-r*0.4 else 0)
        c.arc(cx,cy,rr,0,2*math.pi); c.set_source_rgba(min(1,base[0]+sh),min(1,base[1]+sh),min(1,base[2]+sh*0.6),0.92); c.fill()
    # twigs fanning upward
    for i in range(int(6+r*0.6)):
        a=random.uniform(-2.7,-0.45); L=r*random.uniform(.7,1.25)
        x0=x+random.uniform(-r*.2,r*.2)
        c.move_to(x0,y); c.curve_to(x0+math.cos(a)*L*.4,y+math.sin(a)*L*.5,x0+math.cos(a)*L*.8,y+math.sin(a)*L*.85,x0+math.cos(a)*L,y+math.sin(a)*L)
        c.set_source_rgba(0.82,0.86,0.72,0.55); c.set_line_width(max(0.8,r/18)); c.stroke()
        c.arc(x0+math.cos(a)*L,y+math.sin(a)*L,max(1.2,r/9),0,2*math.pi); c.set_source_rgba(base[0]+.1,base[1]+.1,base[2]+.05,.9); c.fill()

def patch(cx,cy,rx,ry,count,scale):
    # faint vegetated ground halo
    c.save(); c.translate(cx,cy); c.scale(rx,ry); g=cairo.RadialGradient(0,0,0,0,0,1); g.add_color_stop_rgba(0,0.55,0.55,0.32,0.22); g.add_color_stop_rgba(1,0.55,0.55,0.32,0); c.set_source(g); c.arc(0,0,1,0,2*math.pi); c.fill(); c.restore()
    items=[]
    for i in range(count):
        a=random.uniform(0,2*math.pi); d=math.sqrt(random.random())
        items.append((cx+math.cos(a)*rx*d*0.85, cy+math.sin(a)*ry*d*0.85))
    items.sort(key=lambda p:p[1])
    for x,y in items:
        k=scale*(0.6+(y-860)/600)
        bush(x,y,random.uniform(14,26)*k)

# scattered background shrubs
for i in range(120):
    x=random.uniform(0,W); y=random.uniform(875,1340)
    if 1050<x<2100 and 880<y<1350: continue
    bush(x,y,random.uniform(3,7)*(0.6+(y-870)/180))

# route geometry (screen space). Original goes straight through patch; Athar bends around.
def bez(p0,p1,p2,p3,n=80):
    out=[]
    for i in range(n+1):
        t=i/n; u=1-t
        out.append((u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0], u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1]))
    return out
orig=bez((1250,1400),(1450,1180),(1700,1000),(2050,880))
athar=bez((1250,1400),(1220,1150),(1300,980),(1560,960))[:-1]+bez((1560,960),(1800,945),(1880,905),(2050,880))
import bisect
def at(pts,frac):
    L=[0]
    for i in range(1,len(pts)): L.append(L[-1]+math.dist(pts[i],pts[i-1]))
    t=frac*L[-1]; i=bisect.bisect(L,t); i=max(1,min(len(pts)-1,i))
    p0,p1=pts[i-1],pts[i]; f=(t-L[i-1])/max(1e-6,L[i]-L[i-1])
    return (p0[0]+(p1[0]-p0[0])*f,p0[1]+(p1[1]-p0[1])*f), math.atan2(p1[1]-p0[1],p1[0]-p0[0])
# shrub patch the original crosses
(px,py),_=at(orig,0.42); patch(px,py,210,70,30,1.15)
patch(780,1010,190,60,22,1.0)
patch(2150,960,150,40,14,.8)

def stroke_path(pts,w,col):
    c.move_to(*pts[0])
    for p in pts[1:]: c.line_to(*p)
    c.set_source_rgba(*col); c.set_line_width(w); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); c.stroke()
def widths(pts,y0=880,y1=1350,w0=5,w1=22):
    return pts
# original: red dashed, thinner with distance -> approximate by segments
def var_stroke(pts,w0,w1,col,dash=None):
    for i in range(1,len(pts)):
        y=(pts[i][1]+pts[i-1][1])/2; f=max(0,min(1,(y-870)/480)); w=w0+(w1-w0)*f
        if dash and (i//dash)%2: continue
        c.move_to(*pts[i-1]); c.line_to(*pts[i]); c.set_source_rgba(*col); c.set_line_width(w); c.set_line_cap(cairo.LINE_CAP_ROUND); c.stroke()
var_stroke(orig,1.6,4,(1,1,1,0.8),dash=3)
var_stroke(orig,2.6,8,(0.86,0.12,0.2,0.95),dash=3)
# Athar: glow + casing + blue
for k,(a,ww) in enumerate([(0.05,4.5),(0.08,3),(0.12,2)]):
    var_stroke(athar,4*ww,15*ww,(0.35,0.62,1,a))
var_stroke(athar,7,32,(1,1,1,0.95))
var_stroke(athar,4.5,22,hexc('#1769ff'))
var_stroke(athar,1.2,4,(0.75,0.88,1,0.9))

# cars along athar path
def car(x,y,sc,ang):
    c.save(); c.translate(x,y); c.rotate(ang); c.scale(sc,sc)
    # shadow
    c.save(); c.translate(-10,14); c.scale(1,0.35); c.arc(0,0,58,0,2*math.pi); c.restore(); c.set_source_rgba(0.3,0.14,0.05,0.35); c.fill()
    # body (three-quarter rear view simplified)
    def rr(x0,y0,w,h,r):
        c.new_sub_path(); c.arc(x0+w-r,y0+r,r,-math.pi/2,0); c.arc(x0+w-r,y0+h-r,r,0,math.pi/2); c.arc(x0+r,y0+h-r,r,math.pi/2,math.pi); c.arc(x0+r,y0+r,r,math.pi,1.5*math.pi); c.close_path()
    # wheels
    for wx in (-34,30):
        c.save(); c.translate(wx,10); c.scale(1,1); rr(-11,-6,22,22,6); c.restore(); c.set_source_rgba(.12,.12,.13,1); c.fill()
    rr(-44,-44,88,52,12); c.set_source(lg(0,-44,0,8,[(0,hexc('#fbfaf6')),(1,hexc('#d9d6cc'))])); c.fill()
    rr(-36,-72,72,32,10); c.set_source(lg(0,-72,0,-40,[(0,hexc('#f4f2ec')),(1,hexc('#dedbd2'))])); c.fill()
    rr(-30,-66,60,22,6); c.set_source_rgba(.16,.22,.3,1); c.fill()
    c.rectangle(-26,-64,20,6); c.set_source_rgba(1,1,1,.25); c.fill()
    # roof rack
    c.rectangle(-34,-78,68,5); c.set_source_rgba(.25,.25,.27,1); c.fill()
    # tail lights
    for tx in (-42,34): c.rectangle(tx,-30,8,10); c.set_source_rgba(.85,.15,.15,1); c.fill()
    # plate
    c.rectangle(-12,-18,24,8); c.set_source_rgba(.95,.95,.9,1); c.fill()
    # spare wheel
    c.arc(0,-28,11,0,2*math.pi); c.set_source_rgba(.15,.15,.16,1); c.fill()
    c.restore()
# dust behind lead car
for frac,sc in ((0.50,0.62),(0.33,0.85),(0.18,1.12)):
    (x,y),a=at(athar,frac)
    for k in range(14):
        dx=random.uniform(-90,30)*sc; dy=random.uniform(-10,40)*sc
        g=cairo.RadialGradient(x+dx,y+dy,0,x+dx,y+dy,60*sc); g.add_color_stop_rgba(0,0.95,0.82,0.62,0.18); g.add_color_stop_rgba(1,0.95,0.82,0.62,0)
        c.set_source(g); c.arc(x+dx,y+dy,60*sc,0,2*math.pi); c.fill()
for frac,sc in ((0.50,0.62),(0.33,0.85),(0.18,1.12)):
    (x,y),a=at(athar,frac)
    car(x,y,sc*1.15, 0)
# warm grade + vignette
c.set_source(lg(0,0,W,0,[(0,(1,0.75,0.4,0)),(1,(1,0.75,0.4,0.10))])); c.paint()
g=cairo.RadialGradient(W*0.6,H*0.55,H*0.4,W*0.6,H*0.55,H*1.25); g.add_color_stop_rgba(0,0,0,0,0); g.add_color_stop_rgba(1,0.1,0.05,0.02,0.45); c.set_source(g); c.paint()
s.write_to_png('/home/claude/hero/hero.png')
