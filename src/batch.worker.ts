import {batch} from './repair'
import type {Settings} from './generate'

self.onmessage=({data}:{data:{settings:Settings;total:number}})=>{
  const result=batch(data.settings,data.total,(done,failures)=>self.postMessage({done,failures}))
  self.postMessage({result})
}
