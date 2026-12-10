# 08. 論点と回答の記録

Q1〜Q25 は回答済み。未決なし。

## Q1. このフレームワークの中心的な価値は何か

**回答**: 状態と遷移を中心に置き、誰が状態を変えたり誰が遷移させたりするかを `defineMachine` で一発でたどれるのが魅力。

**決定**: 「状態と遷移の追跡しやすさ」を最優先の価値とする。

**状態**: 決定

## Q2. 描画基盤は React 前提か

**回答**: 全部独自実装。

**決定**: React は使わない。JSX の変換、仮想 DOM、DOM の差分更新も自前で実装する。

**状態**: 決定

## Q3. `io` に置いたレンダラーは描画されるか

**回答**: A。

**決定**: `io` のレンダラー source も描画する。`out` は入力を持たない表示専用。

**状態**: 決定

## Q4. 初期状態と初期値の書き方

**回答**: A。

**決定**: `defineMachine({ initial: { state, value }, states: { ... } })`。

**状態**: 決定

## Q5. 遷移の戻り値の形

**回答**: A。

**決定**: `{ state, value }` に統一する。

**状態**: 決定

## Q6. 同じ状態への遷移をどう扱うか

**回答**: A。よしなにやる。

**決定**: 値の差し替えだけ。再マウントも IO の再実行もしない。

**状態**: 決定

## Q7. IO の起動と中断のタイミング

**回答**: A。

**決定**: DOM のマウント後に起動し、退場で abort。再入場では再実行、自己遷移では再実行しない。
IO の起動時に渡す状態の値は Q23 で扱う。

**状態**: 決定

## Q8. エラーをどう扱うか

**回答**: A。

**決定**: IO のエラーは利用側が Result として扱う。未処理の reject は `onError` に渡し、状態は変えない。

**状態**: 決定

## Q8b. レンダラーが例外を投げたとき

**回答**: C。

**決定**: 捕捉しない。呼び出し元へ伝播する。
フレームワークは回復を試みない。`onError` には渡さない。

**状態**: 決定

## Q9. 子マシンのデータフロー

**回答**: C で `defineArrow`。

**決定**: 子の完了を親の `defineArrow` で受け取る。

- 子が終端状態（`io` を持たない状態）に入ると、親に `{ state, value }` を1回通知する。
- 親の状態に子マシンを source とする矢印を置くと、完了値が `map` に渡る。
- 親から子への初期値は `childInput` で渡す（Q19）。
- `$Child` は props に自動注入する。状態の値には含めない。
- 1つの状態に複数の子は置かない（Q11）。

**状態**: 決定

## Q10. 矢印の多重度と競合

**回答**: A。

**決定**: 1つの source につき矢印は1つ。到着順に処理し、古いものは無視する。
ガードとキューは v1 では入れない。

**状態**: 決定

## Q11. v1 に入れる機能の範囲

**回答**: ok。

**決定**: 次の範囲。

| 機能 | v1 |
| --- | --- |
| 複数ルート | 入れる |
| ハンドルの購読・停止 | 入れる |
| 独自 JSX / DOM 差分更新 | 入れる |
| 遷移ログ（開発用） | 入れる |
| `aufi describe`（CLI） | 入れる |
| 子の完了を矢印で受け取る | 入れる |
| 親から子への初期値 | 入れる |
| 外部からのイベント送信 | 入れない |
| ガード | 入れない |
| 遅延・タイムアウト | 入れない |
| グローバルイベント | 入れない |
| SSR / hydrate | 入れない |
| テスト用シミュレータ | `@aufi/testing` で後から |
| アニメーション / 退場遷移 | 入れない |
| 複数の子マシン | 入れない |
| refs / SVG / ポータル | 入れない |

**状態**: 決定

## Q12. パッケージ構成と配布形式

**回答**: C。

**決定**: `aufi` + `@aufi/dom` + `@aufi/testing` + `@aufi/cli` の4パッケージ。

- `aufi`: マシン定義、JSX ランタイム、型。実行時依存なし。
- `@aufi/dom`: `createMachine` と DOM レンダラー。`aufi` に依存。
- `@aufi/testing`: テスト用実行器。`aufi` に依存。v1 のコア完成後に追加。
- `@aufi/cli`: `aufi describe` による静的解析。`tsrs` に依存。
- ESM のみ。CJS は出さない。
- examples は pnpm のワークスペースに含める。

**状態**: 決定

## Q13. 型検査の強さ

**回答**: A。

**決定**: 状態名・遷移値・初期値・レンダラー props を可能な範囲でコンパイル時に検査する。
型で表現しきれない部分（子マシンの同一性など）は開発時の実行時検査も併用する。

**状態**: 決定

## Q14. 用語と命名

**回答**: A。

**決定**: `io` / `out` / `arrow` / `renderer` / `machine` / `state` / `$Child` を維持する。
`io` は「入力元と矢印の束」として仕様書で定義する。

**状態**: 決定

## Q15. 値の同一性と再描画

**回答**: A。

**決定**: 遷移のたびに新しい値として扱い、必ず再描画する。値は不変として扱う。

**状態**: 決定

## Q16. 独自描画の方式

**回答**: A。

**決定**: JSX（automatic runtime）+ keyed VDOM diff。
HTML 要素・属性・イベントのサブセットを自前で実装する。

**状態**: 決定

## Q17. 遷移の見せ方

**回答**: A。

**決定**: 状態の中に矢印を書き、`@aufi/cli` の `aufi describe` がソースを静的解析して一覧を出す。
API に `name` は渡さず、変数名を表示に使う。
実行時の遷移は `createMachine` の `onTransition` で記録する。

**状態**: 決定

## Q18. 遷移先をどう列挙するか

**回答**: TypeScript の型ではなく、CLI でソースを静的解析して表示する。

**決定**: `@aufi/cli` の `aufi describe` で表示する。解析器には `tsrs` を使う。

- `tsrs/sync` で tsconfig を開き、AST と `Checker` を得る。
- `defineMachine` / `defineState` / `defineArrow` の呼び出しを解析する。
- machine / renderer / IO の表示名は変数名から取る。
- 遷移先は `map` の戻り値の `state` の文字列 union から取り出す。
- `name` を API に渡す必要はない。型レベルの `DescribeMachine` も持たない。
- 実行時の遷移は `onTransition` で from/to を記録する。

**状態**: 決定

## Q19. 親から子への初期値

**回答**: v1 に入れてよい。

**決定**: 状態の `childInput` で子の初期値を渡す。

- `childInput` は親状態の現在値を引数に取り、子の初期状態の値を返す。
- 子の初期状態名は子の `initial.state` に固定する。親は状態名を指定しない。
- `childInput` を省略した場合は、子の `initial.value` を使う。
- 子の状態を出て再入場したときは再評価する。自己遷移では子を再マウントしないため再評価しない（Q6）。
- `childInput` の戻り値が子の初期状態の値と合うかを型で検査する。

**状態**: 決定

## Q20. input の呼称と renderer の位置づけ

**回答**: IO の結果と renderer の input は、マシンへの input として同じ。

**決定**: マシンに届いて矢印の引き金になる値を、すべて input と呼ぶ。

- renderer の `input(payload)`
- IO の結果
- 子マシンの完了値
- `defineRenderer` は意味論的に `defineIO` を継承する。表示されながら同期の input を生む source として扱う。
- `IO<Value, Input>` の `Value` は IO が読む状態値の型、`Input` は IO の結果の型（Q23）。

**状態**: 決定

## Q21. 終端状態の表し方

**回答**: `defineState` の `final` はいらない。

**決定**: `io` を省略した状態を終端状態とする。

- `final` フラグは持たない。
- 終端状態は `out` を持てるが、`child` は持てない。
- 子が終端状態に入ると、親に `{ state, value }` を1回通知する。
- ルートが終端状態に入ったら、表示を保持したまま停止する。
- 型は `TerminalStateName` と `DoneOf` で導出する。

**状態**: 決定

## Q22. 矢印に現在値を渡す

**回答**: input だけでなく、現在の値も受け取る。

**決定**: `defineArrow` の `map` を `(input, current) => ...` にする。

- `current` は、矢印が属する状態の現在値。
- `defineState<Value>` の中では `Value` として文脈的に型付けられる。
- 遷移を適用する前の値。自己遷移でも同じ。
- input は source の input のまま。
- 遷移ロジックを状態の値の計算ではなく、矢印に集められる。
- `map` は第2引数を使わなくてもよい。

**状態**: 決定

## Q23. IO に状態の値を渡す

**回答**: IO も状態の値を受け取れるべき。

**決定**: `run` の引数を `{ signal, value }` にし、`value` は入場時点の状態の値にする。

- `IO<Value, Input>` の `Value` が `ctx.value` の型。
- `defineIO<{ url: string }, FetchResult>` のように第1型引数で状態値、第2型引数で結果を指定する。
- `Value` を省略した場合の `ctx.value` は `unknown`。状態の値を使わない IO は `defineIO<unknown, FetchResult>` のように `Value` に `unknown` を置く。
- IO は値を読めるが、状態の値を書き換えない。
- 状態の入場時に実行され、その時点の値を受け取る。
- 自己遷移では IO を再実行しないため、`value` は入場時のまま。
- `defineState<Value>` の `io` に置くとき、IO の `Value` が状態の `Value` に代入可能かは `defineArrow` で型検査する。
- fetcher は `value.url` を使い、URL をハードコードしない。

**状態**: 決定

## Q24. 型引数の順序と defineRenderer の実装

**回答**: `defineIO` と `defineRenderer` で `Value, Input` の順に揃え、`defineRenderer` は `defineIO` の wrapper として作る。

**決定**:

- `IO<Value, Input>`、`Renderer<Value, Input>`、`defineIO<Value, Input>`、`defineRenderer<Value, Input>` の順にする。
- `Value` は状態の値、`Input` は source が生む input。
- `defineIO` が input source の生成とライフサイクルを持つ。
- `defineRenderer` は `defineIO` の wrapper として source を作り、`render` と同期 input の emitter を足す。
- renderer の input と IO の結果は、同じ input として矢印に渡る（Q20）。

**状態**: 決定

## Q25. $Child を描画する renderer の制限

**回答**: `$Child` を複数の renderer が描画するのは不正。

**決定**:

- 同じ状態で `$Child` を描画できるのは1つの renderer だけ。
- 複数の renderer が `$Child` を描画しようとしたら、2つ目で実行時エラーにする。
- 同じ描画インスタンスの再描画は許可する。
- 同じ renderer 定義でも、別の描画インスタンスなら複数として扱う。
- 型では防がず、実行時に検査する。`out` は複数持てるため。

**状態**: 決定

## 未決

なし。

## 回答の記録

| Q | 決定 | 状態 |
| --- | --- | --- |
| Q1 | 状態と遷移の追跡しやすさを最優先 | 決定 |
| Q2 | React を使わず全部独自実装 | 決定 |
| Q3 | `io` のレンダラーも描画する | 決定 |
| Q4 | `{ initial, states }` | 決定 |
| Q5 | `{ state, value }` | 決定 |
| Q6 | 自己遷移は値の差し替えのみ | 決定 |
| Q7 | マウント後に IO 起動、退場で abort | 決定 |
| Q8 | IO は Result、未処理は `onError` | 決定 |
| Q8b | レンダラーの例外は伝播 | 決定 |
| Q9 | 子の完了を親の矢印で受け取り、`childInput` で初期値を渡す | 決定 |
| Q10 | 1 source 1 矢印、到着順 | 決定 |
| Q11 | v1 の範囲を確定 | 決定 |
| Q12 | 4パッケージ構成 | 決定 |
| Q13 | コンパイル時検査を優先 | 決定 |
| Q14 | 現行の用語を維持 | 決定 |
| Q15 | 遷移ごとに差し替え・再描画 | 決定 |
| Q16 | JSX + keyed VDOM diff | 決定 |
| Q17 | 状態内の矢印 + `aufi describe` + 遷移ログ | 決定 |
| Q18 | `tsrs` ベースの CLI 静的解析で遷移先を表示 | 決定 |
| Q19 | `childInput` で親から子へ初期値を渡す | 決定 |
| Q20 | renderer の input と IO の結果を input に統一 | 決定 |
| Q21 | `final` を廃止し、`io` の有無で終端を表す | 決定 |
| Q22 | `defineArrow` の `map` が現在値も受け取る | 決定 |
| Q23 | IO が `run({ signal, value })` で状態値を受け取る | 決定 |
| Q24 | 型引数を `Value, Input` に統一し、`defineRenderer` を `defineIO` の wrapper にする | 決定 |
| Q25 | 複数 renderer の `$Child` 描画を実行時エラーにする | 決定 |
