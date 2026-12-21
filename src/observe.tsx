import {neighborNames} from './neighbors'
import type {Topic} from './lessons'
import {rules} from './connections'
import {useEffect,useRef,useState,type RefObject} from 'react'
import {BookmarkPlus,Trash2} from 'lucide-react'
import {type Settings} from './generate'
import {structures} from './special'
import {patterns,shapeNames} from './routing'
import {draw} from './draw'
import type {Analysis,Frame} from './analysis'

export type Sample={result?:string;settings:Settings;frame:Frame;data:Analysis}
type View={lines:boolean;highlight:boolean;shortest:boolean;graph:boolean}
export function MapView({sample,tag,view,done,canvas,step}:{
  sample:Sample;tag?:'A'|'B';view:View;done:boolean
  canvas?:RefObject<HTMLCanvasElement|null>;step?:number
}) {
  const local=useRef<HTMLCanvasElement>(null)
  const ref=canvas??local
  const {settings:s,frame,data}=sample
  const {lines,highlight,shortest,graph}=view
  useEffect(()=>{
    draw(ref.current!,frame,done,lines,highlight,data,shortest,graph)
  },[ref,frame,done,lines,highlight,data,shortest,graph])
  const name=s.structure && s.structure!=='standard' ? structures[s.structure][0] :
    [s.method,...(s.neighbor&&s.neighbor!=='native'?[neighborNames[s.neighbor]]:[]),rules[s.rule??'nearest'][0],s.rule==='adjacent' && s.pattern==='tree'?'基本':patterns[s.pattern??'tree'][0],shapeNames[s.shape??'L']].join(' · ')
  return <div className="mapView">
    {tag && <div className="caption"><b>{tag}</b><div>{name}
      <small>{s.width} × {s.height}　部屋 {s.min}〜{s.max}　シード {s.seed}</small>
      {sample.result&&<small>{sample.result}</small>}
    </div></div>}
    <div className="stage"><canvas ref={ref} aria-label={[tag,name,step==null?'固定':step+'ステップ'].join(' ')}/></div>
  </div>
}

const metrics = [
  ['shortest','最短歩数','歩'],['rooms','部屋数',''],['corridors','通路総延長','マス'],
  ['longest','最長一本道','マス'],['ends','行き止まり',''],['forks','分岐点',''],
  ['loops','独立ループ',''],['coverage','床占有率','%']
] as const

export function Stats({a,b,done,question}:{question:(t:Topic)=>React.ReactNode;a?:Analysis;b:Analysis;done:boolean}) {
  return <div className="stats">
    {metrics.map(([id,title,unit])=>{
      const left=a?.stats[id]
      const right=id==='shortest' && !done ? null : b.stats[id]
      const diff=left!=null && right!=null ? Math.round((right-left)*10)/10 : null
      return <div key={id}>
        <small>{title}</small>{question(id==="loops"?"cycles":id==="shortest"?"shortest":id==="ends"||id==="forks"||id==="longest"?"branches":"stats")}
        <div>{a && <span>{left} → </span>}<b>{right??'—'}</b>{right!=null && <small>{unit}</small>}</div>
        {diff!=null && <output>{diff>0?'+':''}{diff}{id==='coverage'?' pt':''}</output>}
      </div>
    })}
  </div>
}

type Preset={name:string;settings:Settings}
const base:Settings={seed:'Dungeon-001',method:'BSP',width:72,height:44,min:5,max:11}
const demos:Preset[]=[
  {name:'隣接と勢力範囲を比較',settings:{...base,method:'Random',neighbor:'bfs',rule:'prim',shape:'AStar'}},
  {name:'近い2部屋の分断例',settings:{...base,method:'Random',neighbor:'knn',rule:'prim',shape:'AStar',seed:'Dungeon-001#3'}},
  {name:'正方向と逆方向を比較',settings:{...base,method:'Random',rule:'prim',pattern:'required',shape:'Multi',seed:'Dungeon-001#65'}},
  {name:'近道の接続先を選び直す',settings:{...base,rule:'adjacent',pattern:'loop',shape:'Adaptive',seed:'Dungeon-001#1'}},
  {name:'掘削順と競合を調べる',settings:{...base,method:'Random',rule:'prim',shape:'Backtrack',seed:'Dungeon-001#51'}},
  {name:'A* の交差を比較',settings:{...base,method:'Random',rule:'prim',shape:'AStar',seed:'Dungeon-001#6'}},
  {name:'枝分かれの地下道',settings:{...base,pattern:'tree',shape:'Z'}},
  {name:'外周の長い一本道',settings:{...base,pattern:'long',shape:'Z'}},
  {name:'棒倒しの迷路',settings:{...base,method:'Grid',rule:'stick',pattern:'tree',shape:'L'}},
  {name:'隣接全つなぎの街路',settings:{...base,method:'Grid',rule:'adjacent',pattern:'tree',shape:'L'}},
  {name:'格子の近道',settings:{...base,method:'Grid',pattern:'loop',shape:'L'}},
  {name:'小部屋の回廊',settings:{...base,method:'Random',min:3,max:8,pattern:'ring',shape:'Z'}},
  {name:'大迷路への挑戦',settings:{...base,width:96,height:60,structure:'maze'}},
]
const key='dungeon-lab.presets.v1'
function load():Preset[] {
  try {
    const list=JSON.parse(localStorage.getItem(key)??'[]')
    if(!Array.isArray(list)) return []
    return list.filter(({name,settings:s})=>typeof name==='string' && typeof s?.seed==='string'
      && ['BSP','Random','Grid'].includes(s.method)
      && (!s.structure||Object.hasOwn(structures,s.structure))
      && (s.neighbor===undefined||Object.hasOwn(neighborNames,s.neighbor))
      && (s.rule===undefined || (Object.hasOwn(rules,s.rule) && (s.rule!=='stick'||s.method==='Grid')))
      && (!s.shape||Object.hasOwn(shapeNames,s.shape))
      && (!s.pattern||Object.hasOwn(patterns,s.pattern))
      && [s.width,s.height,s.min,s.max].every(Number.isInteger)
      && s.width>=48 && s.width<=112 && s.height>=32 && s.height<=72
      && s.min>=3 && s.min<=8 && s.max>=8 && s.max<=16)
  } catch {return []}
}

export function Presets({settings,restore,help}:{help:React.ReactNode;settings:Settings;restore:(s:Settings)=>void}) {
  const [saved,setSaved]=useState(load)
  const [error,setError]=useState('')
  const modal=useRef<HTMLDialogElement>(null)
  const name=useRef<HTMLInputElement>(null)
  function update(list:Preset[]) {
    try {
      localStorage.setItem(key,JSON.stringify(list))
      setSaved(list)
      setError('')
      return true
    } catch {
      setError('ブラウザに保存できませんでした。空き容量とサイト設定を確認してください。')
      return false
    }
  }
  function save(){
    const title=name.current!.value.trim()
    if(!title || [...saved,...demos].some(p=>p.name===title)) {
      setError('未使用の名前を入力してください。')
      return
    }
    if(update([...saved,{name:title,settings}])) modal.current!.close()
  }
  return <div className="presets">
    <select aria-label="生成プリセット" value="" onChange={e=>restore([...demos,...saved][+e.target.value].settings)}>
      <option value="" disabled>生成プリセット</option>
      <optgroup label="サンプル">{demos.map((p,i)=><option key={p.name} value={i}>{p.name}</option>)}</optgroup>
      {!!saved.length && <optgroup label="保存済み">{saved.map((p,i)=><option key={p.name} value={i+demos.length}>{p.name}</option>)}</optgroup>}
    </select>
    <button type="button" title="設定を保存・管理" onClick={()=>{
      setError('');name.current!.value='';modal.current!.showModal();name.current!.focus()
    }}><BookmarkPlus/></button>{help}
    <dialog ref={modal}>
      <h2>生成プリセット<button className="right" type="button" onClick={()=>modal.current!.close()}>閉じる</button></h2>
      <p>生成済みの設定とシードをこのブラウザに保存します。比較中はBが対象です。</p>
      <div className="seed"><input aria-label="プリセット名" ref={name} maxLength={32} placeholder="プリセット名"
        onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();save()}}}/>
        <button type="button" onClick={save}>保存</button></div>
      {error && <p role="alert">{error}</p>}
      {saved.map(p=><div key={p.name} className="saved">{p.name}
        <button type="button" className="right icon" title={p.name+'を削除'} onClick={()=>{
          if(confirm('「'+p.name+'」を削除しますか？')) update(saved.filter(item=>item!==p))
        }}><Trash2/></button></div>)}
    </dialog>
  </div>
}
