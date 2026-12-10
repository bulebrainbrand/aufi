# aufi 仕様書

> ステータス: **Draft 1.6**（Q1〜Q25 の回答を反映、未決なし）
> このディレクトリは、会話で仕様を合意しながら更新する作業中の仕様書です。

## aufi とは

UI を**状態機械**として記述する UI フレームワークです。
画面は状態の集まりとして定義し、状態ごとに「何を表示するか」「どんな副作用を走らせるか」
「どんな入力でどこへ遷移するか」を宣言します。

```tsx
const machine = defineMachine({
  initial: { state: "main", value: { count: 0 } },
  states: {
    main: defineState<{ count: number }>({
      out: [Counter],
      io: [
        defineArrow(Counter, (_input, { count }) => ({
          state: "main",
          value: { count: count + 1 },
        })),
      ],
    }),
  },
});
```

React は使いません。JSX の変換、仮想 DOM、DOM の差分更新も自前で持ちます（Q2、Q16）。

## 設計の柱

1. **状態と遷移を中心に置く** — `defineMachine` を読むだけで、誰が状態を変え、どこへ遷移するかを追える（Q1）。
2. **状態が値を持つ** — 状態は名前だけでなく、型付きの値を持つ。
3. **遷移は矢印で明示する** — 状態の変化は `defineArrow` で書く。`map` は input と現在値を受け取り、フックで状態を直接書き換えない。
4. **画面は純関数** — レンダラーは状態の値を受け取り、JSX を返す。ユーザー操作は input としてマシンに戻す。
5. **副作用は状態に属する** — IO は状態に入ったときに起動し、出るときに中断される。
6. **子マシンで合成する** — 親は `childInput` で子の初期値を渡し、子の完了は親の矢印で受け取る（Q9、Q19）。
7. **描画も自前で持つ** — React には依存せず、JSX ランタイムと DOM レンダラーを実装する（Q2）。
8. **型で遷移を守る** — 遷移先の状態名と値の型をコンパイル時に検査する（Q13）。

## パッケージ

| パッケージ | 役割 |
| --- | --- |
| `aufi` | マシン定義、レンダラー記述子、JSX ランタイム、型 |
| `@aufi/dom` | DOM レンダラー、`createMachine` |
| `@aufi/testing` | テスト用のマシン実行（コア完成後に追加） |
| `@aufi/cli` | `aufi describe` による tsrs ベースの静的解析 |

## ドキュメント

| ファイル | 内容 |
| --- | --- |
| [01-vision.md](./01-vision.md) | 目的、非目標、既存手法との違い |
| [02-model.md](./02-model.md) | 用語と状態機械モデル |
| [03-api.md](./03-api.md) | 公開 API の草案 |
| [04-runtime.md](./04-runtime.md) | 実行時のライフサイクルと遷移の意味論 |
| [05-dom.md](./05-dom.md) | 独自 JSX ランタイムと DOM レンダラー |
| [06-types.md](./06-types.md) | 型レベルの設計 |
| [07-packages.md](./07-packages.md) | パッケージ構成と配布 |
| [08-open-questions.md](./08-open-questions.md) | 論点と回答の記録 |

## 決定状況

凡例: **確定**（回答済み）/ **仮**（推奨案）/ **未決**

| 項目 | 決定 | 参照 |
| --- | --- | --- |
| 中心的な価値 | 状態と遷移を `defineMachine` から一望できること | Q1 |
| 描画基盤 | React を使わず全部独自実装 | Q2 |
| `io` のレンダラー描画 | 描画する。`out` は入力なしの表示専用 | Q3 |
| 初期状態・初期値 | `{ initial: { state, value }, states }` | Q4 |
| 遷移の戻り値 | `{ state, value }` | Q5 |
| 同一状態への遷移 | 値の差し替えのみ。再マウント・IO 再実行なし | Q6 |
| IO の起動・中断 | DOM マウント後に起動、退場で abort | Q7 |
| IO のエラー | 利用側が Result で扱う。未処理は `onError` | Q8 |
| レンダラーの例外 | 捕捉せず呼び出し元へ伝播する | Q8b |
| 子マシン | `childInput` で初期値を渡し、完了を親の `defineArrow` で受け取る | Q9、Q19 |
| 矢印の多重度 | 1 source に1矢印。到着順、古いものは無視 | Q10 |
| v1 の範囲 | 複数ルート・購読/停止・遷移ログ・JSX/DOM 差分更新まで | Q11 |
| パッケージ | `aufi` + `@aufi/dom` + `@aufi/testing` + `@aufi/cli` | Q12 |
| 型検査 | 状態名・値・初期値・props をコンパイル時に検査 | Q13 |
| 用語 | `io` / `out` / `arrow` / `renderer` / `machine` / `state` / `$Child` | Q14 |
| 値の同一性 | 遷移ごとに差し替え、必ず再描画 | Q15 |
| 描画方式 | JSX（automatic runtime）+ keyed VDOM diff | Q16 |
| 遷移の見せ方 | 状態内の矢印 + `aufi describe` + 遷移ログ | Q17 |
| 遷移先の表示 | `tsrs` ベースの CLI が `map` の戻り値の union を静的解析する | Q18 |
| 親から子への初期値 | `childInput` で渡す | Q19 |
| input の呼称 | renderer の input と IO の結果を同じ input として扱う | Q20 |
| 終端状態 | `io` を持たない状態。`final` フラグは持たない | Q21 |
| 矢印の現在値 | `defineArrow` の `map` が `(input, current)` を受け取る | Q22 |
| IO の状態値 | IO の `run` が `{ signal, value }` を受け取る | Q23 |
| 型引数の順序 | `Value, Input` に統一し、`defineRenderer` を `defineIO` の wrapper にする | Q24 |
| `$Child` の描画 | 複数 renderer が描画したら実行時エラー | Q25 |

## examples

`examples/counter` と `examples/fetcher` は仕様に合わせて更新済み。

- `defineMachine({ initial, states })` の形に統一
- 遷移は `{ state, value }` で返す
- `Counter` の input は payload なし。加算は矢印の第2引数 `current` で行う
- `fetcher` は `run({ signal, value })` の `value.url` を使う
- `FailedResult` の props は `{ status }`
- `Loading` を `fetchMachine.loading` の `out` から参照
- 親から子への初期値を `childInput` で渡す
- 子の終端状態を親の `defineArrow` で受け取る
- `createMachine` は `@aufi/dom` から import
- `tsconfig` の `jsxImportSource` は `aufi`

`aufi` と `@aufi/dom` の実装はまだないため、現時点では examples を実行できない。
