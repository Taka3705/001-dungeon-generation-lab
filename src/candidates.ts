import {place,type Settings} from './generate'
import {connect} from './routing'
import {replay,type Point} from './events'
import type {Policy} from './astar'
import type {Trial} from './backtrack'
import {analyze} from './analysis'
import {corridorFlags} from './audit'

// Hold every earlier passage fixed. Only the selected edge changes policy.
// Later edges use the normal strict search to expose downstream conflicts.
export function candidate(s:Settings,id:number,policy:Policy){
  const layout=place(s)
  const history:Trial[]=[],visited:Point[]=[],fallback:Point[]=[]
  const steps=connect(layout,{...s,shape:'Backtrack'},undefined,{
    history,limit:0,seed:s.seed,focus:{id,policy,visited,fallback}
  })
  const paths=history[0].paths
  const path=paths[id-1]
  if(!path) throw Error('未定義の通路番号')
  const before=replay(s.width,s.height,steps,layout.steps.length+id-1)
  const after=replay(s.width,s.height,steps)
  const marks:Record<number,Point[]>={8:[],16:[],32:[]}
  corridorFlags(after,steps,marks)
  const cells=policy==='reverse'?path.cells.slice().reverse():path.cells
  return {paths,path,policy,visited,fallback,cells,before,after,marks,
    length:visited.length+fallback.length+cells.length,loops:analyze(after).stats.loops}
}
export type Candidate=ReturnType<typeof candidate>
