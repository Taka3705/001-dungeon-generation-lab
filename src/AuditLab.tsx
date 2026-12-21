import {NeighborAudit} from './NeighborAudit'
import {CandidateLab} from './CandidateLab'
import {RouteLab} from './RouteLab'
import {useEffect,useMemo,useRef,useState} from 'react'
import {Bookmark,ChevronLeft,ChevronRight,Play,Trash2,X} from 'lucide-react'
import {RepairLab} from './RepairLab'
import {analyze} from './analysis'
import {draw} from './draw'
import {rules} from './connections'
import {patterns,allShapes,strategies,shapes,shapeNames} from './routing'
import type {Settings} from './generate'
import {multiGroup,performanceStats,compareShapes,legacyIndices,applicable,checks,columns,describe,experimental,filters,methods,reproduce,rows,seedAt,variants,type Config,type Scan} from './audit'
import './audit.css'

type RecordCase={base:Config;variant:number}
type Selection=RecordCase & {list?:string[];filter:number}
const key='dungeon-lab.audit.v2'
function savedCases():RecordCase[]{
  try{
    const raw=localStorage.getItem(key)
    const list:RecordCase[]=raw!==null?JSON.parse(raw):
      JSON.parse(localStorage.getItem('dungeon-lab.audit.v1')??'[]').map((s:RecordCase)=>({...s,variant:legacyIndices[s.variant]}))
    return list.filter(({base:b,variant:i}:RecordCase)=>
      Number.isInteger(i)&&variants[i]&&typeof b.seed==='string'&&[b.width,b.height,b.min,b.max].every(Number.isInteger)&&
      b.width>=48&&b.width<=112&&b.height>=32&&b.height<=72&&b.min>=3&&b.min<=8&&b.max>=8&&b.max<=16)
  }catch{return []}
}
const configLabel=(b:Config)=>b.width+' × '+b.height+'　部屋 '+b.min+'〜'+b.max
function CaseView({selection,back,save,saved,apply}:{
  selection:Selection;back:()=>void;save:(s:RecordCase)=>void;saved:RecordCase[];apply:(s:Settings)=>void
}){
  const {list,filter}=selection
  const [variant,switchTo]=useState(selection.variant)
  const v=variants[variant]
  const [index,choose]=useState(0)
  const base=useMemo(()=>({...selection.base,seed:list?.[index]??selection.base.seed}),[selection,index])
  const {frame,flags,marks,routing,shortcuts}=useMemo(()=>reproduce(base,v),[base,v])
  const [candidates,openCandidates]=useState(false)
  const [lab,openLab]=useState(false)
  const [repair,compare]=useState(false)
  const [focus,highlight]=useState(filter)
  const active=flags&focus || flags
  const data=useMemo(()=>analyze(frame),[frame])
  const canvas=useRef<HTMLCanvasElement>(null)
  const isSaved=saved.some(s=>s.variant===variant && s.base.seed===base.seed && configLabel(s.base)===configLabel(base))
  useEffect(()=>{
    const el=canvas.current!
    draw(el,frame,true,false,false,data,false,false)
    const ctx=el.getContext('2d')!,tile=el.width/frame.grid[0].length
    for(const {bit} of [...checks].reverse()){
      if(!(active&bit)) continue
      ctx.fillStyle=bit>=32?'#53d3eb':bit<4?'#ff6176':'#ffbf43'
      for(const p of marks[bit]) ctx.fillRect(p.x*tile,p.y*tile,tile,tile)
    }
  },[frame,active,marks,data])
  function change(i:number){choose(i);highlight(filter)}
  return <>
    <div className="audit-bar">
      <button onClick={back}><ChevronLeft/>一覧に戻る</button>
      <b>{describe(v)}</b><small>{configLabel(base)}</small>
    </div>
    <div className="audit-bar">
      {list?<><button disabled={!index} title="前のシード" onClick={()=>change(index-1)}><ChevronLeft/></button>
        <select aria-label="異常シード" value={index} onChange={e=>change(+e.target.value)}>
          {list.map((seed,i)=><option key={seed} value={i}>{seed}</option>)}
        </select>
        <span>{index+1} / {list.length}</span>
        <button disabled={index===list.length-1} title="次のシード" onClick={()=>change(index+1)}><ChevronRight/></button></>:<b>{base.seed}</b>}
      <button disabled={isSaved} onClick={()=>save({base,variant})}><Bookmark/>{isSaved?'保存済み':'この例を保存'}</button>
      {experimental(v)?<button onClick={()=>compare(true)}>修復前後を比較</button>:<button onClick={()=>apply(v.structure==='standard'?{...base,...v}:{...base,method:'BSP',structure:v.structure})}>本体で再現</button>}
    </div>
    {v.structure==='standard'&&<div className="audit-bar">同じシードで比較
      {allShapes.map(shape=><button key={shape} aria-pressed={shape===v.shape} onClick={()=>{
        switchTo(variants.findIndex(t=>t.structure===v.structure&&t.rule===v.rule&&t.method===v.method&&t.pattern===v.pattern&&t.shape===shape))
        highlight(127)
      }}>{shapeNames[shape]}</button>)}
      {!experimental(v)&&<button onClick={()=>openCandidates(true)}>経路候補の比較</button>}
      {!experimental(v)&&<button onClick={()=>openLab(true)}>競合分析・掘削順の編集</button>}
      {list&&<small>シード一覧は選択元の {shapeNames[variants[selection.variant].shape]} の検出結果です。</small>}
    </div>}
    <div className="audit-case">
      <canvas ref={canvas} aria-label={'問題箇所を強調したマップ '+base.seed}/>
      <div>
        <h3>問題箇所</h3>
        <div>到達 {data.connected} / {frame.rooms.length} 室　独立ループ {data.stats.loops} 個</div>
        {shortcuts&&<div>近道達成 {shortcuts.made} / {shortcuts.target} 本</div>}
        {routing.order.length>0&&<small>再試行 {routing.retries} 回　制約緩和 {routing.relaxed} 本<br/>掘削順（元のペア番号） {routing.order.join(' → ')}</small>}
        <small>赤はエラー、黄は警告、水色は制約緩和・近道不足時の既存近道。項目を選ぶと該当マスだけを強調します。</small>
        <button aria-pressed={focus===127} onClick={()=>highlight(127)}>すべて表示</button>
        {checks.filter(c=>flags&c.bit).map(c=><button key={c.bit} aria-pressed={focus===c.bit} onClick={()=>highlight(c.bit)}>
          <b className={c.bit<4?'danger':'warn'}>{c.name}</b>
          <small>{c.detail}</small>
        </button>)}
        {!flags&&<p>現在の判定では該当なし</p>}
      </div>
    </div>
    {candidates&&<CandidateLab settings={{...base,...v}} close={()=>openCandidates(false)}/>}
    {lab&&<RouteLab settings={{...base,...v}} close={()=>openLab(false)}/>}
    {repair&&<RepairLab initial={{...base,...v}} close={()=>compare(false)}/>}
  </>
}
function Heatmap({report,filter,select}:{report:Scan;filter:number;select:(s:Selection)=>void}){
  const {base,count,results}=report
  const [timing,showTime]=useState(false)
  const hits=results.map(flags=>flags.reduce((n,f)=>n+Number(!!(filter&f)),0))
  const total=variants.filter(v=>applicable(v)&filter).length*count
  function open(i:number){
    const list=Array.from(results[i],(flags,j)=>flags&filter?seedAt(base,count,j):'').filter(Boolean)
    select({variant:i,base,list,filter})
  }
  function cell(i:number){
    const v=variants[i],rate=hits[i]/count
    const eligible=!!(applicable(v)&filter)
    const time=(report.elapsed[i]/count).toFixed(3)
    const {made,target}=report.shortcuts[i]
    const label=describe(v)+'　'+(eligible?hits[i]+' / '+count+' 件':'対象外')
    return <button className={'heat level'+(!eligible?'X':!rate?0:rate<=.1?1:rate<=.3?2:rate<=.6?3:4)}
      key={i} title={label+' · '+time+' ms'+(target?' · 近道 '+made+' / '+target+' 本':'')} aria-label={label+(timing?' · '+time+' ms':'')} disabled={!hits[i]} onClick={()=>open(i)}>
      {eligible?Number((rate*100).toFixed(1))+'%':'—'}
      {timing&&<small>{time}</small>}
    </button>
  }
  const [group,changeGroup]=useState('multi')
  const multi=group==='multi'
  const astar=filter===32||group!=='shapes'
  const shown=multi?multiGroup:astar?strategies:shapes
  const stride=columns.length*shown.length
  const fmt=new Intl.NumberFormat('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2})
  const delta=(n:number)=>(n>0?'+':'')+fmt.format(n)+' pt'
  return <>
    <div className="audit-bar">
      <b>{hits.reduce((a,b)=>a+b,0).toLocaleString()} / {total.toLocaleString()} 件</b>
      <small>{configLabel(base)}　{seedAt(base,count,0)}{count>1?' 〜 #'+count:''}</small>
    </div>
    <div className="audit-bar">
      <button aria-pressed={multi} onClick={()=>changeGroup('multi')}>複数経路・適応型</button>
      <button aria-pressed={astar&&!multi} onClick={()=>changeGroup('original')}>A* 5方式</button>
      <button aria-pressed={!astar} disabled={filter===32} onClick={()=>changeGroup('shapes')}>通路形状</button>
      <small>上の件数は全方式の合計。下の比較は標準構造のみ・絞り込み前です。</small>
    </div>
    <div className="speed-summary">
      {performanceStats(report,astar,multi).map(({shape,ms,hits,total,rate,made,target})=><div key={shape}>
        <b>{shapeNames[shape]}</b>
        <div>異常率 {fmt.format(rate)}%</div>
        <small>{hits.toLocaleString()} / {total.toLocaleString()} 件</small>
        <div>平均 {ms.toFixed(3)} ms</div>
        <div>近道達成率 {target?fmt.format(100*made/target)+'%':'—'}</div>
        <small>{made.toLocaleString()} / {target.toLocaleString()} 本</small>
      </div>)}
    </div>
    <small>同じシード列で標準80通りを比較。近道達成率はループ追加16通りで新しい床を増やした近道本数の合計 ÷ 目標本数の合計です。異常率はエラーか警告が出たマップの割合です。時間は配置から床の展開までの1件平均で、診断と描画を除きます。端末や負荷で変動するため、各100回以上を推奨します。</small>
    {astar?<><div className="strategy-wrap"><div className="strategy-summary">
      <b>マップ発生率</b>
      {shown.map(s=><b key={s}>{s==='AStar'?'通常':shapeNames[s]}</b>)}
      {compareShapes(report,true,multi).map(({name,bit,stats})=><div className="summary-row" key={bit}>
        <div>{name}<small>各 {stats[1].total.toLocaleString()} 件</small></div>
        {stats.map(({total,rate,hits},i)=><div key={i} title={hits+' / '+total+' 件'}>
          {total?fmt.format(rate)+'%':'—'}
          {i>0&&bit!==32&&<small className={rate<stats[0].rate?'lower':rate>stats[0].rate?'danger':''}>{delta(rate-stats[0].rate)}</small>}
        </div>)}
      </div>)}
    </div></div>
    <small>下段は通常 A* との差。マイナスは減少。制約緩和は1本以上を通常方式に戻したマップの割合で、異常とは別集計です。</small></>:<>
    <div className="shape-summary">
      <div><b>通路別の発生率</b><small>標準のみ・絞り込み前</small></div>
      {shapes.map(shape=><b key={shape}>{shapeNames[shape]}</b>)}
      <b>A* − L字</b><b>A* − 二曲がり</b>
      {compareShapes(report).map(({name,bit,stats})=><div key={bit} className="summary-row">
        <div>{name}<small>各 {stats[0].total.toLocaleString()} 件</small></div>
        {stats.map(({hits,rate},i)=><div key={i}>{fmt.format(rate)}%<small>{hits.toLocaleString()} 件</small></div>)}
        {stats.slice(0,2).map(({rate},i)=><b key={i} className={stats[2].rate<rate?'lower':stats[2].rate>rate?'danger':''}><span>{i?'対 二曲がり':'対 L字'} </span>{delta(stats[2].rate-rate)}</b>)}
      </div>)}
    </div>
    <small>差は発生率のポイント差です。マイナスは A* で減少。交差には重複を含みます。</small></>}
    <div className="heat-key"><button aria-pressed={timing} onClick={()=>showTime(!timing)}>平均時間を併記（ms）</button>該当セルを選んで再現
      {['0%','≤10%','≤30%','≤60%','>60%','対象外'].map((label,i)=>
        <span key={label} className={'level'+(i===5?'X':i)}>{label}</span>)}
    </div>
    <div className={`heat-scroll ${astar?"five":""}`}>
      <table><thead><tr><th>配置・接続ルール</th>
        {columns.map(k=><th key={k} colSpan={shown.length}>{k==='tree'?'ツリー / 基本':patterns[k][0]}</th>)}
      </tr><tr><th>通路形状 →</th>
        {Array.from({length:stride},(_,i)=><th key={i}>{shown[i%shown.length]==='AStar'&&astar?'通常':shapeNames[shown[i%shown.length]]}</th>)}
      </tr></thead>
      <tbody>{rows.map(({method,rule},i)=>
        <tr key={i} className={rows[i-1]?.method!==method?'new-method':''}>
          <th><small>{methods[method]}</small>{rules[rule][0]}</th>
          {columns.flatMap(pattern=>shown.map(shape=>{
            const id=variants.findIndex(v=>v.structure==='standard'&&v.method===method&&v.rule===rule&&v.pattern===pattern&&v.shape===shape)
            return <td key={id}>{cell(id)}</td>
          }))}
        </tr>)}</tbody></table>
    </div>
    <div className="extra-heat">
      {variants.map((v,j)=>(v.structure!=='standard'||(experimental(v)&&shown.some(s=>s===v.shape)))&&<div key={j}>{experimental(v)?'BSP＋棒倒し（修復前）'+shapeNames[v.shape]:describe(v)}{cell(j)}</div>)}
    </div>
    <small>特殊構造は分断のみ検証します。外周の抜け道は外周必須・外周長距離のみ、ループは全域木を作るツリーのみが対象です。</small>
  </>
}

export function AuditLab({base,settings,close,apply}:{settings:Settings;base:Config;close:()=>void;apply:(s:Settings)=>void}){
  const modal=useRef<HTMLDialogElement>(null)
  const worker=useRef<Worker|null>(null)
  const [count,setCount]=useState(10)
  const [report,setReport]=useState<Scan>()
  const [done,progress]=useState<number>()
  const [notice,message]=useState('')
  const [filter,setFilter]=useState(31)
  const [saved,setSaved]=useState(savedCases)
  const [compare,setCompare]=useState(false)
  const [library,showSaved]=useState(false)
  const [selection,select]=useState<Selection>()
  function update(list:RecordCase[]){
    try{localStorage.setItem(key,JSON.stringify(list));setSaved(list);message('')}
    catch{message('このブラウザには保存できませんでした。')}
  }
  function stop(){
    worker.current?.terminate()
    worker.current=null
    progress(undefined)
  }
  function run(){
    stop();message('');progress(0);showSaved(false)
    const fail=()=>{stop();message('検証に失敗しました。もう一度お試しください。')}
    try{
      const task=new Worker(new URL('./audit.worker.ts',import.meta.url),{type:'module'})
      worker.current=task
      task.onmessage=({data})=>{
        if(worker.current!==task) return
        if(data.report){setReport(data.report);stop()}
        else progress(data.done)
      }
      task.onerror=fail
      task.postMessage({base,count})
    }catch{fail()}
  }
  useEffect(()=>{
    const el=modal.current!
    el.showModal()
    run()
    return ()=>{worker.current?.terminate();el.close()}
  },[])
  useEffect(()=>{modal.current!.scrollTop=0},[selection,library])
  return <dialog className="audit" ref={modal} aria-labelledby="audit-title" onCancel={e=>{e.preventDefault();selection?select(undefined):close()}}>
    <h2 id="audit-title">ダンジョン総合検証<button title="総合検証を閉じる" className="icon right" onClick={close}><X/></button></h2>
    <div className="audit-body">
      {notice&&<p role="alert">{notice}</p>}
      {selection?<CaseView selection={selection} back={()=>select(undefined)} saved={saved} save={item=>update([item,...saved])} apply={apply}/>:<>
        <div className="audit-bar">
          <button aria-pressed={!library&&!compare} onClick={()=>{setCompare(false);showSaved(false);if(compare&&!report)run()}}>発生率ヒートマップ</button>
          <button aria-pressed={compare} onClick={()=>{stop();setCompare(true);message('')}}>隣接判定</button>
          <button aria-pressed={library&&!compare} onClick={()=>{setCompare(false);showSaved(true)}}>保存した例 ({saved.length})</button>
        </div>
        {compare?<NeighborAudit settings={{...settings,...base}} apply={apply}/>:library?<>{!saved.length&&<p>ヒートマップから異常シードを選び、「この例を保存」でこのブラウザに記録できます。</p>}
          {saved.map(({base,variant},i)=><div className="audit-bar" key={i}>
            <button onClick={()=>select({base,variant,filter:127})}>{base.seed}　{describe(variants[variant])}</button>
            <small>{configLabel(base)}</small>
            <button title="保存した例を削除" onClick={()=>update(saved.filter((_,j)=>j!==i))}><Trash2/></button>
          </div>)}</>:<>
          <div className="audit-bar">
            <select aria-label="各組み合わせの試行数" value={count} disabled={done!=null} onChange={e=>{setCount(+e.target.value);message('')}}>
              <option value="1">入力シードのみ</option>
              {[10,100,1000].map(n=><option value={n} key={n}>各 {n} 回</option>)}
            </select>
            {done==null?<button onClick={run}><Play/>検証開始</button>:<button onClick={()=>{stop();message('検証を中止しました。')}}>中止</button>}
            <select aria-label="異常の種類" value={filter} onChange={e=>setFilter(+e.target.value)}>
              {filters.map(c=><option key={c.bit} value={c.bit}>{c.name}</option>)}
            </select>
            <small>{variants.length} 通り × {count} 回　{base.seed}{count>1?'#1 から連番':''}</small>
          </div>
          {done!=null?<div role="status"><progress max={count} value={done}/> {done*variants.length} / {count*variants.length} 件を検証中</div>:report&&report.count===count&&<Heatmap report={report} filter={filter} select={select}/>}
          <details><summary>検証条件と発生率の読み方</summary>
            ヒートマップは従来の自動判定で、生成設定のサイズとシードを使用。各セルはその組み合わせで該当したマップ数 ÷ 試行数です。複数の問題があっても1件と数えます。
            「—」は対象外で、0% は今回の試行で該当なしを示します。警告は設計次第で許容できます。
            {checks.map(c=><p key={c.bit}><b className={c.bit<4?'danger':'warn'}>{c.bit>=32?'参考':c.bit<4?'エラー':'警告'}　{c.name}</b>　{c.detail}</p>)}
          </details>
        </>}
      </>}
    </div>
  </dialog>
}
