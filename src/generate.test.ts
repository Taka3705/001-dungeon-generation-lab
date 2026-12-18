import {describe,expect,it} from 'vitest'
import {generate} from './generate'
import {reachable,replay} from './events'

for(const method of ['BSP','Random'] as const) describe(method,()=>{
  for(const [width,height,min,max] of [[48,32,8,8],[48,32,8,16],[72,44,5,11],[112,72,3,8],[48,72,3,16]]) {
    it('valid map '+[width,height,min,max].join('/'),()=>{
      for(let n=0;n<16;n++) {
        const settings={width,height,min,max,method,seed:'ダンジョン'+n}
        const steps=generate(settings)
        const frame=replay(width,height,steps)
        const {rooms,grid}=frame
        expect(rooms.length).toBeGreaterThan(1)
        expect(reachable(frame)).toBe(rooms.length)
        expect(grid.every((row,y)=>row.every((cell,x)=>!cell || x>0 && x<width-1 && y>0 && y<height-1))).toBe(true)
        expect(grid.flat().filter(v=>v===1).length).toBe(rooms.reduce((sum,r)=>sum+r.w*r.h,0))
        expect(rooms.every(r=>Math.min(r.w,r.h)>=min && Math.max(r.w,r.h)<=max)).toBe(true)
        expect(frame.splits.length).toBe(method==='BSP'?rooms.length-1:0)
        expect(replay(width,height,steps,0).rooms).toHaveLength(0)
        if(!n) {
          expect(generate(settings)).toEqual(steps)
          expect(generate({...settings,seed:'other'})).not.toEqual(steps)
        }
      }
    })
  }
})
it('counts disconnected rooms separately until a path opens',()=>{
  const room={x:1,y:1,w:3,h:3}
  const frame=replay(9,5,[{kind:'room',room},{kind:'room',room:{...room,x:5}},{kind:'path',cells:[{x:4,y:2}]}],2)
  expect(reachable(frame)).toBe(1)
  frame.grid[2][4]=2
  expect(reachable(frame)).toBe(2)
})
