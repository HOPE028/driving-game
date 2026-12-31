// IDs are part of save keys and the multiplayer protocol. Keep them stable.
export const tracks = [
  {id:'tsukuba',preview:'Cherry blossoms, packed bleachers and a working pit lane.',name:'Tsukuba Circuit',short:'Tsukuba',country:'Japan',layout:'Course 2000',character:'Tight hairpins'},
  {id:'monza',preview:'Italian parkland, the old banking and grandstands full of fans.',name:'Monza',short:'Monza',country:'Italy',layout:'Grand Prix',character:'High-speed straights'},
  {id:'bahrain',preview:'Sunset dunes, floodlit canopies and the Sakhir tower.',name:'Bahrain',short:'Bahrain',country:'Bahrain',layout:'Grand Prix',character:'Desert switchbacks'},
  {id:'eifel',preview:'Forested ridges, hillside camps and a castle above the valley.',name:'Eifelring',short:'Eifelring',country:'Germany',layout:'North Loop',character:'Forest crests & drops'},
  {id:'monaco',preview:'Waterfront crowds, hillside hotels and yachts in the harbour.',name:'Monaco',short:'Monaco',country:'Monaco',layout:'Monte Carlo',character:'Harbour street circuit'},
  {id:'mesa',preview:'Sculpted sandstone, desert cacti and hot air balloons.',name:'Red Mesa',short:'Red Mesa',country:'USA',layout:'Sand stage',character:'Steep hills & jumps',group:'Dirt',surface:'dirt'},
  {id:'kelo',preview:'Snow-covered firs and fireside light in lakeside cabins.',name:'Kelo Forest',short:'Kelo',country:'Finland',layout:'Packed snow',character:'Slippery forest bends',group:'Snow',surface:'snow'}
].map(track=>({group:'Track',surface:'asphalt',...track}))
export const trackInfo=id=>tracks.find(track=>track.id===id)
// Keep both the garage and the phone wheel in sync with the public grid.
export const quickRules = Object.freeze({track:'tsukuba',rain:false,laps:1,contact:false,crashSimulator:false})
// A separate practice venue, never a race choice or a saved time-trial track.
export const driftCourse={id:'drift',name:'Kirisame Hills',short:'Kirisame',layout:'Drift mode',group:'Drift',
  country:'Japan',character:'Donut pad & hill loop',preview:'Lanterns, market stalls, pagodas and falling maple leaves.'}
export const cityCourse={id:'city',name:'Hikari City',short:'Hikari',layout:'City Driving',group:'City Driving',
  country:'Japan',character:'Mountain passes & coast'}
export const gothamCourse={id:'gotham',name:'Gotham City',short:'Gotham',layout:'City Driving',group:'City Driving',
  country:'USA',character:'Night drive · Waterfront'}
export const tourCourse=id=>id===cityCourse.id?cityCourse:id===gothamCourse.id?gothamCourse:null
export const maps=[...tracks,driftCourse,cityCourse,gothamCourse]
export const mapInfo=id=>maps.find(map=>map.id===id)
export const formatLength=metres=>(metres/1000).toFixed(3)+' km'

// Keep each street as an independent stroke. Joining consecutive entries
// would draw diagonal shortcuts through city blocks on every dashboard.
export function navigationPath(track,project=p=>[p.x,p.z]){
  const path=new Path2D()
  if(track.roads){
    for(const {a,b} of track.roads){
      path.moveTo(...project(a))
      path.lineTo(...project(b))
    }
    for(const line of track.routes??[]){
      path.moveTo(...project(line[0]))
      for(let i=1;i<line.length;i++)path.lineTo(...project(line[i]))
    }
  }else{
    for(const p of track.centerline)path.lineTo(...project(p))
    path.closePath()
  }
  return path
}

// The HUD, route cards and in-car navigation all plot (-Z, X). Cross
// station zero along the road normal, with a length suited to the display.
export function mapStart(track,halfLength){
  if(track.id===driftCourse.id||tourCourse(track.id))return []
  const {x,z,nx,nz}=track.centerline[0]
  return [-halfLength,halfLength].map(d=>[-z-nz*d,x+nx*d])
}
