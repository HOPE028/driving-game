import {both,bronze,coal,glass,gold,ice,iron,slate} from './gotham-masonry.js'
import {poster} from './gotham-posters.js'

function apron(s,x,v,w,d){
  if(!s.b.road)return
  const pt=(i,j)=>s.at(x+w*i,.049,v+d*j)
  s.b.road.quad(pt(0,0),pt(1,0),pt(1,1),pt(0,1),0xc6bdaf,[0,0,w/10,d/10])
  for(let i=0;i<2;i++){
    const u=x+2.1+i*(w-4.2)
    s.ground(u,v+.91,.61,1.35,iron,.061,s.body)
    for(let j=0;j<9;j++)s.ground(u,v+.34+.142*j,.5,.063,coal,.068,s.body)
  }
}

const clay=0x76473d,steel=0x657483,red=0xa12b23

// The two-storey steel windows sit behind the broken panes of the original
// factory. The dark returns carry the same mullion grid on a slow link.
function printshop(s){
  const {near,solid,box,glow,lit}=s
  if(!near){
    apron(s,-9,-5.1,18,6)
    solid(0,10,18.38,18.38,12.25)
    box(0,5.86,10,16.84,11.7,16.84,clay)
    box(0,11.94,10,18.76,.42,18.76,steel)
    box(0,11.42,10,18.37,.39,18.37,iron)
    box(0,12.37,11,8.1,1.02,6.38,iron)
    for(let j=0;j<4;j++){
      const a=j===0?s:s.flank(j===1?1:j===2?0:-1)
      for(const y of [3.55,9.17]){
        for(let i=0;i<4;i++){
          const u=(i-1.5)*4.52
          a.wall(u,y,1.537,3.02,3.31,glass)
          if((j+2*i+y|0)%5===1)a.wall(u,y+.8,1.513,2.8,1.3,j%2?0xffa261:0xbadcf7,lit,.39)
          for(const k of [-1,0,1])a.wall(u+k*.89,y,1.494,.057,3.34,iron)
          for(const k of both)a.wall(u,y+k*.52,1.48,3.08,.064,iron)
        }
      }
      a.glow(0,3.4,-2,10,j===0?0xffa864:0xb1cff2,.53)
    }
    glow(7,2.7,-1.65,5,0xff9d52,.69)
    return
  }
  for(const a of [s,s.flank(-1),s.flank(1),s.flank(0)]){
    // Steel sills catch light below the recessed original frames.
    for(let i=0;i<4;i++){
      const u=(i-1.5)*4.5
      for(const y of [1.52,7.52]){
        if(i===3&&y<2&&a===s)continue
        a.box(u,y-.056,.718,3.16,.09,.47,steel)
        if(s.b.panes)a.f.wall(s.b.panes,u,y+1.47,.978,2.93,2.9,undefined,0x8598af)
      }
    }
    for(const u of [-4.62,4.62]){
      a.box(u,6.07,.24,.53,.81,.32,iron)
      a.box(u,6.19,-.09,.15,.17,.74,steel)
      a.box(u,6.15,-.48,.88,.17,.4,iron)
      a.wall(u,6.045,-.62,.69,.107,0xffc988,lit)
      a.halo(u,5.99,-.7,1.78,0xffc488,.63)
    }
    for(const u of [-9.02,9.02]){
      a.drum(u,.29,.36,.094,11.6,slate,.094,8)
      for(let k=1;k<12;k+=2)a.box(u,k,.42,.23,.099,.25,steel)
    }
  }
  // Safety rails and a ladder above the alley. The painted ground floor
  // stays clear so headlights can pick out the street art.
  for(const k of both){
    s.box(k*4.05,13.17,11,.07,.07,6.45,iron)
    s.box(k*4.05,13.54,11,.09,.08,6.45,steel)
    for(let j=-3;j<=3;j+=2)s.box(k*4.05,13.16,11+j,.073,.76,.073,steel)
  }
  s.box(6.74,5.52,.38,3.71,.21,1.72,iron)
  s.box(6.74,5.46,-.51,3.75,.29,.08,steel)
  for(const k of both){
    s.beam([6.74+k*1.71,6.62,.67],[6.74+k*1.71,5.59,-.41],.064,iron)
    s.box(6.74+k*1.57,.19,.4,.38,.29,.86,slate)
  }
  s.box(6.74,5.38,.12,2.39,.066,.13,gold,lit)
  s.halo(6.74,5.29,.06,2.47,0xffb462,.51)
  const rear=s.flank(0)
  for(const k of both)rear.box(-4.49+k*.39,7.4,-.04,.085,11.74,.09,steel)
  for(let y=1.68;y<=13.2;y+=.36)rear.box(-4.49,y,-.04,.85,.052,.069,iron)
}

function gasoline(s){
  const {solid,box,wall,ground,lit,glow,halo}=s
  if(!s.near){
    // The rear workshop is stepped. A full rectangular collider would
    // close the lane behind the vending machines and the service yard.
    apron(s,-16.28,-5.1,32.56,37.83)
    solid(-9.21,25.36,10.42,13.96,5.39)
    solid(.74,22.26,9.5,7.81,5.37)
    solid(.64,17.8,6.55,1.38,3.4)
    solid(7.13,22.13,3.4,7.71,3.07)
    solid(14.7,4.93,.51,.61,5.84)
    box(-9.2,2.51,26.06,9.99,4.81,12.12,steel)
    box(.66,2.58,22.56,9.17,4.91,6.61,slate)
    for(const u of [-12.42,-10,-6.04,-4.32]){
      wall(u,2.71,19.48,2.25,2.41,glass)
      wall(u,3.21,19.46,2.17,.96,gold,lit,.44)
    }
    box(-8.16,5.59,11.43,11.77,.28,14.35,coal)
    for(const u of [-11.25,-4.89]){
      for(const v of [8.76,17.1]){
        solid(u,v,.42,.46,5.42)
        box(u,2.76,v,.18,5.5,.18,steel)
      }
    }
    for(const u of [-9.65,-6.46]){
      solid(u,8.75,1.55,.99,3.12)
      box(u,1.53,8.75,1.13,2.57,.43,red)
      glow(u,3.18,8.75,9.2,0xdbeaff,.56)
    }
    glow(-8,4.83,14.47,9.74,0xffb765,.76)
    glow(.19,2.4,16.15,8.5,0xff9445,.66)
    glow(14.7,2,3.55,6.5,0xff7836,.64)
    return
  }
  // Cool fluorescents on the underside, with warm maintenance lights
  // over the shop and the backlit direction marker at the curb.
  for(const v of [4.98,11.14,16.36]){
    for(const u of [-12.36,-8.02,-3.72]){
      box(u,5.09,v,2.56,.13,.56,iron)
      for(const k of both)box(u,5.005,v+.139*k,2.43,.077,.081,ice,lit)
      halo(u,4.91,v,1.63,0xaaddff,.45)
    }
  }
  if(s.b.posters){
    const [l,b,r,t]=poster('vending')
    for(let i=0;i<2;i++){
      const x=-2.16+i*1.69
      s.f.wall(s.b.posters,x,1.991,17.04,1.41,1.81,[l+(r-l)*i*.5,b,l+(r-l)*(i+1)*.5,t],0xffffff)
      box(x,2.94,16.99,1.46,.063,.15,ice,lit)
      box(x,.71,17,1.01,.29,.16,iron)
      box(x,.72,16.91,.92,.17,.09,coal)
      halo(x,2.91,16.86,.81,ice,.47)
    }
    box(-8.17,4.36,18,8.41,.86,.31,coal)
    const [x0,y0,x1,y1]=poster('service'),cut=y0+.32*(y1-y0)
    s.f.wall(s.b.posters,-8.17,4.36,17.82,8.32,.79,[x0,y0,x1,cut])
    const board=s.wing(-4.86,11.17,12.5,.49,Math.PI/2)
    for(const face of [board,board.flank(0)]){
      face.f.wall(s.b.posters,0,8.36,-.05,12.18,2.21,[x0,cut+.033*(y1-y0),x1,y1])
    }
  }
  if(s.b.panes){
    for(const [u,v,W,H,y] of [[-11.66,18.449,5.07,2.17,2.65],[-8,18.43,1.94,2.08,2.58],[-5.13,18.42,3.48,2.07,2.6],
      [-2.16,17,1.42,1.81,1.99],[-.47,17,1.42,1.81,1.99]]){
      s.f.wall(s.b.panes,u,y,v,W,H,undefined,0xc2dda8)
    }
  }
  for(const x of [-9.65,-6.46]){
    box(x,1.76,8.75,1.23,2.56,.895,0x9b2e23)
    box(x,3.066,8.75,1.3,.09,.93,iron)
    box(x,3.133,8.75,1.22,.07,.85,steel)
    for(const k of both){
      const pump=s.wing(x,8.75,1.36,.92,k<0?Math.PI:0)
      pump.box(0,2.17,.02,1.16,.65,.13,steel)
      pump.box(0,2.17,-.063,1.09,.59,.074,iron)
      if(s.b.posters)pump.art('fuel',0,2.17,-.113,1.04,.53)
      pump.box(0,2.52,-.07,1.21,.04,.18,slate)
      pump.box(0,2.48,-.12,1.03,.025,.042,ice,lit)
      pump.box(0,1.66,.021,1.04,.29,.097,coal)
      for(let i=0;i<3;i++){
        pump.wall((i-1)*.324,1.68,-.047,.26,.18,[0xfabd46,0xcc3e26,0x578c68][i])
        pump.wall((i-1)*.324,1.67,-.055,.18,.033,iron)
      }
      for(let j=0;j<5;j++)pump.wall(0,.72+.073*j,-.026,.76,.034,iron)
      for(const i of both)pump.box(i*.597,1.79,.005,.065,2.52,.076,steel)
    }
  }
  for(const v of [4.32,14.91]){
    for(const u of [-11.3,-8.05,-4.8]){
      ground(u,v,.091,2.3,0xe2ce98,.128,s.b.paint??s.body)
    }
  }
  for(const x of [2.32,5.28,8.24,11.2]){
    ground(x,7.95,.109,5.21,0xe7dfce,.132,s.b.paint??s.body)
    box(x+1.43,.179,10.46,1.71,.23,.24,0x978472)
  }
  for(const u of [-13.17,-3.43,-1.23,4.79]){
    box(u,4.12,17.86,.61,.35,1.34,bronze)
    wall(u,4,17.16,.5,.19,gold,lit)
    halo(u,3.98,17.1,1.81,gold,.56)
  }
  for(const k of both){
    const f=k>0?s:s.flank(0)
    const u=14.76*k,v=k>0?3.71:29.97
    f.box(u,5.62,v,1.64,.16,.61,iron)
    f.wall(u,5.5,v-.37,1.44,.13,gold,lit)
    f.halo(u,5.48,v-.5,1.81,gold,.62)
  }
  for(const k of both){
    box(-4.86+k*.246,9.54,11.16,.076,.09,12.5,0xff742a,lit)
    box(-4.86+k*.246,7.19,11.16,.076,.069,12.5,0xff742a,lit)
    box(-8.03+k*5.92,5.53,11.38,.12,.08,14.22,0xe33925,lit)
    halo(-4.86+k*.28,9.57,10.63,2.72,0xf67328,.34)
  }
  for(const u of [-11.49,-4.67]){
    for(let i=0;i<4;i++)box(u,.284,7.58+i*.78,.132,.46,.58,i%2?coal:0xc8923a)
  }
  box(-8.03,5.53,4.15,11.92,.08,.094,0xe33925,lit)
  box(-8.03,5.75,4.15,11.92,.08,.094,0xffc077,lit)
}

export const corners={printshop,gasoline}
