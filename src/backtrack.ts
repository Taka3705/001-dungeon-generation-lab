import type {Point,Rect,Step} from './events'
import {alternatives,pathfinder,type Policy} from './astar'
import type {Job} from './reroute'

export type Passage={
  id:number; cells:Point[]; from:number; to:number; extra:number
  relaxed:boolean; conflicts:number[]; policy?:Policy
}
export type Trial={paths:Passage[];keep:number;reason:string;failures:number}
export type SearchOptions={order?:number[];limit?:number;history?:Trial[];multi?:boolean;seed?:string
  focus?:{id:number;policy:Policy;visited:Point[];fallback:Point[]}}
export const defaultLimit=10

// Numbers are stable connection IDs, even when a trial changes the digging order.
export function backtrack(grid:number[][],rooms:Rect[],west:Set<Rect>|undefined,jobs:Job[],options:SearchOptions={}):Step[]{
  const search=pathfinder(grid,rooms,west)
  const width=grid[0].length
  const initial=options.order??jobs.map((_,i)=>i+1)
  if(initial.length!==jobs.length||new Set(initial).size!==jobs.length||
    initial.some(id=>!Number.isInteger(id)||!jobs[id-1])) throw Error('掘削順が不正です')
  const limit=Math.min(100,Math.max(0,Math.floor(options.limit??defaultLimit)))
  const stack=[{order:initial,reason:'指定順で掘削'}]
  const seen=new Set<string>()
  let best:Trial|undefined,previous:Passage[]=[]
  function carve(cells:Point[]){
    for(const {x,y} of cells) grid[y][x] ||= 2
  }
  function conflicts(cells:Point[],paths:Passage[]){
    const near=new Set<number>()
    for(const {x,y} of cells) if(grid[y][x]!==1){
      for(const d of [0,1,-1,width,-width]) near.add(y*width+x+d)
    }
    return paths.filter(p=>p.cells.some(({x,y})=>grid[y][x]!==1&&near.has(y*width+x))).map(p=>p.id)
  }
  function attempt(order:number[],reason:string,choices=new Map<number,Policy>()){
    const policyFor=(id:number)=>choices.get(id)??(options.focus?.id===id?options.focus.policy:'forward')
    // Undo the changed suffix. Repaint shared tiles from the retained prefix.
    let keep=0
    while(keep<previous.length && previous[keep].id===order[keep] && (previous[keep].policy??'forward')===policyFor(order[keep])) keep++
    const paths=previous.slice(0,keep)
    for(const path of previous.slice(keep)) for(const {x,y} of path.cells) if(grid[y][x]===2) grid[y][x]=0
    for(const path of paths) carve(path.cells)
    for(const id of order.slice(keep)){
      const {a,b,d}=jobs[id-1].edge
      const policy=policyFor(id)
      const focus=options.focus?.id===id?options.focus:undefined
      const strict=search(a,b,focus?p=>focus.visited.push(p):undefined,true,policy,options.seed)
      const relaxed=!strict.length
      const cells=relaxed?search(a,b,focus?p=>focus.fallback.push(p):undefined,false,policy,options.seed):strict
      paths.push({id,cells,policy,from:rooms.indexOf(a)+1,to:rooms.indexOf(b)+1,
        extra:cells.length-1-d,relaxed,conflicts:relaxed?conflicts(cells,paths):[]})
      carve(cells)
    }
    const failed=paths.filter(p=>p.relaxed)
    const trial={paths,keep,reason,failures:failed.length}
    options.history?.push(trial)
    if(!best||trial.failures<best.failures) best=trial
    previous=paths
    return {paths,failed}
  }
  while(stack.length && seen.size<=limit){
    const {order,reason}=stack.pop()!
    const key=order.join(',')
    if(seen.has(key)) continue
    seen.add(key)
    const {paths,failed}=attempt(order,reason)
    if(!failed.length || seen.size>limit) break
    // Depth-first search. Keep siblings on the stack when a branch stalls.
    const blocked=failed[0]
    const promote=(id:number,why:string)=>stack.push({order:[id,...order.filter(n=>n!==id)],reason:why})
    promote(blocked.id,'緩和した #'+blocked.id+' を先頭へ')
    for(const id of blocked.conflicts.slice(0,4)){
      const swap=order.slice(),i=order.indexOf(id),j=order.indexOf(blocked.id)
      swap[i]=blocked.id
      swap[j]=id
      stack.push({order:swap,reason:'競合した #'+id+' と #'+blocked.id+' を交換'})
    }
    const detour=paths.filter(p=>!p.relaxed&&p.extra>0).sort((a,b)=>b.extra-a.extra)[0]
    if(detour) promote(detour.id,'迂回が最大の #'+detour.id+'（+'+detour.extra+' 歩）を先頭へ')
  }
  if(!best) throw Error('再探索上限が不正です')
  // Reopen a blocking passage, preserving the order and all earlier choices.
  let extra=0
  if(options.multi && best.failures){
    const order=best.paths.map(p=>p.id)
    const tried=new Set<string>()
    while(best.failures && extra<12){
      const candidates=best.paths.filter(p=>p.relaxed).flatMap(p=>[...p.conflicts,p.id])
      const id=candidates.find(id=>alternatives.some(k=>!tried.has(id+k)))
      if(id===undefined) break
      const policy=alternatives.find(k=>!tried.has(id+k))!
      tried.add(id+policy)
      const choices=new Map(best.paths.map(p=>[p.id,p.policy??'forward']))
      choices.set(id,policy)
      attempt(order,'経路候補 #'+id,choices)
      extra++
    }
  }
  return best.paths.map(({id,cells,relaxed,policy},i)=>({
    kind:'path',cells,role:jobs[id-1].role,route:{pair:id,relaxed,retries:i===0?seen.size-1+extra:0,...(options.multi?{policy}:{})}
  }))
}
