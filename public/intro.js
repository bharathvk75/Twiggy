import { unfoldRibbon, glow, shimmer } from './ribbon.js'
import { illustrator } from './rider.js'

const get = id => document.getElementById(id)
const dialog = get('opening')
const canvas = dialog.querySelector('canvas')
const assistant = get('ask-genie')
const host = get('meet-genie')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = x => Math.max(0,Math.min(1,x))
const smooth = x => x*x*(3-2*x)
const mix = (a,b,q) => a+(b-a)*q
const font = '700 48px "Plus Jakarta Sans",sans-serif'
const orange = '#ff793e'
const cream = '#fff8ed'
let played = false
let greeting

function avatar(time,icon) {
  const c=icon.getContext('2d')
  c.setTransform(1.5,0,0,1.5,96,99)
  c.clearRect(-64,-66,128,128)
  c.lineCap=c.lineJoin='round'
  illustrator(c).portrait(time)
}
for (const button of [assistant,host]) avatar(12,button.querySelector('canvas'))
function dismiss() {
  clearTimeout(greeting)
  get('hello').hidden=true
  get('welcome-hello').hidden=true
}
assistant.addEventListener('click',dismiss)
get('welcome').addEventListener('click',dismiss)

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

function scene(c,shapes) {
  const art=illustrator(c)
  return (t,w,h,target)=>{
    const between=(start,end)=>smooth(clamp((t-start)/(end-start)))
    const s=Math.min(1.7,w/372,h/440)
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
    const backdrop=c.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.67)
    backdrop.addColorStop(0,'#412215')
    backdrop.addColorStop(.5,'#19100e')
    backdrop.addColorStop(1,'#0b0909')
    c.fillStyle=backdrop
    c.fillRect(0,0,w,h)
    // Shift the key light with the rider. Depth layers dim together at handoff.
    glow(c,mix(cx,x,between(3,5)),mix(cy-32*s,y+35*s,between(3,5)),198*s,'#f061193a')
    if(t>3.2) {
      c.globalAlpha*=between(3.2,4.6)
      glow(c,x,road(x/w),138*s,'#ff883435')
      for(let i=0;i<12;i++) {
        const offset=(i*.618+2-travel*(.1+.07*(i%3)))%1
        const py=h*(.30+.36*((i*.342)%1))
        art.dot(offset*w,py,s*(1.5+i%4),'#ffbb7219')
      }
    }
    c.restore()

    {
      c.save()
      c.font=font
      const a=c.measureText('Twiggy').width, b=c.measureText('Genie').width
      const textX=cx+mix((a-b)/2,-b/2,between(2,3.6))*s
      const textY=cy+s*mix(90,-4,between(2.55,3.84))
      c.translate(textX,textY+12*s*(1-between(.32,1)))
      c.scale(s,s)
      c.globalAlpha=between(.32,1)*(1-between(2,2.9))
      c.fillStyle=cream
      c.fillText('Twiggy',-a,0)
      c.globalAlpha=between(.32,1)*(1-between(4,4.25))
      c.shadowColor='#130905'
      c.shadowBlur=8*s
      c.fillStyle=orange
      c.fillText('Genie',0,0)
      c.restore()
      // Let the name pass behind the unfolding fold before its ink lifts off.
      unfoldRibbon(c,art,t,w,cx,cy,s,road,between)
      if(t>3.8 && t<6.6) {
        c.save()
        c.translate(x,y)
        c.scale(s,s)
        shimmer(c,art,t,between,false)
        c.restore()
      }
      if(t>4 && t<5.9) {
        c.save()
        c.globalCompositeOperation='lighter'
        shapes.forEach(({from,to,left},i)=>{
          const q=between(4.08+i*.055,5.45+i*.055)
          const gather=smooth(clamp(q/.63))
          const release=smooth(clamp((q-.63)/.37))
          const focus=to[Math.floor(to.length*.5)]
          const tx=x+focus[0]*s
          const ty=y+focus[1]*s
          const arc=Math.sin(q*Math.PI)*s*(32+i*5)
          const intensity=Math.sin(q*Math.PI)
          const lightX=mix(textX+(left+10)*s,tx,gather)
          const lightY=mix(textY-17*s,ty,gather)-arc
          c.globalAlpha=between(4,4.22)*(1-release)
          c.fillStyle=cream
          for(let j=0;j<from.length;j++){
            const p=from[j]
            const r=to[Math.floor(j*to.length/from.length)]
            const dx=mix(textX+(left+p[0])*s,tx,gather)
            const dy=mix(textY+p[1]*s,ty,gather)
            const size=s*(1+.5*release)
            c.fillRect(mix(dx,x+r[0]*s,release),mix(dy,y+r[1]*s,release)-arc,size,size)
          }
          c.globalAlpha=intensity
          glow(c,lightX,lightY,s*(14+28*intensity),'#ff972dcb')
          art.dot(lightX,lightY,4*s*intensity,'#ffebbe')
        })
        c.restore()
      }
    }
    if(t>3.8 && t<4.85) {
      c.save()
      c.translate(x,y)
      c.scale(s,s)
      shimmer(c,art,t,between,true)
      c.restore()
    }
    if(t<4.85) return
    const px=mix(x,target.x,dock)
    const py=mix(y,target.y,dock)-Math.sin(dock*Math.PI)*s*44
    const scale=mix(s,target.size/128,dock)
    c.save()
    c.translate(px,py)
    c.scale(scale,scale)
    if(t<10.85) {
      c.save()
      c.globalAlpha=between(4.85,5.56)*(1-dissolve)
      const speed=Math.sin(travel*Math.PI)
      c.save()
      c.translate(0,146)
      c.scale(1,.135)
      glow(c,0,0,107,'#100916ec')
      c.restore()
      c.translate(0,144)
      c.rotate(pitch*(1-dock))
      c.translate(0,-144)
      if(speed>0) for(let i=0;i<3;i++) {
        const v=58+i*21
        art.path('M-80 '+v+'h-'+(speed*(42+i*24)),null,'#ffb652',2+i)
      }
      const beam=c.createLinearGradient(56,0,197,0)
      beam.addColorStop(0,'#ffe8a58a')
      beam.addColorStop(1,'#ffae3800')
      art.path('M56 56 L197 24 L197 113 L56 68Z',beam)
      art.ride((x-start+travel*w*.64)/s,Math.sin(t*15)*speed*2,.1*speed,1)
      glow(c,60,60,24,'#fff7bdd9')
      c.restore()
    }
    shimmer(c,art,t,between,true)
    if(t<5.95) {
      c.save()
      c.globalCompositeOperation='lighter'
      c.globalAlpha=between(4.85,5.25)*(1-between(5.25,5.95))
      glow(c,0,105-146*between(4.85,5.95),99,'#ffa645be')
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
  const landing=!get('welcome').hidden
  const button=landing?host:assistant
  const icon=button.querySelector('canvas')
  const hello=get(landing?'welcome-hello':'hello')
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
    avatar(12,icon)
    if(complete) greeting=setTimeout(dismiss,4200)
    else dismiss()
    if(!complete) (landing?get('demo'):button).focus({preventScroll:true})
  }
  function locateButton() {
    const rect=icon.getBoundingClientRect()
    target={x:rect.left+rect.width/2,y:rect.top+rect.height/2,size:rect.width}
  }
  function layout() {
    w=dialog.clientWidth
    h=dialog.clientHeight
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(3200000/(w*h)))
    canvas.width=Math.round(w*ratio)
    canvas.height=Math.round(h*ratio)
    c.setTransform(ratio,0,0,ratio,0,0)
    locateButton()
  }
  dialog.showModal()
  document.body.classList.add('in-film')
  layout()
  c.fillStyle='#100b09'
  c.fillRect(0,0,w,h)
  const render=scene(c,letterShapes())
  let approaching=false
  function draw(now) {
    start??=now
    time=(now-start)/1000
    if(time>=11) {
      hello.hidden=false
      finish(true)
      const wave=now=>{
        const elapsed=(now-start)/1000
        if(elapsed>=12 || reduced.matches || dialog.open || hello.hidden) return avatar(12,icon)
        avatar(elapsed,icon)
        requestAnimationFrame(wave)
      }
      wave(now)
      return
    }
    // Web fonts can move the landing controls after the first layout.
    if(!approaching && time>=9) { locateButton(); approaching=true }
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
