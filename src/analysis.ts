import {center, explore, type replay} from './events'

export type Frame = ReturnType<typeof replay>
export type Analysis = ReturnType<typeof analyze>

// Collapse each room to one vertex. Keep individual corridor tiles so that
// parallel routes, incidental links and junctions survive the contraction.
export function analyze(frame:Frame) {
  const {rooms,grid}=frame
  const {lengths,path}=explore(frame)
  const points=rooms.map(center)
  const ids=grid.map(row=>row.map(()=>-1))
  rooms.forEach((r,i)=>{
    for(let y=r.y;y<r.y+r.h;y++) ids[y].fill(i,r.x,r.x+r.w)
  })
  let floor=0
  grid.forEach((row,y)=>row.forEach((tile,x)=>{
    if(tile) floor++
    if(tile===2) ids[y][x]=points.push({x,y})-1
  }))
  const neighbors=points.map(()=>new Set<number>())
  const edges:[number,number][]=[]
  function add(a:number,b:number) {
    if(a<0 || b==null || b<0 || a===b || neighbors[a].has(b)) return
    edges.push([a,b])
    neighbors[a].add(b)
    neighbors[b].add(a)
  }
  ids.forEach((row,y)=>row.forEach((a,x)=>{
    if(a<rooms.length) return
    for(const b of [row[x+1],ids[y+1]?.[x]]) {
      if(b>=rooms.length) add(a,b)
    }
  }))
  // One continuous opening on the same wall is one doorway. Prefer the
  // endpoint with fewer corridor neighbors to avoid a spurious dead end.
  function doors(room:number,wall:number[]) {
    let door=-1
    for(const v of [...wall,-1]) {
      if(v>=rooms.length) {
        if(door<0 || neighbors[v].size<neighbors[door].size) door=v
      } else if(door>=0) {
        add(room,door)
        door=-1
      }
    }
  }
  rooms.forEach(({x,y,w,h},i)=>{
    for(const row of [y-1,y+h]) doors(i,ids[row]?.slice(x,x+w)??[])
    for(const col of [x-1,x+w]) doors(i,ids.slice(y,y+h).map(row=>row[col]))
  })
  const degree=neighbors.map(n=>n.size)
  const seen=new Set<number>()
  // With junctions and rooms removed, each remaining component is one run.
  function components(eligible:(i:number)=>boolean) {
    seen.clear()
    const sizes:number[]=[]
    points.forEach((_,i)=>{
      if(!eligible(i)||seen.has(i)) return
      const before=seen.size
      const stack=[i]
      while(stack.length) {
        const v=stack.pop()!
        if(seen.has(v)) continue
        seen.add(v)
        for(const n of neighbors[v]) if(eligible(n)) stack.push(n)
      }
      sizes.push(seen.size-before)
    })
    return sizes
  }
  const loops=edges.length-points.length+components(()=>true).length
  const runs=components(i=>i>=rooms.length && degree[i]<=2)
  const stats={
    shortest:path.length ? path.length-1 : null,
    rooms:rooms.length,
    corridors:points.length-rooms.length,
    longest:Math.max(0,...runs),
    ends:degree.filter(d=>d===1).length,
    forks:degree.filter(d=>d>=3).length,
    loops,
    coverage:Math.round(1000*floor/(grid.length*grid[0].length))/10,
  }
  return {stats,points,edges,degree,path,connected:lengths.filter(n=>n>=0).length}
}
