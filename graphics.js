// The garage shortcut is a preset, not a lock on the Display controls.
// Remember the previous settings so leaving the full city is reversible.
export function setMonacoDetail(prefs,detail){
  prefs.mapDetail=detail
  const previous=prefs.beforeMonaco
  if(detail==='max'){
    if(!previous)prefs.beforeMonaco={graphics:prefs.graphics,rivalDetail:prefs.rivalDetail}
    prefs.graphics='max'
    prefs.rivalDetail='quality'
  }else if(previous){
    if(prefs.graphics==='max')prefs.graphics=previous.graphics
    if(prefs.rivalDetail==='quality')prefs.rivalDetail=previous.rivalDetail
    delete prefs.beforeMonaco
  }
}

// Supersample on standard screens and take advantage of Retina density.
// Keep a 4K ceiling for the multisample buffers and a per-axis limit for
// extreme aspect ratios. Only the extra samples are elastic on a 1× screen.
export function cityResolution(width,height,dpr,limit){
  const ceiling=Math.min(Math.sqrt(3840*2160/(width*height)),limit/Math.max(width,height))
  const ratio=Math.min(ceiling,Math.max(1.5,Math.min(dpr,2.5)))
  const floor=Math.min(1,Math.max(1.25/ratio,.84))
  return {ratio,floor}
}
