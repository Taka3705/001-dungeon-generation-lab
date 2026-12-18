# Dungeon Generation Lab

[ブラウザで使う](https://taka3705.github.io/001-dungeon-generation-lab/) · [GitHub](https://github.com/Taka3705/001-dungeon-generation-lab) · Weekly Dev Challenge 001

部屋と通路を持つローグライク向け2Dダンジョンを自動生成し、生成過程やアルゴリズムの違いを可視化するブラウザツール。

- [Specification](docs/SPEC.md)
- [Development tasks](docs/TASKS.md)
- [Retrospective](docs/RETROSPECTIVE.md)

## 起動と検証

Node.js 24 と npm 11 で検証。プロジェクト直下で実行します。

```powershell
npm ci
npm run dev
```

開発サーバーが表示する URL を開きます。

- `npm test` で Vitest を実行します。
- `npm run build` で型チェック後、相対パスを使った静的ファイルを dist に生成します。
- `npm run preview` で本番ビルドをローカル確認できます。

## 使い方

1. BSP は区画ごとに部屋を作り、隣り合う部分木の最寄りの部屋を結びます。ランダム方式は重複する候補を除き、配置済みの最寄りの部屋につなぎます。
2. マップ幅 48〜112、高さ 32〜72、部屋の辺の最小値 3〜8、最大値 8〜16 をタイル単位で指定します。シード値を入力するか、サイコロボタンで変更します。
3. 「ダンジョンを生成」で設定を適用します。同じ方式、サイズ、シード値で生成結果を再現できます。
4. 再生、一時停止、コマ送り、スライダーで途中経過を確認します。BSP の分割線は生成途中のみ表示されます。到達数は入口の部屋から上下左右に移動して到達できる部屋の数です。出口は最後に配置した部屋で、最遠とは限りません。
5. マップ右上からグリッド切替、保存、拡大ができます。PNG は表示中の地図、JSON は設定と現在のステップ、部屋、分割線、盤面を含みます。grid[y][x] の 0 は通行不可、1 は部屋、2 は通路です。設定は再読み込みで初期化されます。

## 公開手順

GitHub の main への push で GitHub Actions が npm ci、テスト、本番ビルドを実行し、dist の内容を GitHub Pages に公開します。Markdown と project.json のみの変更は再デプロイを省略します。手動で再実行する場合は Actions の GitHub Pages から Run workflow を選びます。
