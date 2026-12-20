import {backtrack,type SearchOptions} from './backtrack'
import {constrained,modes,type Job} from './reroute'
import {pathfinder} from './astar'
import {center, type Point, type Rect, type Step} from './events'
import {planConnections, type Edge, type Layout, type Rule} from './connections'

export const patterns = {
  tree: ['ツリー', '選んだ接続ルールで部屋をつなぎます。'],
  loop: ['ループ追加', '内側に近道を加え、別の経路で戻れるようにします。'],
  ring: ['外周一周', '内側の道を残し、外周を一周する迂回路を加えます。'],
  required: ['外周必須', '左右の部屋を行き来するには、必ず外周を通ります。'],
  long: ['外周長距離', '左右を外周の長い一本道だけでつなぎます。'],
} as const
export type Pattern = keyof typeof patterns
export const shapes=['L','Z','AStar'] as const
export const strategies=['AStar',...modes,'Backtrack'] as const
export const allShapes=[...shapes,...modes,'Backtrack'] as const
export type Shape=typeof allShapes[number]
export const shapeNames={L:'L字',Z:'二曲がり',AStar:'A*',Strict:'厳格版',Order:'順番最適化',Partial:'部分再探索',Backtrack:'バックトラッキング'}
export type Routing = {pattern?: Pattern; shape?: Shape; rule?: Rule}


export function trace(start:Point, ...via:Point[]) {
  const p = {...start}
  const cells = [start]
  for (const q of via) {
    for (const axis of ['x','y'] as const) {
      while (p[axis] !== q[axis]) {
        p[axis] += Math.sign(q[axis]-p[axis])
        cells.push({...p})
      }
    }
  }
  return cells
}

function routes({a,b}:Edge, shape:'L'|'Z') {
  const p=center(a), q=center(b)
  if (shape==='L') return [trace(p,q),trace(p,{x:p.x,y:q.y},q)]
  // Put both turns in the gap between facing walls. Offset aligned doors.
  const gapX = Math.max(a.x,b.x)-Math.min(a.x+a.w,b.x+b.w)
  const gapY = Math.max(a.y,b.y)-Math.min(a.y+a.h,b.y+b.h)
  if (gapX>=gapY) {
    const x = Math.max(a.x,b.x)-Math.ceil(gapX/2)
    if (p.y===q.y) {p.y--;q.y++}
    return [trace(p,{x,y:p.y},{x,y:q.y},q)]
  }
  const y = Math.max(a.y,b.y)-Math.ceil(gapY/2)
  if (p.x===q.x) {p.x--;q.x++}
  return [trace(p,{x:p.x,y},{x:q.x,y},q)]
}

export function connect(layout:Layout,{pattern='tree',shape='L',rule='nearest'}:Routing,plan?:ReturnType<typeof planConnections>,options?:SearchOptions) {
  const {left,right,width,height} = layout
  const steps: Step[] = [...layout.steps]
  const rooms = [...left,...right]
  const floor = Array.from({length:height},()=>Array<number>(width).fill(0))
  for (const r of rooms) {
    for(let y=r.y;y<r.y+r.h;y++) floor[y].fill(1,r.x,r.x+r.w)
  }
  function dig(cells:Point[], role:'inner'|'shortcut'|'perimeter'='inner') {
    for (const {x,y} of cells) floor[y][x] ||= 2
    steps.push({kind:'path',cells,role})
  }
  const divided=pattern==='required'||pattern==='long'
  const search=shape==='AStar'?pathfinder(floor,rooms,divided?new Set(left):undefined):undefined
  function route(edge: Edge, style:typeof shapes[number]) {
    if(style==='AStar') return search!(edge.a,edge.b)
    const options = routes(edge,style)
    // Prefer the L orientation that crosses fewer unrelated rooms.
    const score = (cells:Point[])=>cells.filter(({x,y})=>floor[y][x]===1).length
    return options.length===1 || score(options[0])<=score(options[1]) ? options[0] : options[1]
  }

  const {links,shortcuts} = plan??planConnections(layout,rule,pattern==='required'||pattern==='long')
  const jobs:Job[]=links.map(edge=>({edge,role:'inner'}))
  function run(){
    if(shape==='L'||shape==='Z'||shape==='AStar'){
      for(const {edge,role} of jobs) dig(route(edge,shape),role)
    }else if(shape==='Backtrack'){
      steps.push(...backtrack(floor,rooms,divided?new Set(left):undefined,jobs,options))
    }else steps.push(...constrained(floor,rooms,divided?new Set(left):undefined,jobs,shape))
  }
  if(pattern!=='loop') run()
  if (pattern==='tree') return steps

  const top = (rooms:Rect[])=>center(rooms.reduce((a,b)=>a.y<=b.y?a:b))
  const a=top(left), b=top(right)
  if (pattern==='loop') {
    // Keep shortcut selection independent of style, including the legacy L/Z seeds.
    const candidates=(style:'L'|'Z')=>{
      const occupied=floor.map(row=>row.map(tile=>tile===1))
      function mark(cells:Point[]){
        for(const {x,y} of cells) occupied[y][x]=true
      }
      for(const edge of links) mark(route(edge,style))
      return (edge:Edge)=>{
        const cells=route(edge,style)
        if(cells.filter(({x,y})=>!occupied[y][x]).length<3) return
        return ()=>mark(cells)
      }
    }
    const l=candidates('L'),z=candidates('Z')
    const limit=Math.ceil(rooms.length/6)
    let remaining=limit
    for(const edge of shortcuts){
      const acceptL=l(edge),acceptZ=z(edge)
      if(!acceptL||!acceptZ) continue
      acceptL();acceptZ()
      jobs.push({edge,role:'shortcut'})
      if(--remaining===0) break
    }
    run()
    // A compact layout may have no usable shortcut between nearby rooms.
    if (remaining===limit) {
      dig(trace(a,{x:a.x,y:2},{x:b.x,y:2},b),'shortcut')
    }
    return steps
  }

  const bottom=height-2, end=width-2
  const start={x:a.x,y:1}, finish={x:b.x,y:1}
  dig(trace(a,start),'perimeter')
  const corners = [start,{x:1,y:1},{x:1,y:bottom},{x:end,y:bottom},{x:end,y:1},finish]
  for (let i=1;i<corners.length;i++) dig(trace(corners[i-1],corners[i]),'perimeter')
  dig(trace(finish,b),'perimeter')
  if (pattern!=='long') dig(trace(start,finish),'perimeter')
  return steps
}
