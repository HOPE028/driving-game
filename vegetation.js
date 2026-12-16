// Space trees by the length of each planting band. At a tight hairpin the
// outer tree line can be three times as long as the road down the middle.
// [setback from wall, variation in depth, mean spacing, typical height]
const bands = {
  tsukuba: [[10,4,8,12], [24,8,9,15], [48,14,12,16], [80,16,16,14], [5,2,6,3.5]],
  monza: [[11,5,8,18], [24,8,9,21], [49,15,12,23], [81,15,17,20], [5,2,6,4]],
  bahrain: [[10,4,12,11], [28,9,15,13], [62,14,26,9], [5,2,10,3]],
}

export function plantCircuit(track,random,occupied,plant) {
  const {centerline,locate,id}=track, desert=id==='bahrain'
  for(const side of [-1,1]) {
    const wall=side<0?'left':'right'
    for(const [depth,spread,interval,size] of bands[id]) {
      const low=size<5
      const threshold=desert ? (low ? .32 : .02) : (low ? -.42 : -Infinity)
      let next=random()*interval
      for(let i=0;i<centerline.length;i++) {
        const a=centerline[i], b=centerline[(i+1)%centerline.length]
        const f=side*(a[wall]+depth), g=side*(b[wall]+depth)
        const dx=b.x+g*b.nx-a.x-f*a.nx, dz=b.z+g*b.nz-a.z-f*a.nz
        // The inside of a bend can be narrower than the setback.
        if(dx*a.nz-dz*a.nx<=0)continue
        const length=Math.hypot(dx,dz)
        for(;next<length;next+=interval*(.62+.76*random())) {
          const t=next/length, jitter=(random()*2-1)*spread
          const x=a.x+dx*t+(f+jitter)*a.nx, z=a.z+dz*t+(f+jitter)*a.nz
          // Different species dominate each grove. Break up the understory
          // and leave alternating views across the desert infield.
          const patch=Math.sin(x*.043+z*.026)+Math.sin(z*.067-x*.019)
          if(patch<threshold)continue
          const q=locate(x,z)
          const gap=Math.abs(q.lateral)-q.barrier
          if(gap<(low?2.8:5.8)||occupied(x,z,low?0:2))continue
          const h=size*(.73+.5*random())
          let species
          if(low)species=2+Math.floor(random()*2)
          else if(desert)species=Math.floor(random()*4)
          else {
            const evergreen=patch+1.6*random()<(id==='monza'?-.02:.47)
            species=evergreen?0:1+Math.floor(random()*3)
          }
          plant(x,z,h,species,low,gap)
        }
        next-=length
      }
    }
  }
}
