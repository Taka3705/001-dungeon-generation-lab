import {useEffect,useRef,useState} from 'react'
import {rules,type Rule} from './connections'
import type {Settings} from './generate'
import {neighborNames,type Neighbor} from './neighbors'
import type {Results} from './neighborStudy'
import {patterns,shapeNames} from './routing'
import {seedAt} from './audit'

export function NeighborAudit({settings,apply}:{settings:Settings;apply:(s:Settings)=>void}){
  const [rule,setRule]=useState<Rule>(settings.rule==='stick'||!settings.rule?'prim':settings.rule)
  const [method,setMethod]=useState(settings.method)
  const [count,setCount]=useState(1)
  const [rows,setRows]=useState<Results>()
  const [done,progress]=useState<number>()
  const [error,message]=useState('')
  const worker=useRef<Worker|null>(null)
  const s:Settings={...settings,method,rule,structure:'standard'}
  const busy=done!=null
  function stop(){
    worker.current?.terminate()
    worker.current=null
    progress(undefined)
  }
  function run(){
    stop();message('');setRows(undefined);progress(0)
    function fail(){stop();message('隣接判定を検証できませんでした。条件を確認してください。')}
    try{
      const task=new Worker(new URL('./neighbor.worker.ts',import.meta.url),{type:'module'})
      worker.current=task
      task.onmessage=({data})=>{
        if(worker.current!==task)return
        if(data.rows){setRows(data.rows);stop()}
        else progress(data.done)
      }
      task.onerror=fail
      task.postMessage({settings:s,count})
    }catch{fail()}
  }
  useEffect(()=>{run();return ()=>worker.current?.terminate()},[])
  function rate(n:number,seed:string,neighbor:Neighbor){
    const label=(100*n/count).toFixed(count>100?1:0)+'% ('+n+')'
    return <td>{seed?<button title={seed+' を再現'} onClick={()=>apply({...s,neighbor,seed})}>{label} ↗</button>:label}</td>
  }
  return <>
    <div className="audit-bar">
      <select aria-label="検証の配置" disabled={busy} value={method} onChange={e=>{setRows(undefined);setMethod(e.target.value as Settings['method'])}}>
        {['Random','BSP','Grid'].map(k=><option key={k}>{k}</option>)}
      </select>
      <select aria-label="検証の接続ルール" disabled={busy} value={rule} onChange={e=>{setRows(undefined);setRule(e.target.value as Rule)}}>
        {(Object.keys(rules) as Rule[]).filter(k=>k!=='stick').map(k=><option key={k} value={k}>{rules[k][0]}</option>)}
      </select>
      <select aria-label="隣接判定の試行数" disabled={busy} value={count} onChange={e=>{setRows(undefined);setCount(+e.target.value)}}>
        <option value="1">入力シードのみ</option>
        {[10,100,1000].map(n=><option key={n} value={n}>各 {n} 回</option>)}
      </select>
      {busy?<button onClick={stop}>中止</button>:<button onClick={run}>隣接判定を検証</button>}
      <span>標準 · {s.pattern==='tree'&&rule==='adjacent'?'基本':patterns[s.pattern??'tree'][0]} · {shapeNames[s.shape??'L']} · {s.width} × {s.height} · {seedAt(s,count,0)}{count>1?' 〜 #'+count:''}</span>
    </div>
    {(settings.rule==='stick'||settings.structure!=='standard')&&<p>特殊構造と棒倒し法は接続が専用のため、標準構造とランダムPrim法を初期選択しています。</p>}
    {error&&<p role="alert">{error}</p>}
    {busy&&<div role="status"><progress max={count} value={done}/>{done} / {count} シードを検証中</div>}
    {rows&&<div className="neighbor-results">
      <table><thead><tr><th>隣接判定</th><th>平均隣接数</th><th>候補の分断率</th><th>完成後の分断率</th><th>交差・重複率</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.method}>
          <th><button onClick={()=>apply({...s,neighbor:r.method,seed:seedAt(s,count,0)})}>{r.method==='native'?'区画の共有辺':neighborNames[r.method]} ↗</button></th>
          <td>{r.degree.toFixed(2)}</td>
          {rate(r.fragmented,r.graphSeed,r.method)}{rate(r.disconnected,r.splitSeed,r.method)}{rate(r.crossed,r.crossSeed,r.method)}
        </tr>)}</tbody>
      </table>
      <p>方式名で最初のシード、割合で最初に該当したシードを再現できます。括弧内は該当マップ数です。</p>
    </div>}
    <p>同じシードの部屋を全方式で共有します。平均隣接数は各マップの「候補ペア数 × 2 ÷ 部屋数」の平均です。</p>
    <p>候補の分断は基本接続の候補だけで判定します。外周必須・長距離では左右それぞれの内部を調べます。完成後は近道や外周を含む全床を上下左右にたどります。</p>
    <p>交差・重複率は部屋と外周専用通路を除き、複数の通路が同じマスを通ったマップの割合です。</p>
  </>
}
