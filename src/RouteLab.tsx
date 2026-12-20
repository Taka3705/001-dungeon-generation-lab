import {useEffect,useMemo,useRef,useState} from 'react'
import {ArrowDown,ArrowUp,X} from 'lucide-react'
import {defaultLimit,type Passage} from './backtrack'
import {experiment} from './trials'
import {analyze} from './analysis'
import {draw} from './draw'
import {center} from './events'
import type {Settings} from './generate'
import './routeLab.css'

function describe(p:Passage){
  return '#'+p.id+'　部屋 '+p.from+' → '+p.to+'　'+(p.cells.length-1)+' 歩（迂回 +'+p.extra+'）'
}
export function RouteLab({settings,close}:{settings:Settings;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null)
  const [order,setOrder]=useState<number[]>()
  const [limit,setLimit]=useState(defaultLimit)
  const [cursor,setCursor]=useState<number>()
  const [playing,play]=useState(false)
  const [speed,setSpeed]=useState(1)
  const [pick,select]=useState<number>()
  const run=useMemo(()=>experiment(settings,order,limit),[settings,order,limit])
  const {history,moments,initial,final}=run
  const last=moments.length-1,index=cursor??last
  const {trial,count,phase}=moments[index]
  const round=history[trial],paths=round.paths
  const active=phase==='conflict'?paths[count]:phase==='dig'?paths[count-1]:undefined
  const selected=pick?paths.find(p=>p.id===pick):active
  const start=history[0].paths
  const ids=start.map(p=>p.id)
  const go=(i?:number)=>{play(false);select(undefined);setCursor(i)}
  function change(next?:number[]){go();setOrder(next)}
  function swap(i:number,j:number){
    const next=ids.slice()
    next[i]=ids[j];next[j]=ids[i]
    change(next)
  }
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useEffect(()=>{
    if(!playing) return
    if(index===last){play(false);return}
    const timer=setTimeout(()=>setCursor(index+1),(phase==='conflict'||phase==='undo'?1400:400)/speed)
    return ()=>clearTimeout(timer)
  },[playing,index,last,phase,speed])
  useEffect(()=>{
    const el=canvas.current!
    const frame=run.frameFor(paths.slice(0,count),count===paths.length)
    draw(el,frame,true,false,true,analyze(frame),false,false)
    const ctx=el.getContext('2d')!,tile=el.width/settings.width
    function overlay(p:Passage,color:string){
      ctx.fillStyle=color
      for(const {x,y} of p.cells) if(frame.grid[y][x]!==1) ctx.fillRect(x*tile,y*tile,tile,tile)
    }
    if(phase==='undo') for(const p of history[trial-1].paths.slice(count)) overlay(p,'#ff758a77')
    for(const p of paths.slice(0,count)) if(p.relaxed) overlay(p,'#fa7185bb')
    if(selected){
      for(const p of paths) if(selected.conflicts.includes(p.id)) overlay(p,'#be83ff')
      overlay(selected,'#48e4ec')
    }
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 23px sans-serif'
    frame.rooms.forEach((room,i)=>{
      const {x,y}=center(room)
      ctx.fillStyle='#11131e'
      ctx.beginPath();ctx.arc((x+.5)*tile,(y+.5)*tile,18,0,Math.PI*2);ctx.fill()
      ctx.fillStyle=selected&&[selected.from,selected.to].includes(i+1)?'#48e4ec':'#fff'
      ctx.fillText(String(i+1),(x+.5)*tile,(y+.5)*tile)
    })
  },[run,paths,count,phase,trial,selected,settings,history])
  function summary(r:typeof initial){
    return '到達 '+r.connected+' 室 · 交差'+(r.cross?'あり':'なし')+' · ループ '+r.loops+' · 緩和 '+r.relaxed+' 本'
  }
  const message=phase==='finish'?'試行 '+(trial+1)+' を採用'+(round.failures?'（制約緩和あり）':'（緩和なし）'):
    phase==='undo'?'巻き戻し · '+count+' 本を維持、'+(paths.length-count)+' 本を撤去':
    phase==='conflict'?'厳格探索に失敗 · 通常 A* の仮経路を確認':
    phase==='start'?'部屋と接続ペアを固定':active?.relaxed?'制約を緩和して掘削':'厳格条件で掘削'
  return <dialog className="route-lab" ref={dialog} aria-label="経路の競合分析" onCancel={close}>
    <h2>経路の競合分析<button className="right icon" title="競合分析を閉じる" onClick={close}><X/></button></h2>
    <div className="route-panel">
      <div className="route-bar"><b>{settings.seed}</b>　{settings.width} × {settings.height}
        <label>再探索上限　<select value={limit} onChange={e=>{go();setLimit(+e.target.value)}}>
          {[0,4,10,30,100].map(n=><option key={n} value={n}>{n?n+' 回':'手動のみ'}</option>)}
        </select></label>
        <span>バックトラッキング · 再試行 {history.length-1} 回</span>
      </div>
      <div className="route-grid">
        <div>
          <div className="route-results"><div>指定順　{summary(initial)}</div><b>採用案　{summary(final)}</b></div>
          <canvas ref={canvas} aria-label="掘削と巻き戻しの経過"/>
          <small>水色は選択・仮経路、紫は競合候補、赤は緩和した道、薄赤は撤去した道です。</small>
          <div className="route-bar">
            <button onClick={()=>go(0)}>最初</button>
            <button disabled={!index} onClick={()=>go(index-1)}>前へ</button>
            <button className="primary" onClick={()=>{select(undefined);if(index===last)setCursor(0);play(!playing)}}>{playing?'一時停止':'再生'}</button>
            <button disabled={index===last} onClick={()=>go(index+1)}>次へ</button>
            <button onClick={()=>go()}>採用案</button>
            <select aria-label="探索速度" value={speed} onChange={e=>setSpeed(+e.target.value)}>
              {[.5,1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}
            </select>
            <span>{index} / {last}</span>
          </div>
          <input aria-label="探索の進行" type="range" min={0} max={last} value={index} onChange={e=>go(+e.target.value)} style={{backgroundSize:index/last*100+'% 100%'}}/>
          <div aria-live="polite"><b>試行 {trial+1} / {history.length}　{message}</b>
            <div>{round.reason}</div>
            <div className="sequence">掘削順　{paths.map(p=>p.id).join(' → ')}</div>
            {selected&&<div>{describe(selected)} {selected.relaxed&&(' · 競合候補 '+(selected.conflicts.map(id=>'#'+id).join('、')||'なし'))}</div>}
          </div>
          <div className="route-bar">
            <select aria-label="探索イベントへ移動" value="" onChange={e=>go(+e.target.value)}>
              <option value="" disabled>競合・巻き戻しへ移動</option>
              {moments.map((m,i)=>m.phase==='undo'||m.phase==='conflict'?<option key={i} value={i}>
                試行 {m.trial+1} · {m.phase==='undo'?'巻き戻し':'競合 #'+history[m.trial].paths[m.count].id}
              </option>:null)}
            </select>
            <button onClick={()=>go(start.length?moments.findIndex(m=>m.trial===0&&m.count===start.length):0)}>指定順の完成図</button>
          </div>
        </div>
        <div>
          <div className="route-bar"><b>手動で掘削順を変更</b><button className="right" onClick={()=>change()}>元の順番</button></div>
          <small>矢印で移動、番号を2つ選んで交換。編集すると指定順から再計算します。変更はこの画面内だけです。</small>
          <div className="route-list">
            {start.map((p,i)=><div key={p.id}>
              <button aria-pressed={pick===p.id} onClick={()=>{
                if(pick&&pick!==p.id){swap(ids.indexOf(pick),i);return}
                go(moments.findIndex(m=>m.trial===0&&m.phase==='dig'&&m.count===i+1))
                select(pick===p.id?undefined:p.id)
              }}><b>#{p.id}</b> {p.from} → {p.to} <span className={p.relaxed?'conflict':''}>{p.relaxed?'緩和':p.extra?'+'+p.extra+' 歩':p.cells.length-1+' 歩'}</span></button>
              <button title={'#'+p.id+' を上へ'} disabled={!i} onClick={()=>swap(i,i-1)}><ArrowUp/></button>
              <button title={'#'+p.id+' を下へ'} disabled={i===start.length-1} onClick={()=>swap(i,i+1)}><ArrowDown/></button>
            </div>)}
          </div>
          <small>番号は元の接続ペアです。加算値は部屋中心間の縦横距離を超えた歩数です。</small>
        </div>
      </div>
    </div>
  </dialog>
}
