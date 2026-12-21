import {center,type Rect,type Point} from './events'
import type {Layout,Edge} from './connections'
import {pathfinder} from './astar'

export const neighborNames={
  native:'自動（従来）', bfs:'勢力範囲 BFS', knn:'近い2部屋', delaunay:'ドロネー三角形分割',
  gabriel:'ガブリエルグラフ', border:'共有境界 5 辺以上', accessible:'BFS ＋ 厳格 A*'
}
export type Neighbor=keyof typeof neighborNames
export const methods=Object.keys(neighborNames) as Neighbor[]
export const descriptions={
  native:'区画が辺を共有する部屋を候補にします。ランダム配置では勢力範囲 BFS を使います。',
  bfs:'全部屋の床から上下左右へ同時に1マスずつ広げます。同着は先に到着した部屋が取り、辺で接した勢力同士が候補です。',
  knn:'各中心から直線距離が近い2部屋を選び、片方でも選べば候補にします。同距離は部屋番号順です。',
  delaunay:'2つの中心を通り、内部に他の中心がない円を描ければ候補です。同一円周で対角線が交わる場合は番号順に残します。',
  gabriel:'2つの中心を直径の両端とする円の内部や円周に他の中心があれば候補から外します。',
  border:'勢力範囲 BFS の後、共有するマスの辺が合計5本未満のペアを外します。',
  accessible:'勢力範囲 BFS の候補を、通路を掘る前の地図で1組ずつ厳格 A* にかけます。後の通路同士の競合は別です。'
}
export function pair(a:Rect,b:Rect) {
  const p=center(a), q=center(b)
  return {a,b,d:Math.abs(p.x-q.x)+Math.abs(p.y-q.y)}
}
export type Territory={owner:Int32Array[],wave:Int32Array[],lengths:Map<Edge,number>}
export type Group={rooms:Rect[],edges:Edge[],excluded:Edge[],territory?:Territory}

function flood(rooms:Rect[],width:number,height:number,zones?:Map<Rect,Rect>,minX=0,maxX=width){
  const owner=Array.from({length:height},()=>new Int32Array(width).fill(-1))
  const wave=owner.map(()=>new Int32Array(width))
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
      if(u<minX||u>=maxX||owner[v]?.[u]!==-1) continue
      owner[v][u]=owner[y][x]
      wave[v][u]=wave[y][x]+1
      queue.push(v*width+u)
    }
  }
  const edges=new Map<number,Edge>(), lengths=new Map<Edge,number>()
  owner.forEach((row,y)=>row.forEach((a,x)=>{
    if(a<0) return
    for(const b of [row[x+1],owner[y+1]?.[x]]) {
      if(b==null || b<0 || b===a) continue
      const key=Math.min(a,b)*rooms.length+Math.max(a,b)
      if(!edges.has(key)) edges.set(key,pair(rooms[a],rooms[b]))
      const edge=edges.get(key)!
      lengths.set(edge,(lengths.get(edge)??0)+1)
    }
  }))
  return {owner,wave,lengths}
}

const side=(a:Point,b:Point,p:Point)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
function crosses(a:Point,b:Point,c:Point,d:Point){
  return side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0
}
// Circle centers are midpoint(a,b) + t * perpendicular(b-a) / 2.
// Every other site gives a lower or upper bound on t. Gabriel fixes t=0.
export function circleOffset(a:Point,b:Point,points:Point[],gabriel:boolean){
  let lo=-Infinity,hi=Infinity
  for(const p of points){
    if(p===a||p===b) continue
    const dot=(p.x-a.x)*(p.x-b.x)+(p.y-a.y)*(p.y-b.y)
    if(gabriel){if(dot<=0)return null;continue}
    const cross=side(a,b,p)
    if(cross>0) hi=Math.min(hi,dot/cross)
    else if(cross<0) lo=Math.max(lo,dot/cross)
    else if(dot<0) return null
    if(lo>hi) return null
  }
  return Math.max(lo,Math.min(hi,0))
}

export function neighbors(rooms:Rect[],layout:Layout,method:Neighbor,divided=false):Group {
  const edges:Edge[]=[],excluded:Edge[]=[]
  if(method==='knn'||method==='gabriel'||method==='delaunay'){
    const points=rooms.map(center)
    const nearest=method==='knn'?points.map(p=>new Set(points.filter(q=>q!==p)
      .sort((a,b)=>((p.x-a.x)**2+(p.y-a.y)**2)-((p.x-b.x)**2+(p.y-b.y)**2)).slice(0,2))):[]
    points.forEach((a,i)=>{
      for(let j=i+1;j<points.length;j++){
        const b=points[j]
        if(method==='knn' ? !nearest[i].has(b)&&!nearest[j].has(a) : circleOffset(a,b,points,method==='gabriel')===null) continue
        if(method==='delaunay'&&edges.some(e=>crosses(a,b,center(e.a),center(e.b)))) continue
        edges.push(pair(rooms[i],rooms[j]))
      }
    })
    return {rooms,edges,excluded}
  }
  const {width,height,left,right}=layout
  const clipped=divided&&method!=='native'
  const divider=Math.max(...left.map(r=>r.x+r.w))
  const territory=flood(rooms,width,height,method==='native'?layout.zones:undefined,
    clipped&&rooms===right?divider+1:0,clipped&&rooms===left?divider:width)
  let find:ReturnType<typeof pathfinder>|undefined
  if(method==='accessible'){
    const grid=Array.from({length:height},()=>Array<number>(width).fill(0))
    const all=[...left,...right]
    for(const r of all) for(let y=r.y;y<r.y+r.h;y++) grid[y].fill(1,r.x,r.x+r.w)
    find=pathfinder(grid,all,divided?new Set(left):undefined)
  }
  for(const [edge,length] of territory.lengths){
    const skip=(method==='border'&&length<5)||(find&&!find(edge.a,edge.b,undefined,true).length)
    if(skip) excluded.push(edge)
    else edges.push(edge)
  }
  return {rooms,edges,excluded,territory}
}
