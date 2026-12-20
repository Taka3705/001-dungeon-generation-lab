import {place,type Settings} from './generate'
import {replay,type Point} from './events'
import {connect} from './routing'
import {randomInt} from './random'
import type {Edge} from './connections'

type Grid=number[][]
// A shared boundary is both a possible wall and a room pair it can block.
export function bspSticks(layout:ReturnType<typeof place>,seed:string) {
  const rooms=[...layout.zones.keys()]
  const zones=[...layout.zones.values()]
  const rand=randomInt('stick|'+seed)
  const open=new Set<Edge>()
  const posts=new Map<number,Map<string,Edge>>()
  function post(x:number,y:number,direction:string,e:Edge){
    if(x===3 || y===3 || x===layout.width-3 || y===layout.height-3) return
    const key=y*layout.width+x
    if(!posts.has(key)) posts.set(key,new Map())
    posts.get(key)!.set(direction,e)
  }
  zones.forEach((a,i)=>{
    for(let j=0;j<zones.length;j++){
      const b=zones[j]
      const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y)
      const endX=Math.min(a.x+a.w,b.x+b.w),endY=Math.min(a.y+a.h,b.y+b.h)
      if(a.x+a.w===b.x && y<endY){
        const e={a:rooms[i],b:rooms[j],d:endY-y}
        open.add(e)
        post(x,y,'down',e)
        post(x,endY,'up',e)
      }else if(a.y+a.h===b.y && x<endX){
        const e={a:rooms[i],b:rooms[j],d:endX-x}
        open.add(e)
        post(x,y,'right',e)
        post(endX,y,'left',e)
      }
    }
  })
  const sorted=[...posts.keys()].sort((a,b)=>a-b)
  const firstRow=Math.floor(sorted[0]/layout.width)
  for(const k of sorted){
    const edges=posts.get(k)!
    const allowUp=Math.floor(k/layout.width)===firstRow || !edges.has('down')
    const options=[...edges].filter(([dir,e])=>(dir!=='up'||allowUp)&&open.has(e))
    if(options.length) open.delete(options[rand(0,options.length-1)][1])
  }
  return {links:[...open],shortcuts:[]}
}

export function regions(grid:Grid) {
  const w=grid[0].length,n=w*grid.length
  const labels=new Int32Array(n),queue=new Int32Array(n)
  let count=0
  for(let pos=0;pos<n;pos++){
    if(labels[pos] || !grid[Math.floor(pos/w)][pos%w]) continue
    labels[pos]=++count
    queue[0]=pos
    let tail=1
    for(let head=0;head<tail;head++){
      const p=queue[head]
      for(const q of [p-1,p+1,p-w,p+w]){
        if(q<0 || q>=n || labels[q] || Math.abs(q%w-p%w)>1 || !grid[Math.floor(q/w)][q%w]) continue
        labels[q]=count
        queue[tail++]=q
      }
    }
  }
  return {count,labels}
}

// Expand from all floors simultaneously. Two wavefronts meeting across
// an edge give a candidate bridge. Keep the shortest, including odd gaps.
function bridge(grid:Grid,labels:Int32Array):Point[]{
  const w=grid[0].length,n=labels.length
  const owner=labels.slice(),parent=new Int32Array(n).fill(-1)
  const depth=new Int32Array(n),queue=new Int32Array(n)
  let tail=0,best=Infinity,left=-1,right=-1
  for(let p=0;p<n;p++) if(owner[p]) queue[tail++]=p
  for(let head=0;head<tail;head++){
    const p=queue[head]
    if(depth[p]*2>best) break
    for(const q of [p-1,p+1,p-w,p+w]){
      if(q<w || q>=n-w || !(q%w) || q%w===w-1) continue
      if(!owner[q]){
        owner[q]=owner[p]
        parent[q]=p
        depth[q]=depth[p]+1
        queue[tail++]=q
      }else if(owner[q]!==owner[p] && depth[p]+depth[q]<best){
        best=depth[p]+depth[q]
        left=p
        right=q
      }
    }
  }
  function back(p:number){
    const path:Point[]=[]
    for(;p>=0 && parent[p]>=0;p=parent[p]) path.push({x:p%w,y:Math.floor(p/w)})
    return path
  }
  return back(left).reverse().concat(back(right))
}

export function repair(grid:Grid){
  const fixed=grid.map(row=>row.slice())
  const before=regions(grid)
  let after=before
  const paths:Point[][]=[]
  while(after.count>1){
    const path=bridge(fixed,after.labels)
    if(!path.length) break
    paths.push(path)
    for(const {x,y} of path) fixed[y][x]=2
    const next=regions(fixed)
    if(next.count>=after.count) throw Error('修復後の領域数が減りませんでした')
    after=next
  }
  return {before,after,paths,fixed}
}

export function experiment(s:Settings) {
  const layout=place({...s,method:'BSP'})
  const steps=connect(layout,{shape:s.shape,pattern:'tree'},bspSticks(layout,s.seed))
  const frame=replay(s.width,s.height,steps)
  return {frame,...repair(frame.grid)}
}

export type Report={total:number;done:number;failed:string[];remaining:number}
export function batch(settings:Settings,total:number,progress:(done:number,failures:number)=>void){
  const result:Report={total,done:0,failed:[],remaining:0}
  for(let i=1;i<=total;i++){
    const seed=settings.seed+'#'+i
    const {before,after}=experiment({...settings,seed})
    if(before.count>1) result.failed.push(seed)
    if(after.count>1) result.remaining++
    result.done=i
    if(i%100===0) progress(i,result.failed.length)
  }
  return result
}
