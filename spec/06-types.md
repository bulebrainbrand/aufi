# 06. 型設計

> Q13 の A（可能な範囲でコンパイル時検査）を前提とする。
> レンダラーの型は React ではなく `Child` / `VNode` を使う（Q2、Q16）。

## 目標

1. 状態名と値の対応を型で持つ
2. 矢印の遷移先が実在する状態かを検査する
3. 遷移先の値の型が合うかを検査する
4. レンダラーが受け取る値と状態の値を突き合わせる
5. input（レンダラー / IO の結果 / 子の完了）と矢印の引数を突き合わせる
6. 子マシンの `$Child` を型で表す
7. JSX の要素・属性・イベントを型で表す
8. 終端状態と完了値の型を導出する
9. IO が受け取る状態値の型と、置かれた状態の値を検査する

## 基本の型

```ts
export type StateValue<S> = S extends StateDef<infer V> ? V : never;

export type AnyState = StateDef<any>;

export type TransitionFor<States extends Record<string, AnyState>> = {
  [K in keyof States & string]: {
    state: K;
    value: StateValue<States[K]>;
  };
}[keyof States & string];
```

`TransitionFor` は「このマシンで許される遷移」の union。
`defineMachine` は初期値と全矢印の戻り値がこの union に収まるかを検査する。

## 矢印の検査

```ts
export type ArrowResult<A> =
  A extends Arrow<any, infer Target, infer Value>
    ? { state: Target; value: Value }
    : never;

type StateArrowResults<S> =
  S extends { io?: readonly Arrow<any, any, any>[] }
    ? ArrowResult<S["io"][number]>
    : never;

type AllArrows<States> = {
  [K in keyof States]: StateArrowResults<States[K]>;
}[keyof States];

type MachineCheck<Def> =
  Def extends { initial: infer I; states: infer S }
    ? S extends Record<string, AnyState>
      ? I extends TransitionFor<S>
        ? AllArrows<S> extends TransitionFor<S>
          ? Def
          : MachineError<"arrow", AllArrows<S>, TransitionFor<S>>
        : MachineError<"initial", I, TransitionFor<S>>
      : never
    : never;
```

`defineMachine` は検査結果がエラーなら引数の型にエラー型を混ぜて、
呼び出し側に分かりやすい型エラーを出す。

```ts
type Pass<Def> =
  MachineCheck<Def> extends MachineError<any, any, any>
    ? MachineCheck<Def>
    : unknown;

export function defineMachine<const Def extends MachineDef>(
  def: Def & Pass<Def>,
): Machine<Def>;
```

## レンダラーとの整合

```ts
export type Child = VNode | string | number | null | undefined | boolean | Child[];
export type ChildView = (props: Record<string, never>) => Child;

export interface ChildProps {
  readonly $Child: ChildView;
}

export type PropsFor<Value> =
  [Value] extends [void] ? ChildProps : Value & ChildProps;

/** マシンへの input を生む source。IO と Renderer の共通部分。 */
export interface InputSource<Input = void> {
  readonly kind: "renderer" | "io";
}

export type Renderer<Value, Input = void> = InputSource<Input> & {
  readonly kind: "renderer";
  readonly render: (
    props: PropsFor<Value>,
    input: [Input] extends [void] ? () => void : (payload: Input) => void,
  ) => Child;
};

export interface IOContext<Value = unknown> {
  readonly signal: AbortSignal;
  readonly value: Value;
}

export type IO<Value = unknown, Input = void> = InputSource<Input> & {
  readonly kind: "io";
  readonly run: (ctx: IOContext<Value>) => Promise<Input>;
};

export interface StateDef<Value> {
  readonly out?: readonly Renderer<Value, void>[];
  readonly io?: readonly Arrow<any, any, any, Value>[];
  readonly child?: Machine;
  readonly childInput?: (value: Value) => unknown;
}
```

- `defineState` は `io` を書いたかどうかを戻り値の型に残す（03 の overload）。
- `out` は入力を持たないレンダラーだけを受け取る（`Input = void`）。
- `io` の矢印は `InputOf` で input を取り出す。
- レンダラーと IO は同じ `InputSource` を継承し、どちらの input も矢印の `map` に同じ型で渡る（Q20）。
- 実装では `defineRenderer` は `defineIO` の wrapper。`InputSource` の生成を共通化し、レンダラーは表示と同期 input を足す（Q24）。
- `IO<Value, Input>` の `Value` は `run` に渡す状態値の型。`IOContext<Value>` の `value` に入る（Q23）。
- `IO` の `Value` が状態の `Value` に代入可能かは、`defineArrow` の IO source overload で検査する。
- `defineState<Value>` の `io` では、矢印の `map` の第2引数が `Value` として文脈的に型付けられる。
- 状態の値がレンダラーの props を満たすかを、`out` の代入時に検査する。
- `$Child` は状態の値に含めない。`PropsFor` が自動で足す。

```ts
export type InputOf<S> =
  S extends Machine<any> ? DoneOf<S> :
  S extends Renderer<any, infer Input> ? Input :
  S extends IO<any, infer Input> ? Input :
  never;
```

## 終端状態と子の完了

```ts
export type TerminalStateName<States> = {
  [K in keyof States & string]: States[K] extends { io: readonly Arrow<any, any, any, any>[] }
    ? never
    : K;
}[keyof States & string];

export type DoneOf<M> = M extends Machine<infer Def>
  ? {
      [K in TerminalStateName<Def["states"]>]: {
        state: K;
        value: StateValue<Def["states"][K]>;
      };
    }[TerminalStateName<Def["states"]>]
  : never;

export type InitialValueOf<M> = M extends Machine<infer Def>
  ? Def["initial"] extends { state: infer K extends keyof Def["states"] }
    ? StateValue<Def["states"][K]>
    : never
  : never;
```

```tsx
defineArrow(fetchMachine, (done) =>
  done.state === "success"
    ? { state: "done", value: { data: done.value.data } }
    : { state: "failed", value: { status: done.value.status } },
);
```

- `done` は `DoneOf<M>`。`state` で分岐すると `value` が絞られる。
- 子が終端状態を持たない場合、`DoneOf<M>` は `never` になり、矢印を書けない。

## 追加で検査したいこと

- 子マシンを source にする矢印は、その状態の `child` と同じマシンでなければならない。
- `childInput` は `child` を持つ状態でだけ使える。
- `childInput` の引数は親状態の値、戻り値は `InitialValueOf<Child>` でなければならない。
- 1つの source につき矢印は1つ（Q10）。
- `io` を持たない状態が終端状態になる。
- 終端状態は `child` を持てない。
- 状態名は `states` のキーだけ。
- `out` のレンダラーの `Value` が状態の値と一致する。

子マシンの同一性は型で完全に縛るのが難しいため、
まずは `defineMachine` の引数型で子マシンの型を捕まえ、
実行時の開発モード検査も併用する。

## JSX の型

`aufi/jsx-runtime` の型として、次の名前空間を提供する。

```ts
declare global {
  namespace JSX {
    type Element = Child;
    interface ElementChildrenAttribute {
      children: {};
    }
    interface IntrinsicElements {
      div: HTMLAttributes<HTMLDivElement>;
      span: HTMLAttributes<HTMLSpanElement>;
      button: ButtonHTMLAttributes<HTMLButtonElement>;
      h1: HTMLAttributes<HTMLHeadingElement>;
      p: HTMLAttributes<HTMLParagraphElement>;
      // ...必要な要素を列挙する
    }
  }
}

interface HTMLAttributes<E extends Element> {
  children?: Child;
  key?: string | number;
  className?: string;
  class?: string;
  style?: Record<string, string | number>;
  id?: string;
  title?: string;
  onClick?: (event: MouseEvent) => void;
  onInput?: (event: InputEvent) => void;
  // ...
}
```

- `Element` は `Child`。
- 要素は列挙したものだけを許可する（v1）。
- イベントはネイティブの DOM イベント型を使う。
- `children` は `Child`。

## 一覧の表示（Q18）

型レベルの `DescribeMachine` は持たない。
マシンの一覧は `@aufi/cli` の `aufi describe` がソースを静的解析して表示する。
型は遷移の検査に専念し、表示用のメタデータ（`name` / `targets`）を持たない。

## 型エラーの見せ方

- `never` だけを出すと原因が分からない。エラー型に「何が悪いか」を持たせる。
- 例: `MachineError<"arrow", Actual, Expected>`。
- 長い union をそのまま出さず、遷移先の名前を目立たせる。

## 型テスト

- `expectTypeOf` で公開型の推論を検証する。
- コンパイルが失敗することを `@ts-expect-error` で検証する。
- 状態数が多いマシンで型チェック時間を測る。

## 実装上の難所

1. 矢印は `defineState` の時点でマシンの状態集合を知らない。
   - そのため、遷移先の検査は `defineMachine` まで遅延する。
2. `out` / `io` の型と状態値の variance。
3. 子マシンの `$Child` を値の型に合成する方法。
4. 子マシンの完了値を親の矢印へ渡す型の接続。
5. `const` ジェネリクスと再帰型の負荷。
6. JSX の要素・属性・イベント型の網羅。

## 未決

- なし。一覧は `@aufi/cli` の `aufi describe` で表示する。
