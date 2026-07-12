# work-reflection

仕事でのミスの再発防止と自己成長をサポートする Claude Code スキルです。

過去の失敗パターンを Obsidian に蓄積・参照し、毎日の仕事で同じミスを繰り返さないための習慣づくりをサポートします。

さらに、**平日毎朝9時（日本時間）に、今日の重点課題・目標・問いをまとめたリフレクションメールを自分の Outlook 宛てに自動送信**できます。

---

## できること

### 対話型スキル（Claude Code から使う）

| コマンド | タイミング | 内容 |
|---|---|---|
| `work-reflection start` | 仕事開始時 | 過去のログから「今日気をつけること TOP3」を表示（月曜は週間目標の設定も） |
| `work-reflection task` | タスクを受けたとき | タスク内容やチャットログを貼ると注意点を指摘 |
| `work-reflection check` | タスク完了後 | 注意点に対して自己採点・できた/できなかったを整理 |
| `work-reflection review` | 仕事終わり | 今日の振り返りを対話形式でまとめてObsidianに保存（金曜は週間振り返りも） |
| `work-reflection log` | いつでも | 過去ログの一覧・傾向分析 |

日本語でも自然に話しかけるだけで動きます（「振り返りしたい」「今日の仕事始めます」など）。

### 朝のリフレクションメール（自動）

平日毎朝9:00（Asia/Tokyo）に、スキルと**同じ Obsidian データ**を読んで以下の内容のメールを Outlook に届けます。

- 今日の日付・今日の目標（未登録なら目標を決めるための問い）
- 今日特に意識する課題1件 + その課題が生まれた背景
- 継続して意識する課題（最大3件）
- 今日の問い（2〜3個）
- 今日の実践宣言（メールに返信して実践場面を宣言する）
- **月曜日**: 今週の目標・今週の重点課題・今週行うこと
- **金曜日**: 今週の振り返り（3問）と業務終了前の記録の案内

目的は単なるリマインドではなく、「課題を目にする → 考える → 今日の実践場面を決める → 実践する → 振り返る」の学習ループを毎日回すことです。

---

## 全体の仕組み

```
Obsidian Vault（データの実体・スキルと共有）
  仕事弱点克服ログ/
  ├── weakness-index.md      # 課題一覧（ID・重要度・最終発生日）
  ├── YYYY-MM-goal.md        # 月間目標（任意）
  ├── weekly/YYYY-MM-DD.md   # 週間目標（その週の月曜日の日付）
  ├── daily/YYYY-MM-DD.md    # 日次振り返り（今日の目標・明日への引き継ぎ）
  └── patterns/mistake-patterns.md  # 課題の背景・対策

        │ 読み込み（読み取りのみ。既存データは変更しない）
        ▼
scripts/morning-reflection.mjs（Node.js・依存パッケージなし）
  1. 日付と曜日を判定（Asia/Tokyo、土日はスキップ）
  2. 課題・目標・背景を整理し、重点課題1件を選定
  3. メール本文を生成（月・金は内容が変わる）
  4. Microsoft Graph API で自分宛てに送信
  5. logs/send-history.json に記録（同日の重複送信を防止）

        ▲ 平日 9:00 に起動
Windows タスクスケジューラ（setup/register-task.ps1 で登録）
```

**設計上のポイント**: 課題データには個人的な内容が含まれるため、データは PC（Obsidian/iCloud）の外に出しません。このリポジトリにはコードのみを置き、メール送信もローカル PC から行います（GitHub Actions は使いません。理由は「制約」参照）。

---

## ファイル構成

```
work-reflection/
├── SKILL.md                     # Claude Code スキル定義（既存）
├── README.md                    # このファイル
├── package.json
├── .env.example                 # 環境変数のテンプレート
├── .env                         # 実際の設定（Git管理外・各自作成）
├── .gitignore
├── scripts/
│   ├── morning-reflection.mjs   # メール生成・送信 CLI
│   └── lib/
│       ├── config.mjs           # .env 読み込み
│       ├── jdate.mjs            # 日本時間の日付・曜日処理
│       ├── vault.mjs            # Obsidian データの読み込み・パース
│       ├── select.mjs           # 重点課題の選定ロジック
│       ├── compose.mjs          # メール件名・本文の生成
│       ├── history.mjs          # 送信履歴（重複送信防止）
│       └── graph.mjs            # Microsoft Graph API 認証・送信
├── setup/
│   ├── register-task.ps1        # タスクスケジューラ登録（平日9:00）
│   ├── unregister-task.ps1      # 自動実行の停止
│   └── run-morning-reflection.cmd  # スケジューラから呼ばれるラッパー
├── tests/                       # テスト（node --test、ダミーデータ使用）
├── logs/                        # 実行ログ・送信履歴（Git管理外）
└── .tokens/                     # 認証トークンキャッシュ（Git管理外）
```

---

## セットアップ

### 1. 前提条件

- [Claude Code](https://claude.ai/code) がインストールされていること（対話型スキル用）
- [Obsidian](https://obsidian.md/) がインストールされていること（iCloud同期推奨）
- [Node.js](https://nodejs.org/) 18以上（メール送信用）
- Microsoft 365 / Outlook のアカウント

### 2. スキルのインストール

```bash
git clone https://github.com/youcan0827/work-reflection.git \
  ~/.claude/skills/work-reflection
```

### 3. 環境変数の設定

```bash
cd ~/.claude/skills/work-reflection
cp .env.example .env
```

`.env` を開いて設定します（**このファイルは Git にコミットされません。メールアドレスや ID をコードに直接書かないでください**）。

| 変数 | 内容 |
|---|---|
| `VAULT_PATH` | Obsidian Vault のパス（「仕事弱点克服ログ」フォルダの親） |
| `REFLECTION_EMAIL_TO` | メールの送信先（Outlook で受信する自分のアドレス） |
| `MICROSOFT_TENANT_ID` | Microsoft Entra ID のテナントID（手順4で取得） |
| `MICROSOFT_CLIENT_ID` | 登録したアプリのクライアントID（手順4で取得） |

Vault のパスがわからない場合:

```bash
find ~ -name ".obsidian" -type d -maxdepth 6 2>/dev/null
```

対話型スキルも `.env` の `VAULT_PATH` を参照するため、SKILL.md を書き換える必要はありません。

### 4. Microsoft Entra ID でのアプリ登録（メール送信用・初回のみ）

メール送信には Microsoft Graph API の**デバイスコードフロー（委任アクセス許可）**を使います。クライアントシークレットは不要で、自分のアカウントとしてログインして自分のメールボックスから送信します。

1. [Microsoft Entra 管理センター](https://entra.microsoft.com/)（または Azure Portal）にサインイン
2. **ID > アプリの登録 > 新規登録**
   - 名前: `work-reflection-mailer`（任意）
   - サポートされているアカウントの種類: **この組織ディレクトリのみのアカウント**
   - リダイレクト URI: 空欄のまま登録
3. 登録後の「概要」画面で以下を控えて `.env` に設定
   - **アプリケーション (クライアント) ID** → `MICROSOFT_CLIENT_ID`
   - **ディレクトリ (テナント) ID** → `MICROSOFT_TENANT_ID`
4. **認証** タブ > 詳細設定 > **「パブリック クライアント フローを許可する」を「はい」** にして保存
5. **API のアクセス許可** タブ > アクセス許可の追加 > Microsoft Graph > **委任されたアクセス許可** > `Mail.Send` を追加
   - `Mail.Send`（委任）は通常ユーザー自身の同意で利用できます。組織のポリシーで管理者の同意が必要な場合は、IT管理者に「委任アクセス許可 Mail.Send のみ・自分のメールボックスから自分宛て送信」と伝えて承認を依頼してください

### 5. 初回ログイン

```bash
node scripts/morning-reflection.mjs --login
```

表示される URL（microsoft.com/devicelogin）をブラウザで開き、コードを入力してサインインします。認証情報は `.tokens/` に保存され、以降は非対話で送信できます。

### 6. 動作確認（dry-run）

```bash
# 今日の内容を表示（メールは送信されない）
node scripts/morning-reflection.mjs

# 曜日別の確認（月曜・金曜として動作確認）
node scripts/morning-reflection.mjs --date 2026-07-13   # 月曜日
node scripts/morning-reflection.mjs --date 2026-07-17   # 金曜日
```

dry-run では件名・送信先・曜日判定・選ばれた重点課題・使用された目標と本文がすべて表示されます（秘密情報は表示されません）。

### 7. テスト送信

```bash
node scripts/morning-reflection.mjs --send
```

Outlook にメールが届けば成功です。同じ日にもう一度実行しても重複送信されません（再送したい場合は `--send --force`）。

### 8. 毎朝9時の自動実行を登録

PowerShell で:

```powershell
cd ~\.claude\skills\work-reflection
.\setup\register-task.ps1
```

Windows タスクスケジューラに平日9:00のタスクが登録されます。9:00 に PC がオフ/スリープだった場合は、**次に PC を起動したときにすみやかに実行**されます（`StartWhenAvailable`）。

登録後の確認・手動実行:

```powershell
Get-ScheduledTask -TaskName work-reflection-morning-email
Start-ScheduledTask -TaskName work-reflection-morning-email
```

---

## 手動実行コマンド一覧

```bash
# 今日の日付で本文だけ表示（dry-run・既定）
node scripts/morning-reflection.mjs

# 指定した日付で生成（YYYY-MM-DD。月曜/金曜/通常日のテストに使う）
node scripts/morning-reflection.mjs --date 2026-07-13

# 実際に送信
node scripts/morning-reflection.mjs --send

# 同日送信済みでも強制再送
node scripts/morning-reflection.mjs --send --force

# 土日でも生成する（テスト用）
node scripts/morning-reflection.mjs --date 2026-07-12 --allow-weekend

# Microsoft アカウントに再ログイン
node scripts/morning-reflection.mjs --login

# npm スクリプト経由でも可
npm run morning          # dry-run
npm run morning:send     # 送信
npm test                 # テスト実行
```

日付は環境変数 `REFLECTION_DATE` でも指定できます（`--date` が優先）。

---

## 日々の運用

### 課題を追加・編集する

Obsidian で `仕事弱点克服ログ/weakness-index.md` の表を直接編集するか、Claude Code の `work-reflection review` で振り返ると新しい課題が提案・追記されます。課題の背景は `patterns/mistake-patterns.md` に記録され、メールの「課題が生まれた背景」に使われます。

### 今日の目標を登録する

`daily/今日の日付.md` に `## 今日の目標` セクションを書くと、その朝のメールに表示されます（前夜の `review` で「明日への引き継ぎ」を書いておくと、翌朝のメールに引き継ぎとして表示されます）。未登録の場合は目標を決めるための問いが表示されます。

### 週間目標を登録する

`weekly/その週の月曜日の日付.md`（例: `weekly/2026-07-13.md`）を作成します。フォーマットは SKILL.md 参照。`## 今週の重点課題` に課題ID（例: W006）を書くと、**その週は毎朝その課題が重点表示**されます。月曜の朝に `work-reflection start` を実行すると作成を提案してくれます。未登録の場合は月曜のメールに目標を決めるための問いが表示されます。

### 重点課題の選ばれ方

1. 週間目標に重点課題IDがあればそれを最優先（1週間繰り返し表示）
2. なければ「重要度が高い・直近7日以内に発生した・最近メールに表示されていない」課題を優先し、前日と同じ課題が続かないよう自動でローテーション

### 送信履歴・エラーの確認

- 送信履歴: `logs/send-history.json`（日付・件名・表示した重点課題）
- 自動実行のログ: `logs/scheduler.log`
- エラー時は原因（環境変数不足・認証失効・送信失敗など）がログに日本語で出ます。認証が失効した場合は `--login` で再ログインしてください

### 自動実行の停止・時刻変更

```powershell
# 一時停止
Disable-ScheduledTask -TaskName work-reflection-morning-email
# 再開
Enable-ScheduledTask -TaskName work-reflection-morning-email
# 完全に削除
.\setup\unregister-task.ps1
```

実行時刻を変えるには `setup/register-task.ps1` の `-At 09:00` を変更して再実行します（既存タスクは上書きされます）。

### 送信先を変更する

`.env` の `REFLECTION_EMAIL_TO` を変更するだけです。

---

## テスト

```bash
npm test
```

ダミーデータ（一時フォルダに生成）を使い、以下を検証します。実在の個人情報・秘密情報はテストに含まれません。

- 件名と本文構成が通常日・月曜日・金曜日で正しく切り替わること
- 重点課題が1件・継続課題が最大3件・返信を促す問いが1件であること
- 目標未登録時に問いが表示され、AIが目標を勝手に確定しないこと
- 背景の記録がない場合に推測で作らないこと
- データが空・課題1件でもエラーにならないこと
- dry-run では送信されず、同日の重複送信が防止されること

---

## 制約（現在の仕様）

- **祝日は未対応**です。土日のみスキップし、日本の祝日にもメールが届きます（削除するか、前夜に `Disable-ScheduledTask` で止めてください）
- **PC がオフ/スリープの間は送信されません**。タスクスケジューラの設定により、次回 PC 起動時にその日の分が自動送信されます（9:00 ちょうどではなくなります）。「PC の状態に関係なく必ず9:00に届く」構成にするには、データをクラウド（プライベートリポジトリ等）へ置く必要があり、個人的な課題データの保護を優先して現在はローカル実行としています
- 重複送信の防止はローカルの `logs/send-history.json` に依存します。このファイルを削除すると同日再送されます
- メールへの**返信の自動取り込みは未実装**です（返信すること自体は実践宣言として機能します）

## 今後の改善案

- Microsoft Graph API で朝のメールへの返信を取得し、実践宣言として `daily/` に自動保存する
- 前日の実践宣言を翌朝のメールで参照する／金曜日に週間実践回数を自動集計する
- 日本の祝日判定（内閣府の祝日CSVや holiday_jp データの利用）
- 課題データへの実践回数・改善状況などの項目追加（`weakness-index.md` の列拡張）

---

## Obsidianのフォルダ構成

スキルが自動で作成します。

```
仕事弱点克服ログ/
├── weakness-index.md        # 弱点マスター一覧（重要度・発生回数付き）
├── YYYY-MM-goal.md          # 月間目標（任意）
├── weekly/
│   └── 2026-07-13.md       # 週間目標（その週の月曜日の日付）
├── daily/
│   ├── 2026-06-19.md       # 日次振り返りログ
│   └── 2026-06-18.md
└── patterns/
    └── mistake-patterns.md  # ミスパターン詳細と対策
```

iCloud同期のVaultを使えば、スマホのObsidianアプリからも確認・編集できます。

## weakness-index.md のサンプル

```markdown
# 仕事弱点マスター

最終更新: 2026-06-19

## 弱点一覧

| ID | カテゴリ | 内容 | 重要度(1-5) | 直近30日の発生回数 | 最終発生日 |
|---|---|---|---|---|---|
| W001 | コミュニケーション | 確認を怠って思い込みで進める | 5 | 3 | 2026-06-15 |
| W002 | タスク管理 | 締め切り時間を曖昧にしたまま進める | 4 | 2 | 2026-06-18 |
| W003 | 報告 | 詰まったときに相談するのが遅れる | 4 | 1 | 2026-06-10 |

## 重点課題（重要度4以上）
- W001: 確認を怠って思い込みで進める
- W002: 締め切り時間を曖昧にしたまま進める
- W003: 詰まったときに相談するのが遅れる
```

---

## ライセンス

MIT
