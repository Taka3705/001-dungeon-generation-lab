import {expect,it} from 'vitest'
import {analyze} from './analysis'
import {center,replay} from './events'
import {generate,type Settings} from './generate'
import {structures,type Structure} from './special'
import {patterns,type Pattern} from './routing'

const base:Settings={method:'BSP',width:72,height:44,min:5,max:11,seed:'Dungeon-001'}
const floor=(s:Settings)=>replay(s.width,s.height,generate(s))
it('measures corridor tiles separately from center to center walking distance',()=>{
  const frame=replay(11,5,[
    {kind:'room',room:{x:1,y:1,w:3,h:3}},
    {kind:'room',room:{x:7,y:1,w:3,h:3}},
    {kind:'path',cells:[4,5,6].map(x=>({x,y:2}))}
  ])
  expect(analyze(frame).stats).toEqual({
    rooms:2,corridors:3,shortest:6,longest:3,coverage:38.2,loops:0,forks:0,ends:2
  })
  frame.grid[2][5]=0
  const split=analyze(frame)
  expect(split.path).toEqual([])
  expect(split.stats.shortest).toBeNull()
  expect(split.stats.loops).toBe(0)
  expect(split.connected).toBe(1)
})
it('handles empty replay',()=>{
  const result=analyze(replay(20,20,[]))
  expect(result.stats).toMatchObject({shortest:null,longest:0,coverage:0,loops:0})
})
it('counts independent cycles and branches after room contraction',()=>{
  const stats=(structure:Structure)=>analyze(floor({...base,structure})).stats
  expect(stats('mesh')).toMatchObject({loops:2,forks:6,ends:10})
  expect(stats('cross')).toMatchObject({loops:0,forks:1,ends:4})
  expect(stats('hall')).toMatchObject({loops:0,forks:1,ends:6})
  expect(stats('outer')).toMatchObject({loops:1,ends:0,forks:0})
  expect(stats('maze').loops).toBe(0)
})
it('finds a continuous shortest path for all layout and route combinations',()=>{
  const cases:Settings[]=(Object.keys(structures) as Structure[]).map(structure=>({...base,structure}))
  for(const method of ['BSP','Random','Grid'] as const)
    for(const pattern of Object.keys(patterns) as Pattern[])
      for(const shape of ['L','Z','AStar'] as const) cases.push({...base,method,pattern,shape})
  for(const settings of cases) {
    const frame=floor(settings)
    const {rooms,grid}=frame
    const {path,stats}=analyze(frame)
    expect(path[0]).toEqual(center(rooms[0]))
    expect(path.at(-1)).toEqual(center(rooms.at(-1)!))
    expect(path.every(({x,y},i)=>grid[y][x] && (!i ||
      Math.abs(path[i-1].x-x)+Math.abs(path[i-1].y-y)===1))).toBe(true)
    expect(stats.shortest).toBe(path.length-1)
  }
})

it('treats adjacent openings as a single door but keeps separated exits',()=>{
  const room={x:1,y:1,w:3,h:5}
  const frame=replay(8,7,[
    {kind:'room',room},
    {kind:'path',cells:[1,2,3,4,5].map(y=>({x:4,y}))}
  ])
  expect(analyze(frame).stats.loops).toBe(0)
  frame.grid[3][4]=0
  frame.grid[2][5]=frame.grid[3][5]=frame.grid[4][5]=2
  const result=analyze(frame)
  expect(result.degree[0]).toBe(2)
  expect(result.stats.loops).toBe(1)
})
