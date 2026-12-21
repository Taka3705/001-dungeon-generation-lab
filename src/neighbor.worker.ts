import {compareNeighbors} from './neighborStudy'

self.onmessage=({data:{settings,count}})=>{
  const rows=compareNeighbors(settings,count,done=>self.postMessage({done}))
  self.postMessage({rows})
}
