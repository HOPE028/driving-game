// Build the earthworks in the road's cross-sections. Farther out the two
// banks change independently, alternating grassy cuts with open valley views.
const width = (p,side) => side<0 ? p.left : p.right
export function bank(p,side) {
  const s=p.s
  if(s<180 || s>10190)return 0
  const fade=Math.min(1,(s-180)/80,(10190-s)/70)
  const ridge=side*Math.sin(s*.0085)+.64*Math.sin(s*.019+side)
  const rise=fade*(.25+.34*ridge+.11*Math.sin(s*.031))
  if(side<0 && s>5980 && s<6260){
    const mound=Math.sin(Math.PI*(s-5980)/280)**2
    return rise+(.78-rise)*mound
  }
  return rise
}

function meadow(s,side) {
  return s<220 || s>10145 || (side<0 && (s>1350&&s<1730 || s>5710&&s<6350)) ||
    (side>0 && (s>2490&&s<2950 || s>7090&&s<7500 || s>7810&&s<8810))
}

export function eifelScenery(b,{point,block,panel,randomSequence}){
  const {centerline:line,sample,length}=b.track, n=line.length
  const random=randomSequence(5539)
  for(const side of [-1,1]){
    const sections=line.map(p=>{
      const d=width(p,side), slope=bank(p,side)
      return [
        point(p,side*p.halfWidth,-.032),
        point(p,side*d,-.032),
        point(p,side*(d+2),.08),
        point(p,side*(d+9),.08+slope*7),
        point(p,side*37,slope*(35-d)*.87),
        point(p,side*56,slope*(35-d)*.87-24),
      ]
    })
    for(let i=0;i<n;i++){
      const j=(i+1)%n, a=sections[i], c=sections[j]
      const s=line[i].s, next=line[j].s||length
      const lit=.84+side*.24*bank(line[i],side)*line[i].nx
      for(let k=0;k<4;k++){
        const light=k===0?1:k===1?.71:k===2?lit:lit*(meadow(s,side)?.93:.62)
        b.grass.quad(a[k],c[k],c[k+1],a[k+1],0xffffff,[s/10,0,next/10,[.52,.2,.7,1.7][k]],light)
      }
      // On switchbacks the driver can see the back of the next ridge.
      // Continue its wooded slope down towards the floor of the valley.
      b.grass.quad(a[4],c[4],c[5],a[5],0x88a791,[s/14,0,next/14,2.2],.64)
      const low=p=>[p[0],p[1]-60,p[2]]
      b.grass.quad(a[5],c[5],low(c[5]),low(a[5]),0x758c82,[s/13,0,next/13,4],.52)
    }

    // Three irregular lines of evergreens and broadleaf trees, with gaps
    // on the exposed side. Anchor trunks to the same earthen slopes.
    for(let i=0;i<n;i++){
      const p=line[i], open=meadow(p.s,side)
      if(p.s<186 || p.s>10190)continue
      const d=width(p,side), slope=bank(p,side)
      for(let layer=0;layer<3;layer++){
        if(open && (layer<2 || random()<.68))continue
        if(random()<(layer===0?.57:.27))continue
        const x=Math.min(35,d+5+layer*7+random()*6)
        const y=x<d+9 ? .08+slope*(x-d-2) :
          .08+slope*7+(slope*((35-d)*.87-7)-.08)*(x-d-9)/(28-d)
        const species=random()<.68 ? i%2 : 2+i%2
        const u=species*.25,uv=[u+.004,0,u+.246,1]
        const clearing=side<0 && p.s>5910 && p.s<6165
        const h=(10+random()*11+layer*3)*(clearing?.4:1)
        const r=Math.min(x-1,h*(species<2?.34:.47))
        const light=.63+random()*.53+layer*.04
        const [tx,ty,tz]=point(p,side*x,y-.8,random()*3-1.5)
        const angle=random()*Math.PI, dx=r*Math.cos(angle), dz=r*Math.sin(angle)
        // Keep the tower and its approach clear of overlapping crowns.
        if(clearing && p.s>6085 && x>23)continue
        if(b.plant){b.plant([tx,ty,tz],species,h,r/h,false,x-d);continue}
        function branch(x,z,l){
          b.trees.quad([tx-x,ty,tz-z],[tx+x,ty,tz+z],[tx+x,ty+h,tz+z],[tx-x,ty+h,tz-z],0xffffff,uv,l)
        }
        branch(dx,dz,light)
        branch(-dz,dx,light*.88)
      }

      // Project dappled patches onto successive road sections. The light
      // comes from a fixed world direction even around a hairpin.
      if(b.map||open||i%4!==0||side*(p.nx*.88+p.nz*.65)>-.35||random()<.22)continue
      const reach=3+random()*12, start=side*(d+.4), end=side*(d-reach)
      for(let j=0;j<6;j++){
        const a=line[(i+j)%n], c=line[(i+j+1)%n]
        b.shade.quad(point(a,start,.009),point(a,end,.009),point(c,end,.009),point(c,start,.009),
          0xffffff,[0,j/6,1,(j+1)/6])
      }
    }
  }

  // A ruined keep on the left skyline identifies the summit approach.
  if(!b.map)keep(b,{block,panel})

  for(let k=1;k<=10;k++){
    const p=sample(k*1000), x=p.right+.1
    block(b,p,x,1.29,0,.09,2.62,.09,0x8b9291)
    panel(b,'km'+k,p,x,2.18,.08,1.18,1.12)
  }
  // Blue section signs and small timber marshal posts mark changes in rhythm.
  for(const [i,s] of [545,2580,4090,6190,7930].entries()){
    const p=sample(s), x=-p.left-1.4
    for(const dx of [-1,1])block(b,p,x+dx,1.33,0,.115,3.46,.13,0x737d80)
    panel(b,'sector'+i,p,x,2.6,.12,3.4,1.54)
    const q=sample(s+34), u=-q.left-3.7
    block(b,q,u,.65,0,4.1,2.9,4.3,0x775345)
    block(b,q,u,2.72,0,4,1.26,4.15,0x273b48)
    for(const dx of [-1.94,0,1.94])block(b,q,u+dx,2.7,2.1,.13,1.33,.13,0xd2c6ab)
    block(b,q,u,3.45,0,5.2,.25,5.3,0x3a423e)
    block(b,q,u,1.95,2.17,4.12,.28,.12,0xf66524)
  }
  // A footbridge over the valley and another where the fast straight ends.
  for(const s of [3140,8840]){
    const p=sample(s)
    for(const x of [-p.left-1,p.right+1])block(b,p,x,2.65,0,1.1,6,3.4,0x97928a)
    block(b,p,0,5.78,0,27,.74,3.65,0x747b7e)
    block(b,p,0,6.86,0,27,1.73,3.9,0x181d2b)
    panel(b,'bridge',p,0,6.82,1.97,23,1.8)
    for(let j=-13;j<=13;j++)block(b,p,j,8.17,1.75,.06,.94,.06,0x555f60)
    block(b,p,0,8.62,1.75,27,.08,.1,0x434951)
  }
}

function keep(b,{block,panel}){
  const hill=b.track.sample(6120)
  const stone=0x9b8c75, cap=0xc0b49f
  for(const [x,z,w,h] of [[-31,2,5,21],[-31,-9,5,23],[-31,11,6,25],[-30,-19,9,36]]){
    block(b,hill,x,h/2,z,w,h,11,stone)
    block(b,hill,x,h-.3,z,w+.34,.59,11.4,cap)
    for(let j=-4;j<=4;j+=2){
      block(b,hill,x+w/2-.44,h+.52,z+j,1.06,1.04,1.15,stone)
      if(h>23)block(b,hill,x+w/2,h-3.3,z+j,.05,1.43,.38,0x392e29)
    }
    if(h>24)for(let j=-2;j<=2;j+=2){
      block(b,hill,x+j,h+.52,z+5,1.15,1.04,1.06,stone)
      block(b,hill,x+j,h-3.3,z+5.5,.42,1.43,.05,0x392e29)
    }
  }
  block(b,hill,-30,39,-19,.14,7,.14,0x53514a)
  panel(b,'flag',hill,-28.1,41.1,-18.72,4.2,2.42,.13)
}
