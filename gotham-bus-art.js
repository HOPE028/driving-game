import {shores,lakes,parks,metre} from './gotham-geography.js'
import {routes} from './gotham-stops.js'

const navy='#102940',ice='#edfbfd',yellow='#ffc548'
const colors=['#16648f','#cc4638','#ffb647','#058665','#824e92']

// A real little night network behind the glass. Both the coastline and
// the lines are the ones outside the shelter, in the same north-up view.
function routeMap(c,network){
  c.fillStyle=navy
  c.fillRect(0,0,112,256)
  c.save()
  c.beginPath()
  c.rect(6,28,100,182)
  c.clip()
  const water='#799bb4'
  c.fillStyle=water
  c.fillRect(6,28,100,182)
  function line(points){
    c.beginPath()
    for(const p of points)c.lineTo(55+p.x*.289/metre,121+p.z*.289/metre)
  }
  for(const [areas,color] of [[shores,'#f5e7d5'],[lakes,water],[parks,'#80b992']]){
    c.fillStyle=color
    for(const area of areas){
      line(area.points)
      c.fill()
    }
  }
  for(const road of network.streets){
    if(road.service)continue
    line(road.line)
    c.strokeStyle='#b6ac9d'
    c.lineWidth=.46
    c.stroke()
  }
  for(const road of network.streets){
    const i=routes.indexOf(road.name)
    if(i<0)continue
    line(road.line)
    c.strokeStyle=colors[i%colors.length]
    c.lineWidth=1.52
    c.stroke()
  }
  c.restore()
  c.fillStyle=ice
  c.font='bold 12px Arial'
  c.fillText('NIGHT BUSES',56,19,96)
  for(let i=0;i<5;i++){
    c.fillStyle=colors[i]
    c.fillRect(6+i*20,218,19,5)
  }
  c.fillStyle=yellow
  c.font='bold 13px Arial'
  c.fillText('GOTHAM',56,241)
}

function bus(c){
  c.fillStyle='#164793'
  c.fillRect(0,0,112,112)
  c.fillStyle=ice
  c.beginPath()
  c.arc(56,56,50,0,Math.PI*2)
  c.fill()
  c.fillStyle='#164793'
  c.fillRect(26,21,60,59)
  c.fillRect(31,79,9,9)
  c.fillRect(72,79,9,9)
  c.fillStyle=ice
  c.fillRect(31,35,50,24)
  c.fillRect(51,25,20,4)
  c.fillRect(41,25,7,4)
  for(const x of [36,76]){
    c.beginPath()
    c.arc(x,69,4.5,0,Math.PI*2)
    c.fill()
  }
  c.fillStyle=navy
  c.fillRect(112,0,144,112)
  c.fillStyle=yellow
  c.fillRect(116,75,136,5)
  c.font='bold 58px Arial'
  c.fillText('BUS',184,64,118)
  c.font='bold 17px Arial'
  c.fillStyle=ice
  c.fillText('GOTHAM CITY',184,101,128)
}

export const transitCells=3

// Two small enamel signs, a strip of route numbers and the vertical
// timetable use the last three cells of the existing road atlas.
export function stopArt(c,network,first,cols,rows,w,h){
  const uv=(i,x=0,d=256)=>{
    const a=(first+i)%cols,y=Math.floor((first+i)/cols)
    return [(a+(x+1)/256)/cols,1-(y+.987)/rows,(a+(x+d-1)/256)/cols,1-(y+.013)/rows]
  }
  const marks={bus:uv(0,0,112),name:uv(0,112,144),map:uv(1),numbers:{}}
  for(let i=0;i<transitCells;i++){
    c.save()
    c.translate((first+i)%cols*w,Math.floor((first+i)/cols)*h)
    c.scale(w/256,h/112)
    c.textBaseline='alphabetic'
    c.textAlign='center'
    if(i===0)bus(c)
    if(i===1){
      c.translate(256,0)
      c.rotate(Math.PI/2)
      routeMap(c,network)
    }
    if(i===2){
      c.fillStyle='#11202a'
      c.fillRect(0,0,256,112)
      c.fillStyle=yellow
      c.font='bold 52px Arial'
      const cell=256/6
      for(const [j,ch] of [...'0123456789G'].entries()){
        const x=j%6*cell,y=j<6?0:56
        c.fillText(ch,x+cell/2,y+46,cell-5)
        const [u,,v]=uv(2,x,cell)
        const top=1-(Math.floor((first+2)/cols)+y/112)/rows
        marks.numbers[ch]=[u,top-.49/rows,v,top-.01/rows]
      }
      // A service card fits beside the route numerals.
      c.translate(cell*5,56)
      c.fillStyle=ice
      c.fillRect(0,0,cell,56)
      c.fillStyle='#214788'
      c.fillRect(1,1,cell-2,11)
      c.fillStyle=ice
      c.font='bold 8px Arial'
      c.fillText('NIGHT',cell/2,10,37)
      for(let j=0;j<7;j++){
        c.fillStyle=j%2?'#a0b5bf':'#435c71'
        for(let k=0;k<4;k++)c.fillRect(3+k*9.5,16+5.52*j,k===0?6:7.5,2.54)
      }
      const [u,t,v,h]=uv(2,5*cell,cell)
      marks.card=[u,t,v,(t+h)/2-.013/rows]
    }
    c.restore()
  }
  return marks
}
