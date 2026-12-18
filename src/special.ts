import {center, type Point, type Rect, type Step} from './events'
import type {Settings} from './generate'
import {trace} from './routing'

export const structures = {
  standard: ['標準', '部屋を固定して、通路のつなぎ方を比較できます。'],
  mesh: ['格子通路', '外側の10部屋を、中央の縦3本・横2本の通路でつなぎます。'],
  outer: ['外周部屋', '中央を空洞にして、外側の部屋を順に一周します。'],
  hall: ['中央大部屋', '中央の縦長の大部屋が、左右の6部屋を結ぶ拠点です。'],
  cross: ['十字', '上下左右の4部屋を行き来するには、中央の部屋を通ります。'],
  maze: ['迷路混在', '左右の6部屋を中央の迷路で接続。再生すると掘削の順序を追えます。'],
} as const
export type Structure = keyof typeof structures
type RandomInt = (lo:number,hi:number)=>number

// Visit odd-spaced cells once. Carve the wall to each new neighbor and
// backtrack at dead ends. Split the replay into small contiguous runs.
function carve(x:number,y:number,w:number,h:number,rand:RandomInt,steps:Step[]) {
  const visited = new Set<number>([0])
  const stack = [{x,y}]
  let cells:Point[] = [{x,y}]
  function flush() {
    if (cells.length) steps.push({kind:'path',role:'maze',cells})
    cells = []
  }
  while(stack.length) {
    const p = stack[stack.length-1]
    const options = [[2,0],[-2,0],[0,2],[0,-2]]
      .map(([dx,dy])=>({x:p.x+dx,y:p.y+dy}))
      .filter(q=>q.x>=x && q.y>=y && q.x<x+w && q.y<y+h &&
        !visited.has((q.y-y)*w+q.x-x))
    if (!options.length) {
      stack.pop()
      flush()
      continue
    }
    const q = options[rand(0,options.length-1)]
    visited.add((q.y-y)*w+q.x-x)
    stack.push(q)
    cells.push({x:(p.x+q.x)/2,y:(p.y+q.y)/2},q)
    if (cells.length>=16) flush()
  }
}

export function specialFloor({width,height,min,max}:Settings,
  structure:Exclude<Structure,'standard'>,rand:RandomInt) {
  const rooms:Rect[] = []
  const paths:Step[] = []
  const cx = width>>1, cy = height>>1
  function room(x:number,y:number,capW:number,capH:number) {
    const w=rand(min,Math.min(max,capW))
    const h=rand(min,Math.min(max,capH))
    const r = {x:x-(w>>1),y:y-(h>>1),w,h}
    rooms.push(r)
    return center(r)
  }
  function link(a:Point,b:Point) {
    paths.push({kind:'path',role:structure==='mesh'?'mesh':'inner',cells:trace(a,b)})
  }
  const col = Math.floor(width/3), row = Math.floor(height/3)
  const rows = [row>>1,cy,height-Math.ceil(row/2)]
  const left = col>>1, right = width-Math.ceil(col/2)

  if (structure==='mesh') {
    // Reserve separate side strips so corner rooms never overlap at 48×32.
    const side = Math.floor(width/5)
    const pitch = Math.floor((width-2*side)/3)
    const xs = [side+(pitch>>1),cx,width-side-Math.ceil(pitch/2)]
    const ys = [row,height-row]
    for (const x of xs) {
      const top = room(x,row>>1,pitch-2,row-2)
      const bottom = room(x,height-Math.ceil(row/2),pitch-2,row-2)
      link(top,bottom)
    }
    for (const y of ys) {
      const a = room(Math.ceil(side/2),y,side-1,Math.min(row-2,height-2*row-2))
      const b = room(width-(side>>1)-1,y,side-1,Math.min(row-2,height-2*row-2))
      link(a,b)
    }
  } else if (structure==='outer') {
    const cols = Math.max(3,Math.floor(width/(max+3)))
    const lines = Math.max(3,Math.floor(height/(max+3)))
    const w = Math.floor(width/cols), h = Math.floor(height/lines)
    const add = (i:number,j:number)=>room(Math.floor((i+.5)*width/cols),
      Math.floor((j+.5)*height/lines),w-2,h-2)
    const perimeter:Point[] = []
    for(let i=0;i<cols;i++) perimeter.push(add(i,0))
    for(let j=1;j<lines;j++) perimeter.push(add(cols-1,j))
    for(let i=cols-2;i>=0;i--) perimeter.push(add(i,lines-1))
    for(let j=lines-2;j>0;j--) perimeter.push(add(0,j))
    perimeter.forEach((p,i)=>link(p,perimeter[(i+1)%perimeter.length]))
    // Put the exit opposite the entrance, keeping cyclic connection order.
    const opposite = Math.floor(rooms.length/2)
    rooms.push(...rooms.splice(opposite,1))
  } else if (structure==='cross') {
    const north=room(cx,rows[0],col-2,row-2)
    const hub=room(cx,cy,col-2,row-2)
    const west=room(left,cy,col-2,row-2)
    const east=room(right,cy,col-2,row-2)
    const south=room(cx,rows[2],col-2,row-2)
    for(const p of [north,west,east,south]) link(p,hub)
  } else if (structure==='hall') {
    const w = rand(Math.max(min,col-4),col)
    const h = height-4
    const hub = {x:cx-(w>>1),y:2,w,h}
    for(const y of rows) {
      const a=room(left,y,col-3,row-2)
      if (y===cy) rooms.push(hub)
      const b=room(right,y,col-3,row-2)
      link(a,{x:hub.x,y})
      link(b,{x:hub.x+w-1,y})
    }
  } else {
    const margin = Math.floor(width/4)
    const w = (width-2*margin-1)|1
    const h = (height-5)|1
    carve(margin,2,w,h,rand,paths)
    for(const y of rows) {
      const a=room(margin>>1,y,margin-3,row-2)
      const b=room(width-Math.ceil(margin/2),y,margin-3,row-2)
      const door = y-(y%2)
      link({x:a.x,y:door},{x:margin,y:door})
      link({x:b.x,y:door},{x:margin+w-1,y:door})
    }
  }
  const steps:Step[] = rooms.map(room=>({kind:'room',room}))
  return steps.concat(paths)
}
