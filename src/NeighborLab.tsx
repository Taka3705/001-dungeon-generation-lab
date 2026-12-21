import {useEffect,useMemo,useRef,useState} from 'react'
import {X} from 'lucide-react'
import {place,type Settings} from './generate'
import {center} from './events'
import {choices,examine} from './neighborStudy'
import {circleOffset,neighborNames,descriptions,type Neighbor} from './neighbors'
import {rules} from './connections'
import './neighbors.css'

export function NeighborLab({settings:s,apply,close}:{settings:Settings;apply:(m:Neighbor)=>void;close:()=>void}){
  const modal=useRef<HTMLDialogElement>(null)
  const options=choices(s)
  const [method,select]=useState<Neighbor>(options.includes(s.neighbor??'native')?s.neighbor??'native':'bfs')
  const [tick,setTick]=useState(0),[playing,play]=useState(true),[speed,setSpeed]=useState(1)
  const layout=useMemo(()=>place(s),[s])
  const study=useMemo(()=>{
    const data=examine(layout,s,method)
    const {groups,rooms,plan}=data
    const layers=new Map<string,{id:number,time:number,d:string}>()
    let waves=0
    groups.forEach(({rooms:local,territory})=>{
      if(!territory) return
      const ids=local.map(r=>rooms.indexOf(r))
      territory.owner.forEach((row,y)=>row.forEach((owner,x)=>{
        if(owner<0) return
        const id=ids[owner],time=territory.wave[y][x],key=id+'-'+time
        waves=Math.max(waves,time)
        const layer=layers.get(key)??{id,time,d:''}
        layer.d+='M'+x+' '+y+'h1v1h-1z'
        layers.set(key,layer)
      }))
    })
    const checks=groups.flatMap(g=>[...g.edges,...g.excluded].map(e=>({
      a:rooms.indexOf(e.a),b:rooms.indexOf(e.b),length:g.territory?.lengths.get(e),
      state:g.excluded.includes(e)?'除外':plan.links.includes(e)?'採用':'候補のみ'
    })))
    return {...data,checks,waves,layers:[...layers.values()]}
  },[layout,s,method])
  const {waves,checks,rooms,groups,plan}=study
  const total=waves+checks.length,shown=Math.max(0,tick-waves),current=checks[shown-1]
  useEffect(()=>{const el=modal.current!;el.showModal();return ()=>el.close()},[])
  useEffect(()=>{
    if(!playing||tick>=total) return
    const timer=setTimeout(()=>setTick(tick+1),(tick<waves?190:125)/speed)
    return ()=>clearTimeout(timer)
  },[tick,playing,total,speed,method])
  function seek(n:number){play(false);setTick(n)}
  function guide(){
    if(!current||(method!=='delaunay'&&method!=='gabriel'))return null
    const points=rooms.map(center),a=points[current.a],b=points[current.b]
    const t=circleOffset(a,b,points,method==='gabriel')
    if(t==null)return null
    const x=(a.x+b.x-t*(b.y-a.y))/2,y=(a.y+b.y+t*(b.x-a.x))/2
    return <circle cx={x+.5} cy={y+.5} r={Math.hypot(x-a.x,y-a.y)} fill="#ffffff12" stroke="white" strokeDasharray=".5 .3" strokeWidth=".13"/>
  }
  const color=(id:number)=>'hsl('+id*137.508+' 72% 62%)'
  const ink:Record<string,string>={'採用':'#61ecdc','候補のみ':'#ffcb68','除外':'#ff8396'}
  return <dialog className="audit neighbor" ref={modal} onCancel={close} aria-label="隣接判定の比較">
    <h2>隣接判定の比較<button className="icon right" aria-label="比較を閉じる" onClick={close}><X/></button></h2>
    <div className="audit-body">
      <div className="audit-bar">
        <select aria-label="比較する隣接判定" value={method} onChange={e=>{select(e.target.value as Neighbor);setTick(0);play(true)}}>
          {options.map(k=><option key={k} value={k}>{neighborNames[k]}</option>)}
        </select>
        <span>{s.method} · {s.seed} · {rules[s.rule??'nearest'][0]}</span>
        <button className="right" onClick={()=>apply(method)}>この判定を適用</button>
      </div>
      <p>{descriptions[method]}{groups.length>1&&' 外周接続のため左右を別々に判定します。色は各側の範囲に絞って表示します。'}</p>
      <svg className="territory" viewBox={`0 0 ${s.width} ${s.height}`} role="img" aria-label="部屋の勢力範囲と隣接候補">
        <g opacity=".35" shapeRendering="crispEdges">{study.layers.map(({id,time,d},i)=>time<=tick&&<path key={i} d={d} fill={color(id)}/>)}</g>
        {rooms.map(({x,y,w,h},i)=><rect key={i} x={x} y={y} width={w} height={h} rx=".4" fill={color(i)} opacity=".77"/>)}
        {guide()}
        {checks.slice(0,shown).map(({a,b,state},i)=>{
          const p=center(rooms[a]),q=center(rooms[b])
          return <line key={i} x1={p.x+.5} y1={p.y+.5} x2={q.x+.5} y2={q.y+.5}
            stroke={ink[state]} strokeDasharray={state==='除外'?'.65 .4':undefined} strokeWidth={i===shown-1 ? .55 : .24}/>
        })}
        {rooms.map((r,i)=>{
          const p=center(r)
          return <g key={i} transform={`translate(${p.x+.5} ${p.y+.5})`}>
            <circle r="1.22" fill="#10121a" stroke={current&&(current.a===i||current.b===i)?'white':'none'} strokeWidth=".18"/>
            <text fill="white" fontSize="1.45" y=".51" textAnchor="middle">{i+1}</text>
          </g>
        })}
      </svg>
      <div className="audit-bar">
        <button onClick={()=>seek(0)}>先頭</button>
        <button disabled={!tick} onClick={()=>seek(tick-1)}>前へ</button>
        <button onClick={()=>{if(tick===total){setTick(0);play(true)}else play(!playing)}}>{tick===total?'再生し直す':playing?'一時停止':'再生'}</button>
        <button disabled={tick===total} onClick={()=>seek(tick+1)}>次へ</button>
        <button onClick={()=>seek(total)}>最後</button>
        <select aria-label="隣接判定の再生速度" value={speed} onChange={e=>setSpeed(+e.target.value)}>{[.25,1,2,4].map(n=><option key={n} value={n}>{n}倍</option>)}</select>
        <span>{tick} / {total}　{current?`部屋 ${current.a+1} ↔ ${current.b+1}　${current.length?'境界 '+current.length+' 辺　':''}${current.state}`:waves?'勢力拡大 '+tick+' マス':'初期配置'}</span>
      </div>
      <input aria-label="隣接判定の進行" type="range" min={0} max={total} value={tick} onChange={e=>seek(+e.target.value)}/>
      <div className="audit-bar">
        {Object.entries(ink).map(([k,v])=><b key={k} style={{color:v}}>{k==='除外'?'┄':'━'} {k}</b>)}
        <span>内側の基本接続のみ · 線は部屋の組を示します{(method==='gabriel'||method==='delaunay')&&' · 白い円は現在の判定例'}</span>
      </div>
      <b>{rooms.length} 部屋　候補 {study.count} 組　採用 {plan.links.length} 組　平均隣接数 {study.degree.toFixed(2)}　{study.fragmented?'候補に分断あり':groups.length>1?'各側で連結':'連結'}</b>
    </div>
  </dialog>
}
