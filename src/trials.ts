import {place,type Settings} from './generate'
import {connect} from './routing'
import {replay,type Step} from './events'
import {analyze} from './analysis'
import {corridorFlags} from './audit'
import type {Passage,Trial} from './backtrack'

export type Moment={trial:number;count:number;phase:'start'|'undo'|'dig'|'conflict'|'finish'}
export function experiment(s:Settings,order:number[]|undefined,limit:number){
  const history:Trial[]=[]
  const layout=place(s)
  const steps=connect(layout,{...s,shape:'Backtrack'},undefined,{history,order,limit})
  const fixed=steps.slice(layout.steps.length+history[0].paths.length)
  const moments:Moment[]=[]
  let best=0
  history.forEach(({paths,keep,failures},trial)=>{
    if(failures<history[best].failures) best=trial
    moments.push({trial,count:keep,phase:trial?'undo':'start'})
    for(let i=keep;i<paths.length;i++){
      if(paths[i].relaxed) moments.push({trial,count:i,phase:'conflict'})
      moments.push({trial,count:i+1,phase:'dig'})
    }
  })
  moments.push({trial:best,count:history[best].paths.length,phase:'finish'})
  function frameFor(paths:Passage[],complete:boolean){
    const routes:Step[]=paths.map(p=>({kind:'path',cells:p.cells}))
    return replay(s.width,s.height,[...layout.steps,...routes,...(complete?fixed:[])])
  }
  function result(trial:Trial){
    const frame=frameFor(trial.paths,true)
    const flags=corridorFlags(frame,[...trial.paths.map<Step>(p=>({kind:'path',cells:p.cells})),...fixed])
    const data=analyze(frame)
    return {loops:data.stats.loops,connected:data.connected,cross:!!(flags&8),relaxed:trial.failures}
  }
  return {history,moments,frameFor,best,initial:result(history[0]),final:result(history[best])}
}
