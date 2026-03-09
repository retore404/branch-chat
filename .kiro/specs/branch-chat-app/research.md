# リサーチ & 設計決定ログ

## サマリー
- **フィーチャー**: `branch-chat-app`
- **ディスカバリー範囲**: 新規フィーチャー（グリーンフィールド）
- **主要な発見**:
  - 会話ツリーのデータモデルとして隣接リスト（`parentId`）パターンが最適
  - Dexie.js v4 の `useLiveQuery` がリアクティブな IndexedDB 永続化に適合
  - Vercel AI SDK v5+ のカスタムトランスポートにより、バックエンドなし SPA でもストリーミングが可能

## リサーチログ

### ツリー構造の会話データモデル
- **背景**: 会話の枝分かれを実現するためのデータ構造選定
- **調査先**: ChatGPT の内部モデル、CTK (Conversation Toolkit)、Vercel AI SDK Issue #2929
- **発見**:
  - 隣接リスト（各メッセージに `parentId`）が最もシンプルかつ書き込み効率が良い
  - ネストセットは読み取り効率が高いが挿入コストが大きくチャットアプリには不適
  - マテリアライズドパスは文字列解析が必要で構造変更時にコストがかかる
  - ChatGPT も再生成・編集時に同じ `parentId` を持つ兄弟ノードを生成するモデルを採用
- **設計への影響**: メッセージをフラットマップ（`Record<string, Message>`）で保持し、`parentId` で親子関係を表現。アクティブパスを別途管理する

### IndexedDB 永続化ライブラリ
- **背景**: SPA でのローカルデータ永続化手段の選定
- **調査先**: Dexie.js 公式、idb、RxDB、LogRocket ガイド
- **発見**:
  - Dexie.js v4: `useLiveQuery` フックでリアクティブクエリ、スキーマバージョニング、バルク操作対応（~30KB）
  - idb: 最軽量（~1.2KB）だがリアクティブフックなし、ボイラープレート多い
  - RxDB: マルチデバイス同期には強いが本プロジェクトにはオーバースペック
- **設計への影響**: Dexie.js v4 + dexie-react-hooks を採用。`conversationId`、`parentId`、`createdAt` にインデックスを設定

### AI ストリーミング
- **背景**: ブラウザ SPA からの AI API ストリーミング手法
- **調査先**: Vercel AI SDK v5/v6 ドキュメント、GitHub Issue #5140
- **発見**:
  - AI SDK v5+ でカスタムトランスポートが導入され、サーバー API ルートなしで直接 LLM プロバイダーに接続可能
  - `useChat()` フックがストリーム状態管理、メッセージ履歴、SSE 処理を内蔵
  - ただしブラウザから直接 API を呼ぶ場合、API キーがクライアントに露出する問題がある
  - プロキシバックエンドまたはユーザー提供 API キー方式で対応可能
- **設計への影響**: AI SDK の `useChat` はツリー構造の会話履歴に未対応（Issue #2929）。カスタムトランスポート + Zustand ストアで独自のストリーミング管理を構築する必要がある

### React 状態管理
- **背景**: ツリー構造の会話状態を効率的に管理する手法
- **調査先**: Zustand、Jotai、React Context の比較記事
- **発見**:
  - Zustand: セレクタベース購読で部分再レンダリング、Immer ミドルウェアで不変更新が容易（~1KB）
  - Jotai: アトム単位の細粒度リアクティビティだがツリー横断操作の調整が困難
  - React Context: 状態変更時に全コンシューマーが再レンダリングされストリーミング時に非効率
- **設計への影響**: Zustand + Immer を採用。メッセージをフラットマップで正規化し、アクティブパス配列で現在のブランチを管理

### Markdown レンダリング
- **背景**: チャットメッセージの Markdown 表示
- **調査先**: react-markdown、rehype-highlight、AI SDK クックブック
- **発見**:
  - react-markdown v9 が仮想 DOM 経由で安全にレンダリング（`dangerouslySetInnerHTML` 不使用）
  - remark-gfm で GFM（テーブル、タスクリスト）対応
  - rehype-highlight で highlight.js によるシンタックスハイライト
  - ストリーミング時のパフォーマンス問題：トークンごとの再レンダリングでメモ化が必要
- **設計への影響**: react-markdown + remark-gfm + rehype-highlight を採用。ストリーミング中はブロック単位のメモ化戦略を適用

## アーキテクチャパターン評価

| オプション | 説明 | 強み | リスク・制約 | 備考 |
|-----------|------|------|-------------|------|
| Feature-Sliced Architecture | 機能ごとにスライスし、各スライスが独立したドメインを持つ | 機能追加時のスケーラビリティ、並行開発に適する | 初期セットアップのオーバーヘッド | SPA の規模に対してはやや過剰 |
| コンポーネント + カスタムフック | UI コンポーネントとロジックフックを分離、フラットな構造 | シンプル、React の慣習に沿う、小〜中規模に最適 | 大規模化時にディレクトリ肥大化 | 現在のプロジェクト規模に最適 |
| Clean Architecture (レイヤード) | データ層・ドメイン層・プレゼンテーション層の分離 | 関心の分離が明確 | SPA にはオーバーエンジニアリング | バックエンドがある場合に有効 |

## 設計決定

### 決定: コンポーネント + カスタムフックアーキテクチャの採用
- **背景**: SPA フロントエンドのアーキテクチャパターン選定
- **検討した選択肢**:
  1. Feature-Sliced Architecture — 機能スライス単位の分離
  2. コンポーネント + カスタムフック — UI とロジックの分離
  3. Clean Architecture — レイヤード分離
- **選定**: コンポーネント + カスタムフック
- **理由**: プロジェクトの規模（単一フィーチャー SPA）に最も適合し、React の慣習に沿った理解しやすい構造
- **トレードオフ**: 大規模化時にはリファクタリングが必要になる可能性があるが、現段階では最小限の複雑さが優先

### 決定: Zustand によるツリー状態管理
- **背景**: ツリー構造の会話データの状態管理
- **検討した選択肢**:
  1. Zustand + Immer — セレクタベースの購読
  2. Jotai — アトムベースの細粒度リアクティビティ
  3. React Context — 組み込みの状態共有
- **選定**: Zustand + Immer
- **理由**: ツリー構造はグラフ的な相互接続状態であり、Zustand の集中型ストア + セレクタ購読が効率的。Immer で不変更新の複雑さを軽減
- **トレードオフ**: 外部依存が増えるが、ストリーミング時のパフォーマンス利点が上回る

### 決定: AI SDK を使用せず独自ストリーミング実装
- **背景**: AI ストリーミングの実装方式
- **検討した選択肢**:
  1. Vercel AI SDK `useChat()` — 既成のストリーミングフック
  2. 独自 fetch + ReadableStream — 手動ストリーム処理
  3. AI SDK コア (`streamText`) + カスタム統合 — SDK のストリーミングユーティリティのみ活用
- **選定**: 選択肢 3（AI SDK コア + カスタム統合）
- **理由**: `useChat()` はツリー構造の会話履歴に未対応。SDK のストリーミングユーティリティ（`streamText`、プロバイダー抽象化）は活用しつつ、状態管理は Zustand ストアと統合
- **トレードオフ**: `useChat()` より実装量が多いが、ツリー構造への完全な対応が可能
- **フォローアップ**: AI SDK のカスタムトランスポートの SPA 互換性を実装時に検証

### 決定: Dexie.js による IndexedDB 永続化
- **背景**: 会話データのローカル永続化
- **検討した選択肢**:
  1. Dexie.js v4 — リアクティブフック付き IndexedDB ラッパー
  2. idb — 軽量 IndexedDB ラッパー
  3. localStorage + JSON — 最もシンプル
- **選定**: Dexie.js v4
- **理由**: `useLiveQuery` によるリアクティブクエリ、スキーマバージョニング、バルク操作対応。会話データは構造化されており localStorage の 5MB 制限では不十分
- **トレードオフ**: idb より重い（~30KB）が、リアクティブ機能とクエリ API の利便性が上回る

## リスクと緩和策
- **API キーの露出**: SPA からの直接 API 呼び出しではキーがクライアントに露出する → ユーザー入力方式（セッション内メモリ保持）で対応。将来的にプロキシバックエンド追加を検討
- **ストリーミング時のパフォーマンス**: トークンごとの状態更新による再レンダリング → Zustand セレクタ + React.memo + Markdown ブロック単位メモ化で最適化
- **IndexedDB ストレージ制限**: ブラウザごとに制限が異なる → 古い会話の自動削除やエクスポート機能を将来的に検討
- **AI SDK ツリー対応の不足**: `useChat` がツリー構造に未対応 → 独自統合で対応するが、SDK のアップデートを追跡

## 参考文献
- [Conversation Tree Architecture](https://the-conversation-tree.vercel.app/)
- [CTK: Conversation Toolkit](https://metafunctor.com/post/2025-10-ctk/)
- [Vercel AI SDK ドキュメント](https://ai-sdk.dev/docs/introduction)
- [Vercel AI SDK Issue #2929 - Tree chat history](https://github.com/vercel/ai/issues/2929)
- [Dexie.js 公式](https://dexie.org/)
- [Zustand GitHub](https://github.com/pmndrs/zustand)
- [react-markdown GitHub](https://github.com/remarkjs/react-markdown)
- [AI SDK Markdown メモ化クックブック](https://ai-sdk.dev/cookbook/next/markdown-chatbot-with-memoization)
