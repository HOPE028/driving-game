// Entries stay attached to their driver, including when the visual order
// changes. A predicted distance is for live comparison only.
export const finishMs=entry=>entry.finish&&!entry.finish.invalid
  ? Math.floor(entry.finish.elapsed*1000) : Infinity

export function measureDriver(entry,state,time){
  const age=state.finished?0:Math.max(0,Math.min(.3,time-state.elapsed))
  const acceleration=state.acceleration??0
  const rate=state.progressRate??0
  entry.speed=Math.round(Math.max(0,state.speed+acceleration*age)*3.6)
  entry.distance=state.distance+age*(rate+(rate>1 ? .5*acceleration*age : 0))
  entry.invalid=!!state.invalid
}

function group(driver){
  if(driver.dnf)return 3
  if(driver.invalid||driver.finish?.invalid)return 2
  return driver.finish?0:1
}

function compare(a,b){
  const order=group(a)-group(b)
  if(order)return order
  if(a.finish && b.finish && !a.invalid && !b.invalid)return finishMs(a)-finishMs(b)||a.seat-b.seat
  // Keep the previous order while the cars are less than a quarter-metre
  // apart. Minor network corrections should not flip two positions rapidly.
  const gap=b.distance-a.distance
  return Math.abs(gap)>.25?gap:0
}

export function rankDrivers(order){
  order.sort(compare)
  const leader=order[0]
  let metres=0
  for(let i=0;i<order.length;i++){
    const entry=order[i]
    entry.place=entry.dnf||entry.invalid?'-':i+1
    if(i && entry.finish && finishMs(entry)===finishMs(order[i-1]) && Number.isFinite(finishMs(entry)))
      entry.place=order[i-1].place
    // A near tie at a rounding boundary must not show a smaller gap for
    // the trailing row while it is within the pass tolerance.
    metres=Math.max(metres,Math.round(leader.distance-entry.distance))
    entry.gap=entry.dnf?'DNF':entry.invalid?'INV':entry.finish?'FIN':i===0||leader.distance===entry.distance?'—':
      metres===0?'<1 m':
      metres>999?'+'+(metres/1000).toFixed(1)+' km':'+'+metres+' m'
  }
}
