import {both,iron,slate,coal,glass,bronze,gold} from './gotham-masonry.js'

const clay=0x80564a,concrete=0x887e74,zinc=0x979795,amber=0xdc883b

// Brick vacuum tube plant on the bend of Tricorner Road. The furnace
// light, chimney and pipes remain visible above the freight apron.
export function tubeWorks(s){
  const {near,box,lit,art,solid,drum,glow,halo,beam,f,b,sign}=s
  if(!near){
    box(2.72,7.37,22,44.4,14.72,34.96,clay)
    solid(2.72,22,45.02,35.93,15.08)
    box(2.72,.34,22,45.63,.68,36.31,concrete)
    box(2.72,.096,22,45.88,.185,36.55,iron)
    box(25.71,4.76,22,1.12,9.51,35.05,slate)
    solid(25.95,22,1.49,35.6,9.52)
    for(const x of [-23.97,-25.55]){
      const z=x<-24?8.66:17.78,r=x<-24?3.93:.67
      drum(x,.02,z,r,12.46,zinc,r,18)
      solid(x,z,r*2,r*2,12.92)
    }
    // Brick stack, lightning rod and obstruction lamp at the boiler end.
    drum(-25.2,0,31,2.18,29.7,0x643d36,1.34,20)
    solid(-25.2,31,3.73,3.73,30)
    drum(-25.2,29.68,31,1.53,.33,iron)
    box(-23.82,30.27,31,.18,.31,.18,0xf45939,lit)
    halo(-23.82,30.31,31,1.52,0xec4227,.75)
    for(const v of [11.87,31.36])box(2.5,15.6,v,38.3,1.45,3.28,iron)
    for(const x of [-8.2,11.8]){
      art('terminalGlass',x,11.47,3.861,16.87,2.25,.42)
      glow(x,4.1,2.31,12.7,0xffb787,.81)
      box(x,4.38,3.52,1.88,.087,.32,0xffcd8a,lit)
      box(x,4.49,3.54,2.01,.16,.45,iron)
    }
    glow(6.1,3.9,2,8.27,0xffc384,.74)
    box(5.97,.93,3.19,2.21,1.84,1.56,concrete)
    solid(5.97,2.16,2.21,3.62,1.84)
    box(-7.92,15.91,4.38,18.34,2.28,.33,iron)
    sign(-7.92,15.93,4.155,17.93)
    return
  }
  for(const x of [-25.5,-23.39]){
    drum(x,0,24.27,.19,9.7,zinc)
    box(x,9.67,18.11,.39,.37,12.53,zinc)
    box(x,9.67,26.18,.39,.37,4.24,zinc)
  }
  for(let i=0;i<11;i++){
    const y=2.7+i*2.66
    drum(-25.2,y,31,2.27-.028*y,.115,iron,2.27-.028*y,20)
  }
  for(const k of both)box(-23.14,15,31+k*.33,.064,29,.064,iron)
  for(let i=0;i<64;i++)box(-23.14,1+i*.45,31,.066,.065,.76,zinc)
  for(let j=0;j<5;j++)box(-15.9+j*4.01,14.98,4.44,.138,2.79,.18,slate)
  for(let i=0;i<9;i++){
    box(5.98,.108+i*.204,.118+i*.268,2.24,.218,.293,concrete)
    box(5.98,.197+i*.204,-.008+i*.268,2.29,.041,.074,zinc)
  }
  // Match the actual sixteen arched openings of the loading frontage.
  for(const [k,x] of [-16.9,-14.9,-12.7,-9.8,-7.57,-4.56,-2.36,-.2,3.87,6.15,8.5,11.8,14.13,17.26,19.64,21.83].entries()){
    s.arch(x,6.96,3.85,.56,.37,.14,0x966147)
    box(x,6.46,3.887,.826,1.087,.117,iron)
    for(const dir of both){
      box(x+dir*.46,6.43,3.814,.096,1.077,.208,0x86533a)
      s.wall(x+dir*.186,6.48,3.817,.313,.916,k%4?glass:gold,k%4?b.relief:lit,.46)
    }
    box(x,5.87,3.784,1.121,.114,.384,concrete)
    box(x,6.4,3.804,.742,.06,.053,iron)
    if(b.ultra&&k%4)s.f.wall(b.panes??b.relief,x,6.48,3.774,.681,.904,undefined,0x8ba2b8)
  }
  // Metal cornices, projecting masonry piers and pipe straps cast
  // different profiles when seen obliquely from the avenue.
  for(const x of [-18.97,1.07,24.4]){
    box(x,7.86,3.91,.96,14.12,.59,0x705548)
    for(let i=0;i<15;i++)box(x,1.14+i*.94,3.62,1.02,.047,.16,0x473c34)
    box(x,.92,3.74,1.34,.78,.91,concrete)
    box(x,14.62,3.83,1.28,.38,.91,bronze)
  }
  for(const x of [-11.08,-6.12,9.98,15.71]){
    for(const side of both)box(x+side*.13,4.44,3.656,.148,7.63,.174,slate)
    for(let i=0;i<6;i++)box(x,.88+i*1.41,3.62,.52,.123,.251,iron)
  }
  for(const y of [1.8,8.41,14.82])box(2.7,y,3.74,45.51,.123,.548,concrete)
  box(5.99,3.22,3.83,1.53,2.8,.221,iron)
  box(5.99,3.19,3.69,1.27,2.59,.084,0x633429)
  for(let j=0;j<4;j++)box(6,3.7+j*.119,3.632,.84,.068,.056,slate)
  box(6.42,2.91,3.573,.18,.067,.132,bronze)
  box(6.01,4.74,3.04,2.6,.16,1.78,slate)
  box(6.01,4.635,3.19,1.01,.09,.28,gold,lit)
  for(const side of both){
    const u=5.94+side*1.13
    const rail=s.wing(u,0,4,0,Math.PI/2)
    rail.beam([.08,1.04,0],[2.36,2.74,0],.062,iron)
    rail.box(2.97,2.74,0,1.27,.063,.07,iron)
    for(let i=0;i<4;i++)box(u,.62+Math.min(i,2)*.814,.13+i*1.14,.067,.898,.069,iron)
  }
  for(const x of [-8.2,11.8]){
    box(x,10.29,3.82,17.45,.176,.33,concrete)
    for(let j=0;j<8;j++){
      const u=x+(j-3.5)*2.09
      box(u,11.5,3.795,.09,2.29,.14,slate)
      if(b.ultra&&j%3)f.wall(b.panes??b.relief,u+1.01,11.48,3.771,1.97,2.19,undefined,0xe8c3a7)
    }
  }
  // The site is rotated with the street, including these vents on the return.
  const end=s.wing(25.61,22,36,0,Math.PI/2)
  for(const u of [-9.2,5.7]){
    end.box(u,8.66,-1.61,2.4,.17,.44,iron)
    end.box(u,8.51,-1.7,2.02,.058,.3,gold,lit)
  }
}

// The two low wings leave the original alley, service court and the
// overhead transfer gallery open. Box contacts follow each wall separately.
export function foundry(s){
  const {box,lit,near,b,art,drum,solid,glow,halo,beam,wing,sign}=s
  if(!near){
    const mill=(x,v,w,d,h,tint)=>{
      box(x,h*.47,v,w-2.35,h*.94,d-2.3,tint)
      solid(x,v,w,d,h)
    }
    mill(-24,12.19,12.15,18.03,9.11,concrete)
    mill(-24,31.84,11.61,21.12,6.7,iron)
    mill(-24,47.11,12.15,9.17,9.11,concrete)
    mill(5.45,16.61,13.65,12.52,6.75,0x7c7772)
    box(5.34,8.97,17.19,9.26,4.97,7.87,0x66615d)
    mill(16.44,26.25,8.64,10.24,9.46,clay)
    mill(18.11,51.9,9.43,10.55,9.37,clay)
    mill(-1.42,54.57,23.97,15.71,17.43,clay)
    mill(-1.32,58.97,23.91,7.03,26.33,0x533b39)
    box(-6.22,8.73,29.31,20.2,1.18,1.34,slate)
    for(const p of [-10.8,-3.7,3.62,10.41]){
      box(p,6.13,46.25,.43,12.2,.35,concrete)
      glow(p,7.42,44,14.51,0xffaa68,.6)
      box(p,7.4,45.94,.82,.14,.39,gold,lit)
    }
    for(let i=0;i<3;i++)art('twilight',-9.1+i*7.46,24.55,55.13,3.97,1.78,.55)
    drum(2.47,28.7,56.6,1.41,3.92,0x4f4338,1.41,18)
    drum(2.47,32.68,56.6,1.86,.96,slate,.03,18)
    for(const sign of both)box(2.47+sign*.93,27.2,56.59,.161,3.49,.18,iron)
    box(-23.84,8.06,3.087,10.02,1.79,.177,iron)
    sign(-23.84,8.06,2.964,9.71)
    glow(6,4.45,1.94,9.82,0xffab61,.52)
    glow(-24,6.8,1.2,17,0xffc58a,.86)
    glow(1.89,5.96,7.94,15.72,0x84bbe8,.67)
    box(1.83,6.37,10.07,2.97,.14,.58,0x8ac7f8,lit)
    box(1.83,6.49,10.07,3.22,.18,.63,iron)
    art('railWorks',5.66,4.53,10.109,5.11,2.56,.96)
    for(const u of [-.78,11.33]){
      drum(u,0,10.09,.134,6.83,0x734535)
      solid(u,10.09,.28,.28,6.82)
    }
    for(const u of [-28.1,-19.5]){
      box(u,9.14,2.81,.88,.19,.47,gold,lit)
      halo(u,9.09,2.8,1.12,gold,.58)
    }
    return
  }
  // Rebuilt pipe runs span the drive with over seven metres of clearance.
  for(let i=0;i<3;i++){
    box(-6.21,8.03+i*.44,28.49,21.45,.278,.31,i===1?bronze:iron)
    drum(4.47,.12,28.49+i*.38,.151,8+i*.44,i===1?bronze:iron)
  }
  for(let i=0;i<7;i++)box(-16.02+i*3.32,8.46,28.38,.16,1.74,.56,slate)
  const wall=wing(-17.6,20,29,0,Math.PI/2)
  for(const u of [-9,0,9]){
    wall.box(u,6.46,-.58,2.17,.17,.71,iron)
    wall.box(u,6.36,-.71,1.41,.09,.42,0xa4c3d1,lit)
  }
  for(const u of [-29.61,-18.63]){
    drum(u,0,3.14,.094,9.62,0x563529)
    for(let j=0;j<4;j++)drum(u,.65+2.32*j,3.14,.128,.11,iron)
  }
  for(let i=0;i<4;i++)drum(2.47,29.14+i*.95,56.6,1.61,.14,iron,1.61,18)
  for(const u of [-16.5,11.3]){
    box(u,4.31,28.42,.26,8.51,.25,iron)
    beam([u,5.54,28.42],[u+Math.sign(-u)*2.92,8.32,28.42],.19,iron)
  }
  for(let i=0;i<6;i++)box(5.76,.43+i*.28,10.12,3.36,.058,.129,iron)
  box(8.42,3.04,10.09,.218,6.03,.142,slate)
  for(const u of [.64,3.32,7.77]){
    box(u,8.92,12.64,.092,4.11,.13,iron)
    box(u,8.93,12.56,.073,3.91,.17,bronze)
  }
  const door=wing(-23.84,3,12,0)
  door.box(0,4.03,0,5.78,5.71,.2,iron)
  door.art('loading',0,4,-.133,5.29,5.33,.78)
  if(b.ultra)for(const u of [-3.23,3.23])door.box(u,1.02,-.19,.22,2.03,.24,amber)
}
