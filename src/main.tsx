import {NeighborLab} from './NeighborLab'
import {neighborNames,methods,descriptions,type Neighbor} from './neighbors'
import {CandidateLab} from './CandidateLab'
import {policies} from './astar'
import {RouteLab} from './RouteLab'
import {corridorFlags} from './audit'
import {routingStats} from './reroute'
import {AuditLab} from './AuditLab'
import {RepairLab} from './RepairLab'
import {Guide} from './Guide'
import {lessons,type Topic} from './lessons'
import {rules,type Rule} from './connections'
import {useEffect, useMemo, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Columns2, Footprints, ChartColumn, LayoutGrid, Route, BookOpen, X, SlidersHorizontal, RotateCcw, Dice5, Sparkles, Network, ScatterChart, Grid2X2, Download, Maximize, Minimize, Play, Pause, SkipBack, SkipForward, StepBack, StepForward, CircleCheck, Map as MapIcon} from 'lucide-react'
import {generate, type Settings} from './generate'
import {structures, type Structure} from './special'
import {advanced,shortcutStats,strategies,shapes,shapeNames,patterns, type Pattern, type Shape} from './routing'
import {replay} from './events'
import {analyze} from './analysis'
import {MapView,Stats,Presets,type Sample} from './observe'
import './style.css'
import './guide.css'

const defaults: Settings = {method:'BSP',width:72,height:44,min:5,max:11,seed:'Dungeon-001'}
const labels = {split:'空間分割',room:'部屋配置',path:'通路接続'}
function App() {
  const [guide,openGuide]=useState<Topic|'index'|null>(null)
  const [candidates,showCandidates]=useState(false)
  const [routesOpen,showRoutes]=useState(false)
  const [audit,setAudit]=useState(false)
  const [lab,openLab]=useState<Settings>()
  function inspect(){
    play(false)
    openLab({...draft,method:'BSP',shape,seed:draft.seed||params.seed})
  }
  const [draft,edit] = useState(defaults)
  const [params,apply] = useState(defaults)
  const [neighbor,setNeighbor]=useState<Neighbor>('native')
  const [studying,study]=useState(false)
  const [rule,setRule] = useState<Rule>('nearest')
  const [pattern,setPattern] = useState<Pattern>('tree')
  const [shape,setShape] = useState<Shape>('L')
  const [structure,setStructure] = useState<Structure>('standard')
  const standard = structure==='standard'
  const settings = useMemo(()=>standard ? {...params,structure,rule,pattern,shape,neighbor:rule==='stick'?'native' as const:neighbor} :
    {...params,structure},[params,structure,standard,rule,pattern,shape,neighbor])
  const steps = useMemo(()=>generate(settings),[settings])
  const family=shape==='L'||shape==='Z'?shape:'AStar'
  const routing=useMemo(()=>routingStats(steps),[steps])
  const shortcut=useMemo(()=>standard&&pattern==='loop'?shortcutStats(steps,params.width):null,[standard,pattern,steps,params.width])
  const total = steps.length
  const [cursor,seek] = useState<number|null>(null)
  const step = cursor ?? total
  const [playing,play] = useState(false)
  const [speed,setSpeed] = useState(1)
  const [highlight,setHighlight] = useState(true)
  const [lines,toggle] = useState(false)
  const [large,expand] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const download = useRef<HTMLDialogElement>(null)
  const frame = useMemo(()=>replay(params.width,params.height,steps,step),[params,steps,step])
  const done = step===total
  const data = useMemo(()=>analyze(frame),[frame])
  function describeResult(map:typeof frame,loops:number){
    if(!standard||family!=='AStar') return
    const flags=corridorFlags(map,steps)
    return ['交差・重複'+(flags&8?'あり':'なし'),'貫通'+(flags&16?'あり':'なし'),'独立ループ '+loops,
      shape==='AStar'?'':'緩和 '+routing.relaxed+' 本'].filter(Boolean).join(' · ')
  }
  const result=done?describeResult(frame,data.stats.loops):undefined
  const {connected}=data
  const [pinned,pin] = useState<Sample>()
  const [stats,showStats] = useState(false)
  const [shortest,showShortest] = useState(false)
  const [graph,showGraph] = useState(false)
  const view={lines,highlight,shortest,graph}
  function compare() {
    if(pinned){pin(undefined);return}
    go(null)
    const completed=replay(params.width,params.height,steps)
    const analysis=analyze(completed)
    pin({settings,frame:completed,data:analysis,result:describeResult(completed,analysis.stats.loops)})
    showStats(true)
  }
  function restore(s:Settings) {
    setStructure(s.structure??'standard')
    setPattern(s.pattern??'tree')
    setShape(s.shape??'L')
    const {method,width,height,min,max,seed}=s
    setNeighbor(s.neighbor??'native')
    run({method,width,height,min,max,seed})
    setRule(s.rule??'nearest')
  }
  const event = steps[step-1]
  const stage = !event ? '開始前' : event.kind==='path' && event.role==='perimeter' ? '外周掘削'
    : event.kind==='path' && event.role==='shortcut' ? '近道追加'
    : event.kind==='path' && event.role==='maze' ? '迷路掘削'
    : event.kind==='path' && event.role==='mesh' ? '格子通路' : labels[event.kind]
  const count = frame.rooms.length

  useEffect(()=>{
    if (!playing) return
    if (done) { play(false); return }
    const timer = setTimeout(()=>seek(step+1),260/speed)
    return ()=>clearTimeout(timer)
  },[playing,step,done,speed])
  useEffect(()=>{
    function escape(e:KeyboardEvent) { if (e.key==='Escape' && !document.querySelector('dialog[open]')) expand(false) }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[])

  function go(n:number|null) { play(false); seek(n) }
  function run(settings:Settings) {
    if(settings.method!=='Grid' && rule==='stick') setRule('nearest')
    edit(settings)
    apply(settings)
    go(null)
    if (window.matchMedia('(max-width:760px)').matches) canvas.current?.closest('article')?.scrollIntoView()
  }
  function learn(topic:Topic|'index') {
    play(false)
    openGuide(topic)
  }
  function question(topic:Topic) {
    const name=lessons[topic].title+'の解説'
    return <button type="button" className="question" aria-label={name} title={name} onClick={()=>learn(topic)}>?</button>
  }
  function tryExample(topic:Topic) {
    const example=lessons[topic].settings
    openGuide(null)
    restore(example)
    showGraph(topic==='graph'||topic==='branches')
    showShortest(topic==='shortest')
    showStats(['stats','branches','cycles','compare'].includes(topic))
    if(topic==='compare' && !pinned) {
      const demo=replay(example.width,example.height,generate(example))
      pin({settings:example,frame:demo,data:analyze(demo)})
      setRule('adjacent')
    }
  }
  function save(format:'png'|'json') {
    const link=document.createElement('a')
    link.download='dungeon-'+(standard ? params.method+'-'+rule+'-'+pattern+'-'+shape : structure)+'-'+step+'.'+format
    link.href=format==='png' ? canvas.current!.toDataURL() :
      URL.createObjectURL(new Blob([JSON.stringify({params:settings,step,...frame,stats:{...data.stats,shortest:done?data.stats.shortest:null},shortestPath:done?data.path:[]})],{type:'application/json'}))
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
      <button className="guide-open" aria-label="アルゴリズム図鑑" onClick={()=>learn("index")}><BookOpen/><span>アルゴリズム</span>図鑑</button>
      <button className="audit-open" aria-label="総合検証" onClick={()=>{play(false);setAudit(true)}}><ChartColumn/><span>総合</span>検証</button>
      <button onClick={()=>help.current!.showModal()}>使い方</button>
    </div></header>
    <main className="wrap">
      <form onSubmit={e=>{e.preventDefault();run(draft)}}>
        <h2><SlidersHorizontal/>生成設定<button type="button" className="right icon" title="初期設定に戻す" onClick={()=>{restore(defaults)}}><RotateCcw/></button></h2>
        <Presets settings={settings} restore={restore} help={question("preset")}/>
        <section>
          {standard ? <>
            部屋配置{question(draft.method)}
            <div className="methods placement">{(['BSP','Random','Grid'] as const).map(method=>
              <button key={method} type="button" aria-pressed={draft.method===method} onClick={()=>edit({...draft,method})}>
                {method==='BSP'?<><Network/>BSP</>:method==='Grid'?<><LayoutGrid/>グリッド</>:<><ScatterChart/>ランダム</>}
              </button>)}</div>
            <small>{rule==="stick" && draft.method!=="Grid"?"生成時に接続ルールを最短優先に戻します。":draft.method==='BSP'?'空間を二分割し、各区画に部屋を配置':draft.method==='Grid'?'等間隔の区画ごとに部屋を1つずつ配置':'重なりを避けて部屋をランダムに配置'}</small>
          </> : <>
            専用配置 · {structures[structure][0]}{question(structure)}
            <button className="back" type="button" onClick={()=>{setStructure('standard');go(null)}}>標準の部屋配置に戻す</button>
            <small>{structure==='hall'?'部屋サイズは左右の6部屋に適用します。':'区画に収まる範囲で部屋サイズを適用します。'}</small>
          </>}
        </section>
        <section>マップサイズ{question("size")}
          {slider('width','幅',48,112)}{slider('height','高さ',32,72)}
        </section>
        <section>部屋サイズ{question("bounds")}
          {slider('min','最小',3,8)}{slider('max','最大',8,16)}
        </section>
        <section><label htmlFor="seed">シード値</label>{question("seed")}
          <div className="seed"><input id="seed" required maxLength={64} value={draft.seed} onChange={e=>edit({...draft,seed:e.target.value})}/>
            <button type="button" title="シードをランダムに変更" onClick={()=>edit({...draft,seed:crypto.getRandomValues(new Uint32Array(1))[0].toString()})}><Dice5/></button>
          </div>
          <button className="primary"><Sparkles/>ダンジョンを生成</button>
        </section>
      </form>
      <article className={large?'large':''}>
        <h2><MapIcon/>マップ{question(structure)}<span className="size">{params.width} × {params.height}</span>
          <button className="right icon" aria-pressed={highlight} title="通路を強調" onClick={()=>setHighlight(!highlight)}><Route/></button>
          <button className="icon" aria-pressed={lines} title="マス目を表示" onClick={()=>toggle(!lines)}><Grid2X2/></button>
          <button className="icon" title="ダウンロード" onClick={()=>{play(false);download.current!.showModal()}}><Download/></button>
          <button className="icon" title={large?'縮小':'拡大'} onClick={()=>expand(!large)}>{large?<Minimize/>:<Maximize/>}</button>
        </h2>
        <div className="structures" role="group" aria-label="マップ構造">
          {(Object.keys(structures) as Structure[]).map(key=>
            <button key={key} title={structures[key][1]} aria-pressed={key===structure}
              onClick={()=>{setStructure(key);go(null)}}>{structures[key][0]}</button>)}
        </div>
        {standard && <div className="rule">
          <div className="rule-title"><label>接続ルール
            <select value={rule} aria-label="接続ルール" onChange={e=>{
              if(e.target.value==='experiment'){inspect();return}
              const next=e.target.value as Rule
              if(next==='stick' && params.method!=='Grid') {
                apply({...params,method:'Grid'})
                edit({...draft,method:'Grid'})
              }
              setRule(next)
              go(null)
            }}>
              {(Object.keys(rules) as Rule[]).map(key=><option value={key} key={key}>
                {rules[key][0]}{key==='stick' && params.method!=='Grid'?'（グリッドに切替）':''}
              </option>)}
              <option value="experiment">BSP＋棒倒し法（分断検証）</option>
            </select>
          </label>{question(rule)}</div>
          <small aria-live="polite">{rule==='nearest'&&neighbor!=='native'?'隣接候補を中心間のマンハッタン距離が短い順に調べ、別のグループを結びます。':rules[rule][1]}</small>
          <button className="repair-open" onClick={inspect}>BSP＋棒倒し検証</button>
        </div>}
        {standard && rule!=='stick' && <div className="rule">
          <label>隣接判定<select aria-label="隣接判定" value={neighbor} onChange={e=>{setNeighbor(e.target.value as Neighbor);go(null)}}>
            {methods.map(m=><option key={m} value={m}>{neighborNames[m]}</option>)}
          </select></label>
          <small>{neighbor==='native'&&rule==='nearest'?'左右の全ペアから選ぶ従来方式です。比較は勢力範囲 BFS から始めます。':descriptions[neighbor]}</small>
          <button className="repair-open" onClick={()=>{play(false);study(true)}}>隣接判定の比較</button>
        </div>}
        {standard ? <div className="compare">
          <div className="modes" role="group" aria-label="接続パターン">
            {(Object.keys(patterns) as Pattern[]).map(key=>
              <button key={key} title={patterns[key][1]} aria-pressed={key===pattern}
                onClick={()=>{setPattern(key);go(null)}}>{key==='tree' && rule==='adjacent'?'基本':patterns[key][0]}</button>)}
            {question(rule==='adjacent' && pattern==='tree'?'adjacent':pattern)}
          </div>
          <div className="shapes" role="group" aria-label="通路の引き方">
            {shapes.map(key=>
              <button key={key} aria-pressed={key===family} onClick={()=>{setShape(key);go(null)}}>
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path stroke="currentColor" strokeWidth="2" fill="none" d={key==='L'?'M3 3V16H17':key==='Z'?'M1 4H10V16H19':'M1 15H6V5H14V15H19'}/>
                </svg>{shapeNames[key]}
              </button>)}
            {question(family)}
          </div>
          <small aria-live="polite">{patterns[pattern][1]}</small>
          {shape!=='L'&&shape!=='Z'&&<div className="strategies" role="group" aria-label="A* の探索方式">
            {[...strategies,...advanced].map(mode=><button key={mode} aria-pressed={mode===shape} onClick={()=>{setShape(mode);go(null)}}>
              {mode==='AStar'?'通常':shapeNames[mode]}</button>)}
            <button disabled={!steps.some(s=>s.kind==='path'&&s.role==='inner')} className="route-open" onClick={()=>{play(false);showCandidates(true)}}>経路候補の比較</button>
            <button disabled={!steps.some(s=>s.kind==='path'&&s.role==='inner')} className="route-open" onClick={()=>{play(false);showRoutes(true)}}>競合分析・掘削順の編集</button>
            <small aria-live="polite">{{
              AStar:'交差・隣接・第三の部屋の通過に高いコストを設定します。',
              Strict:'既存通路との交差・上下左右の隣接、第三の部屋の通過・隣接を禁止します。',
              Order:'ペアの入れ替えや逆順などを最大4回試し、制約緩和の少ない順番を採用します。',
              Backtrack:'大きく迂回したペアを優先し、競合時は掘削順を巻き戻して最大10回再探索します。',
              Multi:'順番を変えても競合が残るとき、逆方向や同点の優先順位を変えた候補を最大12回試します。',
              Adaptive:pattern==='loop'?'基本通路を複数経路で掘り、近いペアから厳格条件で新しい床を3マス以上掘れる近道を選び直します。':'複数経路と同じ探索です。「ループ追加」で近道の接続先を選び直します。',
              Partial:'厳格版で詰まったとき、干渉する通路だけを外して引き直します。'
            }[shape]}</small>
            {shortcut&&<small>近道達成 {shortcut.made} / {shortcut.target} 本（{(100*shortcut.made/shortcut.target).toFixed(1)}%）</small>}
            {shape!=='AStar'&&<small>完成時の再試行 {routing.retries} 回　制約緩和 {routing.relaxed} / {routing.order.length} 本（接続できない場合は通常方式）
              {event?.kind==='path'&&event.route&&<>　ペア #{event.route.pair}{event.route.policy&&' · '+policies[event.route.policy]}{event.route.relaxed?'・緩和':''}</>}</small>}
          </div>}
        </div> : <div className="compare special"><small aria-live="polite">{structures[structure][1]}</small></div>}
        <div className="tools">
          <button aria-pressed={shortest} onClick={()=>{showShortest(!shortest);showGraph(false);if(!shortest)go(null)}}><Footprints/>最短経路</button>{question("shortest")}
          <button aria-pressed={graph} onClick={()=>{showGraph(!graph);showShortest(false)}}><Network/>接続グラフ</button>{question("graph")}
          <button aria-pressed={stats} onClick={()=>showStats(!stats)}><ChartColumn/>統計</button>{question("stats")}
          <button className="right" aria-pressed={!!pinned} onClick={compare}><Columns2/>{pinned?'比較終了':'比較'}</button>{question('compare')}
        </div>
        {pinned && <div className="pinbar"><small>A は固定中 · 設定変更と再生は B に反映</small>
          <button onClick={()=>restore(pinned.settings)}>B を A に戻す</button></div>}
        <div className={pinned?'maps pair':'maps'}>
          {pinned && <MapView tag="A" sample={pinned} view={view} done/>}
          <MapView tag={pinned?'B':undefined} sample={{settings,frame,data,result}} view={view} done={done} canvas={canvas} step={step}/>
        </div>
        {graph && <small className="legend">数字は部屋番号、金色は通路の分岐、ピンクは通路の端です。</small>}
        {shortest && <small className="legend">水色の線は入口から出口までの最短経路です。完成図で表示します。</small>}
        <div className="info">
          {pinned && <b>B</b>}<span className="entry">入口</span><span className="exit">出口</span>
          <span className="right">{done && <b>{data.stats.shortest==null?'出口に到達不可':'最短 '+data.stats.shortest+' 歩'}</b>}{count} 部屋</span>
          <div className="reach-info"><strong className={done && connected===count?'ok':''}>{done && connected===count?<><CircleCheck/>全部屋に到達可能</>: '到達 '+connected+' / '+count}</strong>{question("reach")}</div>
        </div>
        {stats && <>
          {pinned && <small className="legend">A → B　差は B − A{!done?'（B は生成途中）':''}</small>}
          <Stats question={question} a={pinned?.data} b={data} done={done}/>
        </>}
        <footer>
          <div>生成過程 {question("standard")}<small>{done?'生成完了':stage}</small><output className="right">{step} / {total}</output></div>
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
    {candidates&&<CandidateLab settings={settings} close={()=>showCandidates(false)}/>}
    {routesOpen&&<RouteLab settings={settings} close={()=>showRoutes(false)}/>}
    {studying&&<NeighborLab settings={settings} close={()=>study(false)} apply={m=>{setNeighbor(m);study(false);go(null)}}/>}
    {audit && <AuditLab settings={settings} base={{width:draft.width,height:draft.height,min:draft.min,max:draft.max,seed:draft.seed||params.seed}}
      close={()=>setAudit(false)} apply={s=>{setAudit(false);restore(s);showStats(true);showGraph(false);showShortest(false)}}/>}
    {lab && <RepairLab initial={lab} close={()=>openLab(undefined)}/>}
    {guide && <Guide initial={guide} close={()=>openGuide(null)} apply={tryExample}/>}
    <dialog ref={help}><h2>使い方<button className="right icon" title="閉じる" onClick={()=>help.current!.close()}><X/></button></h2>
      <p>「比較」で現在の完成図を A に固定し、B の接続や構造を変えてください。統計は表示中の床を集計し、比較時は A から B の変化を示します。「生成プリセット」でサンプルを選び、隣のボタンで自分の設定を保存できます。</p>
      <p>接続グラフでは部屋を1点にまとめます。行き止まりは接続1本、分岐点は3本以上の部屋や通路マスです。同じ壁に連続する開口部は1つの出入口と数えます。最長一本道は部屋と分岐点を除いた連続通路のマス数です。床占有率は全マス中の部屋と通路の割合です。</p>
      <p>方式とサイズを選び、シード値を入力して「ダンジョンを生成」を押します。同じ設定とシード値で何度でも同じマップを生成できます。</p>
      <p>マップ上部で構造を選ぶと、現在のサイズとシードですぐに生成します。「標準」ではBSP・ランダム・グリッドを選んで生成できます。特殊構造では専用の部屋配置と通路を使います。</p>
      <p>接続ルールはどの部屋を結ぶかを決めます。通常の棒倒し法はグリッド配置に切り替わります。「BSP＋棒倒し検証」では入力中のサイズとシードを使い、独立した画面で分断と修復を検証できます。BSPは分割区画、ランダムは各部屋から同時に広げた領域で隣接を判定します。外周必須と外周長距離では左右の領域に別々に適用します。</p>
      <p>マップ右上の通路アイコンで黄色の強調表示を切り替えられます。マップ上部の接続パターンと通路の引き方は即時に反映されます。現在の部屋と入口・出口は固定されます。外周は専用の経路を通り、L字・二曲がり・A*は内側の部屋間に適用されます。最短歩数は入口から出口まで上下左右で測ります。</p>
      <p>A* の厳格版では、既存通路と無関係の部屋を上下左右に1マス離して掘ります。順番最適化は全体の順序を変え、部分再探索は仮の経路に干渉した通路だけを後から掘り直します。失敗時は元の通路を復元し、つながらないペアに通常版を使います。再生では採用した順序を表示します。</p>
      <p>再生ボタンやスライダーで生成過程を確認できます。BSP の破線は分割した区画です。完成時に最初の部屋を入口、最後の部屋を出口として表示します。</p>
      <p>到達判定は最初の部屋から上下左右に床と通路をたどり、各部屋の中心に到達できるかを調べます。</p>
    </dialog>
    <dialog ref={download}><h2>{pinned?"B のマップを保存":"表示中のマップを保存"}<button className="right icon" title="閉じる" onClick={()=>download.current!.close()}><X/></button></h2>
      <div className="methods"><button onClick={()=>save('png')}>PNG 画像</button><button onClick={()=>save('json')}>JSON データ</button></div>
    </dialog>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
