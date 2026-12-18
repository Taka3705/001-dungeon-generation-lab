import {useEffect, useMemo, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BookOpen, X, SlidersHorizontal, RotateCcw, Dice5, Sparkles, Network, ScatterChart, Grid2X2, Download, Maximize, Minimize, Play, Pause, SkipBack, SkipForward, StepBack, StepForward, CircleCheck, Map as MapIcon} from 'lucide-react'
import {generate, type Settings} from './generate'
import {replay, reachable} from './events'
import {draw} from './draw'
import './style.css'

const defaults: Settings = {method:'BSP',width:72,height:44,min:5,max:11,seed:'Dungeon-001'}
const labels = {split:'空間分割',room:'部屋配置',path:'通路接続'}
function App() {
  const [draft,edit] = useState(defaults)
  const [params,apply] = useState(defaults)
  const steps = useMemo(()=>generate(params),[params])
  const total = steps.length
  const [step,seek] = useState(total)
  const [playing,play] = useState(false)
  const [speed,setSpeed] = useState(1)
  const [lines,toggle] = useState(false)
  const [large,expand] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const download = useRef<HTMLDialogElement>(null)
  const frame = useMemo(()=>replay(params.width,params.height,steps,step),[params,steps,step])
  const done = step===total
  const connected = reachable(frame)
  const count = frame.rooms.length
  useEffect(()=>draw(canvas.current!,frame,done,lines),[frame,done,lines])
  useEffect(()=>{
    if (!playing) return
    if (done) { play(false); return }
    const timer = setTimeout(()=>seek(step+1),260/speed)
    return ()=>clearTimeout(timer)
  },[playing,step,done,speed])
  useEffect(()=>{
    function escape(e:KeyboardEvent) { if (e.key==='Escape') expand(false) }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[])

  function go(n:number) { play(false); seek(n) }
  function run(settings:Settings) {
    edit(settings)
    apply(settings)
    go(generate(settings).length)
    if (window.matchMedia('(max-width:760px)').matches) canvas.current?.closest('article')?.scrollIntoView()
  }
  function save(format:'png'|'json') {
    const link=document.createElement('a')
    link.download='dungeon-'+params.method+'-'+step+'.'+format
    link.href=format==='png' ? canvas.current!.toDataURL() :
      URL.createObjectURL(new Blob([JSON.stringify({params,step,...frame})],{type:'application/json'}))
    link.click()
    if(format==='json') setTimeout(()=>URL.revokeObjectURL(link.href),1000)
    download.current!.close()
  }
  function slider(key:'width'|'height'|'min'|'max',title:string,min:number,max:number) {
    const value=draft[key]
    return <label>{title}<output>{value}</output>
      <input type="range" aria-label={title} min={min} max={max} value={value}
        style={{backgroundSize:100*(value-min)/(max-min)+'% 100%'}}
        onChange={e=>edit({...draft,[key]:+e.target.value})}/>
    </label>
  }
  return <>
    <header><div className="wrap">
      <svg width="36" height="36" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
        <path d="M1 3h2v2h2V3h2v5h4V3h2v2h2V3h2v6h-1v6h1v2h-6v-5h-1v-1H8v1H7v5H1v-2h1V9H1z"/>
        <path d="M8 1h4v2H9v4H8z"/><path fill="#241d18" d="M3 7h2v3H3zm10 0h2v3h-2z"/>
      </svg>
      <h1>Dungeon Generation <em>Lab</em></h1>
      <button className="right" onClick={()=>help.current!.showModal()}><BookOpen/>使い方</button>
    </div></header>
    <main className="wrap">
      <form onSubmit={e=>{e.preventDefault();run(draft)}}>
        <h2><SlidersHorizontal/>生成設定<button type="button" className="right icon" title="初期設定に戻す" onClick={()=>run(defaults)}><RotateCcw/></button></h2>
        <section>
          アルゴリズム
          <div className="methods">{(['BSP','Random'] as const).map(method=>
            <button key={method} type="button" aria-pressed={draft.method===method} onClick={()=>edit({...draft,method})}>
              {method==='BSP'?<><Network/>BSP</>:<><ScatterChart/>ランダム</>}
            </button>)}</div>
          <small>{draft.method==='BSP'?'空間を二分割し、各区画に部屋を配置':'重なりを避けて部屋を配置し、近くの部屋と接続'}</small>
        </section>
        <section>マップサイズ
          {slider('width','幅',48,112)}{slider('height','高さ',32,72)}
        </section>
        <section>部屋サイズ
          {slider('min','最小',3,8)}{slider('max','最大',8,16)}
        </section>
        <section><label htmlFor="seed">シード値</label>
          <div className="seed"><input id="seed" required maxLength={64} value={draft.seed} onChange={e=>edit({...draft,seed:e.target.value})}/>
            <button type="button" title="シードをランダムに変更" onClick={()=>edit({...draft,seed:crypto.getRandomValues(new Uint32Array(1))[0].toString()})}><Dice5/></button>
          </div>
          <button className="primary"><Sparkles/>ダンジョンを生成</button>
        </section>
      </form>
      <article className={large?'large':''}>
        <h2><MapIcon/>マップ<span className="size">{params.width} × {params.height}</span>
          <button className="right icon" aria-pressed={lines} title="グリッド" onClick={()=>toggle(!lines)}><Grid2X2/></button>
          <button className="icon" title="ダウンロード" onClick={()=>{play(false);download.current!.showModal()}}><Download/></button>
          <button className="icon" title={large?'縮小':'拡大'} onClick={()=>expand(!large)}>{large?<Minimize/>:<Maximize/>}</button>
        </h2>
        <div className="stage"><canvas ref={canvas} aria-label={params.method+' ダンジョン '+step+'ステップ'}/></div>
        <div className="info">
          <span className="entry">入口</span><span className="exit">出口</span>
          <span className="right">{count} 部屋</span>
          <strong className={done && connected===count?'ok':''}>{done && connected===count?<><CircleCheck/>全部屋に到達可能</>: '到達 '+connected+' / '+count}</strong>
        </div>
        <footer>
          <div>生成過程 <small>{done?'生成完了':step?labels[steps[step-1].kind]:'開始前'}</small><output className="right">{step} / {total}</output></div>
          <input type="range" aria-label="生成過程" min="0" max={total} value={step} onChange={e=>go(+e.target.value)} style={{backgroundSize:step/total*100+'% 100%'}}/>
          <div className="controls">
            <button title="最初へ" disabled={!step} onClick={()=>go(0)}><SkipBack/></button>
            <button title="前へ" disabled={!step} onClick={()=>go(step-1)}><StepBack/></button>
            <button className="primary" title={playing?'一時停止':'再生'} onClick={()=>{if(done)seek(0);play(!playing)}}>{playing?<Pause/>:<Play/>}</button>
            <button title="次へ" disabled={done} onClick={()=>go(step+1)}><StepForward/></button>
            <button title="最後へ" disabled={done} onClick={()=>go(total)}><SkipForward/></button>
            <select aria-label="再生速度" value={speed} onChange={e=>setSpeed(+e.target.value)}>{[.5,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}</select>
          </div>
        </footer>
      </article>
    </main>
    <dialog ref={help}><h2>使い方<button className="right icon" title="閉じる" onClick={()=>help.current!.close()}><X/></button></h2>
      <p>方式とサイズを選び、シード値を入力して「ダンジョンを生成」を押します。同じ設定とシード値で何度でも同じマップを生成できます。</p>
      <p>再生ボタンやスライダーで生成過程を確認できます。BSP の破線は分割した区画です。完成時に最初の部屋を入口、最後の部屋を出口として表示します。</p>
      <p>到達判定は最初の部屋から上下左右に床と通路をたどり、各部屋の中心に到達できるかを調べます。</p>
    </dialog>
    <dialog ref={download}><h2>表示中のマップを保存<button className="right icon" title="閉じる" onClick={()=>download.current!.close()}><X/></button></h2>
      <div className="methods"><button onClick={()=>save('png')}>PNG 画像</button><button onClick={()=>save('json')}>JSON データ</button></div>
    </dialog>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
