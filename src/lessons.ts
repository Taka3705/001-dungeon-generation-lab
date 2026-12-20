import {rules} from './connections'
import {patterns} from './routing'
import {structures} from './special'
import type {Settings} from './generate'

const groups = {
  setup:'生成の基本', placement:'部屋配置', rule:'接続ルール', pattern:'接続パターン',
  shape:'通路の引き方', structure:'特殊構造', study:'観察と比較', metric:'統計の読み方',
}
export const categories=Object.values(groups)
const sample:Settings={width:54,height:36,min:4,max:9,seed:'Lab-04',method:'Grid',pattern:'tree',shape:'L',rule:'nearest'}
function entry(group:keyof typeof groups,title:string,summary:string,tip:string,config:Partial<Settings>={}) {
  return {category:groups[group],title,summary,tip,settings:{...sample,...config}}
}

export const lessons={
  standard:entry('setup','標準の生成手順','部屋を置き、結ぶ相手を決め、最後にマスを掘ります。','同じ部屋でも接続ルールを変えると、行き止まりや近道の数が変わります。'),
  size:entry('setup','マップサイズ','幅と高さは壁も含めたマス数です。幅を広げると横に使える区画が増えます。','外周用の余白があるため、すべてのマスに部屋を置けるわけではありません。'),
  bounds:entry('setup','部屋サイズ','最小値と最大値の間で、部屋の幅と高さを別々に抽選します。','グリッドでは指定サイズが大きいほど区画も広がり、部屋数が減ることがあります。'),
  seed:entry('setup','シードと乱数','シードは乱数列の出発点です。文字列から同じ順番で数を取り出します。','配置用と接続用の乱数は独立しています。同じシードでもサイズや方式を変えると結果は変わります。',{method:'Random'}),
  preset:entry('setup','生成プリセット','シードと条件を一緒に保存し、同じ生成をやり直せます。','保存対象は生成済みの設定です。自分で保存したものはこのブラウザ内に残ります。',{rule:'depth'}),
  BSP:entry('placement','BSP（二分空間分割）','Binary Space Partitioning は、広い区画を縦か横に二分する操作を繰り返します。','各区画に壁の余白を取るので部屋は重なりません。分割線そのものは通路になりません。',{method:'BSP'}),
  Random:entry('placement','ランダム配置','幅・高さ・左上の位置を抽選し、すでにある部屋と重なる候補や接する候補を取り消します。','左右ごとに試行回数の上限があります。部屋が2つ未満の側では上下に分けて配置し直します。',{method:'Random'}),
  Grid:entry('placement','グリッド配置','左右をそれぞれ行と列に等分し、区画の中心に部屋を置きます。','大きさが違っても中心がそろうので、接続だけを比較するのに向いています。'),
  nearest:entry('rule',rules.nearest[0],'中心間の横差と縦差の合計が小さい順に、まだ行き来できないグループを結びます。','左右別々の最小全域木を作ります。入口から出口までの歩数が最小になる保証はありません。',{method:'BSP'}),
  adjacent:entry('rule',rules.adjacent[0],'辺を共有する区画同士をすべて結びます。角だけで接する斜めの区画は除きます。','ランダム配置では、各部屋から同時に広げた領域の境界で隣を判定します。',{rule:'adjacent'}),
  stick:entry('rule',rules.stick[0],'格子の交点に棒を立て、倒した方向に壁を作ります。壁に遮られずに残った道を採用します。','グリッド専用です。上向きは最初の段だけ。すでに壁がある方向には倒せません。',{rule:'stick'}),
  depth:entry('rule',rules.depth[0]+'（DFS）','最後に訪れた部屋から未訪問の隣へ進み、行き止まると分岐できる部屋まで戻ります。','一本の探索を優先するため、奥まで続く経路が生まれやすくなります。',{rule:'depth'}),
  prim:entry('rule',rules.prim[0],'訪問済みの領域から未訪問の部屋に出る道をすべて候補にし、そこから1本を抽選します。','どの段階でも採用済みの道はひと続きです。深さ優先と枝の増え方を比べてください。',{rule:'prim'}),
  kruskal:entry('rule',rules.kruskal[0],'隣り合うペアをシャッフルし、別々のグループを結ぶときだけ採用します。','離れた場所で同時に小さな木が育ちます。同じグループ内の道を飛ばすとループを防げます。',{rule:'kruskal'}),
  tree:entry('pattern','ツリーと全域木','すべての部屋をループなしで結ぶ木を全域木と呼びます。部屋が N 個なら接続は N−1 本です。','隣接全つなぎでは「基本」に変わります。実際に掘った道の交差で追加の経路ができることもあります。',{rule:'depth'}),
  loop:entry('pattern',patterns.loop[0],'元の接続に近道を加え、戻る道を増やします。','新しい床を掘れる候補を優先します。短い迂回路ができても、出口までの距離は変わらないことがあります。',{pattern:'loop',rule:'depth'}),
  ring:entry('pattern',patterns.ring[0],patterns.ring[1],'内側の道だけでも全部屋へ到達できます。外周必須と中央の接続を比べてください。',{pattern:'ring'}),
  required:entry('pattern',patterns.required[0],patterns.required[1],'内側を左右に分け、外周の2方向から回れるようにしています。',{pattern:'required'}),
  long:entry('pattern',patterns.long[0],patterns.long[1],'外周必須の短い側を閉じています。入口と出口が近く見えても大回りが必要です。',{pattern:'long'}),
  L:entry('shape','L字','部屋の中心を横と縦で結びます。横を先にするか、縦を先にするかを比べます。','部屋の床を通るマス数が少ない候補を優先します。中心が一直線なら曲がりません。',{method:'BSP'}),
  AStar:entry('shape','A*（エースター）','各マスを「ここまでのコスト＋目的地までの推定距離」で比べます。近くても他の部屋や通路を通る候補は後回しになります。','1歩は通常1、第三の部屋は101、既存通路は41、その隣の壁は13。迂回できない場合は交差も許し、接続を優先します。',{method:'BSP',rule:'depth',shape:'AStar',seed:'Lab-8'}),
  Z:entry('shape','二曲がり','部屋の間のすき間を使って、横・縦・横、または縦・横・縦の順に進みます。','出入口が一直線に並ぶ場合は少しずらし、曲がりを作ります。',{method:'BSP',shape:'Z'}),
  mesh:entry('structure',structures.mesh[0],structures.mesh[1],'中央の交差点は部屋に入らず進行方向を変えられる場所です。',{structure:'mesh'}),
  outer:entry('structure',structures.outer[0],structures.outer[1],'中央を空けたまま入口の対岸に出口を置きます。外周一周型は内側にも部屋がある点が違います。',{structure:'outer'}),
  hall:entry('structure',structures.hall[0],structures.hall[1],'中央の広間が移動の要所です。サイズ設定は左右の部屋に適用されます。',{structure:'hall'}),
  cross:entry('structure',structures.cross[0],structures.cross[1],'中心を除く4部屋はすべて行き止まりです。接続グラフで中心の線を数えてみましょう。',{structure:'cross'}),
  maze:entry('structure',structures.maze[0],'中央に1マスおきに通過点を置き、深さ優先で間の壁を掘り抜きます。','行き止まりでは前の分岐まで戻り、すべての通過点に届いた後で左右の部屋をつなぎます。',{structure:'maze'}),
  shortest:entry('study','最短経路と幅優先探索','入口から上下左右へ、歩数が小さいマスから順に調べていきます。','出口の歩数から1ずつ小さいマスをたどると最短経路の一例が復元できます。',{structure:'mesh'}),
  reach:entry('study','到達判定','入口から上下左右につながる床を調べ、各部屋の中心に届いたかを数えます。','斜めに接した床は通れません。道を掘る前後で到達数がどう変わるか見てみましょう。',{rule:'prim'}),
  graph:entry('study','接続グラフ','部屋を1つの点にまとめ、実際に歩ける通路を線で表します。','同じ壁の連続した開口部は1つの出入口です。部屋の広さを除いて分岐を比べられます。',{structure:'mesh'}),
  compare:entry('study','A/B比較','Aの完成図を固定し、Bの接続だけを変えて比べます。','統計の差は B − A です。比較中の再生・保存・プリセット変更はBだけに反映されます。',{rule:'stick'}),
  stats:entry('metric','統計と床占有率','部屋と通路のマスを足して、壁を含むマップ全体のマス数で割ると床占有率になります。','通路総延長は通路のマス数です。交差して何度掘っても同じマスは一度だけ数えます。',{structure:'mesh'}),
  branches:entry('metric','行き止まりと分岐点','道が1本だけの部屋や通路マスが行き止まり。3本以上あれば分岐点です。','最長一本道は部屋と分岐点を除いた最も長い連続通路です。角を曲がっても途切れません。',{structure:'mesh'}),
  cycles:entry('metric','独立ループ','すでにつながった2点に別の道が加わると、独立したループが増えます。','辺の数から頂点の数を引き、つながったグループ数を足します。部屋内の床はまとめて1点と数えます。',{rule:'adjacent'}),
}
export type Topic=keyof typeof lessons
export const topics=Object.keys(lessons) as Topic[]
