// The garage shortcut is a preset, not a lock on the Display controls.
// Remember the previous settings so returning to Performance is reversible.
export function setMapDetail(prefs,detail){
  prefs.mapDetail=detail
  const previous=prefs.beforeMax
  if(detail==='max'){
    if(!previous)prefs.beforeMax={graphics:prefs.graphics,rivalDetail:prefs.rivalDetail}
    prefs.graphics='max'
    prefs.rivalDetail='quality'
  }else if(previous){
    if(prefs.graphics==='max')prefs.graphics=previous.graphics
    if(prefs.rivalDetail==='quality')prefs.rivalDetail=previous.rivalDetail
    delete prefs.beforeMax
  }
}

// Supersample on standard screens and take advantage of Retina density.
// Keep a 4K ceiling for the multisample buffers and a per-axis limit for
// extreme aspect ratios. Only the extra samples are elastic on a 1× screen.
export function maxResolution(width,height,dpr,limit,pixelLimit=3840*2160){
  const ceiling=Math.min(Math.sqrt(pixelLimit/(width*height)),limit/Math.max(width,height))
  const ratio=Math.min(ceiling,Math.max(1.5,Math.min(dpr,2.5)))
  const floor=Math.min(1,Math.max(1.25/ratio,.84))
  return {ratio,floor}
}

// The optional Gotham setting is scoped to one browser tab. Match the
// window aspect ratio, never stretch the view or exceed UHD's pixel count.
// Limit supersampling on a small window and respect the GPU texture limit.
export function gotham4KSize(width,height,limit){
  const ratio=Math.min(3,limit/Math.max(width,height),Math.sqrt((3840*2160)/(width*height)))
  return {outputWidth:Math.max(1,Math.floor(width*ratio)),outputHeight:Math.max(1,Math.floor(height*ratio))}
}
