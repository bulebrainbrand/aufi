# 07. パッケージ構成と配布

> Q12 の C に、Q18 の `@aufi/cli` を加えた4パッケージ構成。

## 現状

- `packages/core` のパッケージ名は `aufi`。`src/index.ts` はプレースホルダ。
- ルートの `package.json` は `private` で名前が `@aufi/core`。実際のパッケージ名と一致していない。
- `pnpm-workspace.yaml` は `packages/*` のみ。`examples/*` はワークスペース外。
- `examples` は `aufi` を import しているが、解決設定がない。
- examples を起動する scripts がない。
- JSX の変換先が React のまま。

## パッケージ構成

```text
packages/
├─ core/       aufi
│  ├─ src/index.ts
│  ├─ src/jsx-runtime.ts
│  ├─ src/jsx-dev-runtime.ts
│  ├─ src/machine/
│  └─ src/types/
├─ dom/        @aufi/dom
│  └─ src/index.ts
├─ testing/    @aufi/testing
│  └─ src/index.ts
└─ cli/        @aufi/cli
   ├─ src/cli.ts
   └─ src/describe.ts
```

### `aufi`（コア）

- `defineMachine` / `defineState` / `defineRenderer` / `defineIO` / `defineArrow`
- `VNode` / `Child` と JSX ランタイム
- 状態機械の型と実行器（DOM 非依存）
- 実行時依存なし

JSX ランタイムをコアに置く理由は、`defineRenderer` が返す表示ツリーの型を
DOM パッケージに依存させないため。DOM の実装だけを `@aufi/dom` に分ける。

### `@aufi/dom`

- `createMachine`
- 仮想 DOM の差分更新
- イベント、属性、`$Child` の DOM コンテナ
- `aufi` に依存する（`workspace:*`）

### `@aufi/testing`

- DOM なしでマシンを起動し、遷移を検証する。
- v1 のコア完成後に追加する（Q11）。
- 想定 API:

```ts
import { createTestMachine } from "@aufi/testing";

const test = createTestMachine(machine);
test.start();
test.input(Counter, { newCount: 1 });
test.expectState("main", { count: 1 });
```

- `aufi` に依存する。

### `@aufi/cli`

- `aufi describe <file...>` を提供する。
- `tsrs` の同期 API で tsconfig を開き、AST と型情報からソースを静的解析する。
- TypeScript 5 の `createProgram` ではなく、`tsrs/sync` の `Snapshot` / `Program` / `Checker` を使う。
- マシンは実行しない。
- `tsrs` に依存する。Node 20.16 以上を要求する。
- `tsrs` は RC のためバージョンを固定し、更新は CLI のテストで確認する。

## package.json

### コア

```json
{
  "name": "aufi",
  "version": "0.0.1",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./jsx-runtime": {
      "types": "./dist/jsx-runtime.d.ts",
      "import": "./dist/jsx-runtime.js"
    },
    "./jsx-dev-runtime": {
      "types": "./dist/jsx-dev-runtime.d.ts",
      "import": "./dist/jsx-dev-runtime.js"
    }
  },
  "sideEffects": false,
  "files": ["dist"]
}
```

### DOM

```json
{
  "name": "@aufi/dom",
  "version": "0.0.1",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "dependencies": {
    "aufi": "workspace:*"
  },
  "sideEffects": false,
  "files": ["dist"]
}
```

### テスト

```json
{
  "name": "@aufi/testing",
  "version": "0.0.1",
  "type": "module",
  "dependencies": {
    "aufi": "workspace:*"
  }
}
```

### CLI

```json
{
  "name": "@aufi/cli",
  "version": "0.0.1",
  "type": "module",
  "bin": {
    "aufi": "./dist/cli.js"
  },
  "dependencies": {
    "tsrs": "7.1.0-rc.1"
  },
  "engines": {
    "node": ">=20.16.0"
  },
  "sideEffects": false,
  "files": ["dist"]
}
```

## examples の扱い

- `examples/*` を pnpm のワークスペースに含める。
- 各 example の依存に `"aufi": "workspace:*"` と `"@aufi/dom": "workspace:*"` を入れる。
- `@aufi/cli` は開発用の devDependency に入れる。
- import は次の形にする。

```tsx
import { defineMachine, defineState } from "aufi";
import { createMachine } from "@aufi/dom";
```

- `tsconfig` に次を入れる。

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "aufi"
  }
}
```

- ルートの Vite 設定で `aufi` と `@aufi/dom` を `src` に alias し、ビルドなしで examples を動かせるようにする。

## ビルド

- `vite-plus` の `pack` をパッケージごとに使う。
- target は ES2022。
- 出力は `dist/index.js`、`dist/jsx-runtime.js`、それぞれの `.d.ts`、ソースマップ。
- `@aufi/dom` と `@aufi/testing` は `aufi` を external にする。
- `@aufi/cli` は `tsrs` を external にする。

## バージョンと公開

- `0.x` の間は破壊的変更を許容する。
- 4パッケージを同じバージョンで公開する。
- ライセンスは MIT（LICENSE に一致）。
- npm に public で公開する。
- `aufi` / `@aufi/dom` / `@aufi/testing` / `@aufi/cli` の名前が利用可能かは公開前に確認する。

## 未決

- なし。
