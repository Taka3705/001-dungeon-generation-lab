import {expect,it} from 'vitest'
import {compareShapes,reproduce,scan,variants,type Variant} from './audit'
import {place} from './generate'
import {connect,strategies} from './routing'
import {pathfinder} from './astar'
import {replay,type Rect} from './events'

const base={width:72,height:44,min:5,max:11,seed:'Dungeon-001#6'}
const variant:Variant={method:'Random',structure:'standard',rule:'prim',pattern:'tree',shape:'AStar'}

it('rejects a blocked strict search, then reuses the heap for a weighted crossing',()=>{
  const rooms=[{x:4,y:5,w:3,h:3},{x:18,y:5,w:3,h:3}]
  const {grid}=replay(26,15,rooms.map(room=>({kind:'room',room})))
  grid.forEach(row=>row[12]=2)
  const route=pathfinder(grid,rooms)
  expect(route(rooms[0],rooms[1],undefined,true)).toEqual([])
  expect(route(rooms[0],rooms[1]).some(p=>p.x===12)).toBe(true)
})

it('resolves known loops with a bounded and reproducible change of order',()=>{
  for(const id of [5,6,17]){
    const config={...base,seed:'Dungeon-001#'+id}
    const v:Variant={...variant,method:id===6?'Random':'BSP'}
    expect(reproduce(config,v).flags&4).toBe(4)
    v.shape='Order'
    const result=reproduce(config,v)
    expect(result.flags).toBe(0)
    expect(result.routing.retries).toBeGreaterThan(0)
    expect(result.routing.retries).toBeLessThanOrEqual(4)
    expect(reproduce(config,v)).toEqual(result)
  }
})

it('replaces only the interfering first path and keeps the second and third intact',()=>{
  const layout=place({...base,...variant})
  const paths=(shape:Variant['shape'])=>connect(layout,{...variant,shape}).flatMap(s=>s.kind==='path'?[s]:[])
  const strict=paths('Strict'),partial=paths('Partial')
  expect(strict[3].route?.relaxed).toBe(true)
  expect(partial.slice(0,4).map(p=>p.route?.pair)).toEqual([2,3,4,1])
  expect(partial[0].cells).toEqual(strict[1].cells)
  expect(partial[1].cells).toEqual(strict[2].cells)
  expect(reproduce(base,{...variant,shape:'Partial'}).flags).toBe(0)
})

it('keeps every planned pair even after failed retries, shortcuts and split routing',()=>{
  for(const method of ['BSP','Random','Grid'] as const){
    const layout=place({...base,method})
    const rooms=[...layout.left,...layout.right]
    for(const pattern of ['tree','loop','required','long'] as const){
      const pairs=strategies.map(shape=>connect(layout,{shape,pattern,rule:'adjacent'}).flatMap(s=>{
        if(s.kind!=='path'||s.role==='perimeter') return []
        const ids=[s.cells[0],s.cells.at(-1)!].map(p=>rooms.findIndex((r:Rect)=>p.x>=r.x&&p.y>=r.y&&p.x<r.x+r.w&&p.y<r.y+r.h))
        return [s.role+ids.join('-')]
      }).sort())
      for(const set of pairs.slice(1)) expect(set).toEqual(pairs[0])
    }
  }
})

it('reports relaxation separately and preserves v2 case indices',()=>{
  const report=scan(base,1,()=>{})
  const stats=compareShapes(report,true)
  expect(stats.map(row=>row.stats.map(s=>s.total))).toEqual([[13,13,13,13,13],[80,80,80,80,80],[80,80,80,80,80],[0,80,80,80,80]])
  expect(variants[247].structure).toBe('maze')
  const relaxed=reproduce(base,{...variant,shape:'Strict'})
  expect(relaxed.flags&32).toBe(32)
  expect(relaxed.marks[32].length).toBeGreaterThan(0)
})
