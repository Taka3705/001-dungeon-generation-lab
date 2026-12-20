import {expect,it} from 'vitest'
import {batch,experiment,repair,regions} from './repair'
import {distances,reachable} from './events'
import type {Settings} from './generate'

const base:Settings={method:'BSP',width:72,height:44,min:5,max:11,seed:'Dungeon-001',shape:'L'}
it('checks independent floor regions and digs only intervening walls',()=>{
  const grid=['0000000000','0100100010','0000000000'].map(s=>[...s].map(Number))
  const result=repair(grid)
  expect(result.before.count).toBe(3)
  expect(result.paths.map(p=>p.length)).toEqual([2,3])
  expect(result.after.count).toBe(1)
  expect(regions(grid).count).toBe(3)
  expect(repair(result.fixed).paths).toEqual([])
  expect(regions([[1,0],[0,1]]).count).toBe(2)
})
it('replays failed seeds with the same floor and keeps every existing tile',()=>{
  const report=batch(base,100,()=>{})
  expect(report.failed[0]).toBe('Dungeon-001#7')
  expect(report.failed.length).toBeGreaterThan(0)
  expect(report.remaining).toBe(0)
  for(const seed of report.failed.slice(0,5)){
    const result=experiment({...base,seed})
    const {frame,fixed}=result
    expect(result.paths).toEqual(experiment({...base,seed}).paths)
    expect(reachable(frame)).toBeLessThan(frame.rooms.length)
    expect(reachable({...frame,grid:fixed})).toBe(frame.rooms.length)
    const copy=frame.grid.map(row=>row.slice())
    for(const {x,y} of result.paths.flat()){
      expect(copy[y][x]).toBe(0)
      copy[y][x]=2
    }
    expect(copy).toEqual(fixed)
  }
})
it('checks both route shapes at size extremes',()=>{
  for(const shape of ['L','Z','AStar'] as const) for(const settings of [{width:48,height:32,min:8,max:16},{width:112,height:72,min:3,max:8}]){
    const r=batch({...base,...settings,shape},20,()=>{})
    expect(r.remaining).toBe(0)
  }
})


it('keeps the exit accessible while repairing an isolated room in the demo',()=>{
  const {frame,paths,fixed}=experiment({...base,seed:'Dungeon-001#7'})
  expect(reachable(frame)).toBe(20)
  expect(reachable({...frame,grid:fixed})).toBe(21)
  expect(paths.flat()).toHaveLength(3)
  expect(distances(frame).at(-1)).toBe(95)
  expect(distances({...frame,grid:fixed}).at(-1)).toBe(95)
})
