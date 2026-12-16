// Face every stand towards local -x so the banners read correctly on
// either side of the track. Each bay occupies 14 m of frontage.
export function terrace(b,{point,block,panel,shadow},p,side,bays,covered) {
  const q=side>0?p:{...p,nx:-p.nx,nz:-p.nz}
  const at=(x,y,z)=>point(q,x,y,z)
  const face=(a,c,d,e,color,light=1)=>b.props.quad(a,c,d,e,color,undefined,light)
  const {id}=b.track, small=id==='tsukuba', desert=id==='bahrain'
  const steel=0x647486, silver=0xc3cbd0, dark=0x2b3645, white=0xfff7e8
  const rows=small?7:10, front=small?-3.4:-4.6, rear=front+.92*rows
  const base=small?1.9:2.6, top=base+.46*rows
  const roofHeight=x=>top+3-.07*x
  const frontPost=covered?(desert?top+6:roofHeight(front)):base+.9
  const backPost=covered?(desert?top+2.65:roofHeight(rear)):top+.95
  const [u,v,U,V]=b.regions.crowd

  function column(x,z,h,color) {
    block(b,q,x,h/2,z,.19,h,.19,color)
  }
  for(let i=0;i<bays;i++) {
    const l=14*i-7*bays, r=l+14, m=l+7
    // Open steel trestles under the sloping deck. The corner columns
    // continue through to the canopy on roofed sections.
    const a=at(front,base,l), c=at(front,base,r), d=at(rear,top,r), e=at(rear,top,l)
    face(a,c,d,e,dark)
    face(e,d,at(rear,top+.57,r),at(rear,top+.57,l),steel)
    if(!covered)b.shadows.quad(...[a,c,d,e].map(shadow),0x142232)
    for(const z of i===0?[l+.11,r-.11]:[r-.11]) {
      column(front,z,frontPost,silver)
      column(rear,z,backPost,steel)
      face(at(front,.12,z),at(front,.4,z),at(rear,top,z),at(rear,top-.28,z),steel)
      face(at(rear,.12,z),at(rear,.4,z),at(front,base,z),at(front,base-.28,z),steel)
      face(at(front,base+.81,z),at(front,base+.9,z),at(rear,top+.9,z),at(rear,top+.81,z),silver)
      if(covered)face(at(front,frontPost,z),at(front,frontPost-.23,z),
        at(rear,backPost-.23,z),at(rear,backPost,z),desert?white:steel)
    }
    for(const z of [l,m]) {
      face(at(front,0,z),at(front,.15,z),at(front,base,z+7),at(front,base-.15,z+7),steel)
      face(at(front,0,z+7),at(front,.15,z+7),at(front,base,z),at(front,base-.15,z),steel)
    }
    column(front,m,base+.9,silver)

    // Twenty spectators per row. Cycle thirds of the same atlas to keep
    // the crowd at human scale and prevent identical neighbouring bays.
    for(let j=0;j<rows;j++) {
      const x=front+j*.92, y=base+j*.46, col=(i+j)%3, row=(j+i*3)%10
      const seat=(h,z)=>at(x+.46,y+h,z)
      b.signs.quad(seat(.15,l+1.24),seat(.15,r-.12),seat(1.08,r-.12),seat(1.08,l+1.24),
        0xffffff,[u+col*(U-u)/3,v+row*(V-v)/10,u+(col+1)*(U-u)/3,v+(row+1)*(V-v)/10],
        covered ? .69 : 1)
      for(const step of [0,1]) {
        const stair=(s,h,z)=>at(x+.46*(step+s),y+.23*(step+h),l+z)
        face(stair(0,0,0),stair(0,0,1.16),stair(0,1,1.16),stair(0,1,0),steel)
        face(stair(0,1,0),stair(0,1,1.16),stair(1,1,1.16),stair(1,1,0),silver)
      }
    }

    // Rail banners sit high enough to remain visible above the Armco.
    const rail=(h,z)=>at(front-.12,base+h,z)
    face(rail(-.68,l),rail(-.68,r),rail(.36,r),rail(.36,l),small?0x15519a:0xb81d35)
    face(rail(.81,l),rail(.81,r),rail(.9,r),rail(.9,l),silver)
    if(id==='monza'&&i%2===0) {
      for(const [j,color] of [0x00894a,white,0xe82438].entries()) {
        const z=l+1+j*4
        const stripe=(h,s)=>at(front-.16,base+h,z+s)
        face(stripe(-.83,0),stripe(-.83,4),stripe(.45,4),stripe(.45,0),color)
      }
    } else {
      const key=small?(i%2?'velocity':'circuit'):desert?(i%2?'kaze':'tsukuba'):'number'
      panel(b,key,q,front-.16,base-.15,m,key==='number'?3.36:5.48,1.02,Math.PI/2)
    }

    if(!covered)continue
    if(desert) {
      // Alternating front and rear peaks form a pair of fabric saddles.
      column(rear,m,top+6,white)
      const edge=(k,back)=>at(back?rear:front,top+((k%2===back)?6:2.6),l+k*7)
      for(let j=0;j<2;j++) {
        const middle=at(0,top+4,l+7*j+3.5)
        const corners=[edge(j,0),edge(j+1,0),edge(j+1,1),edge(j,1)]
        for(let k=0;k<4;k++)face(corners[k],corners[(k+1)%4],middle,middle,white,[1.12,.91,.75,.96][k])
        b.shadows.quad(...corners.map(shadow),0x192339)
      }
    } else {
      const roof=(x,z)=>at(x,roofHeight(x),z)
      const rim=[roof(front-.92,l),roof(front-.92,r),roof(rear+.66,r),roof(rear+.66,l)]
      face(...rim,0x9caab2)
      b.shadows.quad(...rim.map(shadow),0x142232)
      block(b,q,front-.92,roofHeight(front-.92),m,.15,.51,14,small?0x15519a:0xdd2538)
    }
  }
}
