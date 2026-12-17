// IDs are part of save keys and the multiplayer protocol. Keep them stable.
export const tracks = [
  {id:'tsukuba',name:'Tsukuba Circuit',short:'Tsukuba',country:'Japan',layout:'Course 2000',character:'Tight hairpins'},
  {id:'monza',name:'Monza',short:'Monza',country:'Italy',layout:'Grand Prix',character:'High-speed straights'},
  {id:'bahrain',name:'Bahrain',short:'Bahrain',country:'Bahrain',layout:'Grand Prix',character:'Desert switchbacks'},
  {id:'eifel',name:'Eifelring',short:'Eifelring',country:'Germany',layout:'North Loop',character:'Forest crests & drops'}
]
export const trackInfo=id=>tracks.find(track=>track.id===id)
// A separate practice venue, never a race choice or a saved time-trial track.
export const driftCourse={id:'drift',name:'Kirisame Hills',short:'Kirisame',layout:'Drift mode'}
export const formatLength=metres=>(metres/1000).toFixed(3)+' km'
