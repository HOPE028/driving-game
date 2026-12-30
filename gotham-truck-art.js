import {CanvasTexture,SRGBColorSpace} from './vendor/three.core.min.js'

// One sheet for the fleet. Leave a gutter between
// rows so white type and safety colours stay clean in the mip levels.
export const truckRows=10

export function truckSheet(){
  const page=document.createElement('canvas')
  page.width=1024
  page.height=128*truckRows
  const g=page.getContext('2d')
  const white='#f5f5ec',navy='#102944',blue='#15529c',red='#ae171d',yellow='#f5db66'
  function rect(x,y,w,h,color){
    g.fillStyle=color
    g.fillRect(x,y,w,h)
  }
  function row(i,color){
    g.setTransform(1,0,0,1,0,i*128)
    rect(0,0,1024,128,color)
  }
  function type(word,x,y,w,size,ink,slant=false){
    g.fillStyle=ink
    g.font=(slant?'italic ':'')+'900 '+size+'px Arial, sans-serif'
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillText(word,x,y,w)
  }
  row(0,navy)
  for(let i=0;i<3;i++)rect(37,35+i*21,107-i*19,12,'#fba639')
  type('GOTHAM',316,68,322,78,white,true)
  type('FREIGHT',651,68,310,78,'#fba639',true)
  type('G F   8 6',914,58,128,30,white)
  rect(852,86,125,4,white)
  row(1,white)
  rect(0,10,1024,9,red)
  rect(0,109,1024,9,red)
  type('TRICORNER',324,68,492,79,navy,true)
  type('FUEL',713,68,214,79,red,true)
  type('BULK',925,51,110,29,red)
  type('TRANSIT',925,82,110,26,navy)
  row(2,blue)
  type('✱',80,71,114,101,white)
  type('GOTHAM',348,67,380,76,white)
  type('E M S',716,68,260,88,white,true)
  type('12',946,66,106,72,yellow)
  row(3,white)
  type('AMBULANCE',512,69,905,96,red)
  row(4,red)
  rect(0,9,1024,6,yellow)
  rect(0,112,1024,6,yellow)
  type('GOTHAM  FIRE',426,69,760,89,white)
  type('27',911,68,143,98,yellow)
  row(5,red)
  type('ENGINE   27',512,70,879,94,yellow)
  row(6,'#c8321c')
  for(let x=0;x<1024;x+=128){
    g.fillStyle='#f5ea4e'
    const slope=x>=512?121:-121
    g.beginPath()
    g.moveTo(x,0)
    g.lineTo(x+60,0)
    g.lineTo(x+60+slope,128)
    g.lineTo(x+slope,128)
    g.fill()
  }
  row(7,'#d8d7bf')
  rect(12,12,1000,103,navy)
  type('GOTHAM',235,68,345,69,'#ffe8a1')
  type('H  5 9  2 8',724,67,475,83,'#ffe8a1')
  // Interior silhouettes are seen through the glass under the local
  // street reflection. Use the same atlas and draw at every distance.
  for(const front of [true,false]){
    row(front?8:9,'#0a121e')
    const sky=g.createLinearGradient(0,0,0,114)
    sky.addColorStop(0,'#111e31')
    sky.addColorStop(.34,'#364c62')
    sky.addColorStop(.76,'#617381')
    sky.addColorStop(1,'#172436')
    rect(31,12,962,104,sky)
    rect(56,20,917,57,'#263549')
    rect(85,22,863,51,'#455970')
    for(const x of front?[262,762]:[701]){
      const width=front?238:214
      rect(x-width*.5,67,width,47,'#121e2c')
      rect(x-46,53,93,28,'#111b29')
      rect(x-66,40,132,23,'#192638')
      rect(x-64,40,128,2,'#394654')
    }
    rect(30,13,966,9,'#192435')
    if(front){
      rect(102,17,338,9,'#1c2430')
      rect(565,17,330,9,'#1c2430')
      rect(496,12,31,94,'#172230')
      rect(472,25,87,9,'#131d2b')
      rect(49,93,926,21,'#14202b')
      g.strokeStyle='#0d1421'
      g.lineWidth=7
      g.beginPath()
      g.ellipse(738,94,87,11,0,0,Math.PI*2)
      g.stroke()
      for(let j=0;j<8;j++)rect(648+j*19,100,10,2,j===2?'#ffb45f':'#72b2da')
      rect(68,88,57,14,'#929b99')
      rect(73,91,46,2,'#365470')
    }else{
      rect(198,8,22,112,'#0f1b29')
      rect(195,8,4,112,'#566879')
      rect(835,8,166,112,'#13202e')
      rect(32,98,957,21,'#182739')
      rect(367,103,99,5,'#3c5261')
    }
    rect(27,12,972,22,'rgba(16,30,51,.44)')
    for(let x=36;x<990;x+=16)rect(x,34,5,1,'#1d2733')
  }
  const map=new CanvasTexture(page)
  map.name='Gotham · haulage and rescue lettering'
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}
