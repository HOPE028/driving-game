import {iron,slate,coal,brass,ice,both} from './gotham-masonry.js'

const red=0xff2639,clay=0x874837,steel=0x697483

// Reused cold store. Keep the red crown visible from the overpass.
export function club(s){
  const {w,d,far,near,max,box,level,wall,lit,beam,drum,art,halo,glow,ground,window,doors,solid}=s
  if(!near){
    level(0,w,18,d,1,0xe1ad97)
    box(-4,19.1,d*.59,w*.64,2.24,d*.6,iron)
    for(const side of both){
      const u=side*19
      drum(u,17,d-7,2.1,15,clay,1.56,12)
      drum(u,31.2,d-7,1.76,.42,red,1.76,12,lit)
      box(side*13,23,2,.39,10,1.3,slate)
    }
    box(0,24.9,2,25.7,12.05,1.1,coal)
    if(far)return
    solid(0,d*.5,w,d,18)
    art('iceberg',0,24.9,1.39,25,11.75,1.63)
    for(let i=-3;i<=3;i++){
      const u=i*3.35
      beam([u,18,2],[u,26,2],.35,iron)
      halo(u,20.6,1.28,6.1,red,.52)
    }
    // Deep brick piers and iron-framed canopy facing Tribune Street.
    for(let i=-4;i<=4;i++){
      const u=i*6.4
      box(u,9,-.26,1,18.12,.87,clay)
      box(u,18.13,-.36,1.3,.49,1.35,steel)
    }
    for(const y of [5.2,11.4,17.38])box(0,y,-.54,w+.48,.42,.58,iron)
    box(0,3.1,-.66,w-.8,6.2,.76,0x292531)
    box(0,6.14,-3,22,.88,6.12,coal)
    for(const y of [5.86,6.14,6.42])wall(0,y,-6.12,21.92,.082,red,lit,1.6)
    for(const side of both){
      box(side*10.42,3,-5.6,.41,6,.41,iron)
      solid(side*10.42,-5.6,.44,.44,6)
      box(side*10.42,3,-5.85,.15,5.72,.09,red,lit)
      halo(side*10.42,3,-5.96,3.9,red)
      glow(side*10.42,3,-5.9,14,red,1)
      glow(side*20,4,-3,13,ice,.51)
      art('admission',side*7.48,2.44,-1.21,4.45,2.27,1.14)
      box(side*16,10,-.32,5.67,7.65,.71,iron)
      for(let j=0;j<6;j++)wall(side*16,7.2+j*1.07,-.73,5.18,.33,j%2?red:0x84112e,lit)
    }
    glow(0,3,-3,14,0xff6146,.93)
    ground(0,-8,w+2,16,0x595564)
    return
  }
  for(const side of both){
    doors(side*2.16,.14,-1.34,3.51,steel,red)
    for(const y of [7,12.37])for(const u of [3.18,9.58,22.4]){
      window(side*u,y,-.46,4.13,4.26,0,iron,y>8)
      s.art(u===9.58?'furnace':'twilight',side*u,y+(y>8?1.34:2.09),-.52,3.82,y>8?2.45:3.97)
      if(max)for(const dx of [-1.66,1.66]){
        box(side*u+dx,y+1.1,-.69,.06,2.16,.058,iron)
        for(let k=0;k<3;k++)wall(side*u+dx,y+.18+k*.87,-.74,.13,.09,steel)
      }
    }
    for(let i=0;i<2;i++){
      const u=side*(14.2+7.88*i)
      box(u,2.59,-1.08,7.2,5.12,.17,iron)
      for(let k=1;k<=(max?24:9);k++)wall(u,.26+4.53*k/(max?24:9),-1.19,7.1,.054,steel)
      box(u,4.73,-1.57,2.31,.2,.84,slate)
      wall(u,4.62,-1.99,2.14,.078,ice,lit)
      for(const dx of [-2.95,2.95])drum(u+dx,.08,-1.92,.14,1.1,brass)
    }
    for(let i=0;i<4;i++){
      const u=side*4.86,v=-3-i*2.33
      drum(u,.08,v,.16,.07,brass)
      drum(u,.15,v,.047,.92,brass)
      drum(u,1.07,v,.088,.11,brass)
      if(i<3)for(let j=0;j<7;j++){
        const p=k=>s.at(u,1-.31*Math.sin(k*Math.PI/7),v-k*2.33/7)
        const lo=k=>{const a=p(k);a[1]-=.096;return a}
        s.body.quad(p(j),p(j+1),lo(j+1),lo(j),0x992033)
      }
    }
    for(let i=0;i<5;i++){
      const a=i*1.17
      box(side*(6+a*.79),5.56,-3.51,.1,.14,4.97,red,lit)
    }
    for(const u of [11.86,24.08]){
      drum(side*u,.22,-1,.15,16.83,steel)
      for(let j=0;j<8;j++)drum(side*u,.74+j*2,-1,.19,.09,iron)
    }
  }
  ground(0,-5.95,8.6,9.3,0x68172e,.09,s.body)
  for(const u of [-4.09,4.09])ground(u,-5.95,.065,9.21,brass,.105,lit)
  box(0,6.97,-5.77,11.94,1.1,.41,coal)
  s.sign(0,6.97,-6.01,11.83)
  for(let i=-10;i<=10;i++){
    box(i*.87,5.61,-5.68,.053,.37,.063,steel)
    wall(i*.87,5.39,-5.72,.13,.12,0xffce88,lit,1.41)
  }
}

export const bowery={club}
