import {center,replay,type Point,type Rect,type Step} from './events'
import {generate,place,type Settings} from './generate'
import {planConnections,sticks,type Edge} from './connections'
import {randomInt} from './random'
import {lessons,type Topic} from './lessons'
import {analyze} from './analysis'

export type Line = {points:Point[];color?:string;dotted?:boolean}
export type Scene = {
  text:string;rooms:Rect[];lines:Line[];reject?:Rect;dots?:Point[];water?:Point[]
  width?:number;height?:number;graph?:boolean
}
const gold='#ffc35a', red='#ff7b88', blue='#66e7fa'
const line=(points:Point[],color=gold,dotted=false):Line=>({points,color,dotted})
const edge=({a,b}:Edge)=>[center(a),center(b)]
const isRoom=(s:Step)=>s.kind==='room'
const isPath=(s:Step)=>s.kind==='path'

function connections(s:Settings):Scene[] {
  const layout=place(s)
  const rooms=layout.left.concat(layout.right)
  const rule=s.rule!
  const candidates=planConnections(layout,'adjacent',false).links
  const guides=candidates.map(e=>line(edge(e),'#616681',true))
  const frames:Scene[]=[]
  if(rule==='stick'){
    const walls:Line[]=[]
    const midpoints=(axis:'x'|'y')=>{
      const coords=[...new Set(rooms.map(r=>center(r)[axis]))].sort((a,b)=>a-b)
      return coords.slice(1).map((n,i)=>(n+coords[i])/2)
    }
    const xs=midpoints('x'),ys=midpoints('y')
    const posts=ys.flatMap(y=>xs.map(x=>({x,y})))
    frames.push({rooms,lines:guides,dots:posts,text:'4列×3行の部屋の間に6本の棒を立てます。点線は道の候補です。'})
    const links=sticks(rooms,randomInt('stick|'+s.seed),(index,e)=>{
      const [a,b]=edge(e)
      const post=posts[index-Math.floor(index/(xs.length+1))]
      const end={x:a.x+b.x-post.x,y:a.y+b.y-post.y}
      walls.push(line([post,end],red))
      frames.push({rooms,dots:posts,lines:[...guides,...walls],text:
        '赤い壁で道を1本ふさぎます。'+(index<4?'最初の段は上にも倒せます。':'2段目では上向きと、すでに壁がある方向を除きます。')})
    })
    frames.push({rooms,lines:[...walls,...links.map(e=>line(edge(e)))],text:'残った11本を開通。12部屋がつながり、ループはありません。'})
    return frames
  }
  const {links}=planConnections(layout,rule,false)
  const used:Line[]=[]
  frames.push({rooms,lines:rule==='nearest'?[]:guides,text:rule==='nearest'?'左右の領域ごとに、部屋の中心の距離を比べます。':'点線は隣り合う部屋の間に引ける道です。金色で選んだ道を示します。'})
  const visited=new Set([rooms[0]])
  let last=rooms[0]
  for(const e of links){
    const next=visited.has(e.a)?e.b:e.a
    const from=next===e.b?e.a:e.b
    const frontier=candidates.filter(c=>visited.has(c.a)!==visited.has(c.b))
    const caption={
      prim:'水色の候補'+frontier.length+'本から1本を選び、領域を1部屋広げます。',
      depth:from===last?'今いる部屋から、まだ訪れていない隣の部屋へ進みます。':'行き止まりです。分岐できる部屋まで戻り、別の道を伸ばします。',
      nearest:used.length===links.length-1?'最後に左右の一番近い部屋を結びます。':'横と縦の差の合計は'+e.d+'。まだ別々のグループなので結びます。',
      kruskal:'抽選順に、別のグループを結ぶ道だけを採用。残りは'+(rooms.length-used.length-1)+'グループです。',
      adjacent:'辺を共有する2部屋を接続。別の道ですでにつながっていても採用します。',
    }[rule]
    used.push(line(edge(e)))
    const hints=rule==='prim'?frontier.map(c=>line(edge(c),blue,true)):rule==='nearest'?[]:guides
    frames.push({rooms,lines:[...hints,...used],text:caption})
    visited.add(next)
    last=next
  }
  return frames
}

function scene(steps:Step[],text:string):Scene {
  return {text,rooms:steps.filter(isRoom).map(s=>s.room),lines:steps.flatMap(s=>
    s.kind==='split'?[line([s.from,s.to],blue,true)]:s.kind==='path'?[line(s.cells)]:[])}
}
function groups(list:Step[],start:number,end:number,n:number,text:string) {
  const stride=Math.max(1,Math.ceil((end-start)/n))
  const frames:Scene[]=[]
  for(let i=start;i<end;i+=stride) frames.push(scene(list.slice(0,Math.min(i+stride,end)),text))
  return frames
}

export function animate(topic:Topic):Scene[] {
  const s=lessons[topic].settings
  const {width,height}=s
  const steps=generate(s)
  const map=replay(width,height,steps)
  const {rooms}=map
  const data=analyze(map)
  const complete=(text:string)=>scene(steps.filter(t=>t.kind!=='split'),text)
  if(s.rule===topic) return connections(s)
  if(topic==='Random') {
    const frames:Scene[]=[]
    const accepted:Rect[]=[]
    place(s,(r,blocked)=>{
      if(frames.length>=7) return
      if(!blocked) accepted.push(r)
      frames.push({rooms:[...accepted],lines:[],reject:blocked?r:undefined,text:blocked?
        '赤い候補は既存の部屋と重なるか接しています。取り消して次を抽選します。':
        '左上 ('+r.x+', '+r.y+')、幅'+r.w+'、高さ'+r.h+'。余白があるので採用します。'})
    })
    return [...frames,complete('左右の試行を終え、採用した部屋を通路でつなぎます。')]
  }
  if(topic==='L'||topic==='Z'){
    const turns=(p:Point[])=>p.filter((v,i)=>i>0 && i<p.length-1 &&
      p[i-1].x!==p[i+1].x && p[i-1].y!==p[i+1].y)
    const path=steps.filter(isPath).find(t=>turns(t.cells).length===(topic==='L'?1:2))!.cells
    const corners=turns(path)
    const pair=rooms.filter(r=>[path[0],path.at(-1)!].some(p=>p.x>=r.x && p.y>=r.y && p.x<r.x+r.w && p.y<r.y+r.h))
    const points=[path[0],...corners,path.at(-1)!]
    return [{rooms:pair,lines:[],text:'まず、接続する2部屋に注目します。'},
      ...points.slice(1).map((_,i)=>({rooms:pair,lines:[line(points.slice(0,i+2))],
        text:i===corners.length?'相手の部屋に到着。曲がった回数は'+corners.length+'回です。':'直進し、ここで90度曲がります。'})),
      complete('同じ方法をほかの部屋にも適用した結果です。')]
  }
  if(['seed','size','bounds','preset','compare'].includes(topic)){
    const other:Settings=topic==='size'?{...s,width:78}:topic==='bounds'?{...s,min:8,max:15}:
      topic==='compare'?{...s,rule:'adjacent'}:{...s,seed:'Lab-05'}
    function example(p:Settings,text:string) {
      return {...scene(generate(p).filter(t=>t.kind!=='split'),text),width:p.width,height:p.height}
    }
    const [before,after]=topic==='size'?['幅54マス','幅78マスに広げると列が増えます。']:
      topic==='bounds'?['一辺4〜9マス','8〜15マスにすると部屋が大きく、少なくなります。']:
      topic==='compare'?['A を棒倒し法で固定','B を隣接全つなぎにすると、部屋は同じで道が増えます。']:
      ['シード Lab-04','Lab-05 に変更。同じ条件でも乱数の出発点が変わります。']
    return [example(s,before),example(other,after),example(s,'元の設定に戻すと、最初の地図を再現できます。')]
  }
  if(topic==='shortest'){
    const dist=map.grid.map(row=>row.map(()=>-1))
    const queue=[center(rooms[0])]
    dist[queue[0].y][queue[0].x]=0
    for(let i=0;i<queue.length;i++){
      const {x,y}=queue[i]
      for(const [a,b] of [[x,y-1],[x,y+1],[x-1,y],[x+1,y]]) {
        if(!map.grid[b][a]||dist[b][a]>=0) continue
        dist[b][a]=dist[y][x]+1
        queue.push({x:a,y:b})
      }
    }
    const frames=Array.from({length:6},(_,i)=>{
      const n=Math.floor(i*data.stats.shortest!/5)
      return {...complete(n+'歩以内に届く床を水色で示します。'),water:queue.filter(p=>dist[p.y][p.x]<=n)}
    })
    const final=complete('出口に到達。歩数を逆にたどって最短経路を復元します。')
    final.lines.push(line(data.path,blue))
    return [...frames,final]
  }
  if(topic==='graph'||topic==='branches'){
    const graph=data.edges.map(([a,b])=>line([data.points[a],data.points[b]],'#b2bfdd'))
    const marks=(test:(d:number)=>boolean)=>data.points.filter((_,i)=>test(data.degree[i]))
    return [complete('部屋と通路がある完成図から始めます。'),
      {rooms,graph:true,lines:graph,text:'部屋を1点に縮め、通れる道だけを線で残します。'},
      {rooms,graph:true,lines:graph,dots:marks(d=>d===1),text:'赤い点は行き止まり。1本の道しかない部屋が10個あります。'},
      {rooms,graph:true,lines:graph,dots:marks(d=>d>=3),text:'赤い点は分岐点。4方向に進める交差点が6個あります。'}]
  }
  const start=steps.findIndex(isRoom)
  const first=steps.findIndex(isPath)
  if(['BSP','Grid','standard'].includes(topic)){
    return [scene([],'壁に囲まれた空のマップから始めます。'),
      ...groups(steps,0,start,start,topic==='BSP'?'水色の線で1区画を2つに分けます。分けた先でも同じ操作を繰り返します。':'マップを左右に分け、それぞれを行と列に区切ります。'),
      ...groups(steps,start,first,3,topic==='BSP'?'これ以上分けない区画の内側で位置と大きさを抽選します。':'各区画の中央に大きさの異なる部屋を配置します。'),
      complete('区画線を消し、選んだ接続ルールで部屋を結びます。')]
  }
  const plain=steps.filter(t=>t.kind!=='split')
  const paths=plain.filter(isPath)
  const frames=[scene(plain.slice(0,rooms.length),'まず'+rooms.length+'部屋の位置を決めます。')]
  const stride=Math.ceil(paths.length/8)
  for(let i=0;i<paths.length;i+=stride){
    const part=plain.slice(0,rooms.length+i+stride)
    const current=analyze(replay(width,height,part))
    const role=paths[Math.min(i+stride,paths.length)-1].role
    const text=topic==='reach'?'入口から到達できる部屋は '+current.connected+' / '+rooms.length+'。':
      topic==='cycles'?'ここまでの独立ループは '+current.stats.loops+' 個です。':
      topic==='stats'?'通路 '+current.stats.corridors+' マス。部屋を合わせた床占有率は '+current.stats.coverage+'% です。':
      role==='perimeter'?'内側から外周へ出て、縁に沿って道を伸ばします。':
      role==='shortcut'?'すでにつながった部屋に近道を追加します。':
      role==='maze'?'未訪問の点へ進み、間の壁を掘ります。行き止まりでは戻ります。':
      topic==='mesh'?(i<3?'上下の部屋を縦の道で結びます。':'左右をつなぐと、縦の通路との交差点ができます。'):
      topic==='cross'||topic==='hall'?'外側の部屋から中央の部屋に向かって掘ります。':
      topic==='outer'?'中央を通らず、縁の部屋を隣同士で結びます。':
      topic==='maze'?'迷路の端と左右の部屋をつなぎます。':'内側で選ばれた部屋同士をつないでいきます。'
    frames.push(scene(part,text))
  }
  return frames
}
