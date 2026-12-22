// Fractions of the surveyed bridge approaches. The river may only fill
// part of a crossing, particularly at the narrows. Place the feet and
// anchorages over navigable water, clear of ramps and parallel bridges.
// Dimensions are metres from the road centre and above the deck.
function design(name,style,piers,anchors,width,height,steel,edge,light){
  return {name,style,piers,anchors,width,height,steel,edge,light}
}

const river={
  merchant:design('Merchants Bridge','lattice',[.233,.61],[.185,.713],17.65,76,0x387476,0x94b3aa,0xffce79),
  trigate:design('Trigate Bridge','gothic',[.3,.7],[.154,.777],17.65,91,0x837872,0xe6ceaa,0xffca7c),
  kane:design('Robert Kane Bridge','fan',[.339,.6],[.279,.657],21.5,117,0x597087,0xb8d6f3,0x8bdcff),
  brown:design('Brown Bridge','steel',[.336,.7],[.289,.75],21.25,81,0xbb5036,0xf58a61,0xffdda4),
  aparo:design('Aparo Crossing','bow',[.582,.705],[.582,.705],25.5,26,0x345863,0x90b4b8,0xfbd29a),
  robbins:design('Robbinsville Crossing','arch',[.756,.884],[.756,.884],21.75,38,0x647695,0xd2dce7,0xabe2ff),
  adams:design('Port Adams Crossing','crane',[.258,.567],[.063,.606],21.75,53,0x605e57,0xe6a84c,0xffac55)
}

export function bridgeDesign(road,start){
  // Both Parkway crossings precede the midpoint of the highway.
  if(start===road.bridges[1]?.[0]){
    if(road.key==='trigate')return river.kane
    if(road.key==='eastern')return river.adams
  }
  if(road.key==='eastern')return river.robbins
  return river[road.key]
}

// Keep the channel free below a suspended deck. Approach viaducts
// continue to use their normal spacing up to the river piers.
export function mainSpan(road,station){
  if(!road.bridges)return false
  for(const [start,end] of road.bridges){
    if(station<start||station>end)continue
    const style=bridgeDesign(road,start)
    if(!style)continue
    const t=(station-start)/(end-start)
    if(t>=style.piers[0]&&t<=style.piers[1])return true
  }
  return false
}
