import {expect,it} from 'vitest'
import {generate, type Settings} from './generate'
import {center,reachable,replay} from './events'
import {structures,type Structure} from './special'

const defaults: Settings = {width:72,height:44,min:5,max:11,method:'Grid',seed:'Dungeon-001'}
const floor = (s:Settings)=>replay(s.width,s.height,generate(s))

for(const structure of Object.keys(structures) as Structure[]) {
  it(structure+' keeps rooms in bounds and every floor tile connected',()=>{
    for(const [width,height,min,max] of [[48,32,8,16],[49,33,8,8],[50,35,8,16],[72,44,5,11],[112,72,3,8],[48,72,3,16],[111,71,8,16]]) {
      for(let i=0;i<8;i++){
        const settings={...defaults,width,height,min,max,structure,seed:String(i)}
        const map=floor(settings)
        const {rooms,grid}=map
        if(!i) expect(generate(settings)).toEqual(generate(settings))
        expect(reachable(map)).toBe(rooms.length)
        for(const r of rooms) {
          expect(Math.min(r.w,r.h)).toBeGreaterThanOrEqual(min)
          if(structure!=='hall'||r.h!==height-4) expect(Math.max(r.w,r.h)).toBeLessThanOrEqual(max)
          expect(rooms.some(b=>b!==r && b.x<=r.x+r.w && r.x<=b.x+b.w &&
            b.y<=r.y+r.h && r.y<=b.y+b.h)).toBe(false)
        }
        expect(grid.every((row,y)=>row.length===width && row.every((v,x)=>
          !v || (x>0 && y>0 && x<width-1 && y<height-1)))).toBe(true)
        const todo=[center(rooms[0])]
        while(todo.length){
          const {x,y}=todo.pop()!
          if(!grid[y][x]) continue
          grid[y][x]=0
          todo.push({x:x-1,y},{x:x+1,y},{x,y:y-1},{x,y:y+1})
        }
        expect(grid.some(row=>row.some(Boolean))).toBe(false)
      }
    }
  })
}

it('gives the mesh six four-way intersections and ten terminal rooms',()=>{
  const {rooms,grid}=floor({...defaults,structure:'mesh'})
  expect(rooms.length).toBe(10)
  let crossings=0
  grid.forEach((row,y)=>row.forEach((v,x)=>{
    if(v===2 && row[x-1] && row[x+1] && grid[y-1][x] && grid[y+1][x]) crossings++
  }))
  expect(crossings).toBe(6)
})

it('keeps the center empty for the perimeter and necessary for both hubs',()=>{
  expect(floor({...defaults,structure:'outer'}).grid[22][36]).toBe(0)
  for(const structure of ['cross','hall'] as const) {
    const map=floor({...defaults,structure})
    expect(map.rooms).toHaveLength(structure==='cross'?5:7)
    const hub=map.rooms.find(r=>center(r).x===36 && center(r).y===22)!
    for(let y=hub.y;y<hub.y+hub.h;y++) map.grid[y].fill(0,hub.x,hub.x+hub.w)
    expect(reachable(map)).toBe(1)
  }
})

it('carves a seeded spanning tree through the maze before linking the six rooms',()=>{
  const settings={...defaults,structure:'maze' as const}
  const steps=generate(settings)
  const maze=steps.filter(s=>s.kind==='path' && s.role==='maze')
  expect(maze.length).toBeGreaterThan(1)
  const {grid}=replay(settings.width,settings.height,maze)
  const alternate=generate({...settings,seed:'different'}).filter(s=>s.kind==='path' && s.role==='maze')
  expect(grid).not.toEqual(replay(settings.width,settings.height,alternate).grid)
  const tiles=grid.flat().filter(Boolean).length
  let edges=0
  grid.forEach((row,y)=>row.forEach((v,x)=>{
    if(v) edges+=Number(!!row[x+1])+Number(!!grid[y+1][x])
  }))
  expect(edges).toBe(tiles-1)
  expect(floor(settings).rooms).toHaveLength(6)
})

it('uses one room per aligned grid cell',()=>{
  const centers=floor(defaults).rooms.map(center)
  const xs=new Set(centers.map(p=>p.x))
  const ys=new Set(centers.map(p=>p.y))
  expect(centers).toHaveLength(xs.size*ys.size)
  expect(xs.size).toBeGreaterThan(1)
  expect(ys.size).toBeGreaterThan(1)
})
