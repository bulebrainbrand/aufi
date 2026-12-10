# 03. API 草案

> Q1〜Q25 の回答を反映済み。未決なし。

## パッケージと import

```tsx
import {
  defineArrow,
  defineIO,
  defineMachine,
  defineRenderer,
  defineState,
} from "aufi";

import { createMachine } from "@aufi/dom";
```

- `aufi`: マシン定義、レンダラー記述子、JSX ランタイム、型。
- `@aufi/dom`: DOM レンダラーと `createMachine`。
- `@aufi/testing`: テスト用の実行器（コア完成後に追加）。
- `@aufi/cli`: `aufi describe` による静的解析。
- JSX の変換先は `aufi/jsx-runtime`（`jsxImportSource: "aufi"`）。

## エクスポート

| 名前 | パッケージ | 役割 |
| --- | --- | --- |
| `defineMachine` | `aufi` | 状態の集合と初期状態からマシンを定義する |
| `defineState` | `aufi` | 状態の値・out・io・child・childInput を定義する |
| `defineRenderer` | `aufi` | 状態の値を受け取る表示関数を定義する |
| `defineIO` | `aufi` | 状態に入ったとき動く非同期処理を定義する |
| `defineArrow` | `aufi` | 入力元から遷移先への写像を定義する |
| `aufi describe` | `@aufi/cli` | ソースを静的解析してマシンと遷移を表示する |
| `createMachine` | `@aufi/dom` | マシンを DOM に起動し、ハンドルを返す |
| `jsx` / `jsxs` / `Fragment` | `aufi/jsx-runtime` | 独自 JSX ランタイム |
| `VNode` / `Child` | `aufi` | 仮想 DOM のノード |
| `Machine` / `StateDef` / `Renderer` / `IO` / `Arrow` / `InputSource` / `InputOf` | `aufi` | 各定義と input の型 |
| `Transition` / `Snapshot` / `MachineHandle` | `aufi` / `@aufi/dom` | 遷移・状態・ハンドルの型 |

## 全体像

### counter

```tsx
import {
  defineArrow,
  defineMachine,
  defineRenderer,
  defineState,
} from "aufi";
import { createMachine } from "@aufi/dom";

const Counter = defineRenderer<{ count: number }>(({ count }, input) => (
  <button onClick={() => input()}>{count}</button>
));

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

createMachine(machine, { rendererRoot: document.getElementById("app")! });
```

### fetcher（子の完了を親で受け取る）

```tsx
import {
  defineArrow,
  defineIO,
  defineMachine,
  defineRenderer,
  defineState,
} from "aufi";
import { createMachine } from "@aufi/dom";

type FetchResult =
  | { type: "ok"; value: string }
  | { type: "err"; status: number };

const fetcher = defineIO<{ url: string }, FetchResult>(
  async ({ signal, value }) => {
    try {
      const res = await fetch(value.url, { signal });
      if (res.ok) return { type: "ok", value: await res.text() };
      return { type: "err", status: res.status };
    } catch {
      return { type: "err", status: 0 };
    }
  },
);

const fetchMachine = defineMachine({
  initial: { state: "loading", value: { url: "https://example.com" } },
  states: {
    loading: defineState<{ url: string }>({
      out: [Loading],
      io: [
        defineArrow(fetcher, (res) =>
          res.type === "ok"
            ? { state: "success", value: { data: res.value } }
            : { state: "failed", value: { status: res.status } },
        ),
      ],
    }),
    success: defineState<{ data: string }>({
      out: [SuccessResult],
    }),
    failed: defineState<{ status: number }>({
      out: [FailedResult],
    }),
  },
});

const Page = defineRenderer<{ url: string }>(({ url, $Child }) => (
  <>
    <h1>Cool Fetch Page</h1>
    <p>{url}</p>
    <$Child />
  </>
));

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
    done: defineState<{ data: string }>({ out: [SuccessResult] }),
    failed: defineState<{ status: number }>({ out: [FailedResult] }),
  },
});
```

`$Child` は状態の値に含めない。`child` を持つ状態のレンダラー props に自動で入る（Q9）。

## defineMachine

```ts
export interface MachineDef {
  readonly initial: Transition;
  readonly states: Record<string, StateDef<any>>;
}

export interface Machine<Def extends MachineDef = MachineDef> {
  readonly def: Def;
}

export type StateValue<S> =
  S extends StateDef<infer V> ? V : never;

export function defineMachine<const Def extends MachineDef>(
  def: Def & MachineCheck<Def>,
): Machine<Def>;
```

- 状態名は `states` のキー。
- `initial` は初期状態の名前と値。値の型が状態の値と合うかを型で検査する（Q4、Q13）。
- マシン名はソース上の変数名を CLI が読み取る。API では名前を渡さない。
- 実行時にも開発モードで遷移先の存在を検査する。

## defineState

```ts
export interface StateDef<Value> {
  readonly out?: readonly Renderer<Value, void>[];
  readonly io?: readonly Arrow<any, any, any, Value>[];
  readonly child?: Machine;
  readonly childInput?: (value: Value) => unknown;
}

export function defineState<Value>(
  def: StateDef<Value> & {
    readonly io: readonly Arrow<any, any, any, Value>[];
  },
): StateDef<Value> & {
  readonly io: readonly Arrow<any, any, any, Value>[];
};

export function defineState<Value>(
  def: StateDef<Value> & { readonly io?: undefined },
): StateDef<Value> & { readonly io?: undefined };
```

- `out` は描画するレンダラーの一覧。値が props として渡る。
- `io` は入力元と矢印の一覧。レンダラー、IO、子マシンを source にできる（Q3、Q9）。
- `child` を指定すると、props に `$Child` が自動で入る。
- `childInput` は子の初期値を作る関数。親の現在値を引数に取り、子の `initial.state` の値になる。省略時は子の `initial.value`。
- `childInput` の戻り値が子の初期状態の値と合うかは `defineMachine` で型検査する。
- `io` を省略した状態は終端状態。遷移を受け付けず、子なら親に完了を通知する。
- 終端状態は `out` を持てるが、`child` は持てない（開発時に検査）。
- `io` を書くなら1つ以上の矢印を置く。空配列は使わない。
- 2つの overload は、`io` を書いたかどうかを戻り値の型に残し、終端状態の型を正確にするため。
- `Value` は状態の値の型。`void` も許す。
- 状態の初期値はここには置かない（Q4）。

## defineRenderer

```ts
/** マシンへの input を生む source。IO と Renderer の共通部分。 */
export interface InputSource<Input = void> {
  readonly kind: "renderer" | "io";
}

export type Child =
  | VNode
  | string
  | number
  | null
  | undefined
  | boolean
  | Child[];

export type ChildView = (props: Record<string, never>) => Child;

export interface ChildProps {
  readonly $Child: ChildView;
}

export type PropsFor<Value> =
  [Value] extends [void] ? ChildProps : Value & ChildProps;

export type Renderer<Value, Input = void> = InputSource<Input> & {
  readonly kind: "renderer";
  readonly render: (
    props: PropsFor<Value>,
    input: [Input] extends [void] ? () => void : (payload: Input) => void,
  ) => Child;
};

export function defineRenderer<Value, Input = void>(
  render: Renderer<Value, Input>["render"],
): Renderer<Value, Input>;
```

- `Value` は状態の値。状態の値はそのまま props として渡る。
- `Input` は `input(payload)` で送る値。省略すると引数なしの `input()` になる。
- `$Child` は常に props に存在する。子マシンがない状態では何も描画しない。
- レンダラーは React コンポーネントではなく記述子を返す。描画は DOM ランタイムが行う。
- `defineRenderer` は `defineIO` の wrapper として実装する。source の生成・ライフサイクルは `defineIO` に寄せ、`defineRenderer` は同期 input の emitter と `render` を足す（Q24）。
- 表示されながら同期の input を生む source であり、`input(payload)` の payload は IO の結果と同じ「マシンへの input」として矢印に渡る（Q20）。
- レンダラーは `name` を持たない。ログは from / to のみを出す。

### Page と $Child

```tsx
const Page = defineRenderer<{}>(({ $Child }) => (
  <>
    <h1>Cool Fetch Page</h1>
    <$Child />
  </>
));
```

状態の値に `$Child` を書く必要はない。
同じ状態で `$Child` を描画できるのは1つの renderer だけ。複数の renderer が描画しようとしたら実行時エラーになる（Q25）。

## defineIO

```ts
export interface IOContext<Value = unknown> {
  readonly signal: AbortSignal;
  readonly value: Value;
}

export type IO<Value = unknown, Input = void> = InputSource<Input> & {
  readonly kind: "io";
  readonly run: (ctx: IOContext<Value>) => Promise<Input>;
};

export function defineIO<Value = unknown, Input = void>(
  run: (ctx: IOContext<Value>) => Promise<Input>,
): IO<Value, Input>;
```

- 状態の入場時に実行される。
- `ctx.signal` は状態の退場で abort される。
- `ctx.value` は入場時点の状態の値。IO は値を読めるが、書き換えない。
- `IO<Value, Input>` の `Value` は `ctx.value` の型。`defineIO<{ url: string }, FetchResult>` のように指定する。
- `Value` を省略すると `unknown` になる。状態の値を使わない IO は `defineIO<unknown, FetchResult>` のように `Value` に `unknown` を置く。
- `defineState<Value>` の `io` に置くとき、IO の `Value` が状態の `Value` と互換かは `defineArrow` の IO overload で型検査する。
- `run` の戻り値がマシンへの input になる。IO は input を引数に取らない（結果だけを返す）。
- 失敗は reject ではなく Result で返すことを推奨する（Q8）。

## defineArrow

```ts
export interface Transition<State extends string = string, Value = unknown> {
  readonly state: State;
  readonly value: Value;
}

export type InputOf<S> =
  S extends Machine<any> ? DoneOf<S> :
  S extends Renderer<any, infer Input> ? Input :
  S extends IO<any, infer Input> ? Input :
  never;

export interface Arrow<
  S = Renderer<any, any> | IO<any, any> | Machine,
  Target extends string = string,
  Value = unknown,
  Current = unknown,
> {
  readonly source: S;
  readonly map: (
    input: InputOf<S>,
    current: Current,
  ) => Transition<Target, Value>;
}

export function defineArrow<
  M extends Machine,
  Target extends string,
  Value,
  Current = unknown,
>(
  source: M,
  map: (done: DoneOf<M>, current: Current) => Transition<Target, Value>,
): Arrow<M, Target, Value, Current>;

export function defineArrow<
  IOValue,
  Input,
  Target extends string,
  Value,
  Current extends IOValue = IOValue,
>(
  source: IO<IOValue, Input>,
  map: (input: Input, current: Current) => Transition<Target, Value>,
): Arrow<IO<IOValue, Input>, Target, Value, Current>;

export function defineArrow<
  S extends Renderer<any, any>,
  Target extends string,
  Value,
  Current = unknown,
>(
  source: S,
  map: (input: InputOf<S>, current: Current) => Transition<Target, Value>,
): Arrow<S, Target, Value, Current>;
```

- source がレンダラーなら input は `Input`。
- source が IO なら input は `Input`（IO の結果）。IO の `Value` が状態の `Value` に代入可能かを型検査する。
- source が子マシンなら input は `DoneOf<M>`。
- 第2引数 `current` は、矢印が発火した時点の状態の値。`defineState<Value>` の中では `Value` として文脈的に型付けられる。
- `current` は遷移を適用する前の値。自己遷移でも同じ。
- `map` は同期関数。Promise は返さない。
- 遷移先の名前と値の整合は `defineMachine` の段階で検査する（Q13）。
- 1つの source につき矢印は1つ（Q10）。

## 子マシンの完了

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
```

終端状態に入ると、子は遷移の受付を止め、親に `{ state, value }` を1回通知する。
親の状態に子マシンを source とする矢印があれば、その `map` が呼ばれる。
子の初期値は `childInput` で渡す（Q19）。
1つの状態に複数の子は置かない（Q11）。

## JSX ランタイム

`aufi/jsx-runtime` が次を提供する。

```ts
export const Fragment: unique symbol;

export function jsx(
  type: VNode["type"],
  props: Record<string, unknown> | null,
  key?: string | number,
): VNode;

export function jsxs(
  type: VNode["type"],
  props: Record<string, unknown> | null,
  key?: string | number,
): VNode;
```

利用側の `tsconfig` で `"jsxImportSource": "aufi"` を指定する。
DOM の描画は `05-dom.md` を参照。

## createMachine

```ts
import type { Machine } from "aufi";

export interface TransitionLog {
  readonly from: string;
  readonly to: string;
}

export interface CreateMachineOptions {
  readonly rendererRoot: Element;
  readonly onError?: (error: unknown) => void;
  readonly onTransition?: (log: TransitionLog) => void;
}

export type SnapshotOf<M extends Machine> =
  M extends Machine<infer Def>
    ? { state: keyof Def["states"] & string; value: unknown }
    : never;

export interface MachineHandle<M extends Machine = Machine> {
  getSnapshot(): SnapshotOf<M>;
  subscribe(listener: () => void): () => void;
  stop(): void;
}

export function createMachine<M extends Machine>(
  machine: M,
  options: CreateMachineOptions,
): MachineHandle<M>;
```

- `onError` は IO の未処理 reject だけを受け取る。
- `onTransition` は遷移が適用されるたびに呼ばれる（自己遷移を含む）。
- レンダラーと `map` の例外は捕捉しない（Q8b の C）。呼び出し元へ伝播する。
- `rendererRoot` の中身は起動時に空にする（仮）。
- `stop()` は DOM のアンマウントと全 IO の中断を行う。

## CLI: aufi describe

`@aufi/cli` が `aufi` コマンドを提供する。
マシンは実行せず、`tsrs` の型情報を使ってソースを静的解析する（Q18）。

```bash
aufi describe src/machine.ts
aufi describe src/machine.ts --project tsconfig.json --json
```

- `tsrs/sync` で tsconfig を開き、`Program` と `Checker` を得る。
- `tsrs/ast` で `defineMachine` / `defineState` / `defineArrow` の呼び出しを走査する。
- 変数名から machine / renderer / IO の表示名を得る。API に `name` は渡さない。
- 矢印の遷移先は、`map` の戻り値の `state` の文字列 union から取り出す。
- `out` / `io` / `child` を状態ごとに表示する。
- `io` を持たない状態は `(terminal)` と表示する。
- 解析できない遷移先は `?` と警告にする。
- `--project` は使う tsconfig を明示する。省略時は対象ファイルに近い tsconfig を探す。
- `--json` は同じ内容を構造化して返す。

```text
$ aufi describe examples/fetcher/src/machine.ts

fetchMachine (examples/fetcher/src/machine.ts:15)
  initial: loading
  loading
    out: Loading
    io:
      fetcher -> success | failed
  success (terminal)
    out: SuccessResult
  failed (terminal)
    out: FailedResult

machine (examples/fetcher/src/machine.ts:39)
  initial: main
  main
    out: Page
    child: fetchMachine
    io:
      fetchMachine -> done | failed
  done (terminal)
    out: SuccessResult
  failed (terminal)
    out: FailedResult
```

実行時の遷移は `createMachine` の `onTransition` で記録する。

```ts
createMachine(machine, {
  rendererRoot: root,
  onTransition: (log) => console.log(log.from, "->", log.to),
});
```

## v1 に入れない API

- 外部からのイベント送信（`handle.send`）
- ガード（条件付き遷移）
- 遅延・タイムアウト
- 遷移の永続化・復元
- SSR 用の hydrate
- インスペクタ / devtools
- テスト用シミュレータ（`@aufi/testing` で後から追加）

## 未決

なし。
