// Local coordinates are centred on the visor. Tyres touch the road at y=144.
export function illustrator(c) {
  const ink = '#132132', cream = '#fff6de'
  const path = (d, fill, stroke, width=2) => {
    const p = new Path2D(d)
    if (fill) { c.fillStyle=fill; c.fill(p) }
    if (stroke) { c.lineWidth=width; c.strokeStyle=stroke; c.stroke(p) }
  }
  const dot = (x,y,r,color,ry=r) => {
    c.beginPath()
    c.ellipse(x,y,r,ry,0,0,2*Math.PI)
    c.fillStyle=color
    c.fill()
  }
  function shade(y,h,a,b) {
    const g=c.createLinearGradient(0,y,0,y+h)
    g.addColorStop(0,a)
    g.addColorStop(1,b)
    return g
  }
  // Shared curved highlights keep the small chat avatar and the film consistent.
  function enamel(x,y,r,high,mid,low) {
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,high)
    g.addColorStop(.56,mid)
    g.addColorStop(1,low)
    return g
  }
  function helmet() {
    path('M-43 1 Q-48 -48 -5 -49 Q35 -51 40 -9 L47 -6 Q52 0 42 1 L-25 7 L-27 17 Q-44 20 -43 1',enamel(-15,-37,58,'#ffe599','#ff8a25','#c3360b'),ink,3)
    path('M-36 -22 Q-25 -45 -1 -44 Q-24 -37 -28 -22Z','#ffdc89')
    path('M-24 -4 Q8 -13 40 -9 L47 -6 Q51 0 42 1 L-25 7Z',shade(-10,16,'#ffca67','#cd370d'),ink)
    path('M-4 -33 L20 -38 L22 -33 L-2 -28Z M5 -29 L12 -30 L9 -17 H2Z',cream)
    dot(-35,6,9,ink)
    dot(-35,6,6,enamel(-37,3,9,'#accbd8','#526d81','#112131'))
    path('M-31 -32 Q-17 -49 6 -45 M-20 -3 Q10 -10 35 -8',null,'#ffefb9af',1.7)
    path('M28 -34 Q38 -24 39 -12',null,'#ffb259',2.5)
  }
  function face(blink,smile) {
    path('M-34 3 Q-36 -26 0 -26 Q38 -26 37 7 Q41 34 15 39 Q-3 43 -1 49 Q-22 46 -29 29 Q-39 24 -34 3',ink)
    path('M-28 -3 L33 -6 Q43 27 15 29 Q7 26 1 29 Q-25 28 -28 -3',enamel(16,14,40,'#abffdd','#43d9cb','#078f9d'))
    path('M-27 4 L32 -3 L35 4 Q2 3 -26 11Z','#04294042')
    path('M-26 17 Q-34 33 -10 42 Q-15 46 -23 41 Q-14 58 5 47 Q5 41 17 39 Q37 35 36 15 Q29 28 19 22 Q9 17 0 23 Q-12 29 -26 17',ink)
    path('M-20 33 Q-13 42 -1 39',null,'#30506a',3)
    for (const x of [-6,23]) {
      dot(x,10,4,ink,Math.max(.8,6*(1-blink)))
      if(blink<.6) dot(x+1,8,1.4,'white')
    }
    path('M-12 1 Q-7 -2 -1 1 M18 0 Q23 -3 27 -1',null,ink,2.5)
    dot(9,17,4,'#10939d',2)
    path('M2 26 Q10 '+(31+5*smile)+' 19 25 Q10 28 2 26',cream)
    dot(-28,21,4,'#ffb737')
  }
  function jacket() {
    path('M-31 83 L-26 48 Q-18 30 4 33 Q27 34 28 78 Q0 91 -31 83',enamel(11,56,39,'#ffca70','#ff7324','#b72e0c'),ink,3)
    path('M-18 43 Q-10 55 -13 83 M14 46 L18 81',null,ink,5)
    path('M-25 72 L24 69',null,cream,4)
  }
  function glove() {
    path('M-11 9 L-16 -3 Q-17 -9 -11 -6 L-7 -2 L-9 -15 Q-8 -21 -3 -17 L0 -8 L2 -19 Q6 -23 9 -17 L8 -6 Q14 -17 17 -10 L13 5 Q11 12 6 14Z',cream,ink,3)
    path('M-9 10 L7 13',null,'#f97930',5)
  }
  function portrait(t) {
    jacket()
    face(Math.max(0,1-Math.abs(t-11.31)*18),Math.min(1,Math.max(0,t-11)*3))
    helmet()
    c.save()
    c.translate(37,32)
    c.rotate(.28+Math.sin((t-11)*14)*.42)
    glove()
    c.restore()
  }
  function pack() {
    path('M-67 76 L-70 35 Q-70 29 -62 28 L-34 25 Q-26 25 -25 33 L-22 78Z',shade(26,50,'#ff973e','#d53b0e'),ink,3)
    path('M-68 36 L-57 41 L-54 75 L-66 74Z','#84241288')
    path('M-67 32 L-37 29',null,'#ffdc90',2)
    path('M-68 44 L-28 40 M-65 70 L-31 66',null,ink,3)
    path('M-57 52 L-41 49 L-40 53 L-56 56Z M-51 55 L-46 54 L-48 64 L-53 64Z',cream)
  }
  function ride(distance,bounce,lean,amount) {
    for(const x of [-56,61]) {
      c.save()
      c.translate(x,122)
      dot(0,0,22,shade(-22,44,'#475369','#080815'))
      dot(0,0,18,'#0e111f')
      c.rotate(distance/22)
      dot(0,0,15,'#eff9ee')
      dot(0,0,12,'#425163')
      path('M-12 0H12 M0 -12V12',null,ink,4)
      dot(0,0,6,enamel(-2,-3,9,'#fff5af','#ff893c','#a23615'))
      c.restore()
    }
    c.save()
    c.translate(0,bounce)
    path('M-84 115 Q-79 84 -40 84 L-15 85 L0 110 H30 L39 70 L56 70 Q63 87 63 98 Q39 103 40 123 H-56Z',shade(85,39,'#ffce63','#df370d'),ink,3)
    path('M-79 113 Q-49 104 -7 109 L-2 118 L-57 120Z','#ae2b1266')
    path('M-73 98 Q-58 83 -27 89 M41 75 L39 92',null,'#fff0c0b5',2.6)
    path('M-67 84 H-12 M51 71 L48 56 H33 M49 96 L62 121',null,ink,7)
    path('M-40 99 H-18 M1 116 H27',null,cream,4)
    dot(54,62,10,ink)
    dot(57,61,7,cream)
    path('M-7 81 L14 84 L14 104 H24',null,ink,13)
    path('M11 105 H26',null,cream,6)
    c.translate(0,80)
    c.rotate(lean)
    c.translate(0,-80)
    pack()
    jacket()
    path('M-8 52 Q0 71 32 55',null,ink,19)
    path('M-8 52 Q0 71 32 55',null,'#ff7c29',13)
    c.save()
    c.translate(34,55)
    c.scale(.58,.58)
    c.rotate(1.3)
    glove()
    c.restore()
    face(0,amount)
    helmet()
    c.restore()
  }
  return {ride,portrait,shade,dot,path,helmet,face,jacket,pack}
}
