import {describe,expect,it} from 'vitest'
import {generate,place} from './generate'
import {connect,patterns,type Pattern} from './routing'
import {distances,replay,reachable,type Rect} from './events'

const modes = Object.keys(patterns) as Pattern[]
for (const method of ['BSP','Random','Grid'] as const) describe(method+' routing',()=>{
  for (const [width,height,min,max] of [[48,32,8,16],[72,44,5,11],[112,72,3,8],[48,72,3,16]]) {
    it('compares ten routes on a single layout '+[width,height,min,max].join('/'),()=>{
      for (const seed of ['Dungeon-001','道','391','雪原']) {
        const params = {method,width,height,min,max,seed}
        const layout = place(params)
        const rooms = [...layout.left,...layout.right]
        const results = new Set<string>()
        for (const pattern of modes) {
          const counts = []
          for (const shape of ['L','Z'] as const) {
            const steps = connect(layout,{pattern,shape})
            counts.push(steps.length)
            const frame = replay(width,height,steps)
            expect(frame.rooms).toEqual(rooms)
            expect(reachable(frame)).toBe(rooms.length)
            const grid = frame.grid
            results.add(JSON.stringify(grid))
            expect(grid[0].some(Boolean)||grid[height-1].some(Boolean)).toBe(false)
            expect(grid.every(row=>!row[0] && !row[width-1])).toBe(true)
            const paths = steps.filter(s=>s.kind==='path')
            if (pattern==='tree') expect(paths).toHaveLength(rooms.length-1)
            if (pattern==='loop') expect(paths.length).toBeGreaterThan(rooms.length-1)
            const ring = pattern==='required'||pattern==='ring'
            expect(grid[1].slice(1,-1).every(Boolean)).toBe(ring)
            expect(grid[height-2].slice(1,-1).every(Boolean)).toBe(ring || pattern==='long')
            for (let y=1; y<height-1; y++) {
              grid[y][1]=grid[y][width-2]=0
            }
            grid[1].fill(0)
            grid[height-2].fill(0)
            const divided = pattern==='required'||pattern==='long'
            expect(reachable(frame)).toBe(divided ? layout.left.length : rooms.length)
            expect(distances(frame).at(-1)===-1).toBe(divided)
          }
          expect(counts[0]).toBe(counts[1])
        }
        expect(results.size).toBe(10)
      }
    })
  }

  it('reproduces the same map after switching settings',()=>{
    const base={method,width:72,height:44,min:5,max:11,seed:'Dungeon-001'}
    const initial = generate({...base,pattern:'loop',shape:'Z'})
    const other = generate({...base,pattern:'long',shape:'L'})
    expect(initial.filter(s=>s.kind!=='path')).toEqual(other.filter(s=>s.kind!=='path'))
    expect(generate({...base,pattern:'loop',shape:'Z'})).toEqual(initial)
  })
})

it('routes each interior edge with at most one turn for L and two for Z',()=>{
  const room = (x:number,y:number):Rect=>({x,y,w:5,h:5})
  const layout = {width:60,height:40,steps:[],left:[room(6,5)],right:[room(40,23)]}
  for(const shape of ['L','Z'] as const) {
    const path = connect(layout,{shape})[0]
    if (path.kind!=='path') throw Error('missing path')
    const directions = path.cells.slice(1).map((p,i)=>p.x===path.cells[i].x?'y':'x')
    const turns = directions.filter((d,i)=>i && d!==directions[i-1])
    expect(turns).toHaveLength(shape==='L'?1:2)
  }
})
