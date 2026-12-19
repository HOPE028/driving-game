// Sutherland–Hodgman clipping in the two coordinates of the light plane.
// Clip the convex shadow polygon by three half-planes of the receiver.
export function createShadowClipper(){
  let input=new Float64Array(32),output=new Float64Array(32)
  return {triangle({ax,az,bx,bz,cx,cz},polygon,emit){
    const area=(bx-ax)*(cz-az)-(bz-az)*(cx-ax)
    if(Math.abs(area)<1e-10||polygon.length<3)return
    const sign=Math.sign(area)
    let count=polygon.length
    if(input.length<2*(count+3)){
      input=new Float64Array(2*(count+3));output=new Float64Array(input.length)
    }
    for(let i=0;i<count;i++){
      input[2*i]=polygon[i].x;input[2*i+1]=polygon[i].z
    }
    for(let side=0;side<3;side++){
      const x=side===0?ax:side===1?bx:cx,z=side===0?az:side===1?bz:cz
      const dx=(side===0?bx:side===1?cx:ax)-x,dz=(side===0?bz:side===1?cz:az)-z
      let prevX=input[2*count-2],prevZ=input[2*count-1]
      let prev=sign*(dx*(prevZ-z)-dz*(prevX-x)),n=0
      for(let i=0;i<count;i++){
        const px=input[2*i],pz=input[2*i+1],dist=sign*(dx*(pz-z)-dz*(px-x))
        if(prev<0&&dist>0||prev>0&&dist<0){
          const t=prev/(prev-dist)
          output[n++]=prevX+(px-prevX)*t;output[n++]=prevZ+(pz-prevZ)*t
        }
        if(dist>=0){output[n++]=px;output[n++]=pz}
        prevX=px;prevZ=pz;prev=dist
      }
      count=n/2
      if(count<3)return
      const swap=input;input=output;output=swap
    }
    // Pass offsets into this reusable XZ polygon. The receiver consumes
    // them synchronously, before the next triangle overwrites the buffer.
    for(let i=1;i<count-1;i++){
      const x=input[2*i],z=input[2*i+1],u=input[2*i+2],v=input[2*i+3]
      if(Math.abs((x-input[0])*(v-input[1])-(z-input[1])*(u-input[0]))<1e-12)continue
      emit(input,0);emit(input,2*i);emit(input,2*i+2)
    }
  }}
}
