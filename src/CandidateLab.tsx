import {useEffect,useMemo,useRef,useState} from 'react'
import {X} from 'lucide-react'
import {policies,type Policy} from './astar'
import {candidate,type Candidate} from './candidates'
import type {Settings} from './generate'
import {analyze} from './analysis'
import {draw} from './draw'
import './candidate.css'

const keys=Object.keys(policies) as Policy[]
const tips={
  forward:'元の始点から、通常のヒープ順で同点を処理します。',
  reverse:'終点から始点へ探索します。同じ距離でも通る場所が変わります。',
  horizontal:'同点なら、残りの横距離が短いマスを優先します。',
  vertical:'同点なら、残りの縦距離が短いマスを優先します。',
  shuffle:'同点なら、シードと座標から決めた順位を使います。'
}
function Panel({tag,data,tick,full,change}:{tag:string;data:Candidate;tick:number;full:boolean;change:(p:Policy)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const {policy,visited,fallback,cells,marks,paths,path,before,after}=data
  const n=Math.min(data.length,tick)
  const expanded=visited.length+fallback.length
  const carved=Math.max(0,n-expanded)
  const complete=carved===cells.length
  const reverse=policy==='reverse'
  const frame=complete&&full?after:before
  const analysis=useMemo(()=>analyze(frame),[frame])
  useEffect(()=>{
    const el=canvas.current!
    draw(el,frame,true,false,true,analysis,false,false)
    const ctx=el.getContext('2d')!,tile=el.width/frame.grid[0].length
    function paint(points:typeof cells,color:string){
      ctx.fillStyle=color
      for(const p of points) ctx.fillRect(p.x*tile,p.y*tile,tile,tile)
    }
    if(!complete){
      const explored=n>visited.length&&fallback.length?fallback.slice(0,n-visited.length):visited.slice(0,n)
      paint(explored,'#53b1ff80')
      if(n<=expanded) paint(explored.slice(-1),'white')
    }
    paint(cells.slice(0,carved),'#49e5cf')
    if(complete&&full) paint(marks[8],'#ff4d73')
    for(const [i,p] of [cells[0],cells.at(-1)!].entries()){
      const x=(p.x+.5)*tile,y=(p.y+.5)*tile
      ctx.fillStyle='#0d1220';ctx.beginPath();ctx.arc(x,y,20,0,Math.PI*2);ctx.fill()
      ctx.font='bold 27px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillStyle=i?'#ffcf72':'#77f2ff';ctx.fillText(i?'G':'S',x,y)
    }
  },[data,n,frame,analysis,full])
  return <div className="candidate-side">
    <div className="route-bar"><b>{tag}</b>
      <select aria-label={tag+' の探索方法'} value={policy} onChange={e=>change(e.target.value as Policy)}>
        {keys.map(k=><option key={k} value={k}>{policies[k]}</option>)}
      </select>
      部屋 {reverse?path.to:path.from} → {reverse?path.from:path.to}
    </div>
    <small>{tips[policy]}</small>
    <canvas ref={canvas} aria-label={tag+' '+policies[policy]+'の探索経過'}/>
    <b>{complete?'探索完了':n>=expanded?'経路を描画':n>=visited.length?'制約緩和で再探索':'厳格探索'}　{Math.min(n,expanded)} / {expanded} マス展開</b>
    <div>経路 {cells.length-1} 歩 · {path.relaxed?'制約緩和':'厳格'} · 迂回 +{path.extra} 歩</div>
    <div className={marks[8].length?'bad':'clear'}>完成時　交差{marks[8].length?'あり':'なし'} · ループ {data.loops} · 緩和 {paths.filter(p=>p.relaxed).length} 本</div>
    {marks[8].length>0&&<small>交差座標 {marks[8].slice(0,4).map(p=>'('+p.x+', '+p.y+')').join(' ')}</small>}
  </div>
}

export function CandidateLab({settings,close}:{settings:Settings;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const initial=useMemo(()=>candidate(settings,1,'forward').paths,[settings])
  const [id,setId]=useState(()=>initial.find(p=>p.conflicts.length)?.conflicts[0]??1)
  const [a,setA]=useState<Policy>('forward'),[b,setB]=useState<Policy>('reverse')
  const left=useMemo(()=>candidate(settings,id,a),[settings,id,a])
  const right=useMemo(()=>candidate(settings,id,b),[settings,id,b])
  const [playing,play]=useState(false),[full,showFull]=useState(true)
  const [cursor,seek]=useState<number>(),[speed,setSpeed]=useState(1)
  const last=Math.max(left.length,right.length),tick=cursor??last
  function go(step?:number){play(false);seek(step)}
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useEffect(()=>{
    if(!playing) return
    if(tick>=last){play(false);return}
    const timer=setTimeout(()=>seek(Math.min(tick+Math.max(1,Math.ceil(last/300)),last)),100/speed)
    return ()=>clearTimeout(timer)
  },[tick,last,playing,speed])
  const same=left.path.cells.length===right.path.cells.length&&left.path.cells.every((p,i)=>p.x===right.path.cells[i].x&&p.y===right.path.cells[i].y)
  return <dialog ref={dialog} className="route-lab candidates" aria-label="経路候補の比較" onCancel={close}>
    <h2>経路候補の比較<button className="right icon" title="経路比較を閉じる" onClick={close}><X/></button></h2>
    <div className="route-panel">
      <div className="route-bar">
        <b>{settings.seed}</b>
        <select aria-label="比較する通路" value={id} onChange={e=>{go();setId(+e.target.value)}}>
          {initial.map(p=><option key={p.id} value={p.id}>#{p.id}　部屋 {p.from} → {p.to} {p.relaxed?'（緩和）':''}</option>)}
        </select>
        <button aria-pressed={full} onClick={()=>showFull(!full)}>後続の通路も表示</button>
      </div>
      <small>元の掘削順・接続ペアを固定し、選んだ1本だけ探索方法を変更します。ほかは厳格版で掘り、失敗時は通常 A* に戻します。自動の並べ替えと近道の変更は行いません。</small>
      <div className="candidate-pair">
        <Panel tag="A" data={left} tick={tick} full={full} change={v=>{go();setA(v)}}/>
        <Panel tag="B" data={right} tick={tick} full={full} change={v=>{go();setB(v)}}/>
      </div>
      <div className="route-bar">
        <button onClick={()=>go(0)}>最初</button>
        <button disabled={!tick} onClick={()=>go(tick-1)}>前へ</button>
        <button className="primary" onClick={()=>{if(tick===last)seek(0);play(!playing)}}>{playing?'一時停止':'同時再生'}</button>
        <button disabled={tick===last} onClick={()=>go(tick+1)}>次へ</button>
        <button onClick={()=>go()}>完成図</button>
        <select aria-label="比較の再生速度" value={speed} onChange={e=>setSpeed(+e.target.value)}>
          {[.5,1,2,4].map(v=><option value={v} key={v}>{v}×</option>)}
        </select>
        {tick} / {last}　<b>{same?'同じ経路':left.cells.length===right.cells.length?'同じ歩数・異なる経路':'異なる歩数'}</b>
      </div>
      <input type="range" aria-label="比較の進行" min={0} max={last} value={tick} onChange={e=>go(+e.target.value)} style={{backgroundSize:tick/last*100+'% 100%'}}/>
      <small>S は始点、G は終点。青は展開済み、白は探索中、緑は採用経路、赤は完成時の交差です。推定総コストが同じなら累積コストが大きい順に、さらに同点なら選択した方法で優先順位を決めます。</small>
    </div>
  </dialog>
}
