import {pathfinder} from './astar'
import type {Edge} from './connections'
import type {Rect,Point,Step} from './events'

export const modes=['Strict','Order','Partial'] as const
type Mode=typeof modes[number]
export type Job={edge:Edge;role:'inner'|'shortcut'}
type Path={job:Job;cells:Point[];relaxed:boolean}

export function constrained(grid:number[][],rooms:Rect[],west:Set<Rect>|undefined,jobs:Job[],mode:Mode):Step[]{
  const search=pathfinder(grid,rooms,west)
  const width=grid[0].length
  const pair=new Map(jobs.map((job,i)=>[job,i+1]))
  let retries=0
  function carve(path:Path){
    for(const {x,y} of path.cells) grid[y][x] ||= 2
    return path
  }
  function restore(paths:Path[]){
    for(const row of grid) for(let x=0;x<width;x++) if(row[x]===2) row[x]=0
    paths.forEach(carve)
  }
  function strict(job:Job){
    const cells=search(job.edge.a,job.edge.b,undefined,true)
    if(cells.length) return carve({job,cells,relaxed:false})
  }
  // Only rock/corridor cells count. Shared room interiors are legal.
  function blockers(paths:Path[],cells:Point[]){
    const near=new Set<number>()
    for(const {x,y} of cells) if(grid[y][x]!==1){
      const i=y*width+x
      for(const d of [0,1,-1,width,-width]) near.add(i+d)
    }
    return paths.filter(p=>p.cells.some(({x,y})=>grid[y][x]!==1&&near.has(y*width+x)))
  }
  function retry(paths:Path[],remove:Path[],job:Job){
    const kept=paths.filter(p=>!remove.includes(p))
    restore(kept)
    for(const next of [job,...remove.map(p=>p.job)]){
      const path=strict(next)
      if(!path){
        restore(paths)
        return
      }
      kept.push(path)
    }
    return kept
  }
  function attempt(order:Job[]){
    let paths:Path[]=[]
    let failures=0
    const alternatives:Job[][]=[]
    for(const job of order){
      const path=strict(job)
      if(path){paths.push(path);continue}
      const cells=search(job.edge.a,job.edge.b)
      if(mode==='Partial'){
        const remove=blockers(paths,cells)
        if(remove.length){
          retries++
          const replacement=retry(paths,remove,job)
          if(replacement){paths=replacement;continue}
        }
      }
      if(mode==='Order' && alternatives.length<4){
        for(const blocker of blockers(paths,cells)){
          const swap=order.slice()
          const i=order.indexOf(job),j=order.indexOf(blocker.job)
          swap[i]=blocker.job
          swap[j]=job
          alternatives.push(swap)
        }
        alternatives.push([job,...order.filter(p=>p!==job)])
      }
      failures++
      paths.push(carve({job,cells,relaxed:true}))
    }
    return {paths,failures,alternatives}
  }
  let best=attempt(jobs)
  const queue=best.alternatives.slice()
  if(mode==='Order' && best.failures){
    // Try global alternatives too, even if the first conflict is misleading.
    queue.splice(2,0,jobs.slice().reverse(),jobs.slice().sort((a,b)=>b.edge.d-a.edge.d))
  }
  const key=(order:Job[])=>order.map(j=>pair.get(j)).join(',')
  const seen=new Set([key(jobs)])
  while(best.failures && queue.length && retries<4 && mode==='Order'){
    const order=queue.shift()!
    if(seen.has(key(order))) continue
    seen.add(key(order))
    retries++
    restore([])
    const candidate=attempt(order)
    if(candidate.failures<best.failures) best=candidate
    queue.push(...candidate.alternatives)
  }
  if(mode==='Order' && retries) restore(best.paths)
  return best.paths.map(({job,cells,relaxed},i)=>({
    kind:'path',cells,role:job.role,route:{pair:pair.get(job)!,relaxed,retries:i===0?retries:0}
  }))
}

export function routingStats(steps:Step[]){
  let relaxed=0,retries=0
  const order:number[]=[]
  for(const step of steps) if(step.kind==='path'&&step.route){
    relaxed+=Number(step.route.relaxed)
    retries+=step.route.retries
    order.push(step.route.pair)
  }
  return {relaxed,retries,order}
}
