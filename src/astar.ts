import {randomInt} from './random'
export const policies={forward:'正方向',reverse:'逆方向',horizontal:'横優先',vertical:'縦優先',shuffle:'シード乱数'}
export type Policy=keyof typeof policies
export const alternatives=(Object.keys(policies) as Policy[]).filter(k=>k!=='forward')
import {center,type Rect,type Point} from './events'

// Reuse the heap and score buffers across all connections of one floor.
export function pathfinder(grid:number[][],rooms:Rect[],west?:Set<Rect>){
  const width=grid[0].length,height=grid.length,n=width*height
  const owner=new Int32Array(n)
  const id=new Map<Rect,number>()
  rooms.forEach((room,i)=>{
    id.set(room,i+1)
    for(let y=room.y;y<room.y+room.h;y++) owner.fill(i+1,y*width+room.x,y*width+room.x+room.w)
  })
  const divider=west?Math.max(...[...west].map(r=>r.x+r.w)):0
  const g=new Int32Array(n),f=new Int32Array(n),parent=new Int32Array(n)
  const heap=new Int32Array(n+1),slot=new Int32Array(n)
  let size=0
  let rank:((k:number)=>number)|undefined
  function better(a:number,b:number){
    if(f[a]!==f[b]) return f[a]<f[b]
    if(g[a]!==g[b]) return g[a]>g[b]
    return rank?rank(a)<rank(b):false
  }
  function put(i:number,p:number){heap[i]=p;slot[p]=i}
  function offer(p:number){
    let i=slot[p]||++size
    while(i>1 && better(p,heap[i>>1])){
      put(i,heap[i>>1])
      i>>=1
    }
    put(i,p)
  }
  function pop(){
    const best=heap[1],last=heap[size--]
    slot[best]=-1
    if(size){
      let i=1
      while(i*2<=size){
        let child=i*2
        if(child<size && better(heap[child+1],heap[child])) child++
        if(!better(heap[child],last)) break
        put(i,heap[child])
        i=child
      }
      put(i,last)
    }
    return best
  }
  const offsets=[1,-1,width,-width]
  return (a:Rect,b:Rect,visit?:(p:Point)=>void,strict=false,policy:Policy='forward',seed='')=>{
    if(policy==='reverse') [a,b]=[b,a]
    const start=center(a),goal=center(b),source=start.y*width+start.x,target=goal.y*width+goal.x
    rank=undefined
    if(policy==='horizontal') rank=k=>Math.abs(k%width-goal.x)
    if(policy==='vertical') rank=k=>Math.abs(Math.floor(k/width)-goal.y)
    if(policy==='shuffle'){
      const salt=randomInt(seed+'|'+source+'|'+target)(1,0x7fffffff)
      rank=k=>Math.imul(k^salt,salt|1)>>>0
    }
    const u=id.get(a),v=id.get(b)
    // Keep one column of rock between halves for mandatory perimeter routes.
    const minX=west&&!west.has(a)?divider+1:3
    const maxX=west?.has(a)?divider-1:width-4
    const cost=(k:number,x:number,y:number)=>{
      if(owner[k]) return owner[k]===u||owner[k]===v?1:101
      if(grid[y][x]===2) return 41
      for(const d of offsets){
        const r=owner[k+d]
        if(r && r!==u && r!==v) return 13
        if(!r && grid[Math.floor((k+d)/width)][(k+d)%width]===2) return 13
      }
      return 1
    }
    g.fill(0x7fffffff);slot.fill(0);size=0
    g[source]=0;f[source]=0;offer(source)
    while(size){
      const p=pop()
      visit?.({x:p%width,y:Math.floor(p/width)})
      if(p===target){
        const cells:Point[]=[]
        for(let k=p;;k=parent[k]){
          cells.push({x:k%width,y:Math.floor(k/width)})
          if(k===source) return policy==='reverse'?cells:cells.reverse()
        }
      }
      for(const d of offsets){
        const k=p+d,x=k%width,y=Math.floor(k/width)
        if(x<minX||x>maxX||y<3||y>height-4||slot[k]===-1||g[k]<=g[p]+1) continue
        const weight=cost(k,x,y)
        if(strict && weight>1) continue
        const score=g[p]+weight
        if(score>=g[k]) continue
        parent[k]=p
        g[k]=score
        f[k]=score+Math.abs(x-goal.x)+Math.abs(y-goal.y)
        offer(k)
      }
    }
    if(strict) return []
    throw Error('A* の探索範囲内に接続先がありません')
  }
}
