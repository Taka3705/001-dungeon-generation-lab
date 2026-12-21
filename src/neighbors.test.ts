import {it,expect} from 'vitest'
import {compareNeighbors,examine,choices} from './neighborStudy'
import {place,generate,type Settings} from './generate'
import {neighbors} from './neighbors'
import {replay,type Rect} from './events'
import {regions} from './repair'
import {corridorFlags} from './audit'
import {planConnections} from './connections'

const s:Settings={method:'Random',width:72,height:44,min:5,max:11,rule:'prim',shape:'AStar',seed:'Dungeon-001'}
const site=(x:number,y:number)=>({x,y,w:1,h:1})
function board(left:Rect[],height=11){
  return {left,right:[],width:30,height,steps:[]}
}

it('grows by four-way waves, breaks ties in room order and counts shared sides',()=>{
  const r=[site(4,3),site(8,3)]
  const {territory:t,edges}=neighbors(r,board(r),'bfs')
  expect(t!.wave[4][6]).toBe(3)
  expect(t!.owner[3][6]).toBe(0)
  expect(t!.lengths.get(edges[0])).toBe(11)
  expect(neighbors(r,board(r,5),'border').edges).toHaveLength(1)
  const low=[site(4,1),site(8,1)]
  expect(neighbors(low,board(low,4),'border').excluded).toHaveLength(1)
})

it('keeps a single deterministic diagonal for a square, none for a closed Gabriel disk',()=>{
  const square=[site(4,4),site(8,4),site(4,8),site(8,8)]
  for(const [method,n] of [['delaunay',5],['gabriel',4],['knn',4]] as const){
    expect(neighbors(square,board(square),method).edges).toHaveLength(n)
  }
  const line=[site(9,5),site(6,5),site(12,5)]
  expect(neighbors(line,board(line),'delaunay').edges.map(e=>e.d)).toEqual([3,3])
})

it('keeps each component in a disconnected forest for every tree rule',()=>{
  const r=[4,5,6,20,21,22].map(x=>site(x,5))
  for(const rule of ['depth','prim','kruskal','nearest'] as const){
    const {links}=planConnections(board(r),rule,false,undefined,'knn')
    expect(links).toHaveLength(4)
    expect(links.every(e=>e.d<=2)).toBe(true)
  }
})

it('preserves placement and reproduces audit findings on the actual carved floor',()=>{
  const settings={...s,seed:'Dungeon-001#3'}
  const rows=compareNeighbors(settings,1)
  expect(rows.find(r=>r.method==='knn')).toMatchObject({disconnected:1,fragmented:1,splitSeed:settings.seed})
  expect(rows.find(r=>r.method==='bfs')).toMatchObject({disconnected:0,fragmented:0})
  const layout=place(settings)
  for(const row of rows){
    const steps=generate({...settings,neighbor:row.method})
    const frame=replay(s.width,s.height,steps)
    expect(frame.rooms).toEqual([...layout.left,...layout.right])
    expect(row.disconnected).toBe(Number(regions(frame.grid).count>1))
    expect(row.crossed).toBe(Number(!!(corridorFlags(frame,steps)&8)))
    const n=generate({...settings,neighbor:row.method,rule:'adjacent'}).filter(p=>p.kind==='path').length
    expect(row.degree).toBe(2*n/frame.rooms.length)
  }
})

it('ignores the required left/right gap when testing a candidate graph',()=>{
  const config={...s,pattern:'long' as const,method:'Grid' as const}
  const layout=place(config)
  for(const m of choices(config)){
    const data=examine(layout,config,m)
    expect(data.groups).toHaveLength(2)
    expect(data.fragmented).toBe(false)
    expect(data.plan.links.every(e=>layout.left.includes(e.a)===layout.left.includes(e.b))).toBe(true)
  }
})

it('uses the same numbered seeds for each batch',()=>{
  const rows=compareNeighbors(s,10)
  expect(rows.find(r=>r.method==='knn')?.splitSeed).toBe('Dungeon-001#3')
  expect(rows.find(r=>r.method==='bfs')?.crossSeed).toBe('Dungeon-001#6')
})
