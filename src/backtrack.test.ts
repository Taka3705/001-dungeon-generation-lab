import {it,expect} from 'vitest'
import {experiment} from './trials'
import {generate,type Settings} from './generate'
import {replay} from './events'
import {performanceStats,scan,variants} from './audit'

const demo:Settings={method:'Random',shape:'Backtrack',rule:'prim',pattern:'tree',width:72,height:44,min:5,max:11,seed:'Dungeon-001#51'}

it('explains the 44-step detour and moves pair 3 first',()=>{
  const r=experiment(demo,undefined,10)
  expect(r.initial).toEqual({loops:5,cross:true,connected:19,relaxed:4})
  expect(r.history[0].paths[2].extra).toBe(44)
  expect(r.history[1].paths[0].id).toBe(3)
  expect(r.final).toEqual({loops:0,cross:false,connected:19,relaxed:0})
  expect(r.moments.filter(m=>m.phase==='conflict')).toHaveLength(4)
  expect(r.moments.filter(m=>m.phase==='undo')).toHaveLength(1)
  expect(r.moments.at(-1)?.trial).toBe(r.best)
})

it('supports a manual swap with zero retries and rejects malformed orders',()=>{
  const ids=experiment(demo,undefined,0).history[0].paths.map(p=>p.id)
  expect(()=>experiment(demo,ids.slice(1),0)).toThrow()
  ids[0]=3
  expect(()=>experiment(demo,ids,0)).toThrow()
  ids[2]=1
  const r=experiment(demo,ids,0)
  expect(r.history).toHaveLength(1)
  expect(r.final).toMatchObject({loops:0,cross:false,relaxed:0})
  expect(r.history[0].paths.map(p=>p.id)).toEqual(ids)
})

it('keeps a shared prefix and produces the same floor as a fresh strict pass for each trial',()=>{
  const s={...demo,seed:'Dungeon-001#6'}
  const r=experiment(s,undefined,10)
  expect(r.history[2].keep).toBe(1)
  expect(r.history[2].paths[0]).toBe(r.history[1].paths[0])
  expect(r.history[0].paths[3].conflicts).toContain(1)
  for(const trial of r.history){
    const fresh=experiment(s,trial.paths.map(p=>p.id),0)
    expect(trial.paths).toEqual(fresh.history[0].paths)
  }
})

it('restores the best trial on exhaustion, including fixed perimeter and shortcut paths',()=>{
  const s={...demo,seed:'Dungeon-001#1',rule:'adjacent' as const}
  const bounded=experiment(s,undefined,4)
  expect(bounded.history).toHaveLength(5)
  expect(bounded.best).toBe(0)
  for(const pattern of ['tree','long','required','ring','loop'] as const){
    const r=experiment({...s,pattern},undefined,10)
    expect(r.final.connected).toBe(r.history[0].paths.reduce((n,p)=>Math.max(n,p.from,p.to),0))
    expect(r.frameFor(r.history[r.best].paths,true).grid).toEqual(replay(72,44,generate({...s,pattern})).grid)
  }
})

it('keeps older case numbers and excludes relaxation from timed anomaly rates',()=>{
  expect(variants[490].shape).toBe('Partial')
  const report=scan(demo,1,()=>{})
  report.results.forEach(flags=>flags.fill(32))
  report.elapsed.fill(2)
  const stats=performanceStats(report,true)
  expect(stats).toHaveLength(5)
  for(const row of stats) expect(row).toMatchObject({hits:0,total:80,ms:2,rate:0})
})
