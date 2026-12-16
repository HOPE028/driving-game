import { Batch } from './scenery.js'

// The wheel turns in the local XY plane. The two A-frames, axle and
// boarding platform stay in the same batches as the rest of the village.
export function observationWheel(b,{point,block,shadow},p) {
  const white=0xfff3dd, red=0xce263b, gold=0xffba55, glass=0x344257
  const height=30, radius=23, steps=48
  const polar=(i,r,z)=>point(p,r*Math.cos(i*2*Math.PI/steps),height+r*Math.sin(i*2*Math.PI/steps),z)
  const wheel=b.wheel=new Batch('Observation wheel')
  const moving={props:wheel}
  const sides=[-1,1]

  block(b,p,0,2.04,0,13,4.1,10,glass,true)
  block(b,p,0,4.05,0,14,.32,11,white)
  for(const side of sides) {
    block(b,p,0,3.64,5.1*side,13,.55,.27,red)
    for(const end of sides) {
      const x=end*14,z=side*8
      block(b,p,x,.58,z,3.6,1.2,3.6,white,true)
      block(b,p,x,1.37,z,2.78,.46,2.78,red)
      const leg=(dx,dz,top)=>top?point(p,dx*.68,height,3.6*side+dz*.68):point(p,x+dx,1.5,z+dz)
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
      for(let i=0;i<4;i++) {
        const a=corners[i],c=corners[(i+1)%4]
        b.props.quad(leg(...a),leg(...c),leg(...c,true),leg(...a,true),white,undefined,[1,.63,.78,.95][i])
      }
      b.shadows.quad(shadow(leg(-1,0)),shadow(leg(1,0)),shadow(leg(1,0,true)),shadow(leg(-1,0,true)),0x142238)
    }
    // Nested hub discs cap the axle at the top of each pair of legs.
    for(let i=0;i<steps;i+=3) {
      const cap=(r,z)=>polar(i,r,side*z)
      const next=(r,z)=>polar(i+3,r,side*z)
      b.props.quad(cap(2.9,4.5),next(2.9,4.5),next(2.9,1.2),cap(2.9,1.2),white)
      b.props.quad(cap(2.9,4.5),next(2.9,4.5),next(2.4,4.65),cap(2.4,4.65),gold)
      b.props.quad(cap(2.4,4.65),next(2.4,4.65),cap(0,4.8),cap(0,4.8),red)
    }
  }
  block(b,p,0,height,0,3,3,3.8,glass)

  // Two braced hoops flank the cabins. Only their circular outline casts
  // a continuous shadow as the spokes rotate through the sunlight.
  for(let i=0;i<steps;i++) {
    for(const z of [-1.7,1.7]) {
      const band=(r,s,w,color)=>wheel.quad(polar(i,r,z),polar(i+1,s,z),
        polar(i+1,s+w,z),polar(i,r+w,z),color)
      band(radius-.25,radius-.25,.5,white)
      band(20.8,20.8,.32,red)
      band(i%2?20.9:22.7,i%2?22.7:20.9,.24,white)
      if(i%2===0) {
        wheel.quad(polar(i-.06,21,z),polar(i+.06,21,z),
          polar(i+.4,2.5,z),polar(i-.4,2.5,z),white)
      }
    }
    b.shadows.quad(...[polar(i,22.6,0),polar(i+1,22.6,0),
      polar(i+1,23.4,0),polar(i,23.4,0)].map(shadow),0x142238)
  }

  // The untextured mesh stores the radius vector of each moving point in
  // its UVs. All vertices of a cabin share its suspension point, so the
  // cabin moves in a circle while its floor remains level.
  for(let i=0,j=0;i<wheel.pos.length;i+=3) {
    wheel.uv[j++]=(wheel.pos[i]-p.x)*p.nx+(wheel.pos[i+2]-p.z)*p.nz
    wheel.uv[j++]=wheel.pos[i+1]-height
  }
  for(let i=0;i<steps;i+=2) {
    const start=wheel.uv.length, a=i*2*Math.PI/steps
    const x=radius*Math.cos(a), y=radius*Math.sin(a)
    block(moving,p,x,height+y,0,.33,.33,3.7,gold)
    block(moving,p,x,height+y-.39,0,2.87,.46,2.63,white)
    block(moving,p,x,height+y-1.36,0,2.66,1.49,2.46,glass)
    block(moving,p,x,height+y-2.43,0,2.75,.7,2.56,i%6?red:gold)
    for(let j=start;j<wheel.uv.length;j+=2) {
      wheel.uv[j]=x
      wheel.uv[j+1]=y
    }
  }
  const turn=new Float32Array([0,0,p.nx,p.nz])
  wheel.mat.onBeforeRender=()=>{
    const angle=performance.now()*.00004
    turn[0]=Math.cos(angle)-1
    turn[1]=Math.sin(angle)
  }
  wheel.mat.onBeforeCompile=shader=>{
    shader.uniforms.turn={value:turn}
    shader.vertexShader='uniform vec4 turn;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 delta = mat2(turn.x, turn.y, -turn.y, turn.x) * uv;
      transformed.xz += turn.zw * delta.x;
      transformed.y += delta.y;
    `)
  }
}
