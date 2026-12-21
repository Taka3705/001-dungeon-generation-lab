import {place,type Settings} from './generate'
import {planConnections} from './connections'
import {methods,type Group,type Neighbor} from './neighbors'
import {connect} from './routing'
import {replay} from './events'
import {regions} from './repair'
import {corridorFlags,seedAt} from './audit'

export function choices(s:Settings){
  return methods.filter(m=>m!=='native'||(s.method!=='Random'&&s.rule&&s.rule!=='nearest'))
}
export function examine(layout:ReturnType<typeof place>,s:Settings,method:Neighbor){
  const groups:Group[]=[]
  const divided=s.pattern==='required'||s.pattern==='long'
  const plan=planConnections(layout,s.rule??'nearest',divided,undefined,method,g=>groups.push(g))
  const count=groups.reduce((n,g)=>n+g.edges.length,0)
  const rooms=[...layout.left,...layout.right]
  const fragmented=groups.some(({rooms,edges})=>{
    const seen=new Set([rooms[0]])
    for(const r of seen) for(const {a,b} of edges){
      if(a===r) seen.add(b)
      if(b===r) seen.add(a)
    }
    return seen.size!==rooms.length
  })
  return {groups,plan,rooms,count,degree:2*count/rooms.length,fragmented}
}

export function compareNeighbors(s:Settings,count:number,progress?:(done:number)=>void){
  const rows=choices(s).map(method=>({method,degree:0,fragmented:0,disconnected:0,crossed:0,
    splitSeed:'',crossSeed:'',graphSeed:''}))
  for(let i=0;i<count;i++){
    const seed=seedAt(s,count,i)
    const layout=place({...s,seed})
    for(const row of rows){
      const {plan,degree,fragmented}=examine(layout,s,row.method)
      row.degree+=degree/count
      if(fragmented){row.fragmented++;row.graphSeed ||= seed}
      const steps=connect(layout,s,plan)
      const frame=replay(s.width,s.height,steps)
      if(regions(frame.grid).count>1){row.disconnected++;row.splitSeed ||= seed}
      if(corridorFlags(frame,steps)&8){row.crossed++;row.crossSeed ||= seed}
    }
    if(i%5===0) progress?.(i+1)
  }
  return rows
}
export type Results=ReturnType<typeof compareNeighbors>
