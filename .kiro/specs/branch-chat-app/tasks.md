# Implementation Plan

- [x] 1. プロジェクトセットアップと依存関係のインストール
- [x] 1.1 新規依存パッケージを追加し、TypeScript の型定義とドメインモデルを定義する
  - Zustand、Immer、Dexie.js、dexie-react-hooks、react-markdown、remark-gfm、rehype-highlight、ai、@ai-sdk/anthropic をインストールする
  - design.md の Data Models に基づき、Message、Branch、Conversation の型定義を作成する
  - ConversationState、ConversationActions、SettingsState、SettingsActions のインターフェースを定義する
  - AIStreamCallbacks、AIServiceError、AIServiceInterface の型定義を作成する
  - ID 生成ユーティリティ（crypto.randomUUID ベース）を作成する
  - _Requirements: 1.1, 2.1, 4.1, 5.1_

- [x] 2. データ永続化レイヤーの構築
- [x] 2.1 Dexie.js を使用して IndexedDB データベースを定義し、conversations、messages、branches の 3 テーブルを作成する
  - design.md の Logical Data Model に従い、各テーブルのプライマリキーとインデックスを設定する
  - スキーマバージョン 1 を定義する
  - データベースインスタンスをエクスポートし、アプリ全体で共有できるようにする
  - _Requirements: 4.1_

- [ ] 3. 状態管理ストアの構築
- [x] 3.1 Zustand + Immer で ConversationStore を作成し、会話・メッセージ・ブランチの CRUD 操作を実装する
  - createConversation: 新しい会話とルートブランチを作成し、アクティブ会話として設定する
  - deleteConversation: 会話と関連する全メッセージ・ブランチを DexieDB から cascade 削除する
  - selectConversation: 指定会話をアクティブにし、DexieDB から全メッセージとブランチを読み込み、ルートブランチのアクティブパスを計算する
  - updateTitle: 会話のタイトルを更新し DexieDB に永続化する
  - _Requirements: 1.1, 4.1, 4.3, 4.4, 4.5_
  - _Contracts: ConversationStore State_

- [x] 3.2 ConversationStore にメッセージ操作とストリーミング状態管理を追加する
  - addMessage: メッセージをストアに追加し、アクティブブランチの leafMessageId を更新し、activePathIds に追加し、DexieDB に永続化する
  - updateStreamingContent: ストリーミング中のメッセージ内容をインメモリで逐次更新する（DexieDB への書き込みは行わない）
  - finalizeMessage: ストリーミング完了時にメッセージを確定し DexieDB に永続化する。isStreaming フラグを false に設定する
  - setError: エラー状態を設定・クリアする
  - _Requirements: 1.2, 1.3, 1.5, 5.3_
  - _Contracts: ConversationStore State_

- [ ] 3.3 ConversationStore にブランチ操作を追加する
  - createBranch: 指定メッセージを分岐点として新しいブランチを作成し、ソースメッセージの childBranchIds を更新し、DexieDB に永続化し、新ブランチをアクティブにする
  - selectBranch: 指定ブランチをアクティブにし、ルートからリーフまでの activePathIds を再計算する（リーフから parentId を辿る逆走査アルゴリズム）
  - loadFromDB: アプリ起動時に DexieDB から全会話を読み込み、最新の会話を選択状態にする
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 4.3_
  - _Contracts: ConversationStore State_

- [ ] 3.4 (P) Zustand で SettingsStore を作成し、API キーとテーマ設定を localStorage で永続化する
  - setApiKey: API キーを保存し localStorage に書き込む
  - setTheme: テーマ設定を保存し localStorage に書き込み、HTML の class 属性を更新する
  - loadSettings: アプリ起動時に localStorage から設定を復元する
  - system テーマの場合は prefers-color-scheme メディアクエリに追従する
  - _Requirements: 5.5, 6.5_
  - _Contracts: SettingsStore State_

- [ ] 4. AI ストリーミングサービスの構築
- [ ] 4.1 AI SDK を使用して AIService を実装し、Anthropic API へのストリーミングチャットリクエストを処理する
  - streamChat メソッドを実装: メッセージ配列と API キーを受け取り、streamText でストリーミングを開始する
  - onChunk、onComplete、onError コールバックを通じて呼び出し元に結果を返す
  - AbortSignal によるリクエストキャンセルに対応する
  - エラーを AIServiceError 型に変換し、ネットワークエラー・認証エラー・レート制限・サーバーエラーを分類する
  - retryable フラグを適切に設定する（ネットワーク・サーバーエラーは retryable、認証エラーは non-retryable）
  - CORS 制約の検証: ブラウザから直接呼び出せない場合、Vite dev server の proxy 設定をフォールバックとして用意する
  - _Requirements: 5.1, 5.2, 5.4_
  - _Contracts: AIService Service Interface_

- [ ] 5. 基本チャット UI の構築
- [ ] 5.1 ChatPage コンポーネントを作成し、サイドバー・メインエリア・パネルの 3 カラムレスポンシブレイアウトを構築する
  - デスクトップ: 左サイドバー（会話一覧） + 中央メインエリア（メッセージ） + 右パネル（ブランチツリー）
  - モバイル: メインエリアのみ表示し、サイドバーとパネルはハンバーガーメニューからドロワーで開閉する
  - React Router のルート設定を更新し、ChatPage をメインルートとして登録する
  - アプリ起動時に loadFromDB と loadSettings を呼び出して初期状態を復元する
  - _Requirements: 6.1_

- [ ] 5.2 MessageInput コンポーネントを作成し、メッセージ入力と送信機能を実装する
  - テキストエリアで Enter キー押下時に送信、Shift+Enter で改行する
  - 空メッセージの場合は送信ボタンを無効化する
  - ストリーミング中（isStreaming が true）は入力と送信を無効化する
  - API キー未設定時は設定画面への誘導メッセージを表示する
  - 送信時に useAIChat フックを呼び出す
  - _Requirements: 1.2, 6.4_

- [ ] 5.3 useAIChat カスタムフックを作成し、メッセージ送信から AI 応答受信までの一連のフローを統合する
  - sendMessage 関数: ユーザーメッセージをストアに追加し、アシスタントのプレースホルダーメッセージを作成し、現在のブランチの会話履歴（activePathIds のメッセージ群）を AI コンテキストとして組み立て、AIService.streamChat を呼び出す
  - ストリーミング中はチャンクごとに updateStreamingContent でストア更新する
  - 完了時に finalizeMessage でメッセージを確定する
  - エラー時にストアのエラー状態を設定し、プレースホルダーメッセージを削除する
  - retryLastMessage 関数: 最後の失敗したメッセージを再送信する
  - _Requirements: 1.2, 1.3, 1.4, 5.1, 5.2, 5.3_

- [ ] 5.4 MessageList コンポーネントを作成し、アクティブブランチのメッセージを時系列順に表示する
  - activePathIds に基づいてメッセージをストアから取得し順序通りに表示する
  - ユーザーメッセージとアシスタントメッセージを視覚的に区別する（背景色、アイコン、配置）
  - ストリーミング中のメッセージにはローディングインジケーター（タイピングアニメーション）を表示する
  - エラー状態のメッセージにはエラーメッセージとリトライボタンを表示する
  - 新しいメッセージが追加されたら自動スクロールする
  - _Requirements: 1.2, 1.3, 1.4, 1.5_

- [ ] 5.5 (P) MessageContent コンポーネントを作成し、Markdown レンダリングとシンタックスハイライトを実装する
  - react-markdown + remark-gfm で GFM（テーブル、タスクリスト、取り消し線）をレンダリングする
  - rehype-highlight でコードブロックにシンタックスハイライトを適用する
  - コードブロックにコピーボタンを追加する
  - 完了済みメッセージは React.memo でメモ化し、ストリーミング中の再レンダリングを最小化する
  - highlight.js のテーマ CSS をダーク/ライトモードに対応させる
  - _Requirements: 6.2, 6.3_

- [ ] 6. ブランチ機能の構築
- [ ] 6.1 useBranch カスタムフックを作成し、ブランチ操作のロジックを UI コンポーネントに提供する
  - createBranch: 指定メッセージ ID を受け取り、ConversationStore の createBranch を呼び出す
  - selectBranch: ブランチ ID を受け取り、ConversationStore の selectBranch を呼び出す
  - 現在のアクティブブランチ情報、メッセージごとの子ブランチ一覧を提供する
  - 指定メッセージの子ブランチ数を返すヘルパーを提供する
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.2_

- [ ] 6.2 MessageList にブランチ作成 UI を追加する
  - 各メッセージにブランチ作成ボタン（ホバー時に表示）を追加する
  - ブランチ作成ボタン押下時に useBranch.createBranch を呼び出し、新ブランチに自動切替する
  - 子ブランチが存在するメッセージにブランチインジケーター（枝分かれアイコン + ブランチ数）を表示する
  - インジケータークリックでブランチ一覧のポップオーバーを表示し、ブランチ選択で切り替える
  - _Requirements: 2.1, 2.4, 2.5, 3.4_

- [ ] 7. ブランチツリーナビゲーションの構築
- [ ] 7.1 BranchTree コンポーネントを作成し、会話のツリー構造をビジュアルに表示する
  - ツリーのノードとして各ブランチの最初のメッセージ内容（先頭 30 文字程度）を表示する
  - 親子関係を接続線で可視化する
  - アクティブブランチをハイライトカラーで強調表示する
  - ノードクリックで useBranch.selectBranch を呼び出しブランチを切り替える
  - ツリーが大きい場合のスクロール対応
  - _Requirements: 3.1, 3.2, 3.3_

- [ ] 8. 会話一覧と管理機能の構築
- [ ] 8.1 useConversation カスタムフックを作成し、会話の CRUD 操作を UI コンポーネントに提供する
  - 全会話一覧を updatedAt 降順で提供する（Dexie の useLiveQuery でリアクティブに取得）
  - createConversation、deleteConversation、selectConversation、updateTitle を ConversationStore から委譲する
  - _Requirements: 1.1, 4.2, 4.3, 4.4, 4.5_

- [ ] 8.2 ConversationList コンポーネントを作成し、会話一覧サイドバーを実装する
  - 会話一覧を updatedAt 降順で表示し、各項目にタイトルと更新日時を表示する
  - 新規会話作成ボタンを配置する
  - 会話クリックで selectConversation を呼び出す
  - 各会話に削除ボタン（確認ダイアログ付き）を配置する
  - タイトルのインライン編集機能を提供する（クリックで編集モードに切り替え、Enter で確定）
  - アクティブな会話をハイライト表示する
  - _Requirements: 1.1, 4.2, 4.4, 4.5_

- [ ] 9. 設定画面の構築
- [ ] 9.1 Settings コンポーネントを作成し、API キー設定とテーマ切り替え機能を実装する
  - API キー入力フィールド（パスワードタイプ、表示/非表示トグル付き）を配置する
  - ダークモード/ライトモード/システム設定の 3 択トグルを配置する
  - 設定変更は即座に SettingsStore に反映する
  - 設定画面へのアクセスはヘッダーまたはサイドバーの歯車アイコンから行う
  - _Requirements: 5.5, 6.5_

- [ ] 10. テーマ機能とグローバルスタイルの適用
- [ ] 10.1 (P) ダーク/ライトモードの切り替え機能をアプリ全体に適用する
  - Tailwind CSS の dark バリアントを使用し、全コンポーネントにダークモードスタイルを適用する
  - SettingsStore の theme 値に応じて HTML の class 属性に dark を付与する
  - system 設定時は prefers-color-scheme に追従し、メディアクエリの変更を監視する
  - highlight.js のテーマも連動して切り替える
  - _Requirements: 6.5_

- [ ] 11. 統合テストとエンドツーエンド検証
- [ ] 11.1 主要な操作フローの動作確認を行う
  - 新規会話作成 → メッセージ送信 → AI ストリーミング応答受信 → メッセージ表示の一連のフロー
  - メッセージからブランチ作成 → 新ブランチでメッセージ送信 → 元ブランチに影響がないことの確認
  - ブランチツリーでのブランチ切り替えとメッセージ表示の更新
  - 会話の保存と復元（ページリロード後のデータ永続化確認）
  - 会話の削除と一覧からの消去確認
  - API キー設定とテーマ切り替えの動作確認
  - エラー状態（API キー未設定、ネットワークエラー）からのリカバリー確認
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5
