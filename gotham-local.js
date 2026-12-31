// Optional local vehicle models. Keep the two File references in this
// tab, separate from saved settings, multiplayer and the phone protocol.
// The fittings depend on these exact embedded meshes and texture layouts.
const sources=[
  ['CT680',34556452,'50534777c46f96d0a2cd616f6d86aa1aec533fe11abf4961317ecaa16878032e'],
  ['Pack 2',56073184,'1d0e4c7e17114ffd682852deba86a509fb3c3394e4c26b913deb3426a1cf8b07']
]
let current=Promise.resolve(new Map())

export async function identifyVehicles(files){
  const found=new Map()
  for(const file of files){
    const known=sources.find(([,size])=>size===file.size)
    if(!known||found.has(known[0]))continue
    const bytes=await file.arrayBuffer()
    const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    const digest=Array.from(sum,x=>x.toString(16).padStart(2,'0')).join('')
    if(digest===known[2])found.set(known[0],file)
  }
  return found
}

export function localVehicles(){
  return current
}

export function chooseVehicles(button,clear,files){
  const tip='Choose caterpillar_ct680.glb and/or low_poly_vehicle_mini_pack_2.glb. Files stay on this device.'
  button.title=tip
  button.onclick=()=>files.click()
  clear.onclick=()=>{
    current=Promise.resolve(new Map())
    clear.hidden=true
    button.textContent='+ Local vehicles'
  }
  files.onchange=async()=>{
    if(!files.files.length)return
    const chosen=Array.from(files.files)
    files.value=''
    button.disabled=true
    clear.hidden=true
    button.textContent='Checking models…'
    const previous=current
    const models=await (current=Promise.all([previous,identifyVehicles(chosen).catch(()=>new Map())])
      .then(([prior,next])=>new Map([...prior,...next])))
    clear.hidden=!models.size
    button.disabled=false
    button.textContent=models.size?[...models.keys()].join(' + '):'Choose CT680 or Pack 2 GLB'
  }
}
