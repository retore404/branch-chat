# 技術設計ドキュメント: branch-chat-app

## Overview

**目的**: 「ブランチチャット」は、AIとの会話中に任意のメッセージから枝分かれして複数の会話を並行して進められるチャットアプリケーションを提供する。従来の直線的なチャットUIの制約を解消し、思考の分岐を自然に扱えるツリー構造の会話体験を実現する。

**ユーザー**: AIチャットを活用するユーザーが、質問の言い換え、異なるアプローチの探索、トピックの分岐を効率的に行うために使用する。

**影響**: 新規グリーンフィールドプロジェクトとして、既存の React Router v7 SPA 基盤の上に全機能を構築する。

### Goals
- ツリー構造の会話データモデルを実現し、任意メッセージからの枝分かれを可能にする
- ストリーミング対応の AI チャット機能を SPA として提供する
- IndexedDB によるローカル永続化で会話データを保持する
- 直感的なブランチナビゲーション UI を提供する

### Non-Goals
- マルチデバイス同期やクラウド保存（ローカルのみ）
- ユーザー認証・アカウント管理
- 複数 AI プロバイダーの同時対応（初期は Anthropic のみ）
- リアルタイムコラボレーション（単一ユーザー向け）
- モバイルネイティブアプリ対応

## Architecture

### Architecture Pattern & Boundary Map

**選定パターン**: コンポーネント + カスタムフック

SPA の規模に適した React 慣習に沿う構成。UI コンポーネントとビジネスロジックフックを分離し、Zustand ストアでグローバル状態を管理する。

```mermaid
graph TB
    subgraph UI Layer
        ChatPage[ChatPage]
        ConversationList[ConversationList]
        MessageList[MessageList]
        MessageInput[MessageInput]
        BranchTree[BranchTree]
        Settings[Settings]
    end

    subgraph Logic Layer
        useConversation[useConversation]
        useBranch[useBranch]
        useAIChat[useAIChat]
        useSettings[useSettings]
    end

    subgraph State Layer
        ConversationStore[ConversationStore - Zustand]
        SettingsStore[SettingsStore - Zustand]
    end

    subgraph Data Layer
        DexieDB[DexieDB - IndexedDB]
        AIService[AIService - Streaming]
    end

    ChatPage --> useConversation
    ChatPage --> useBranch
    ChatPage --> useAIChat
    MessageList --> useBranch
    MessageInput --> useAIChat
    BranchTree --> useBranch
    ConversationList --> useConversation
    Settings --> useSettings

    useConversation --> ConversationStore
    useBranch --> ConversationStore
    useAIChat --> ConversationStore
    useAIChat --> AIService
    useSettings --> SettingsStore

    ConversationStore --> DexieDB
```

**ドメイン境界**:
- **UI Layer**: 表示とユーザー操作の責務。ビジネスロジックを持たない
- **Logic Layer**: カスタムフックがストアとサービスを橋渡しし、コンポーネントに機能を提供
- **State Layer**: Zustand ストアがアプリケーション状態の唯一の情報源（Single Source of Truth）
- **Data Layer**: IndexedDB 永続化と AI API 通信を担当

### Technology Stack

| レイヤー | 技術 / バージョン | 役割 | 備考 |
|---------|------------------|------|------|
| フロントエンド | React 19 + React Router 7 | SPA フレームワーク | 既存セットアップを継続 |
| スタイリング | Tailwind CSS 4 | ユーティリティファースト CSS | 既存セットアップを継続 |
| 状態管理 | Zustand 5 + Immer | グローバル状態管理 | **新規追加** |
| 永続化 | Dexie.js 4 + dexie-react-hooks | IndexedDB ラッパー | **新規追加** |
| AI 統合 | @ai-sdk/anthropic + ai | ストリーミング AI 応答 | **新規追加** |
| Markdown | react-markdown 9 + remark-gfm + rehype-highlight | メッセージレンダリング | **新規追加** |
| ビルド | Vite 7 + TypeScript 5.9 | ビルドツール | 既存セットアップを継続 |
| リンター | Biome 2.4 | コード品質 | 既存セットアップを継続 |

> 技術選定の詳細な比較と根拠は `research.md` を参照。

## System Flows

### メッセージ送信とストリーミング応答フロー

```mermaid
sequenceDiagram
    participant U as ユーザー
    participant MI as MessageInput
    participant Hook as useAIChat
    participant Store as ConversationStore
    participant AI as AIService
    participant DB as DexieDB

    U->>MI: メッセージ入力・送信
    MI->>Hook: sendMessage(content)
    Hook->>Store: addMessage(userMessage)
    Store->>DB: messages.put(userMessage)
    Hook->>Store: addMessage(assistantPlaceholder)
    Hook->>AI: streamText(messages)
    loop ストリーミング中
        AI-->>Hook: テキストチャンク
        Hook->>Store: updateStreamingContent(chunk)
    end
    Hook->>Store: finalizeMessage(assistantMessage)
    Store->>DB: messages.put(assistantMessage)
```

### ブランチ作成フロー

```mermaid
sequenceDiagram
    participant U as ユーザー
    participant ML as MessageList
    participant Hook as useBranch
    participant Store as ConversationStore
    participant DB as DexieDB

    U->>ML: メッセージのブランチ作成ボタン押下
    ML->>Hook: createBranch(messageId)
    Hook->>Store: createBranch(messageId)
    Store->>Store: 新しいブランチ ID を生成
    Store->>Store: activePathIds を分岐点まで更新
    Store->>DB: branches.put(newBranch)
    Store-->>ML: 新ブランチに切り替え
    U->>ML: 新ブランチでメッセージ入力
```

## Requirements Traceability

| 要件 | 概要 | コンポーネント | インターフェース | フロー |
|------|------|-------------|----------------|--------|
| 1.1 | 新しい会話の作成 | ConversationList, useConversation | ConversationStore | - |
| 1.2 | メッセージ送受信 | MessageInput, MessageList, useAIChat | AIService, ConversationStore | メッセージ送信フロー |
| 1.3 | ローディング状態表示 | MessageList | ConversationStore (isStreaming) | メッセージ送信フロー |
| 1.4 | エラー表示と再送信 | MessageList, useAIChat | AIService | - |
| 1.5 | 時系列順表示 | MessageList, useBranch | ConversationStore (activePathIds) | - |
| 2.1 | ブランチ作成 | MessageList, useBranch | ConversationStore | ブランチ作成フロー |
| 2.2 | 会話履歴の引き継ぎ | useBranch | ConversationStore | ブランチ作成フロー |
| 2.3 | 独立した会話の進行 | useAIChat, useBranch | ConversationStore, AIService | - |
| 2.4 | 複数ブランチの作成 | useBranch | ConversationStore | - |
| 2.5 | 分岐元の視覚的識別 | MessageList | ConversationStore | - |
| 3.1 | ツリー構造の可視化 | BranchTree | ConversationStore | - |
| 3.2 | ブランチ選択と表示 | BranchTree, useBranch | ConversationStore | - |
| 3.3 | アクティブブランチの区別 | BranchTree | ConversationStore (activeBranchId) | - |
| 3.4 | ブランチインジケーター | MessageList | ConversationStore | - |
| 4.1 | ローカル永続化 | DexieDB, ConversationStore | DexieDB | - |
| 4.2 | 会話一覧表示 | ConversationList, useConversation | DexieDB | - |
| 4.3 | 会話の復元 | useConversation | DexieDB, ConversationStore | - |
| 4.4 | 会話の削除 | useConversation | DexieDB, ConversationStore | - |
| 4.5 | タイトル設定 | ConversationList, useConversation | ConversationStore | - |
| 5.1 | AI API 応答取得 | AIService | AIService | メッセージ送信フロー |
| 5.2 | ブランチコンテキスト送信 | useAIChat, useBranch | AIService, ConversationStore | メッセージ送信フロー |
| 5.3 | ストリーミング表示 | MessageList, useAIChat | AIService, ConversationStore | メッセージ送信フロー |
| 5.4 | 接続エラーとリトライ | useAIChat | AIService | - |
| 5.5 | API キー設定 | Settings, useSettings | SettingsStore | - |
| 6.1 | レスポンシブデザイン | 全 UI コンポーネント | - | - |
| 6.2 | Markdown レンダリング | MessageContent | - | - |
| 6.3 | シンタックスハイライト | MessageContent | - | - |
| 6.4 | キーボードショートカット | MessageInput | - | - |
| 6.5 | ダーク/ライトモード | ThemeProvider, useSettings | SettingsStore | - |

## Components and Interfaces

| コンポーネント | ドメイン/レイヤー | 目的 | 要件カバレッジ | 主要依存 | コントラクト |
|-------------|--------------|------|-------------|---------|-----------|
| ConversationStore | State | 会話・メッセージ・ブランチの状態管理 | 1.1-1.5, 2.1-2.5, 3.1-3.4, 4.1-4.5 | DexieDB (P0) | State |
| SettingsStore | State | アプリ設定の状態管理 | 5.5, 6.5 | - | State |
| DexieDB | Data | IndexedDB 永続化 | 4.1-4.5 | - | Service |
| AIService | Data | AI API ストリーミング通信 | 5.1-5.4 | @ai-sdk/anthropic (P0) | Service |
| ChatPage | UI | チャット画面のレイアウト | 全般 | useConversation, useBranch, useAIChat (P0) | - |
| ConversationList | UI | 会話一覧サイドバー | 1.1, 4.2, 4.4, 4.5 | useConversation (P0) | - |
| MessageList | UI | メッセージ表示エリア | 1.2-1.5, 2.1, 2.5, 3.4 | useBranch (P0) | - |
| MessageContent | UI | 個別メッセージのレンダリング | 6.2, 6.3 | react-markdown (P1) | - |
| MessageInput | UI | メッセージ入力フォーム | 1.2, 6.4 | useAIChat (P0) | - |
| BranchTree | UI | ブランチツリーナビゲーション | 3.1-3.3 | useBranch (P0) | - |
| Settings | UI | 設定画面 | 5.5, 6.5 | useSettings (P0) | - |

### State Layer

#### ConversationStore

| フィールド | 詳細 |
|-----------|------|
| 目的 | 会話、メッセージ、ブランチの全状態を一元管理する Zustand ストア |
| 要件 | 1.1-1.5, 2.1-2.5, 3.1-3.4, 4.1-4.5, 5.2 |

**責務と制約**
- アプリケーションの会話状態の唯一の情報源（SSOT）
- メッセージはフラットマップ（`Record<string, Message>`）で正規化して保持
- アクティブパス（ルートから現在のリーフまでのメッセージ ID 配列）を管理
- 全状態変更を DexieDB に自動同期

**依存**
- Outbound: DexieDB — 状態の永続化 (P0)

**コントラクト**: State [x]

##### State Management

```typescript
interface Message {
  id: string;
  conversationId: string;
  parentId: string | null;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  childBranchIds: string[];
}

interface Branch {
  id: string;
  conversationId: string;
  parentMessageId: string;
  leafMessageId: string;
  createdAt: number;
}

interface Conversation {
  id: string;
  title: string;
  rootBranchId: string;
  createdAt: number;
  updatedAt: number;
}

interface ConversationState {
  conversations: Record<string, Conversation>;
  messages: Record<string, Message>;
  branches: Record<string, Branch>;
  activeConversationId: string | null;
  activeBranchId: string | null;
  activePathIds: string[];
  isStreaming: boolean;
  streamingMessageId: string | null;
  error: string | null;
}

interface ConversationActions {
  createConversation(): string;
  deleteConversation(conversationId: string): void;
  selectConversation(conversationId: string): void;
  updateTitle(conversationId: string, title: string): void;
  addMessage(message: Message): void;
  updateStreamingContent(messageId: string, chunk: string): void;
  finalizeMessage(messageId: string, content: string): void;
  createBranch(parentMessageId: string): string;
  selectBranch(branchId: string): void;
  setError(error: string | null): void;
  loadFromDB(): Promise<void>;
}
```

- **永続化**: 全変更を Immer で処理後、DexieDB に非同期書き込み
- **一貫性**: `activePathIds` は `activeBranchId` 変更時に自動再計算
- **同時実行**: ストリーミング中は `isStreaming` フラグで重複送信を防止

**実装ノート**
- Zustand の `subscribeWithSelector` で選択的購読を有効化
- Immer ミドルウェアでネストされた状態の不変更新を簡素化
- DexieDB への書き込みは `subscribe` で状態変更を監視し非同期で実行

#### SettingsStore

| フィールド | 詳細 |
|-----------|------|
| 目的 | API キー、テーマ設定などのアプリ設定を管理 |
| 要件 | 5.5, 6.5 |

**コントラクト**: State [x]

##### State Management

```typescript
type Theme = "light" | "dark" | "system";

interface SettingsState {
  apiKey: string;
  theme: Theme;
}

interface SettingsActions {
  setApiKey(apiKey: string): void;
  setTheme(theme: Theme): void;
  loadSettings(): void;
}
```

- **永続化**: `localStorage` に保存（軽量設定データのため IndexedDB は不要）
- **セキュリティ**: API キーは `localStorage` に保存。XSS リスクを認識の上、SPA の制約として許容

### Data Layer

#### DexieDB

| フィールド | 詳細 |
|-----------|------|
| 目的 | IndexedDB を介した会話データの永続化とクエリ |
| 要件 | 4.1-4.5 |

**責務と制約**
- Dexie.js v4 を使用した IndexedDB ラッパー
- スキーマバージョニングによるマイグレーション対応
- `conversations`、`messages`、`branches` の 3 テーブル

**コントラクト**: Service [x]

##### Service Interface

```typescript
interface BranchChatDB {
  conversations: Dexie.Table<Conversation, string>;
  messages: Dexie.Table<Message, string>;
  branches: Dexie.Table<Branch, string>;
}

// スキーマ定義
// conversations: "id, updatedAt"
// messages: "id, conversationId, parentId, createdAt"
// branches: "id, conversationId, parentMessageId"
```

- 前提条件: データベースが初期化済みであること
- 不変条件: メッセージの `parentId` は同一会話内の既存メッセージ ID または `null`（ルート）

**実装ノート**
- `useLiveQuery` で会話一覧のリアクティブクエリを実現
- バルク操作（`bulkPut`、`bulkDelete`）で会話削除時のパフォーマンスを確保
- 会話削除時は `messages` と `branches` も cascade 削除

#### AIService

| フィールド | 詳細 |
|-----------|------|
| 目的 | AI API へのストリーミングリクエストと応答処理 |
| 要件 | 5.1-5.4 |

**責務と制約**
- Anthropic API へのストリーミングリクエスト送信
- AbortController によるリクエストキャンセル対応
- エラーハンドリングとリトライロジック

**依存**
- External: @ai-sdk/anthropic — AI プロバイダー (P0)

**コントラクト**: Service [x]

##### Service Interface

```typescript
interface AIStreamCallbacks {
  onChunk: (chunk: string) => void;
  onComplete: (fullText: string) => void;
  onError: (error: AIServiceError) => void;
}

interface AIServiceError {
  type: "network" | "auth" | "rate_limit" | "server" | "unknown";
  message: string;
  retryable: boolean;
}

interface AIServiceInterface {
  streamChat(
    messages: Array<{ role: "user" | "assistant"; content: string }>,
    apiKey: string,
    callbacks: AIStreamCallbacks,
    signal?: AbortSignal
  ): Promise<void>;
}
```

- 前提条件: 有効な API キーが提供されていること
- 後条件: `onComplete` または `onError` が必ず一度呼ばれること
- 不変条件: ストリーミング中は `onChunk` が順序通りに呼ばれること

**実装ノート**
- AI SDK の `streamText` と `@ai-sdk/anthropic` プロバイダーを使用
- SPA のため、API キーはクライアントサイドで使用（ユーザー入力方式）
- `dangerouslyAllowBrowser: true` の設定が必要（SDK の安全ガード回避）

### UI Layer

UI コンポーネントはプレゼンテーション層であり、ビジネスロジックを持たない。カスタムフック経由でストアにアクセスする。

#### ChatPage

| フィールド | 詳細 |
|-----------|------|
| 目的 | チャット画面全体のレイアウトと子コンポーネントの配置 |
| 要件 | 全般 |

**実装ノート**
- レスポンシブレイアウト: サイドバー（会話一覧） + メインエリア（メッセージ） + パネル（ブランチツリー）
- モバイルではサイドバーとパネルをドロワー形式で表示

#### MessageContent

| フィールド | 詳細 |
|-----------|------|
| 目的 | 個別メッセージの Markdown レンダリング |
| 要件 | 6.2, 6.3 |

**実装ノート**
- react-markdown + remark-gfm + rehype-highlight を使用
- ストリーミング中のパフォーマンス最適化: `React.memo` で完了済みメッセージをメモ化
- コードブロックにコピーボタンを追加

#### BranchTree

| フィールド | 詳細 |
|-----------|------|
| 目的 | 会話のツリー構造をビジュアルに表示し、ブランチ間のナビゲーションを提供 |
| 要件 | 3.1-3.3 |

**実装ノート**
- ツリーノードとしてメッセージの要約（先頭数文字）を表示
- アクティブブランチをハイライト表示
- ノードクリックでブランチ切り替え

## Data Models

### Domain Model

```mermaid
erDiagram
    Conversation ||--o{ Branch : has
    Conversation ||--o{ Message : contains
    Branch ||--o{ Message : traces
    Message ||--o{ Message : parent-child

    Conversation {
        string id PK
        string title
        string rootBranchId
        number createdAt
        number updatedAt
    }

    Message {
        string id PK
        string conversationId FK
        string parentId FK
        string role
        string content
        number createdAt
        string[] childBranchIds
    }

    Branch {
        string id PK
        string conversationId FK
        string parentMessageId FK
        string leafMessageId
        number createdAt
    }
```

**集約とトランザクション境界**:
- **Conversation** が集約ルート。会話の作成・削除はトランザクション単位
- **Message** は Conversation に属する。`parentId` による隣接リストでツリー構造を表現
- **Branch** はツリー内の特定パス（ルートからリーフまで）を表す。ナビゲーション用のメタデータ

**ビジネスルールと不変条件**:
- メッセージの `parentId` は同一会話内のメッセージまたは `null`（ルートメッセージ）
- 各会話には必ず 1 つの `rootBranchId` が存在する
- ブランチの `parentMessageId` は既存メッセージを参照する
- メッセージの `role` は `user` と `assistant` が交互に出現する（ルートメッセージは `user`）

### Logical Data Model

**IndexedDB テーブル構造**:

| テーブル | プライマリキー | インデックス | 用途 |
|---------|-------------|-----------|------|
| conversations | id | updatedAt | 会話一覧の降順表示 |
| messages | id | conversationId, parentId, createdAt | 会話内メッセージの取得、ツリー構築 |
| branches | id | conversationId, parentMessageId | 会話内ブランチの取得 |

**参照整合性**:
- 会話削除時は関連する messages と branches を cascade 削除
- ブランチ作成時はソースメッセージの `childBranchIds` を更新

## Error Handling

### Error Strategy
フロントエンド SPA のため、全エラーはクライアントサイドで処理する。ユーザーへの即座のフィードバックを優先する。

### Error Categories and Responses

**ユーザーエラー**:
- 空メッセージ送信 → 入力バリデーションで送信ボタンを無効化
- API キー未設定 → 設定画面への誘導メッセージ

**システムエラー**:
- AI API 接続失敗 → エラーメッセージ + リトライボタン表示。`AIServiceError.retryable` でリトライ可否を判定
- AI API レート制限 → 待機時間を表示し自動リトライ
- IndexedDB 書き込み失敗 → エラー通知（データ消失リスクの警告）

**ビジネスロジックエラー**:
- ストリーミング中の重複送信 → `isStreaming` フラグで入力を無効化
- 存在しない会話/ブランチへのアクセス → 会話一覧にリダイレクト

## Testing Strategy

### Unit Tests
- ConversationStore: 会話 CRUD、ブランチ作成、アクティブパス計算
- AIService: ストリーミングコールバック、エラーハンドリング、AbortController
- useBranch: パス計算、ブランチ切り替えロジック
- Message ツリーユーティリティ: ルートからリーフまでのパス構築

### Integration Tests
- ConversationStore + DexieDB: 状態変更の永続化と復元
- useAIChat + AIService + ConversationStore: メッセージ送信からストリーミング完了までの一連のフロー
- ブランチ作成から新ブランチでの会話継続までのフロー

### E2E Tests
- 新規会話作成 → メッセージ送信 → AI 応答受信
- メッセージからブランチ作成 → 新ブランチでメッセージ送信
- ブランチツリーでのブランチ切り替え
- 会話の保存と復元（ページリロード）
- 設定画面での API キー設定

## Security Considerations

- **API キー管理**: API キーは `localStorage` に保存。SPA の制約として、完全なセキュリティは保証できない。将来的にプロキシバックエンドの導入を検討
- **XSS 対策**: react-markdown は仮想 DOM 経由でレンダリングし `dangerouslySetInnerHTML` を使用しない。`rehype-raw` プラグインは使用しない
- **入力サニタイゼーション**: ユーザー入力は Markdown レンダリングパイプラインを経由するため、直接 DOM に挿入されない
