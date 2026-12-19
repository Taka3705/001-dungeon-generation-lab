import {center, type Rect} from './events'
import type {place} from './generate'
import {randomInt} from './random'

export const rules = {
  nearest: ['最短優先', '左右それぞれで近い部屋から結び、通路の総距離を抑えます。'],
  adjacent: ['隣接全つなぎ', '辺を共有する隣の区画をすべて接続します。斜めは含みません。'],
  stick: ['棒倒し法', '格子の交点から壁を倒し、ふさがれなかった区画の間をつなぎます。'],
  depth: ['深さ優先', '行き止まりまで進み、戻って別の枝を伸ばします。'],
  prim: ['ランダムPrim法', 'つながった領域の外縁から、次に伸ばす道を抽選します。'],
  kruskal: ['ランダムKruskal法', '隣接ペアをシャッフルし、別々のグループを順に結びます。'],
} as const
export type Rule=keyof typeof rules
type Placed=ReturnType<typeof place>
export type Layout=Pick<Placed,'left'|'right'|'width'|'height'|'steps'> &
  Partial<Pick<Placed,'seed'|'method'|'zones'>>
type Rand=ReturnType<typeof randomInt>

function pair(a:Rect,b:Rect) {
  const p=center(a), q=center(b)
  return {a,b,d:Math.abs(p.x-q.x)+Math.abs(p.y-q.y)}
}
export type Edge=ReturnType<typeof pair>
const byDistance=(a:Edge,b:Edge)=>a.d-b.d
function pairs(rooms:Rect[]) {
  return rooms.flatMap((a,i)=>rooms.slice(i+1).map(b=>pair(a,b)))
}

type InspectEdge = (edge:Edge,accepted:boolean)=>void
function kruskal(rooms:Rect[],candidates:Edge[],inspect?:InspectEdge) {
  const group=new Map(rooms.map(r=>[r,r]))
  const links:Edge[]=[], spare:Edge[]=[]
  for(const edge of candidates) {
    const a=group.get(edge.a)!, b=group.get(edge.b)!
    inspect?.(edge,a!==b)
    if(a===b) spare.push(edge)
    else {
      links.push(edge)
      for(const r of rooms) if(group.get(r)===b) group.set(r,a)
    }
  }
  return {links,spare}
}

// For random placement, grow all room territories simultaneously, one tile
// per wave. For BSP and Grid, use the actual partition boundaries instead.
function adjacent(rooms:Rect[],{width,height,zones}:Layout) {
  const owner=Array.from({length:height},()=>new Int32Array(width).fill(-1))
  const queue:number[]=[]
  rooms.forEach((room,i)=>{
    const r=zones?.get(room)??room
    for(let y=r.y;y<r.y+r.h;y++) {
      owner[y].fill(i,r.x,r.x+r.w)
      if(!zones?.size) for(let x=r.x;x<r.x+r.w;x++) queue.push(y*width+x)
    }
  })
  for(let i=0;i<queue.length;i++) {
    const x=queue[i]%width,y=Math.floor(queue[i]/width)
    for(const [u,v] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) {
      if(owner[v]?.[u]!==-1) continue
      owner[v][u]=owner[y][x]
      queue.push(v*width+u)
    }
  }
  const edges=new Map<number,Edge>()
  owner.forEach((row,y)=>row.forEach((a,x)=>{
    if(a<0) return
    for(const b of [row[x+1],owner[y+1]?.[x]]) {
      if(b==null || b<0 || b===a) continue
      const key=Math.min(a,b)*rooms.length+Math.max(a,b)
      if(!edges.has(key)) edges.set(key,pair(rooms[a],rooms[b]))
    }
  }))
  return [...edges.values()]
}

export function sticks(rooms:Rect[],rand:Rand, block?:(post:number,edge:Edge,options:Edge[])=>void) {
  const sorted=[...rooms].sort((a,b)=>center(a).y-center(b).y || center(a).x-center(b).x)
  const cols=new Set(sorted.map(r=>center(r).x)).size
  // Each interior post sits among four rooms. Its wall blocks one of the
  // four possible links, with upward walls allowed only in the first row.
  const open=new Map<number,Edge>()
  const key=(a:number,b:number)=>a*sorted.length+b
  sorted.forEach((r,i)=>{
    if(i%cols<cols-1) open.set(key(i,i+1),pair(r,sorted[i+1]))
    if(i+cols<sorted.length) open.set(key(i,i+cols),pair(r,sorted[i+cols]))
  })
  for(let i=0;i<sorted.length-cols;i++) {
    if(i%cols===cols-1) continue
    const j=i+cols
    const walls=[key(i,j),key(i+1,j+1),key(j,j+1)]
    if(i<cols) walls.push(key(i,i+1))
    const options=walls.filter(k=>open.has(k))
    const choice=options[rand(0,options.length-1)]
    block?.(i,open.get(choice)!,options.map(k=>open.get(k)!))
    open.delete(choice)
  }
  return [...open.values()]
}

function grow(rooms:Rect[],edges:Edge[],depth:boolean,rand:Rand) {
  const stack=[rooms[0]], seen=new Set(stack)
  const links:Edge[]=[]
  while(stack.length && seen.size<rooms.length) {
    const here=stack[stack.length-1]
    const options=edges.filter(({a,b})=>seen.has(a)!==seen.has(b)
      && (!depth || a===here || b===here))
    if(!options.length) { stack.pop();continue }
    const edge=options[rand(0,options.length-1)]
    const next=seen.has(edge.a)?edge.b:edge.a
    links.push(edge)
    seen.add(next)
    stack.push(next)
  }
  return links
}

export function planConnections(layout:Layout,rule:Rule,divided:boolean,inspect?:InspectEdge) {
  const {left,right}=layout
  const rooms=[...left,...right]
  // Preserve the original seed output, including tie order for extra paths.
  if(rule==='nearest') {
    const west=kruskal(left,pairs(left).sort(byDistance))
    const east=kruskal(right,pairs(right).sort(byDistance))
    const bridges=left.flatMap(a=>right.map(b=>pair(a,b))).sort(byDistance)
    const links=[...west.links,...east.links]
    if(!divided) links.push(bridges[0])
    return {links,shortcuts:[...west.spare,...east.spare,...bridges.slice(1)].sort(byDistance)}
  }
  const rand=randomInt(rule+'|'+layout.seed)
  function select(group:Rect[]) {
    if(rule==='stick') {
      if(layout.method!=='Grid') throw Error('棒倒し法にはグリッド配置が必要です')
      return sticks(group,rand)
    }
    const edges=adjacent(group,layout)
    if(rule==='adjacent') return edges
    if(rule==='kruskal') {
      for(let i=edges.length-1;i>0;i--) {
        const j=rand(0,i)
        const tmp=edges[i];edges[i]=edges[j];edges[j]=tmp
      }
      return kruskal(group,edges,inspect).links
    }
    return grow(group,edges,rule==='depth',rand)
  }
  const links=divided?[...select(left),...select(right)]:select(rooms)
  const ids=new Map(rooms.map((r,i)=>[r,i]))
  const key=({a,b}:Edge)=>{
    const u=ids.get(a)!,v=ids.get(b)!
    return Math.min(u,v)*rooms.length+Math.max(u,v)
  }
  const used=new Set(links.map(key))
  const shortcuts=divided?[]:pairs(rooms).filter(e=>!used.has(key(e))).sort(byDistance)
  return {links,shortcuts}
}
