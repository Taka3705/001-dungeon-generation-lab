import {useEffect,useMemo,useRef,useState} from 'react'
import {BookOpen, ChevronLeft, Pause, Play, RotateCcw, StepBack, StepForward, X} from 'lucide-react'
import {categories,lessons,topics,type Topic} from './lessons'
import {animate,type Scene} from './lessonFrames'
import {programs} from './pseudocode'
import {center} from './events'


function Diagram({scene}:{scene:Scene}) {
  const {width=54,height=36,rooms,lines,reject,candidate,dots,water,graph}=scene
  return <svg className="diagram" viewBox={`-1 -1 ${width+2} ${height+2}`} role="img" aria-label={scene.text}>
    <defs><pattern id="lesson-grid" width="1" height="1" patternUnits="userSpaceOnUse">
      <path d="M0 1V0H1" stroke="#303443" strokeWidth=".08" fill="none"/>
    </pattern></defs>
    <rect width={width} height={height} fill="url(#lesson-grid)" stroke="#535668" strokeWidth=".2"/>
    {!graph && rooms.map((r,i)=><rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx=".4"
      fill="#344054" stroke="#a7b5cf" strokeWidth=".22"/>)}
    <g transform="translate(.5 .5)">
      {lines.map(({points,color,dotted},i)=><polyline key={i} points={points.map(p=>p.x+','+p.y).join(' ')}
        fill="none" stroke={color} strokeWidth={dotted ? 0.26 : graph ? 0.45 : 0.72}
        strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dotted?'.55 .7':undefined}
        className={!dotted && !graph && i===lines.length-1?'trace':''} pathLength={dotted?undefined:1}/>)}
      {rooms.map((r,i)=><circle key={i} cx={center(r).x} cy={center(r).y} r={graph?1.15:.58} fill="#cbd9f2"/>)}
      {dots?.map(({x,y},i)=><circle key={i} cx={x} cy={y} r={graph ? 1 : 0.65} fill="#ff798a"/>)}
    </g>
    {water?.map(({x,y},i)=><rect key={i} x={x} y={y} width="1" height="1" fill="#42d9ecaa"/>)}
    {candidate && <rect x={candidate.x} y={candidate.y} width={candidate.w} height={candidate.h} fill="#66e7fa30" stroke="#66e7fa" strokeWidth=".4"/>}
    {reject && <rect x={reject.x} y={reject.y} width={reject.w} height={reject.h} fill="#ff697f68" stroke="#ff8390" strokeWidth=".4"/>}
  </svg>
}

function CodePanel({topic,scenes,step,go}:{topic:Topic;scenes:Scene[];step:number;go:(n:number)=>void}) {
  const entries=Object.entries(programs[topic])
  const current=scenes[step].op
  return <div className="pseudo">
    <div className="pseudo-heading">疑似コード<span>行を選んで移動</span></div>
    <div role="group" aria-label="疑似コードの実行位置">
      {entries.map(([op,code],index)=>{
        const first=scenes.findIndex(frame=>frame.op===op)
        const next=scenes.findIndex((frame,i)=>i>step && frame.op===op)
        return <button key={op} disabled={first<0} aria-current={current===op?'step':undefined}
          title="この処理の次の出現位置へ移動（末尾では最初に戻る）"
          onClick={()=>go(next<0?first:next)}>
          <span aria-hidden="true">{current===op?'▶':index+1}</span><code>{code}</code>
        </button>
      })}
    </div>
  </div>
}

function Lesson({topic,apply}:{topic:Topic;apply:()=>void}) {
  const info=lessons[topic]
  const scenes=useMemo(()=>animate(topic),[topic])
  const [step,seek]=useState(0)
  const [playing,play]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const end=step===scenes.length-1
  const scene=scenes[step]
  function go(i:number){play(false);seek(i)}
  useEffect(()=>{
    if(!playing || end) return
    const timer=setTimeout(()=>seek(step+1),2100)
    return ()=>clearTimeout(timer)
  },[playing,end,step])
  return <div className="lesson">
    <h3>{info.title}</h3>
    <p>{info.summary}</p>
    <div className="lesson-stage">
      <Diagram key={step} scene={scene}/>
      <CodePanel topic={topic} scenes={scenes} step={step} go={go}/>
    </div>
    <div className="lesson-note"><b>{step+1} / {scenes.length}</b><span>{scene.text}</span></div>
    <div className="lesson-player">
      <button title="解説を1つ戻す" disabled={step===0} onClick={()=>go(step-1)}><StepBack/></button>
      <button title={end?'解説を再び再生':playing?'解説を一時停止':'解説を再生'} onClick={()=>{
        if(end) seek(0)
        play(end||!playing)
      }}>{end?<RotateCcw/>:playing?<Pause/>:<Play/>}</button>
      <button title="解説を1つ進める" disabled={end} onClick={()=>go(step+1)}><StepForward/></button>
      <input type="range" aria-label="解説ステップ" min="0" max={scenes.length-1} value={step}
        style={{backgroundSize:100*step/(scenes.length-1)+'% 100%'}} onChange={e=>go(+e.target.value)}/>
    </div>
    <p className="tip"><b>注目ポイント</b>{info.tip}</p>
    <button className="primary" onClick={apply}>この設定で試す</button>
    <small>サンプルのサイズとシードを適用します。比較中は B だけ変わります。</small>
  </div>
}

export function Guide({initial,close,apply}:{initial:Topic|'index';close:()=>void;apply:(topic:Topic)=>void}) {
  const [page,open]=useState(initial)
  const dialog=useRef<HTMLDialogElement>(null)
  const title=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    const element=dialog.current!
    element.showModal()
    return ()=>element.close()
  },[])
  useEffect(()=>{
    dialog.current!.scrollTop=0
    title.current!.focus({preventScroll:true})
  },[page])
  return <dialog ref={dialog} className={page==='index'?'guide':'guide reading'} aria-labelledby="guide-title" onCancel={e=>{e.preventDefault();close()}}>
    <h2 id="guide-title" ref={title} tabIndex={-1}>
      {page==='index'?<><BookOpen/>アルゴリズム図鑑</>:<>
        <button className="icon" title="図鑑の一覧に戻る" onClick={()=>open('index')}><ChevronLeft/></button>
        図鑑 <small>／ {lessons[page].category}</small></>}
      <button className="right icon" title="図鑑を閉じる" onClick={close}><X/></button>
    </h2>
    {page==='index'?<div className="catalog">
      {categories.map(category=><div key={category}>
        <h3>{category}</h3>
        <div>{topics.filter(t=>lessons[t].category===category).map(t=>
          <button key={t} onClick={()=>open(t)}><Play/>{lessons[t].title}</button>)}</div>
      </div>)}
    </div>:<Lesson key={page} topic={page} apply={()=>apply(page)}/>}
  </dialog>
}
