// The upper face starts at the four original mark.svg corners. Sample both
// long edges in the same order so each point has a single destination on the road.
const mix=(a,b,q)=>a+(b-a)*q

function paint(c,shape,color) {
  c.fillStyle=color
  c.fill(shape)
}

export function glow(c,x,y,r,color) {
  const gradient=c.createRadialGradient(x,y,0,x,y,r)
  gradient.addColorStop(0,color)
  gradient.addColorStop(1,'transparent')
  c.fillStyle=gradient
  c.fillRect(x-r,y-r,2*r,2*r)
}

export function unfoldRibbon(c,art,t,w,cx,cy,s,road,between) {
  if(t>=10.6 || t<=0) return
  const turn=between(1.85,2.81)
  const grow=between(2.28,3.1)
  const fold=between(2.5,3.16)
  const stretch=between(2.82,4)
  const spring=1-Math.exp(-4.5*t)*Math.cos(t*10)
  const size=s*2.05*spring*(1+.58*grow)
  const angle=-.17*(1-spring)-.48*Math.sin(turn*Math.PI)+.205*turn
  const cosine=Math.cos(angle)*size, sine=Math.sin(angle)*size
  const pivot=cy-s*(36+35*turn)
  const span=w*.57
  // v runs from the back curb to the front curb. The near edge widens
  // toward the camera while the back is foreshortened.
  function point(u,v) {
    const x=-26+48*u+4*v
    const y=-.5-10*u+10*v
    const dest=cx+span*(2*u-1)
    const half=s*(21+6*Math.sin(u*5.2-.35))
    return [
      mix(cx+x*cosine-y*sine,dest,stretch),
      mix(pivot+x*sine+y*cosine,road(dest/w)+half*(2*v-.5),stretch)
    ]
  }
  const segments=stretch>0?64:1
  function edge(p,v,reverse=false,depth=0) {
    for(let i=0;i<=segments;i++) {
      const [x,y]=point(reverse?1-i/segments:i/segments,v)
      p.lineTo(x,y+depth)
    }
  }
  function strip(a,b,depth=0) {
    const path=new Path2D()
    edge(path,a)
    edge(path,b,true,depth)
    path.closePath()
    return path
  }
  c.save()
  c.globalAlpha=between(0,.32)*(1-between(9,10.6))
  if(fold<1){
    c.save()
    c.translate(cx,pivot)
    c.rotate(angle)
    c.scale(size,size)
    c.translate(-32,-22)
    c.save()
    c.transform(1,0,.85*fold,1-fold,-18.7*fold,22*fold)
    const stem=art.shade(16,40,'#ff762d','#c83905')
    stem.addColorStop(.45,'#f44d12')
    art.path('M26 21L41 18L33 55H18Z',stem)
    art.path('M26 21L41 18L38.2 31L26 21Z','#2b0a10')
    c.restore()
    c.globalAlpha*=1-fold
    art.path('M51 5l1.2 3.2L55.5 9.4l-3.3 1.2L51 14l-1.2-3.4L46.5 9.4l3.3-1.2L51 5Z','#ff762d')
    c.restore()
  }
  const face=strip(0,1)
  const g=c.createLinearGradient(...point(0,.1),...point(1,.8))
  g.addColorStop(0,'#ffac51')
  g.addColorStop(.52,'#ff762d')
  g.addColorStop(1,'#f44d12')
  if(grow>0) {
    const depth=s*(4*grow+11*stretch)
    c.save()
    c.shadowColor='#e6471540'
    c.shadowBlur=14*s
    c.shadowOffsetY=8*s
    paint(c,strip(1,1,depth),'#832a12')
    c.restore()
    paint(c,strip(1,1,depth*.3),'#dc4017')
  }
  paint(c,face,g)
  const reveal=between(3.06,3.94)
  if(reveal>0) {
    const lane=c.createLinearGradient(0,road(.5)-24*s,0,road(.5)+48*s)
    lane.addColorStop(0,'#251c29')
    lane.addColorStop(.53,'#53404a')
    lane.addColorStop(1,'#261c27')
    paint(c,strip(.5-.43*reveal,.5+.43*reveal),lane)
    paint(c,strip(.92,.956),'#ffdd9e')
  }
  // Stretch the mark's gloss into a traveling highlight along the curb.
  c.save()
  c.globalAlpha*=1-between(2.95,3.7)
  c.beginPath()
  c.moveTo(...point(.085,.21))
  c.lineTo(...point(.965,.21))
  c.strokeStyle='#fff6db'
  c.lineWidth=size*1.8
  c.stroke()
  c.restore()
  if(t>3.58) {
    c.save()
    c.beginPath()
    c.rect(0,0,w*between(3.58,4.38),road(.5)+100*s)
    c.clip()
    const line=new Path2D()
    edge(line,.6)
    c.lineWidth=2.5*s
    c.strokeStyle='#fff4d9'
    c.setLineDash([19*s,17*s])
    c.lineDashOffset=(t-6>0?between(6,9.55):0)*w*.64
    c.stroke(line)
    c.restore()
  }
  if(t>2.58 && t<4.27) {
    const [x,y]=point(between(2.58,4.27),.15)
    glow(c,x,y,54*s,'#ffda86dc')
    art.dot(x,y,4*s,'#fffce3')
  }
  c.restore()
}

// Two passes put the back of the helix behind the rider and its glints in front.
export function shimmer(c,art,t,between,front) {
  if(t<3.8 || t>6.6) return
  const rise=between(3.8,6.35)
  const phase=rise* Math.PI*3.6
  const alpha=between(3.8,4.48)*(1-between(5.78,6.6))
  c.save()
  c.globalAlpha=alpha
  c.globalCompositeOperation='lighter'
  if(!front) glow(c,0,28,157,'#ff792c78')
  for(let i=0;i<2;i++) {
    const radius=(82+23*Math.sin(rise*Math.PI))*(1-.18*i)
    const orbit=new Path2D()
    let drawing=false
    for(let j=0;j<=56;j++) {
      const a=phase+i*Math.PI-j*.068
      const x=Math.cos(a)*radius
      const y=120-176*rise+Math.sin(a)*20+j*.7
      if((Math.sin(a)>0)!==front) { drawing=false; continue }
      if(!drawing) orbit.moveTo(x,y)
      else orbit.lineTo(x,y)
      drawing=true
      if(j===0) {
        glow(c,x,y,24,'#ffc565')
        art.path('M'+x+' '+(y-10)+' q1 9 9 10 q-8 1 -9 10 q-1 -9 -9 -10 q8 -1 9 -10','#fff5d4')
      }
    }
    c.strokeStyle=i?'#ffb55299':'#ffe4a7ba'
    c.lineWidth=i?1:1.7
    c.stroke(orbit)
  }
  c.restore()
}
