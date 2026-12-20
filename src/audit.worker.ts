import {scan,type Config} from './audit'
self.onmessage=({data}:{data:{base:Config;count:number}})=>{
  const report=scan(data.base,data.count,done=>self.postMessage({done}))
  self.postMessage({report})
}
