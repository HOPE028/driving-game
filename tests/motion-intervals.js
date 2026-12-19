// Measure the spacing between updates at one browser, without comparing
// clocks on different machines. Keep the previous stamp across windows.
export function motionIntervals(){
  const gaps=[]
  let last
  return {
    mark(now){
      if(last!==undefined)gaps.push(now-last)
      last=now
    },
    sample(){
      if(!gaps.length)return null
      gaps.sort((a,b)=>a-b)
      const p95Ms=+gaps[Math.ceil(gaps.length*.95)-1].toFixed(1)
      const maxMs=+gaps.at(-1).toFixed(1)
      const over100ms=gaps.filter(dt=>dt>100).length
      gaps.length=0
      return {p95Ms,maxMs,over100ms}
    }
  }
}
