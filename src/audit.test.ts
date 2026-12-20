import {expect,it} from 'vitest'
import {applicable,checks,cyclePoints,diagnose,experimental,reproduce,scan,seedAt,variants} from './audit'
import {generate} from './generate'
import {replay,type Step} from './events'
import {experiment} from './repair'
import {analyze} from './analysis'

const base={width:72,height:44,min:5,max:11,seed:'Check#1'}
it('matches all single seed flags, marked cells and generator output',()=>{
  expect(variants).toHaveLength(167)
  expect(new Set(variants.map(v=>JSON.stringify(v))).size).toBe(167)
  const report=scan(base,1,()=>{})
  expect(seedAt(base,1,0)).toBe(base.seed)
  variants.forEach((v,i)=>{
    const settings={...base,...v}
    const {flags,marks,frame}=reproduce(base,v)
    expect(flags).toBe(report.results[i][0])
    expect(flags&applicable(v)).toBe(flags)
    const reference=experimental(v)?experiment(settings).frame:replay(base.width,base.height,generate(settings))
    expect(frame.grid).toEqual(reference.grid)
    for(const {bit} of checks){
      expect(marks[bit].length>0).toBe(!!(flags&bit))
      expect(marks[bit].every(p=>frame.grid[p.y][p.x]>0)).toBe(true)
    }
  })
})
it('replays the known tree loop and excludes intended loops',()=>{
  const v=variants.find(v=>v.method==='BSP'&&v.rule==='depth'&&v.pattern==='tree'&&v.shape==='L')!
  const result=reproduce(base,v)
  expect(analyze(result.frame).stats.loops).toBe(8)
  expect(result.flags&4).toBe(4)
  expect(applicable({...v,pattern:'loop'})&4).toBe(0)
  expect(applicable({...v,rule:'adjacent'})&4).toBe(0)
  expect(applicable({...v,structure:'mesh'})).toBe(1)
})
it('skips bridges between two cycles when highlighting loops',()=>{
  const points=Array.from({length:7},(_,x)=>({x,y:0}))
  const marked=cyclePoints({points,edges:[[0,1],[1,2],[2,0],[2,3],[3,4],[4,5],[5,6],[6,4]]})
  expect(marked).toHaveLength(6)
  expect(marked).not.toContain(points[3])
})
it('finds the isolated room from the experimental scan before repair',()=>{
  const config={...base,seed:'Dungeon-001'}
  const report=scan(config,7,()=>{})
  const i=variants.findIndex(experimental)
  expect(report.results[i][6]&1).toBe(1)
  const r=reproduce({...config,seed:seedAt(config,7,6)},variants[i])
  expect(r.flags).toBe(report.results[i][6])
  expect(r.marks[1].length).toBeGreaterThan(0)
})
it('marks a perimeter bypass and separates crossings from room traversal',()=>{
  const rooms=[{x:2,y:4},{x:6,y:4},{x:4,y:4},{x:3,y:2},{x:3,y:6}]
  const steps:Step[]=rooms.map(p=>({kind:'room',room:{...p,w:1,h:1}}))
  steps.push({kind:'path',cells:[2,3,4,5,6].map(x=>({x,y:4}))},
    {kind:'path',cells:[2,3,4,5,6].map(y=>({x:3,y}))})
  const result=diagnose(replay(9,9,steps),steps,{...variants[0],pattern:'required'},1)
  expect(result.flags).toBe(2|8|16)
  expect(result.marks[2]).toContainEqual({x:3,y:4})
  expect(result.marks[8]).toEqual([{x:3,y:4}])
  expect(result.marks[16]).toEqual([{x:4,y:4}])
})
