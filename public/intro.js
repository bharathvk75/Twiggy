import { illustrator } from './rider.js'

const get = id => document.getElementById(id)
const dialog = get('opening')
const canvas = dialog.querySelector('canvas')
const button = get('ask-genie')
const icon = button.querySelector('canvas')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = x => Math.max(0,Math.min(1,x))
const smooth = x => x*x*(3-2*x)
const mix = (a,b,q) => a+(b-a)*q
const font = '700 48px "Plus Jakarta Sans",sans-serif'
const orange = '#ff793e'
const cream = '#fff8ed'
let played = false
let greeting

function avatar(time) {
  const c=icon.getContext('2d')
  c.setTransform(1.5,0,0,1.5,96,99)
  c.clearRect(-64,-66,128,128)
  c.lineCap=c.lineJoin='round'
  illustrator(c).portrait(time)
}
avatar(12)
function dismiss() {
  clearTimeout(greeting)
  get('hello').hidden=true
}
button.addEventListener('click',dismiss)

// Sample the actual typeface and vector silhouettes once, then move contiguous
// rows of ink together. No pixel reads or random particle generation per frame.
function letterShapes() {
  const tile=document.createElement('canvas')
  tile.width=200
  tile.height=210
  const c=tile.getContext('2d',{willReadFrequently:true})
  c.translate(95,60)
  c.font=font
  c.fillStyle=orange
  const art=illustrator(c)
  function sample(draw) {
    c.clearRect(-95,-60,200,210)
    c.save()
    draw()
    c.restore()
    const pixels=c.getImageData(0,0,200,210).data
    const points=[]
    for(let i=3;i<pixels.length;i+=4) if(pixels[i]>110) {
      const n=(i-3)/4
      points.push([n%200-95,Math.floor(n/200)-60])
    }
    return points
  }
  const pieces=[art.helmet,art.pack,art.jacket,()=>art.dot(56,62,11,orange),()=>art.face(0,1)]
  return [...'Genie'].map((letter,i)=>{
    const from=sample(()=>c.fillText(letter,0,0))
    const to=sample(pieces[i])
    const left=c.measureText('Genie'.slice(0,i)).width
    return {from,to,left}
  })
}

// Original ribbon geometry. Its top fold grows into the lane as the stem tucks behind it.
function ribbon(c,art) {
  const g=c.createLinearGradient(6,22,58,14)
  g.addColorStop(0,'#ffac51')
  g.addColorStop(.52,'#ff762d')
  g.addColorStop(1,'#f44d12')
  art.path('M26 21L41 18L33 55H18L26 21Z',art.shade(16,40,'#ff762d','#c83905'))
  art.path('M26 21L41 18L38.2 31L26 21Z','#2b0a10')
  art.path('M6 21.5L54 11.5L58 21.5L10 31.5L6 21.5Z',g)
  art.path('M10.5 22.8L52.8 14',null,'#fff6db',1.8)
  art.path('M51 5l1.2 3.2L55.5 9.4l-3.3 1.2L51 14l-1.2-3.4L46.5 9.4l3.3-1.2L51 5Z','#ff762d')
}

function scene(c,shapes) {
  const art=illustrator(c)
  return (t,w,h,target)=>{
    const between=(start,end)=>smooth(clamp((t-start)/(end-start)))
    const s=Math.min(1.7,w/372,h/440)
    const unfold=between(2,3.95)
    const build=between(4,5.85)
    const travel=between(6,9.65)
    const dock=between(9,11)
    const dissolve=between(9.25,10.85)
    const cx=w/2, cy=h*.48
    const start=Math.max(100*s,w*.23)
    const end=Math.max(start,w-96*s)
    const x=mix(start,end,travel)
    const road=u=>h*.64+s*(Math.min(22,w/s*.027)*Math.sin(u*6-1)+18*u)
    const rear=road((x-56*s)/w)
    const front=road((x+61*s)/w)
    const pitch=Math.atan2(front-rear,117*s)
    const y=(rear+front)*.5-144*s
    c.clearRect(0,0,w,h)
    c.lineJoin=c.lineCap='round'
    c.save()
    c.globalAlpha=1-between(9.55,11)
    const glow=c.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.67)
    glow.addColorStop(0,'#412215')
    glow.addColorStop(.5,'#19100e')
    glow.addColorStop(1,'#0b0909')
    c.fillStyle=glow
    c.fillRect(0,0,w,h)
    c.restore()

    if(t<10.6 && unfold>0) {
      c.save()
      c.globalAlpha=between(2.3,2.8)*(1-between(9,10.6))
      const lane=new Path2D()
      const half=mix(54*s,w*.56,unfold)
      for(let i=0;i<=80;i++){
        const u=cx+half*(i/40-1)
        const v=mix(cy-54*s,road(u/w)+9*s,unfold)
        if(i) lane.lineTo(u,v)
        else lane.moveTo(u,v)
      }
      c.lineCap='round'
      c.lineWidth=s*(19+20*unfold)
      c.strokeStyle=art.shade(h*.5,h*.28,'#ffba55','#e73f08')
      c.stroke(lane)
      c.lineWidth=29*s*unfold
      c.strokeStyle='rgba(62,33,28,'+unfold+')'
      c.stroke(lane)
      c.beginPath()
      c.rect(0,0,w*between(3,4.15),h)
      c.clip()
      c.setLineDash([18*s,16*s])
      c.lineWidth=2.4*s
      c.strokeStyle=cream
      c.stroke(lane)
      c.restore()
    }
    if(t<3) {
      c.save()
      const spring=1-Math.exp(-4.5*t)*Math.cos(t*10)
      c.globalAlpha=between(0,.32)*(1-between(2.3,2.78))
      c.translate(cx,mix(cy-36*s,cy-54*s,between(2,2.6))+unfold*(road(.5)+9*s-cy+54*s))
      c.rotate(.205*between(2,2.6)-.17*(1-spring))
      const size=s*2.05*spring
      c.scale(size*(1+unfold*3),size)
      c.translate(-32,-22)
      c.shadowColor='#fe6a253b'
      c.shadowBlur=22*s
      ribbon(c,art)
      c.restore()
    }
    if(t<5.9) {
      c.save()
      c.font=font
      const a=c.measureText('Twiggy').width, b=c.measureText('Genie').width
      const textX=cx+mix((a-b)/2,-b/2,between(2,3.6))*s
      const textY=cy+s*mix(90,0,between(2,3.6))
      c.translate(textX,textY+12*s*(1-between(.32,1)))
      c.scale(s,s)
      c.globalAlpha=between(.32,1)*(1-between(2,2.9))
      c.fillStyle=cream
      c.fillText('Twiggy',-a,0)
      c.globalAlpha=between(.32,1)*(1-between(4,4.25))
      c.fillStyle=orange
      c.fillText('Genie',0,0)
      c.restore()
      if(t>4) {
        c.save()
        c.globalAlpha=between(4,4.25)*(1-between(5.3,5.85))
        c.fillStyle=orange
        const size=s*mix(1,2.4,build)
        shapes.forEach(({from,to,left},i)=>{
          const q=between(4+i*.065,5.48+i*.065)
          const count=Math.max(from.length,Math.ceil(to.length/3))
          for(let j=0;j<count;j++){
            const p=from[Math.floor(j*from.length/count)]
            const r=to[Math.floor(j*to.length/count)]
            c.fillRect(mix(textX+(left+p[0])*s,x+r[0]*s,q),mix(textY+p[1]*s,y+r[1]*s,q)-Math.sin(q*Math.PI)*s*18,size,size)
          }
        })
        c.restore()
      }
    }
    if(t<5) return
    const px=mix(x,target.x,dock)
    const py=mix(y,target.y,dock)-Math.sin(dock*Math.PI)*s*44
    const scale=mix(s,target.size/128,dock)
    c.save()
    c.translate(px,py)
    c.scale(scale,scale)
    if(t<10.85) {
      c.save()
      c.globalAlpha=between(5.05,5.9)*(1-dissolve)
      const speed=Math.sin(travel*Math.PI)
      art.dot(0,144,82,'#09040270',7)
      c.translate(0,144)
      c.rotate(pitch*(1-dock))
      c.translate(0,-144)
      if(speed>0) for(let i=0;i<3;i++) {
        const v=58+i*21
        art.path('M-80 '+v+'h-'+(speed*(42+i*24)),null,'#ffb652',2+i)
      }
      art.ride((x-start)/s,Math.sin(t*15)*speed*2,.1*speed,1)
      c.restore()
    }
    if(t>9.25){
      c.save()
      c.globalAlpha=dissolve
      art.dot(0,0,64,art.shade(-64,128,'#ffc577','#ff6b24'))
      c.beginPath()
      c.arc(0,0,64,0,Math.PI*2)
      c.clip()
      c.translate(0,2)
      art.portrait(t)
      c.restore()
    }
    for(let i=0;i<14;i++){
      const k=clamp(((t<8?t-5:t-9.25)-i*.035)/1.1)
      if(k===0||k===1) continue
      c.globalAlpha=Math.sin(k*Math.PI)
      art.dot(Math.sin(i*2.4)*(55+60*k),120-i*8-88*k,1.2+i%3,i%2?cream:'#ffbc52')
    }
    c.restore()
  }
}


// Short, opt-in sound effects. Closing or skipping tears down the synth.
function effects(ctx,elapsed) {
  function sweep(at,duration,first,last,level,type='sine') {
    if (at+duration<=elapsed) return
    const delay=Math.max(0,elapsed-at)
    const start=ctx.currentTime+Math.max(0,at-elapsed)
    const end=start+duration-delay
    const oscillator=ctx.createOscillator()
    const volume=ctx.createGain()
    oscillator.type=type
    oscillator.frequency.setValueAtTime(first*(last/first)**(delay/duration),start)
    oscillator.frequency.exponentialRampToValueAtTime(last,end)
    volume.gain.setValueAtTime(.0001,start)
    volume.gain.exponentialRampToValueAtTime(level,Math.min(start+.035,end))
    volume.gain.exponentialRampToValueAtTime(.0001,end)
    oscillator.connect(volume).connect(ctx.destination)
    oscillator.start(start)
    oscillator.stop(end)
  }
  sweep(.28,.32,210,740,.075)
  sweep(2.1,1.8,90,400,.026,'triangle')
  for(let i=0;i<5;i++) sweep(4.32+i*.17,.52,1050+i*150,2200,.014)
  sweep(6,3.6,93,490,.055,'triangle')
  sweep(10.55,.44,940,1120,.05)
}

export function playIntro(replay=false) {
  if(reduced.matches || dialog.open) return
  if(!replay) {
    if(played) return
    try {
      if(sessionStorage.getItem('genie-film')) return
      sessionStorage.setItem('genie-film','seen')
    } catch { /* Private browsing can disable storage. */ }
  }
  played=true
  dismiss()
  const c=canvas.getContext('2d')
  if(!c) return
  const sound=get('sound')
  const skip=get('skip')
  const hello=get('hello')
  const events=new AbortController()
  const options={signal:events.signal}
  let audio,frame,start,time=0,w,h,target
  function mute() {
    audio?.close()
    audio=null
    sound.textContent='Sound off'
    sound.setAttribute('aria-pressed','false')
  }
  function finish(complete=false) {
    cancelAnimationFrame(frame)
    events.abort()
    mute()
    dialog.close()
    document.body.classList.remove('in-film')
    avatar(12)
    if(complete) greeting=setTimeout(dismiss,4200)
    else dismiss()
    if(!complete) button.focus({preventScroll:true})
  }
  function layout() {
    w=dialog.clientWidth
    h=dialog.clientHeight
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(3200000/(w*h)))
    canvas.width=Math.round(w*ratio)
    canvas.height=Math.round(h*ratio)
    c.setTransform(ratio,0,0,ratio,0,0)
    const rect=icon.getBoundingClientRect()
    target={x:rect.left+rect.width/2,y:rect.top+rect.height/2,size:rect.width}
  }
  dialog.showModal()
  document.body.classList.add('in-film')
  layout()
  const render=scene(c,letterShapes())
  function draw(now) {
    start??=now
    time=(now-start)/1000
    if(time>=11) {
      hello.hidden=false
      finish(true)
      const wave=now=>{
        const elapsed=(now-start)/1000
        if(elapsed>=12 || reduced.matches || dialog.open || hello.hidden) return avatar(12)
        avatar(elapsed)
        requestAnimationFrame(wave)
      }
      wave(now)
      return
    }
    render(time,w,h,target)
    if(time>=9.7) dialog.classList.add('arrived')
    frame=requestAnimationFrame(draw)
  }
  dialog.classList.remove('arrived')
  sound.hidden=!window.AudioContext
  sound.addEventListener('click',()=>{
    if(audio) return mute()
    audio=new AudioContext()
    audio.resume().catch(mute)
    effects(audio,time)
    sound.textContent='Sound on'
    sound.setAttribute('aria-pressed','true')
  },options)
  skip.addEventListener('click',()=>finish(),options)
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish()},options)
  reduced.addEventListener('change',()=>finish(),options)
  window.addEventListener('resize',layout,options)
  document.addEventListener('visibilitychange',()=>{if(document.hidden) finish()},options)
  skip.focus()
  frame=requestAnimationFrame(draw)
}
