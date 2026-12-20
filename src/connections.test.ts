import {expect,it} from 'vitest'
import {center,replay,reachable} from './events'
import {analyze} from './analysis'
import {place,generate,type Settings} from './generate'
import {planConnections,rules,type Rule} from './connections'
import {patterns,type Pattern,connect} from './routing'

const base:Settings={width:72,height:44,min:5,max:11,method:'Grid',seed:'Dungeon-001'}
const choices=Object.keys(rules) as Rule[]

it('links every orthogonal pair exactly once on the 6 by 3 grid',()=>{
  const layout=place(base)
  const {links}=planConnections(layout,'adjacent',false)
  expect(links).toHaveLength(5*3+6*2)
  for(const {a,b} of links) {
    const p=center(a),q=center(b)
    expect(p.x===q.x || p.y===q.y).toBe(true)
  }
  const frame=replay(72,44,generate({...base,rule:'adjacent'}))
  expect(analyze(frame).stats.loops).toBe(10)
})

it('blocks one link per post and produces a connected tree for varied grids',()=>{
  for(let i=0;i<80;i++) {
    const settings={...base,width:48+i%65,height:32+i%41,seed:String(i)}
    const layout=place(settings)
    const {links}=planConnections(layout,'stick',false)
    const rooms=layout.left.concat(layout.right)
    const cols=new Set(rooms.map(r=>center(r).x)).size
    const rows=new Set(rooms.map(r=>center(r).y)).size
    expect(planConnections(layout,'adjacent',false).links.length-links.length).toBe((cols-1)*(rows-1))
    const map=replay(settings.width,settings.height,generate({...settings,rule:'stick'}))
    expect(reachable(map)).toBe(rooms.length)
    expect(analyze(map).stats.loops).toBe(0)
  }
})

it('matches the original default and uses independent random streams',()=>{
  expect(generate(base)).toEqual(generate({...base,rule:'nearest'}))
  const layout=place(base)
  const signatures=choices.map(rule=>JSON.stringify(replay(72,44,connect(layout,{rule})).grid))
  expect(new Set(signatures).size).toBe(choices.length)
  expect(()=>generate({...base,method:'Random',rule:'stick'})).toThrow(/グリッド/)
})

for(const method of ['BSP','Random','Grid'] as const) {
  for(const rule of choices) {
    if(rule==='stick' && method!=='Grid') continue
    it(method+' / '+rule+' keeps rooms, connectivity and the perimeter constraint',()=>{
      for(const [width,height,min,max] of [[48,32,8,16],[72,44,5,11],[111,69,3,8]]) {
        const settings={...base,method,width,height,min,max,rule}
        const layout=place(settings)
        const rooms=layout.left.concat(layout.right)
        const {links}=planConnections(layout,rule,false)
        if(rule!=='adjacent') expect(links.length).toBe(rooms.length-1)
        expect(generate(settings)).toEqual(generate(settings))
        for(const pattern of Object.keys(patterns) as Pattern[]) {
          for(const shape of ['L','Z','AStar'] as const) {
            const steps=connect(layout,{rule,pattern,shape})
            const frame=replay(width,height,steps)
            expect(frame.rooms).toEqual(rooms)
            expect(reachable(frame)).toBe(rooms.length)
            for(const row of frame.grid) row[1]=row[width-2]=0
            frame.grid[1].fill(0)
            frame.grid[height-2].fill(0)
            const split=pattern==='long'||pattern==='required'
            expect(reachable(frame)).toBe(split?layout.left.length:rooms.length)
          }
        }
      }
    })
  }
}
