import {modes,routingStats} from './reroute'
import {analyze,type Analysis,type Frame} from './analysis'
import {rules,type Rule} from './connections'
import {center,explore,replay,type Point,type Step} from './events'
import {generate,place,type Settings} from './generate'
import {bspSticks,regions} from './repair'
import {advanced,shortcutStats,connect,strategies,shapes,shapeNames,patterns,type Pattern} from './routing'
import {structures,type Structure} from './special'

export const checks=[
  {name:'分断',bit:1,detail:'入口から上下左右に歩いて届かない床を表示します。'},
  {name:'外周の抜け道',bit:2,detail:'外周を塞いでも左右を行き来できる経路を表示します。'},
  {name:'ツリーのループ',bit:4,detail:'部屋を1点として扱い、閉路に含まれる通路と部屋の中心を表示します。'},
  {name:'通路の交差・重複',bit:8,detail:'異なる通路が同じ床を通る箇所です。部屋の内部と外周専用の道は除きます。'},
  {name:'第三の部屋を貫通',bit:16,detail:'接続元・接続先以外の部屋内を通ったマスを表示します。'},
  {name:'制約緩和',bit:32,detail:'厳格な条件でつながらず、通常の A* に戻した経路です。異常率には含めません。'},
  {name:'近道不足',bit:64,detail:'目標に満たないマップです。追加済みの近道を示します。0本の場合は表示なし。異常率には含めません。'},
]
export const filters=[{name:'すべての異常',bit:31},{name:'エラーのみ',bit:3},{name:'警告のみ',bit:28},...checks]
export const methods={BSP:'BSP',Random:'ランダム',Grid:'グリッド'}
export const columns=Object.keys(patterns) as Pattern[]
export const rows=(Object.keys(methods) as Settings['method'][]).flatMap(method=>
  (Object.keys(rules) as Rule[]).filter(rule=>rule!=='stick'||method==='Grid').map(rule=>({method,rule})))
export type Variant=Required<Pick<Settings,'method'|'rule'|'pattern'|'shape'|'structure'>>
const normal:Variant={method:'BSP',rule:'stick',pattern:'tree',shape:'L',structure:'standard'}
const original:Variant[]=[
  ...rows.flatMap(row=>columns.flatMap(pattern=>shapes.map(shape=>({...normal,...row,pattern,shape})))),
  ...shapes.map(shape=>({...normal,shape})),
  ...(Object.keys(structures) as Structure[]).filter(k=>k!=='standard').map(structure=>({...normal,structure})),
]
// Keep v2 saved indices stable by appending new shapes.
export const variants:Variant[]=[...original,...original.flatMap(v=>
  v.shape==='AStar'?modes.map(shape=>({...v,shape})):[]),
  ...original.filter(v=>v.shape==='AStar').map(v=>({...v,shape:'Backtrack' as const})),
  ...original.filter(v=>v.shape==='AStar').flatMap(v=>advanced.map(shape=>({...v,shape})))]
export const experimental=(v:Variant)=>v.structure==='standard' && v.method==='BSP' && v.rule==='stick'
export function applicable(v:Variant){
  if(v.structure!=='standard') return 1
  const perimeter=v.pattern==='required'||v.pattern==='long'
  const tree=v.pattern==='tree' && v.rule!=='adjacent' && !experimental(v)
  return 1 | (perimeter?2:0) | (tree?4:0) | 8 | 16 | (v.pattern==='loop'?64:0) | (shapes.some(s=>s===v.shape)?0:32)
}
export function describe(v:Variant){
  if(v.structure!=='standard') return structures[v.structure][0]
  const pattern=experimental(v)?'修復前':v.rule==='adjacent'&&v.pattern==='tree'?'基本':patterns[v.pattern][0]
  return [methods[v.method],rules[v.rule][0],pattern,shapeNames[v.shape]].join(' · ')
}

// A non-tree edge closes a fundamental cycle with its two paths to the common ancestor.
export function cyclePoints({points,edges}:Pick<Analysis,'points'|'edges'>){
  const graph=points.map(()=>[] as number[])
  for(const [a,b] of edges){graph[a].push(b);graph[b].push(a)}
  const parent=points.map(()=>-1),depth=points.map(()=>0),marked=new Set<number>()
  for(let start=0;start<points.length;start++){
    if(parent[start]!==-1) continue
    const queue=[start]
    parent[start]=start
    for(let i=0;i<queue.length;i++){
      const a=queue[i]
      for(const b of graph[a]) if(parent[b]===-1){
        parent[b]=a
        depth[b]=depth[a]+1
        queue.push(b)
      }
    }
  }
  for(let [a,b] of edges){
    if(parent[a]===b||parent[b]===a) continue
    while(a!==b){
      if(depth[a]>=depth[b]){marked.add(a);a=parent[a]}
      else {marked.add(b);b=parent[b]}
    }
    marked.add(a)
  }
  return [...marked].map(i=>points[i])
}

export function diagnose(frame:Frame,steps:Step[],v:Variant,leftCount:number,detail=true){
  const {grid,rooms}=frame,w=grid[0].length,h=grid.length
  const mask=applicable(v)
  let flags=0
  const marks:Record<number,Point[]>={1:[],2:[],4:[],8:[],16:[],32:[],64:[]}
  const areas=regions(grid)
  if(areas.count>1){
    flags|=1
    const p=center(rooms[0]),start=areas.labels[p.y*w+p.x]
    if(detail) areas.labels.forEach((id,k)=>{
      if(id && id!==start) marks[1].push({x:k%w,y:Math.floor(k/w)})
    })
  }
  if(mask&2){
    const closed=grid.map(row=>row.slice())
    for(const row of closed) row[1]=row[w-2]=0
    closed[1].fill(0); closed[h-2].fill(0)
    const labels=regions(closed).labels
    const west=new Map<number,typeof rooms[number]>()
    rooms.forEach((r,i)=>{
      const p=center(r),id=labels[p.y*w+p.x]
      if(i<leftCount) west.set(id,r)
      else if(id && west.has(id) && !(flags&2)){
        flags|=2
        if(detail) marks[2]=explore({grid:closed,rooms:[west.get(id)!,r],splits:[]}).path
      }
    })
  }
  if(mask&4){
    const data=analyze(frame)
    if(data.stats.loops){
      flags|=4
      if(detail) marks[4]=cyclePoints(data)
    }
  }
  if(mask&64){
    const {made,target}=shortcutStats(steps,w)
    if(made<target){
      flags|=64
      if(detail) for(const step of steps) if(step.kind==='path'&&step.role==='shortcut') marks[64].push(...step.cells)
    }
  }
  if(mask&24) flags|=corridorFlags(frame,steps,detail?marks:undefined)
  return {flags,marks}
}

export function corridorFlags({grid,rooms}:Frame,steps:Step[],marks?:Record<number,Point[]>){
  const w=grid[0].length,h=grid.length
  let flags=0
  const owner=new Int32Array(w*h),used=new Uint8Array(w*h)
  rooms.forEach(({x,y,w:width,h:height},i)=>{
    for(let j=y;j<y+height;j++) owner.fill(i+1,j*w+x,j*w+x+width)
  })
  const pos=({x,y}:Point)=>y*w+x
  for(const step of steps){
    if(step.kind!=='path'||step.role==='perimeter') continue
    if(step.route?.relaxed){
      flags|=32
      if(marks) marks[32].push(...step.cells)
    }
    const a=owner[pos(step.cells[0])],b=owner[pos(step.cells.at(-1)!)]
    for(const p of step.cells){
      const k=pos(p),r=owner[k]
      if(r && r!==a && r!==b){
        flags|=16
        if(marks) marks[16].push(p)
      }
      if(!r && used[k]===1){
        flags|=8
        if(marks) marks[8].push(p)
      }
    }
    for(const p of step.cells) used[pos(p)]=1
  }
  return flags
}

export type Config=Pick<Settings,'width'|'height'|'min'|'max'|'seed'>
export type Scan={base:Config;count:number;results:Uint8Array[];elapsed:number[];shortcuts:{made:number;target:number}[]}
// v1 stored numeric indices before A* was added.
export const legacyIndices=original.flatMap((v,i)=>v.shape==='AStar'?[]:[i])

export const multiGroup=['AStar','Strict','Backtrack',...advanced] as const
export function compareShapes({count,results}:Scan,astar=false,multi=false){
  return checks.filter(c=>c.bit>=4 && c.bit<64 && (astar||c.bit!==32)).map(({name,bit})=>{
    const stats=(multi?multiGroup:astar?strategies:shapes).map(shape=>{
      let hits=0,total=0
      variants.forEach((v,i)=>{
        if(v.shape!==shape || experimental(v) || !(applicable(v)&bit)) return
        total+=count
        for(const flags of results[i]) if(flags&bit) hits++
      })
      return {hits,total,rate:total?100*hits/total:0}
    })
    return {name,bit,stats}
  })
}
export function seedAt(base:Config,count:number,i:number){
  return count===1?base.seed:base.seed+'#'+(i+1)
}
function build(base:Config,v:Variant){
  const settings={...base,...v}
  let steps:Step[],leftCount=0
  if(v.structure!=='standard') steps=generate(settings)
  else{
    const layout=place(settings)
    leftCount=layout.left.length
    steps=connect(layout,v,experimental(v)?bspSticks(layout,base.seed):undefined)
  }
  return {frame:replay(base.width,base.height,steps),steps,leftCount}
}
export function reproduce(base:Config,v:Variant){
  const {frame,steps,leftCount}=build(base,v)
  return {frame,shortcuts:v.pattern==='loop'?shortcutStats(steps,base.width):null,routing:routingStats(steps),...diagnose(frame,steps,v,leftCount)}
}
export function scan(base:Config,count:number,progress:(n:number)=>void):Scan{
  const results=variants.map(()=>new Uint8Array(count))
  const elapsed=variants.map(()=>0)
  const shortcuts=variants.map(()=>({made:0,target:0}))
  for(let i=0;i<count;i++){
    const config={...base,seed:seedAt(base,count,i)}
    variants.forEach((v,j)=>{
      // Measure a full independent generation, including placement and replay.
      const start=performance.now()
      const {frame,steps,leftCount}=build(config,v)
      elapsed[j]+=performance.now()-start
      if(v.pattern==='loop'){
        const {made,target}=shortcutStats(steps,base.width)
        shortcuts[j].made+=made
        shortcuts[j].target+=target
      }
      results[j][i]=diagnose(frame,steps,v,leftCount,false).flags
    })
    progress(i+1)
  }
  return {base,count,results,elapsed,shortcuts}
}


export function performanceStats({count,results,elapsed,shortcuts}:Scan,astar:boolean,multi=false){
  return (multi?multiGroup:astar?strategies:shapes).map(shape=>{
    let hits=0,total=0,ms=0,made=0,target=0
    variants.forEach((v,i)=>{
      if(v.structure!=='standard'||experimental(v)||v.shape!==shape) return
      ms+=elapsed[i]
      made+=shortcuts[i].made
      target+=shortcuts[i].target
      total+=count
      for(const flags of results[i]) if(flags&31) hits++
    })
    return {shape,made,target,ms:ms/total,rate:100*hits/total,total,hits}
  })
}
