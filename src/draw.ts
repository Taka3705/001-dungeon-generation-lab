import type {Analysis} from './analysis'
import {center, type replay} from './events'

export function draw(canvas: HTMLCanvasElement, frame: ReturnType<typeof replay>, done: boolean, gridLines: boolean, highlight: boolean, data:Analysis, shortest:boolean, graph:boolean) {
  const {grid,rooms,splits} = frame
  const ctx = canvas.getContext('2d')!
  const tile = 16
  const w = canvas.width = grid[0].length*tile
  const h = canvas.height = grid.length*tile
  function box(x:number,y:number,width:number,height:number,color:string) {
    ctx.fillStyle=color
    ctx.fillRect(x,y,width,height)
  }
  box(0,0,w,h,'#101116')
  grid.forEach((row,j) => row.forEach((floor,i) => {
    const x=i*tile, y=j*tile
    const hash = Math.abs(Math.imul(i*713+j*391, 2654435761) >> 9)
    if (floor) {
      box(x,y,16,16,'#343543')
      box(x,y,15,15,['#535466','#59596a','#505163','#555667'][hash%4])
      if (!grid[j-1]?.[i]) box(x,y,16,4,'#20202c88')
      if (hash%5===0) {
        box(x+4,y+8,3,2,'#414251')
        box(x+9,y+5,2,2,'#696978')
      }
    } else if ([-1,0,1].some(d => grid[j+d]?.slice(Math.max(0,i-1),i+2).some(Boolean))) {
      box(x,y,16,16,'#21202b')
      box(x,y,15,9,hash%3 ? '#858499':'#76768d')
      box(x,y,15,2,'#acabb9')
      box(x,y+9,15,5,'#484857')
      box(x+7,y+10,2,4,'#31313e')
    } else if (hash%9===0) box(x+7,y+7,2,2,'#292935')
  }))
  if (highlight) {
    // Mark only walkable corridor tiles, including their doorways into rooms.
    grid.forEach((row,j) => row.forEach((cell,i) => {
      if (cell!==2) return
      const x=i*tile, y=j*tile
      box(x,y,tile,tile,'#403852')
      const color='#ffcc70'
      box(x+5,y+5,6,6,color)
      if (row[i-1]) box(x,y+5,5,6,color)
      if (row[i+1]) box(x+11,y+5,5,6,color)
      if (grid[j-1]?.[i]) box(x+5,y,6,5,color)
      if (grid[j+1]?.[i]) box(x+5,y+11,6,5,color)
    }))
  }
  if (gridLines) {
    for (let x=0;x<w;x+=16) box(x,0,1,h,'#ffffff24')
    for (let y=0;y<h;y+=16) box(0,y,w,1,'#ffffff24')
  }
  if (!done) {
    ctx.setLineDash([8,6])
    ctx.strokeStyle='#ffbf55'
    ctx.lineWidth=2
    for (const {from,to} of splits) {
      ctx.beginPath()
      ctx.moveTo(from.x*16,from.y*16)
      ctx.lineTo(to.x*16,to.y*16)
      ctx.stroke()
    }
  }
  function glow(x:number,y:number,r:number,color:string) {
    const light=ctx.createRadialGradient(x,y,0,x,y,r)
    light.addColorStop(0,color)
    light.addColorStop(1,'transparent')
    ctx.globalCompositeOperation='lighter'
    ctx.fillStyle=light
    ctx.fillRect(x-r,y-r,2*r,2*r)
    ctx.globalCompositeOperation='source-over'
  }
  rooms.forEach((room,index) => {
    const x=(room.x+(index%2 ? room.w-1 : 0))*16+8, y=room.y*16+2
    glow(x,y,60,'#ff7900bb')
    box(x-4,y,8,10,'#44241e')
    box(x-6,y-8,12,10,'#ff7818')
    box(x-3,y-13,6,13,'#ffcd42')
    box(x-2,y-6,5,7,'#fffbd1')
  })
  const at = (v:number)=>v*tile+tile/2
  if (graph) {
    box(0,0,w,h,'#090c16db')
    ctx.setLineDash([])
    ctx.strokeStyle='#afb8dd'
    ctx.lineWidth=5
    ctx.beginPath()
    for(const [a,b] of data.edges) {
      const p=data.points[a], q=data.points[b]
      ctx.moveTo(at(p.x),at(p.y))
      ctx.lineTo(at(q.x),at(q.y))
    }
    ctx.stroke()
    data.points.forEach(({x,y},i)=>{
      const room=i<rooms.length
      if(!room && data.degree[i]===2) return
      if (room && done && (i===0 || i===rooms.length-1)) return
      ctx.beginPath()
      ctx.arc(at(x),at(y),room?23:8,0,2*Math.PI)
      ctx.fillStyle=room?'#212945':data.degree[i]>=3?'#ffbf55':'#d78bb3'
      ctx.fill()
      if(room){
        ctx.stroke()
        ctx.font='bold 28px monospace'
        ctx.fillStyle='#fff'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.fillText(String(i+1),at(x),at(y)+1)
      }
    })
  }
  if (!done) return
  if (shortest && data.path.length) {
    ctx.beginPath()
    ctx.lineJoin='round'
    for(const p of data.path) ctx.lineTo(at(p.x),at(p.y))
    ctx.strokeStyle='#122337'
    ctx.lineWidth=14
    ctx.stroke()
    ctx.strokeStyle='#52ecff'
    ctx.lineWidth=8
    ctx.stroke()
  }
  const markers = [
    ['#55ecc1',['000000000','000111000','001111100','011111110','011000110','011000110','011000110','111000111']],
    ['#fa829c',['000001111','000001111','000111111','000111111','011111111','011111111','111111111']]
  ] as const
  markers.forEach(([color,pixels],i) => {
    const p=center(i ? rooms[rooms.length-1] : rooms[0])
    const x=p.x*16+8,y=p.y*16+8
    glow(x,y,48,color+'77')
    for (const border of [3,0]) pixels.forEach((line,b) => [...line].forEach((v,a) => {
      if (v==='1') box(x-18+a*4-border,y-16+b*4-border,4+border*2,4+border*2,border?'#131421':color)
    }))
  })
}
