# 02. モデルと用語

## 用語

| 用語 | 意味 |
| --- | --- |
| マシン（machine） | 状態の集合と初期状態。`defineMachine` で定義する。 |
| 状態（state） | マシンの1ノード。名前と型付きの値を持つ。`defineState` で定義する。 |
| 値（value） | 状態が保持するデータ。描画時の props になる。 |
| レンダラー（renderer） | 値を受け取り JSX を返す純関数。`input(payload)` でマシンに input を送る。`defineRenderer` で定義する。 |
| IO | 状態に入ったとき実行される非同期処理。状態の値を読み、結果がマシンへの input になる。`defineIO` で定義する。 |
| 矢印（arrow） | 入力元が生む input から、遷移先と新しい値への写像。`defineArrow` で定義する。 |
| 入力（input） | マシンに届き、矢印の引き金になる値。レンダラーの input、IO の結果、子の完了値がある。 |
| out | 状態が描画するレンダラーの一覧。 |
| io | 状態が持つ入力元（レンダラー / IO / 子マシン）と矢印の一覧。 |
| 遷移（transition） | 現在の状態を出て、別の状態に値付きで入ること。 |
| 終端状態 | `io` を持たない状態。遷移を受け付けず、子なら親に完了を通知する。 |
| 子マシン（child） | 状態にぶら下がる別のマシン。`$Child` として描画される。 |
| ルート（root） | `createMachine` で起動された最上位のマシン。 |
| ハンドル（handle） | `createMachine` が返す、状態の購読と停止のためのオブジェクト。 |

`io` は「副作用」だけでなく「入力元の束」でもある。
レンダラーを入力元にする矢印も、IO を入力元にする矢印も、子マシンの完了を受け取る矢印も、
すべて `io` に置く（Q3、Q9）。

レンダラーも IO も「マシンへの input を生む source」である。
`defineRenderer` は意味論的に `defineIO` を継承する。
IO は状態の入場時に状態の値を受け取り、非同期で input を1回生む。
レンダラーは表示されながら同期の input を生む。
どちらも矢印の `map` には同じ「input」として渡る（Q20、Q23）。

## 構造

```text
Machine
├─ initial: { state, value }   最初に入る状態と値
└─ states: Record<StateName, State>

InputSource<Input>
├─ IO<Value, Input>             run({ signal, value }) -> Promise<Input>
└─ Renderer<Value, Input>       render + input()（IO の同期版）

State<Value>
├─ out: Renderer<Value>[]      状態の間ずっと描画する
├─ io?: Arrow<Value>[]         入力元と矢印。なければ終端状態
├─ child?: Machine             子マシン
└─ childInput?: (value) => ... 子の初期値

Arrow
├─ source: Renderer<Value, Input> | IO<Value, Input> | Machine
└─ map: (input, current) => { state, value }
        input は source の input、IO の結果、または子の完了値
        current は矢印が属する状態の現在値
```

矢印は「遷移元の状態」に置く。ただし矢印の source は状態そのものではなく、
その状態の中のレンダラー、IO、または子マシンである。遷移先は状態の名前で指定する。

## 状態の値

- 状態ごとに値の型を持つ。`defineState<{ count: number }>` のように書く。
- 値が不要な状態は `void` として扱える（例: `defineState<void>({ out: [Loading] })`）。
- 遷移のたびに遷移先の値を丸ごと差し替える。ランタイムが値を書き換えることはない（Q15）。
- 同じ状態名へ遷移した場合は、値の差し替えだけが起きる（Q6）。

## ライフサイクル

| 局面 | 起きること |
| --- | --- |
| 入場 | out と入力元レンダラーをマウント、IO を起動、子マシンを開始 |
| 在場 | renderer の input / IO の結果 / 子の完了で矢印が発火し、値が更新される |
| 退場 | 入力を無効化、IO を中断、レンダラーをアンマウント、子を停止 |
| 自己遷移 | 値だけ差し替え。入退場は起きない（Q6） |
| 終端 | 遷移の受付を止める。子なら親に完了を1回通知する |

## 矢印

- 矢印は宣言された状態に属する。その状態が active な間だけ発火できる。
- source がレンダラーなら、そのレンダラーがこの状態で描画され、input を受ける。
- source が IO なら、この状態の入場時に実行され、結果を受ける。
- source が子マシンなら、子が終端状態に入ったときの完了値を受ける。
- 1つの状態に複数の矢印を置ける。source はそれぞれ別のものにする（Q10）。
- 矢印の `map` は input と現在値を受け取り、1つの遷移を返す。分岐は `map` の中で書く。
- 現在値は遷移を適用する前の値。自己遷移でも同じ。
- 矢印どうしをつなぐことはしない。

## 例の読み替え

### counter

```text
[main] -- Counter の input --> [main] { count: current.count + 1 }
```

### fetcher

```text
[loading] -- fetcher の結果 ok  --> [success] { data }
[loading] -- fetcher の結果 err --> [failed]  { status }

[main]（out: Page, child: 上のマシン）
  Page の中の <$Child /> が子マシンの現在状態を描画する
```

## 子マシンと終端状態

```text
main（child: fetchMachine）
└─ $Child = fetchMachine の表示
   ├─ loading
   ├─ success（terminal）
   └─ failed（terminal）
```

子マシンが `io` を持たない状態に入ると、その時点で
子は遷移の受付を止め、親に `{ state, value }` を1回だけ通知する。
親の状態に `defineArrow(fetchMachine, ...)` があれば、それを使って親が遷移する。

```tsx
const fetchMachine = defineMachine({
  initial: { state: "loading", value: { url: "https://example.com" } },
  states: {
    loading: defineState<{ url: string }>({ out: [Loading], io: [/* fetch */] }),
    success: defineState<{ data: string }>({ out: [SuccessResult] }),
    failed: defineState<{ status: number }>({ out: [FailedResult] }),
  },
});

const machine = defineMachine({
  initial: { state: "main", value: { url: "https://example.com" } },
  states: {
    main: defineState<{ url: string }>({
      out: [Page],
      child: fetchMachine,
      childInput: ({ url }) => ({ url }),
      io: [
        defineArrow(fetchMachine, (done) =>
          done.state === "success"
            ? { state: "done", value: { data: done.value.data } }
            : { state: "failed", value: { status: done.value.status } },
        ),
      ],
    }),
    done: defineState<{ data: string }>({ /* ... */ }),
    failed: defineState<{ status: number }>({ /* ... */ }),
  },
});
```

- `childInput` があれば、親の現在値から子の初期値を作り、子の `initial.state` に入れる。
- `childInput` がなければ、子は自分の `initial.value` で始まる。
- 子の初期状態は子の `initial.state` に固定する。親が状態名を指定することはできない。
- 自己遷移では子を再マウントしないため、`childInput` も再評価しない（Q6）。
- 親が先に退場したら子は停止し、完了は通知されない。
- 終端状態は `out` を持てるが、`child` は持てない。
- 終端状態は `io` を省略する。空配列は置かない。
- ルートマシンの終端は親がないので、表示を保持したまま停止する。
- 親の矢印が同期的に親を遷移させる場合、終端状態の表示は一瞬も見えないことがある。

## $Child

- `child` を持つ状態では、レンダラーの props に `$Child` が自動で入る（Q9）。
- 状態の値に `$Child` を含める必要はない。
- `<$Child />` は子マシンの現在状態を描画する。
- 子が終端状態に入っても、親が遷移するまではその表示を保持する（遷移が同期なら見えない）。

## 名前の予約

- `$Child` は props の予約名。
- `$` で始まる状態名・props 名は将来の拡張用に予約する（仮）。

## 未決

- なし。
