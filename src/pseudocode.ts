import type {Topic} from './lessons'

// Keys describe the event shown by a frame. Line order only affects presentation.
const grid = {
  init:'地図 ← 壁で埋める(幅, 高さ)',
  split:'左右を行と列に等分する',
  room:'各区画の中央に部屋を置く(幅, 高さ)',
  done:'掘る(接続ルールで選んだ部屋ペア)',
}
const graph = {
  init:'地図 ← 完成したマップ',
  graph:'各部屋を1点にまとめ、道を辺にする',
  ends:'行き止まり ← 辺の数が 1 の点',
  forks:'分岐点 ← 辺の数が 3 以上の点',
}
const ring = {
  init:'部屋 ← 外周に余白を空けて配置()',
  dig:'左右を別々につなぐ()',
  perimeter:'左右の上端を外周の長い道で結ぶ()',
  close:'上辺の短い道も掘って輪を閉じる()',
}
export const programs:Record<Topic,Record<string,string>> = {
  standard:grid, Grid:grid,
  BSP:{
    init:'地図 ← 壁で埋める(幅, 高さ)',
    divide:'外周を残して左右に二分()',
    split:'長辺 ≥ 分割のしきい値 なら再び二分()',
    room:'末端の各区画に部屋を抽選して置く()',
    done:'掘る(接続ルールで選んだ部屋ペア)',
  },
  Random:{
    sample:'試行ごとに 候補 ← 抽選(位置, サイズ)',
    reject:'  もし 重なるか接する → 次の試行へ',
    accept:'  部屋一覧に追加(候補)',
    done:'左右の試行後に部屋をつなぐ()',
  },
  nearest:{
    init:'左右ごとにペアを |Δx| + |Δy| 順に並べる',
    link:'  別グループなら 接続して統合()',
    bridge:'左右の最短ペアを接続()',
  },
  adjacent:{
    init:'候補 ← 辺を共有する区画のペア',
    pick:'各ペア (A, B) を順に取り出す',
    link:'  接続(A, B)',
  },
  depth:{
    init:'履歴 ← [最初の部屋]、訪問済みにする',
    back:'行き止まりなら 分岐まで履歴を戻す()',
    pick:'次 ← 抽選(履歴の末尾の未訪問の隣室)',
    link:'接続し、次を訪問済みにして履歴に積む()',
  },
  prim:{
    init:'訪問済み ← {最初の部屋}',
    pick:'候補 ← 訪問済みから未訪問への全辺',
    link:'抽選した1辺をつなぎ、訪問済みに追加()',
  },
  kruskal:{
    init:'各部屋を別グループにし、隣接辺を混ぜる()',
    pick:'各辺 (A, B) を順に取り出す',
    skip:'  同じグループなら 次の辺へ',
    link:'  接続(A, B) してグループを統合()',
  },
  stick:{
    init:'棒 ← 格子の各交点',
    pick:'各棒で 候補 ← 空いた方向（上は初段のみ）',
    wall:'  壁を作る(棒, 抽選した方向)',
    done:'壁を横切らない隣接ペアを接続()',
  },
  tree:{init:'部屋を配置して開始点を選ぶ()',dig:'未訪問の隣へ進むか、分岐に戻る()',close:'最後の部屋を結ぶ → 辺数 = 部屋数 − 1'},
  loop:{init:'部屋 ← グリッド配置()',dig:'深さ優先で木を作る()',shortcut:'新しい床を掘れる近道を追加()'},
  ring:{...ring,dig:'左右を含め全部屋をつなぐ()'},required:ring,
  long:{init:ring.init,dig:ring.dig,perimeter:'長い外周路だけで左右を結ぶ()'},
  L:{init:'始点と終点 ← 部屋の中心ペア',turn:'最初の軸で進んで直角に曲がる()',arrive:'もう一方の軸で終点まで掘る()',done:'残りのペアもL字で結ぶ()'},
  Z:{init:'2部屋の間に曲がる位置を決める()',turn:'すき間まで進み、直角に曲がる()',again:'終点の軸まで進み、再び曲がる()',arrive:'終点まで掘る()',done:'残りのペアも二曲がりで結ぶ()'},
  mesh:{init:'上下に各3室、左右に各2室を置く()',dig:'上下のペアを縦に結ぶ()',across:'左右のペアを横に結ぶ()'},
  outer:{init:'部屋列 ← 外縁を時計回りに配置()',dig:'接続(部屋[i], 部屋[i + 1])',close:'接続(最後の部屋, 最初の部屋)'},
  hall:{init:'中央に広間、左右に各3室を置く()',dig:'各段で 左の部屋から広間へ掘る()',across:'  右の部屋から広間へ掘る()'},
  cross:{init:'中央と東西南北に部屋を置く()',dig:'北・西・東から中央へ掘る()',close:'南から中央へ掘って十字を完成()'},
  maze:{init:'左右に部屋を置き、中央を壁で埋める()',maze:'深さ優先で2マス先の未訪問点へ掘る()',dig:'左右の部屋を迷路の端に結ぶ()'},
  graph,branches:graph,
  shortest:{init:'距離[入口] ← 0、待ち行列 ← [入口]',wave:'近い順に隣の床へ 距離 + 1 を記録()',done:'出口から距離が1小さい隣へ戻る()'},
  reach:{init:'部屋を置く()',dig:'通路を掘る()',measure:'到達数 ← 入口から届く部屋の中心数'},
  stats:{init:'部屋を置く()',dig:'通路を掘る（重複マスは1回だけ）',measure:'占有率 ← 床マス数 ÷ 全マス数 × 100'},
  cycles:{init:'各部屋を独立した点にする()',dig:'通路を掘り、グラフを更新()',measure:'ループ数 ← 辺数 − 頂点数 + 連結成分数'},
  size:{init:'生成(幅 = 54)',change:'生成(幅 = 78)',done:'再生成(幅 = 54)'},
  bounds:{init:'生成(最小 = 4, 最大 = 9)',change:'生成(最小 = 8, 最大 = 15)',done:'再生成(最小 = 4, 最大 = 9)'},
  seed:{init:'生成("Lab-04")',change:'生成("Lab-05")',done:'再生成("Lab-04")'},
  preset:{init:'保存(設定, シード = "Lab-04")',change:'生成("Lab-05")',done:'再生成(保存した設定とシード)'},
  compare:{init:'A ← 固定(生成(棒倒し法))',change:'B ← 同じ配置で生成(隣接全つなぎ)',done:'A を再表示()'},
}
