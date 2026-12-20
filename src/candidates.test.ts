import {expect,it} from 'vitest'
import {candidate} from './candidates'
import {generate,type Settings} from './generate'
import {compareShapes,performanceStats,reproduce,scan,variants,type Variant} from './audit'
import {policies,type Policy} from './astar'
import {shortcutStats} from './routing'

const base={width:72,height:44,min:5,max:11,seed:'Dungeon-001#65'}
const v:Variant={method:'Random',shape:'Multi',pattern:'required',rule:'prim',structure:'standard'}
const demo:Settings={...base,...v}
const dense:Variant={...v,method:'BSP',rule:'adjacent',pattern:'loop',shape:'Adaptive'}

it('shows the same 22 steps on different cells and a downstream crossing only in the forward example',()=>{
  const a=candidate(demo,6,'forward'),b=candidate(demo,6,'reverse')
  expect(a.before.grid).toEqual(b.before.grid)
  expect(a.cells).toHaveLength(23)
  expect(b.cells).toHaveLength(23)
  expect(b.visited[0]).toEqual(a.cells.at(-1))
  expect(b.cells.at(-1)).toEqual(a.cells[0])
  expect(a.marks[8]).toEqual([{x:12,y:25}])
  expect(b.marks[8]).toEqual([])
  expect(a.paths[7].conflicts).toContain(6)
  expect(reproduce(base,v).flags).toBe(0)
  expect(generate(demo).some(s=>s.kind==='path'&&s.route?.policy==='reverse')).toBe(true)
})

it('uses stable tie ranks and preserves endpoints, walkability and the strict shortest distance',()=>{
  const a=candidate(demo,6,'horizontal')
  expect(a.cells).not.toEqual(candidate(demo,6,'vertical').cells)
  for(const policy of Object.keys(policies) as Policy[]){
    const r=candidate(demo,6,policy)
    expect(r.visited).toEqual(candidate(demo,6,policy).visited)
    expect(r.path.cells[0]).toEqual(a.path.cells[0])
    expect(r.path.cells.at(-1)).toEqual(a.path.cells.at(-1))
    expect(r.path.cells).toHaveLength(23)
    expect(r.cells.every(({x,y},i)=>!i||Math.abs(x-r.cells[i-1].x)+Math.abs(y-r.cells[i-1].y)===1)).toBe(true)
  }
  const blocked=candidate(demo,8,'forward')
  expect(blocked.path.relaxed).toBe(true)
  expect(blocked.fallback.length).toBeGreaterThan(0)
})

it('reroutes dense shortcuts without removing basic pairs or lowering the requested count',()=>{
  const config={...base,seed:'Dungeon-001#1'}
  const fixed=reproduce(config,{...dense,shape:'Backtrack'})
  const adaptive=reproduce(config,dense)
  expect(fixed.flags&8).toBe(8)
  expect(adaptive.flags).toBe(0)
  expect(adaptive.shortcuts).toEqual({made:4,target:4})
  const steps=generate({...config,...dense})
  expect(steps.filter(s=>s.kind==='path'&&s.role==='inner')).toEqual(
    generate({...config,...dense,shape:'Multi',pattern:'tree'}).filter(s=>s.kind==='path'))
})

it('reports unmet target separately, and never credits an entirely reused corridor',()=>{
  const r=reproduce({...base,seed:'Dungeon-001#26'},dense)
  expect(r.flags).toBe(64)
  expect(r.shortcuts).toEqual({made:3,target:5})
  const cells=[{x:5,y:5},{x:6,y:5}]
  expect(shortcutStats([{kind:'path',cells,role:'shortcut'},{kind:'path',cells,role:'inner'}],72).made).toBe(0)
})

it('preserves saved IDs and aggregates identical shortcut targets and timed cohorts',()=>{
  expect(variants[571].shape).toBe('Backtrack')
  const report=scan(base,1,()=>{})
  const stats=performanceStats(report,true,true)
  expect(stats.map(s=>s.shape)).toEqual(['AStar','Strict','Backtrack','Multi','Adaptive'])
  expect(new Set(stats.map(s=>s.target)).size).toBe(1)
  expect(stats.every(s=>s.target>0&&s.made<=s.target&&s.total===80&&s.ms>=0)).toBe(true)
  expect(compareShapes(report,true,true)[0].stats.every(s=>s.total===13)).toBe(true)
})
