import * as T from 'three'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'
import {MeshoptDecoder} from './vendor/utils/meshopt_decoder.module.js'

// Read the supplied GLBs unchanged. The paint, glass, lights and rotors
// are batched and shaded in the game. Only the names and linear tints
// are needed from the materials, so skip the optional KTX2 textures.
export function streetLoader(){
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(parser=>({
    name:'Gotham surfaces',
    loadMaterial(index){
      const {name,pbrMetallicRoughness}=parser.json.materials[index]
      const color=new T.Color().fromArray(pbrMetallicRoughness?.baseColorFactor??[1,1,1])
      return Promise.resolve(new T.MeshBasicMaterial({name:name??'',color}))
    }
  }))
}
