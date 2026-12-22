import {tenants} from './gotham-yard-signs.js'

// Spare cells in the last row of direction boards. Use the names on
// the loading docks so the same firms are recognisable across town.
const decals=[
  ['TAXI','GOTHAM CITY','#f9bb39','#171f25'],
  ['GOTHAM','METERED  •  CAB','#172431','#fbc451'],
  [tenants[5],'24 HOUR SERVICE','#083950','#ffd64e'],
  [tenants[7],'FREIGHT  •  EXPRESS','#1a3347','#e49242'],
  [tenants[22],'EVENING DELIVERY','#e5dfd2','#3f3942'],
  [tenants[2],'REFRIGERATED','#134568','#d0ebf9'],
  [tenants[13],'STATION SERVICES','#622634','#f3d8a3'],
  [tenants[30],'PAPER GOODS','#31352f','#f3d398']
]

export const decalCount=decals.length
export const cab=(type,k)=>(type===0||type===2||type===5)&&k%9===0

export function fleetMarks(c,first,cols,rows,w,h){
  return decals.map(([name,line,base,accent],i)=>{
    const cell=first+i,x=cell%cols,y=Math.floor(cell/cols)
    c.save()
    c.translate(x*w,y*h)
    c.scale(w/256,h/112)
    c.fillStyle=base
    c.fillRect(0,0,256,112)
    c.fillStyle=accent
    c.textAlign='center'
    c.textBaseline='middle'
    if(i<2){
      for(let j=0;j<20;j++){
        c.fillRect(8+j*12,j%2?4:14,12,10)
        c.fillRect(8+j*12,j%2?98:88,12,10)
      }
      c.font='900 '+(i===0?72:42)+'px Arial'
      c.fillText(name,128,i===0?59:48,216)
      if(i===1){
        c.font='bold 18px Arial'
        c.fillText(line,128,76,196)
      }
    }else{
      for(let j=0;j<3;j++)c.fillRect(15+j*13,11,7,17)
      c.fillRect(59,16,181,6)
      c.font=i%3===1?'bold 38px Georgia':'italic bold 38px Arial'
      c.fillText(name,128,55,224)
      c.fillStyle=i===4?'#963029':'#f6f6eb'
      c.font='bold 17px Arial'
      c.fillText(line,128,88,207)
    }
    c.restore()
    return [(x+.009)/cols,1-(y+.986)/rows,(x+.991)/cols,1-(y+.014)/rows]
  })
}

export function lettering(b,f,p,seed){
  const {type,van,w,h,waist,roofA,roofB,bottom,top,roof}=p
  const taxi=cab(type,seed)
  if(!b.fleetMarks||!taxi&&!van)return
  const white=0xfffbea
  if(taxi){
    const v=roofA*.65+roofB*.35
    f.box(0,h+.018,v,.676,.076,.208,0x18191c,b.relief)
    f.box(0,h+.135,v,.604,.168,.157,0xba8e3f,b.relief)
    const [a,c,d,e]=b.fleetMarks[0]
    f.wall(b.boards,0,h+.135,v-.082,.59,.16,[a,c,d,e],white,1.41)
    f.wall(b.boards,0,h+.135,v+.082,.59,.16,[d,c,a,e],white,1.41)
  }
  for(const s of [-1,1]){
    let point,uv
    if(taxi){
      point=(u,t)=>f.at(s*(w+.003),waist-.399+.178*t,-.424+u*.193*s)
      uv=b.fleetMarks[1]
    }else{
      point=(u,t)=>{
        const r=.224+t*.567
        const v=1.029+u*.652*s
        return f.at(s*(bottom+(top-bottom)*r+.019),waist+(roof-waist)*r,v)
      }
      uv=b.fleetMarks[2+(seed>>>9)%6]
    }
    b.boards.quad(point(-1,0),point(1,0),point(1,1),point(-1,1),white,uv,.94)
  }
}
