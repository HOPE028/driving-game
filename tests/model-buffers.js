import assert from 'node:assert/strict'
import {parseModel} from '../model-loading.js'

// Exercise the same buffer lookup as GLTFLoader, without image decoding.
export async function parseBuffers(source){
  let plugin
  const loader={
    register(fn){plugin=fn},
    async parseAsync(text){
      const json=JSON.parse(text)
      return {json,view:plugin({json}).loadBufferView}
    },
    unregister(fn){assert.equal(fn,plugin);plugin=null}
  }
  const data=await parseModel(loader,source,'')
  assert.equal(plugin,null)
  return data
}
