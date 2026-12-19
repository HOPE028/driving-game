// IDs are part of save keys and the multiplayer protocol. Keep them stable.
export const tracks = [
  {id:'tsukuba',name:'Tsukuba Circuit',short:'Tsukuba',country:'Japan',layout:'Course 2000',character:'Tight hairpins'},
  {id:'monza',name:'Monza',short:'Monza',country:'Italy',layout:'Grand Prix',character:'High-speed straights'},
  {id:'bahrain',name:'Bahrain',short:'Bahrain',country:'Bahrain',layout:'Grand Prix',character:'Desert switchbacks'},
  {id:'eifel',name:'Eifelring',short:'Eifelring',country:'Germany',layout:'North Loop',character:'Forest crests & drops'},
  {id:'monaco',name:'Monaco',short:'Monaco',country:'Monaco',layout:'Monte Carlo',character:'Harbour street circuit'},
  {id:'mesa',name:'Red Mesa',short:'Red Mesa',country:'USA',layout:'Sand stage',character:'Red rock switchbacks',group:'Dirt',surface:'dirt'},
  {id:'kelo',name:'Kelo Forest',short:'Kelo',country:'Finland',layout:'Packed snow',character:'Slippery forest bends',group:'Snow',surface:'snow'}
].map(track=>({group:'Track',surface:'asphalt',...track}))
export const trackInfo=id=>tracks.find(track=>track.id===id)
// A separate practice venue, never a race choice or a saved time-trial track.
export const driftCourse={id:'drift',name:'Kirisame Hills',short:'Kirisame',layout:'Drift mode'}
export const formatLength=metres=>(metres/1000).toFixed(3)+' km'

// The HUD, route cards and in-car navigation all plot (-Z, X). Cross
// station zero along the road normal, with a length suited to the display.
export function mapStart(track,halfLength){
  if(track.id===driftCourse.id)return []
  const {x,z,nx,nz}=track.centerline[0]
  return [-halfLength,halfLength].map(d=>[-z-nz*d,x+nx*d])
}
