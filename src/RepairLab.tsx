import {shapeNames} from './routing'
import {useEffect,useMemo,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,Play,X} from 'lucide-react'
import {experiment,regions,type Report} from './repair'
import type {Settings} from './generate'
import {analyze} from './analysis'
import {draw} from './draw'
import type {Point} from './events'
import './repair.css'

const example:Settings={width:72,height:44,min:5,max:11,method:'BSP',seed:'Dungeon-001#7',shape:'L'}
const rate=(part:number,total:number)=>total?(100*part/total).toFixed(2)+'%':'—'
const number=(n:number)=>n.toLocaleString('ja-JP')
type Result=ReturnType<typeof experiment>
function Panel({result,index,before=false}:{result:Result;index:number;before?:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const picture=useMemo(()=>{
    const grid=result.frame.grid.map(row=>row.slice())
    const added=result.paths.slice(0,index).flat()
    for(const {x,y} of added) grid[y][x]=2
    const frame={...result.frame,grid}
    return {frame,added,data:analyze(frame),areas:regions(grid)}
  },[result,index])
  const {frame,added,data,areas}=picture
  useEffect(()=>{
    const el=canvas.current!
    draw(el,frame,true,false,false,data,false,false)
    const ctx=el.getContext('2d')!
    const w=frame.grid[0].length,tile=el.width/w
    function fill({x,y}:Point,color:string){
      ctx.fillStyle=color
      ctx.fillRect(tile*x,tile*y,tile,tile)
    }
    if(areas.count>1) areas.labels.forEach((id,i)=>{
      if(id) fill({x:i%w,y:Math.floor(i/w)},'hsla('+((id*137+47)%360)+',90%,63%,.45)')
    })
    for(const p of added) fill(p,'#ff5666')
  },[picture])
  const title=before?'修復前':index===result.paths.length?'修復後':'修復途中'
  return <div className="repair-map">
    <div><b>{title}</b><span>{areas.count} 領域</span><span>到達 {data.connected} / {frame.rooms.length} 室</span></div>
    <canvas ref={canvas} aria-label={title+'のマップ'}/>
    <small>{data.stats.shortest==null?'出口に到達不可':'出口まで '+data.stats.shortest+' 歩'}{!before && '　追加 '+index+' 本 / '+added.length+' マス'}</small>
  </div>
}

function Inspect({settings,auto,setAuto}:{settings:Settings;auto:boolean;setAuto:(value:boolean)=>void}){
  const result=useMemo(()=>experiment(settings),[settings])
  const total=result.paths.length
  const [step,seek]=useState(total)
  return <>
    <div className="repair-line">
      <b className={result.before.count>1?'broken':'clear'}>{result.before.count>1?'分断あり':'分断なし'}</b>
      <span>{settings.width} × {settings.height}　部屋 {settings.min}〜{settings.max}　{shapeNames[settings.shape??'L']}</span>
      <label><input type="checkbox" checked={auto} onChange={e=>{setAuto(e.target.checked);seek(total)}}/>自動修復</label>
    </div>
    <div className={'repair-maps'+(auto?' dual':'')}>
      <Panel before result={result} index={0}/>
      {auto && <Panel result={result} index={step}/>}
    </div>
    <div className="repair-line">
      <small>{total?'分断した領域を色分け。赤は新たに掘った床です。':'全部屋がつながっています。修復は不要です。'}</small>
      {auto && total>0 && <div className="repair-step">
        <button title="修復を1つ戻す" disabled={!step} onClick={()=>seek(step-1)}><ChevronLeft/></button>
        <span>修復 {step} / {total}</span>
        <button title="修復を1つ進める" disabled={step===total} onClick={()=>seek(step+1)}><ChevronRight/></button>
      </div>}
    </div>
  </>
}

export function RepairLab({initial,close}:{initial:Settings;close:()=>void}){
  const modal=useRef<HTMLDialogElement>(null)
  const worker=useRef<Worker|null>(null)
  const [auto,setAuto]=useState(true)
  const [settings,show]=useState(initial)
  const [seed,edit]=useState(initial.seed)
  const [report,setReport]=useState<Report>()
  const [progress,update]=useState<{done:number;total:number;failures:number}>()
  const [notice,message]=useState('')
  const [page,setPage]=useState(0)
  useEffect(()=>{
    const el=modal.current!
    el.showModal()
    return ()=>{worker.current?.terminate();el.close()}
  },[])
  function inspect(s:Settings){
    show(s)
    edit(s.seed)
    modal.current!.scrollTop=0
  }
  function stop(){
    worker.current?.terminate()
    worker.current=null
    update(undefined)
  }
  function run(total:number){
    stop()
    message('')
    setReport(undefined)
    setPage(0)
    update({done:0,failures:0,total})
    const fail=()=>{stop();message('検証に失敗しました。再度実行してください。')}
    try{
      const task=new Worker(new URL('./batch.worker.ts',import.meta.url),{type:'module'})
      worker.current=task
      task.onmessage=({data})=>{
        if(worker.current!==task) return
        if(data.result){setReport(data.result);stop()}
        else update({...data,total})
      }
      task.onerror=fail
      task.postMessage({settings:initial,total})
    }catch{fail()}
  }
  const size=6
  return <dialog ref={modal} className="repair-lab" aria-labelledby="repair-title" onCancel={e=>{e.preventDefault();close()}}>
    <h2 id="repair-title">BSP ＋ 棒倒し法 <em>分断検証</em><button className="right icon" title="検証を閉じる" onClick={close}><X/></button></h2>
    <div className="repair-body">
      <div className="repair-line">
        <input aria-label="検証シード" value={seed} maxLength={80} onChange={e=>edit(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter' && seed.trim()) inspect({...settings,seed})}}/>
        <button disabled={!seed.trim()} onClick={()=>inspect({...settings,seed})}>このシードを検証</button>
        <button onClick={()=>inspect(example)}>分断例を見る</button>
      </div>
      {seed!==settings.seed && <small>表示中のシード　{settings.seed}（入力内容は未適用）</small>}
      <Inspect key={JSON.stringify(settings)} settings={settings} auto={auto} setAuto={setAuto}/>
      <details><summary>棒の倒し方と修復の仕組み</summary>
        BSPの隣接区画をすべて接続候補にし、内部の交点を上から行ごとに左から処理します。
        未使用の境界から1本を抽選して道をふさぎます。上向きは最上段と、下に境界が続かないT字で許可します。
        この実験用ルールでは壁が輪を作ることがあります。外周路や近道は加えません。<br/>
        実際の床を上下左右に探索し、離れた領域があれば全床から同時に幅優先探索します。
        その時点で掘る壁が最少の通路を1本追加し、領域を数え直します。全体の追加マス数が最小になる保証はありません。
      </details>
      <div className="batch-head"><h3>一括検証</h3>
        {[1000,10000].map(n=><button disabled={!!progress} key={n} onClick={()=>run(n)}><Play/>{number(n)} 回</button>)}
        {progress && <button onClick={()=>{stop();message('検証を中止しました。')}}>中止</button>}
      </div>
      <small>開始時の生成設定で固定　{initial.width} × {initial.height} · 部屋 {initial.min}〜{initial.max} · {shapeNames[initial.shape??'L']} · {initial.seed}#1 から連番。単体表示の設定にかかわらず修復前後を測定します。</small>
      <div role="status">{notice}{progress && <>
        <progress value={progress.done} max={progress.total}/>
        {number(progress.done)} / {number(progress.total)} 回　分断 {progress.failures} 件
      </>}</div>
      {report && <>
        <div className="repair-numbers">
          <div>修復前の分断率<b>{rate(report.failed.length,report.done)}</b>{report.failed.length} / {number(report.done)} 件</div>
          <div>修復後の分断率<b>{rate(report.remaining,report.done)}</b>{report.remaining} / {number(report.done)} 件</div>
          <div>修復成功率<b>{rate(report.failed.length-report.remaining,report.failed.length)}</b>{report.failed.length?report.failed.length-report.remaining+' / '+report.failed.length+' 件':'修復対象なし'}</div>
        </div>
        {!!report.failed.length && <>
          <div className="repair-line"><b>分断シード</b><small>選択して再現</small>
            <div className="repair-step">
              <button disabled={!page} title="前の分断シード" onClick={()=>setPage(page-1)}><ChevronLeft/></button>
              {page+1} / {Math.ceil(report.failed.length/size)}
              <button disabled={(page+1)*size>=report.failed.length} title="次の分断シード" onClick={()=>setPage(page+1)}><ChevronRight/></button>
            </div>
          </div>
          <div className="repair-seeds">{report.failed.slice(page*size,(page+1)*size).map(key=>
            <button key={key} aria-pressed={settings.seed===key} onClick={()=>inspect({...initial,seed:key})}>{key}</button>)}</div>
        </>}
      </>}
    </div>
  </dialog>
}
