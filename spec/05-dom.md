# 05. 独自 JSX ランタイムと DOM レンダラー

> Q2 / Q8b / Q9 / Q16 の回答を反映済み。

## 前提

- ブラウザのみ。SSR は対象外。
- JSX は TypeScript の automatic runtime で変換する。
- `tsconfig` に `"jsx": "react-jsx"` と `"jsxImportSource": "aufi"` を指定する。
- `aufi/jsx-runtime` が `jsx` / `jsxs` / `Fragment` を提供する。
- 仮想 DOM と DOM の差分更新は自前で実装する（Q16 の A）。
- レンダラーは純関数。フック、ref、context、ポータルはない。
- 状態はすべてマシンが持つ。レンダラーがローカル状態を持たない。

## JSX の変換

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "aufi"
  }
}
```

```tsx
const view = (
  <button onClick={() => input()}>
    {count}
  </button>
);
```

## ノード

```ts
export type Child =
  | VNode
  | string
  | number
  | null
  | undefined
  | boolean
  | Child[];

export interface VNode {
  readonly type: string | Component | typeof Fragment;
  readonly props: Record<string, unknown>;
  readonly key: string | number | null;
}

export type Component = (props: Record<string, unknown>) => Child;
```

- 文字列の `type` は HTML 要素。
- 関数の `type` はコンポーネント。
- `Fragment` は `<>...</>` の変換先。
- 文字列・数値はテキストノード。
- `null` / `undefined` / 真偽値は何も描画しない。
- 配列は平坦化する。

## DOM の更新

### mount

`mount(vnode, parent)` は VNode から DOM ノードを作り、`parent` に追加する。

### patch

`patch(prev, next, dom)` は同じ位置の VNode を比較し、DOM を更新する。

- 型が同じ要素なら属性とイベントだけ更新する。
- 型が違う場合は作り直す。
- テキストは `textContent` で更新する。
- 子は keyed diff で並び替える。

### 子の diff

- `key` があれば key で対応付ける。
- なければ同じ位置の VNode を対応付ける。
- 追加・削除・移動を行う。

### 属性

- `className` と `class` は `class` 属性にする。
- `style` はオブジェクトを受け取り、camelCase のプロパティを `style` に反映する。
- `value` と `checked` は DOM プロパティとして設定する。
- `disabled` などの真偽属性は、真なら属性を付け、偽なら外す。
- それ以外のプリミティブは `setAttribute` する。

### イベント

- `onClick` などの props は `addEventListener` で登録する。
- ハンドラが変わったら古いものを外して新しいものを付ける。
- イベントはネイティブの DOM イベントをそのまま渡す。
- 委譲はしない（v1）。

### テキストとエスケープ

- 文字列は必ずテキストノードとして扱う。
- `innerHTML` は使わない。HTML の注入は v1 では提供しない。

## マシンとの接続

- 状態の入場時に、その状態の表示用のコンテナを作る。
- `out` と `io` のレンダラー source を宣言順に mount する。
- 同じ状態への遷移では、同じレンダラーを新しい値で再実行し、`patch` で DOM を更新する。
- 別の状態へ遷移したら、古いコンテナを unmount し、新しい状態を mount する。
- IO は mount のあとに起動する。

状態ごとにコンテナを分けることで、状態をまたいだ DOM の再利用はしない。
自己遷移では同じコンテナの中で差分更新する。

## レンダラーの呼び出し

`defineRenderer` が返すのは記述子であり、コンポーネントではない。
ランタイムは記述子ごとにホストを作り、次のように呼ぶ。

```ts
function renderRenderer(host, value) {
  return host.renderer.render(
    { ...value, $Child: host.childView },
    host.input,
  );
}
```

- props は状態の値のフィールドをそのまま渡す。
- `$Child` は常に注入する。子マシンがない状態では何も描画しないコンポーネント。
- `input` はホストの起動時に1回作り、同じ状態の間は同じ関数を使う。

## $Child

- `child` を持つ状態では、`$Child` が子マシンの現在状態を描画する。
- `$Child` を描画できるのは、同じ状態につき1つの renderer だけ。
- 複数の renderer が `$Child` を描画しようとしたら、2つ目で実行時エラーにする。
- 同じ描画インスタンスの再描画で `$Child` を呼ぶのは許可する。
- 同じ renderer 定義でも、別の描画インスタンスなら複数として扱う。
- `$Child` は専用の DOM コンテナを持ち、親の値更新では中身を壊さない。
- 子の状態遷移は子のコンテナの中だけで DOM を更新する。
- 子が終端状態に入っても、親が遷移するまでは表示を保持する。
- 親の退場時に子のコンテナを unmount し、子を停止する。

## 終端状態

- 終端状態は `io` を持たない。
- 終端状態の `out` は通常どおりマウントする。
- 親の矢印が同期的に親を遷移させる場合、マウント直後に破棄されることがある。
- 子の終端状態は、親に完了を通知したあと入力を受け付けない。

## 起動と停止

```ts
import { createMachine } from "@aufi/dom";

const handle = createMachine(machine, {
  rendererRoot: document.getElementById("app")!,
});
```

- `rendererRoot` の中身は起動時に空にする（仮）。
- 同じページで複数のマシンを起動してよい。それぞれ独立。
- 同じ要素に対して二重に起動するとエラー（仮）。
- `handle.stop()` は DOM を空にし、全 IO を abort する。

## エラー

- IO のエラーは Q8 の方針に従う（利用側が Result で扱う）。
- レンダラーが例外を投げた場合は捕捉しない（Q8b の C）。呼び出し元へ伝播する。
- 不正な VNode は開発モードで警告する。

## 対応する DOM 機能（v1）

- HTML 要素のサブセット
- `className` / `class` / `style` / `id` / `title` / `value` / `checked` / `disabled`
- `onClick` / `onInput` / `onChange` / `onSubmit` / `onKeyDown` / `onKeyUp` / `onFocus` / `onBlur`
- `key` による子の対応付け
- `Fragment`

## 対応しないもの（v1）

- フック、ref、context、ポータル
- SVG
- SSR / hydrate
- アニメーション、退場遷移
- エラーバウンダリ
- Suspense
- `dangerouslySetInnerHTML`
- イベント委譲

## 未決

- なし。
