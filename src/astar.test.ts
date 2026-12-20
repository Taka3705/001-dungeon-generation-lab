import {it,expect} from 'vitest'
import {center,replay,type Rect} from './events'
import {pathfinder} from './astar'
import {compareShapes,legacyIndices,scan,variants} from './audit'
import {place} from './generate'
import {connect,shapes} from './routing'

const base={width:72,height:44,min:5,max:11,seed:'Dungeon-001'}
it('detours around unrelated rooms and a previously carved path',()=>{
  const a={x:4,y:9,w:3,h:3},b={...a,x:26},obstacle={...a,x:14}
  const rooms=[a,b,obstacle]
  const {grid}=replay(34,22,rooms.map(room=>({kind:'room',room})))
  const route=pathfinder(grid,rooms)
  const first=route(a,b)
  expect(first[0]).toEqual(center(a))
  expect(first.at(-1)).toEqual(center(b))
  expect(first.length).toBeGreaterThan(23)
  expect(first.every(({x,y})=>Math.max(0,14-x,x-16)+Math.max(0,9-y,y-11)>1)).toBe(true)
  for(const {x,y} of first) grid[y][x] ||= 2
  const second=route(a,b)
  expect(second.every(({x,y})=>grid[y][x]!==2)).toBe(true)
  expect(route(a,b)).toEqual(second)
})
it('allows a necessary crossing and never uses a diagonal or the reserved perimeter',()=>{
  const a={x:4,y:6,w:3,h:3},b={...a,x:20}
  const {grid}=replay(28,16,[a,b].map(room=>({kind:'room',room})))
  for(const row of grid) row[12]=2
  const path=pathfinder(grid,[a,b])(a,b)
  expect(path.filter(p=>p.x===12)).toHaveLength(1)
  expect(path.every(({x,y},i)=>y>=3&&y<=12&&(!i||Math.abs(path[i-1].x-x)+Math.abs(path[i-1].y-y)===1))).toBe(true)
})
it('preserves actual endpoint pairs including shortcuts',()=>{
  for(const method of ['Random','BSP','Grid'] as const){
    const layout=place({...base,method})
    const rooms=[...layout.left,...layout.right]
    function contains(r:Rect,x:number,y:number){return x>=r.x&&y>=r.y&&x<r.x+r.w&&y<r.y+r.h}
    const pairs=shapes.map(shape=>connect(layout,{shape,pattern:'loop',rule:'depth'}).flatMap(s=>{
      if(s.kind!=='path') return []
      return [s.cells[0],s.cells.at(-1)!].map(p=>rooms.findIndex(r=>contains(r,p.x,p.y)))
    }))
    expect(pairs[0]).not.toContain(-1)
    expect(pairs[1]).toEqual(pairs[0])
    expect(pairs[2]).toEqual(pairs[0])
  }
})
it('compares only eligible standard maps and retains old saved IDs',()=>{
  const report=scan(base,2,()=>{})
  const comparison=compareShapes(report)
  for(const {bit,stats} of comparison){
    expect(stats.map(s=>s.total)).toEqual(Array(3).fill(bit===4?26:160))
    expect(stats[2].hits).toBeLessThan(Math.min(stats[0].hits,stats[1].hits))
  }
  expect(legacyIndices).toHaveLength(167)
  expect(variants[legacyIndices[161]]).toMatchObject({rule:'stick',method:'BSP',shape:'Z'})
  expect(variants[legacyIndices[166]].structure).toBe('maze')
})
