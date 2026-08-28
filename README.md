# cowgirl-music

TypeScript と Bun で作る、ローカル音声ファイル再生用の Discord ボイス Bot です。

## セットアップ

1. `mise install` で実行環境を入れる。
2. `mise exec bun -- bun install` で依存を入れる。
3. Discord Developer Portal で Bot を作成し、`TOKEN` を発行する。
4. `.env.example` を `.env` にコピーして Discord の値を設定する。
5. `AUDIO_DIR` にローカル音声ファイルを置いたフォルダのパスを設定する。

## Discord 側の設定

### Developer Portal

1. Discord Developer Portal で Application を作成する。
2. `Bot` ページで Bot user を作成し、Token を取得する。
3. `Installation` で `Guild Install` を有効にする。
4. `OAuth2` の招待設定では少なくとも次を含める。
   - Scopes: `bot`, `applications.commands`
   - Bot Permissions: `View Channels`, `Send Messages`, `Connect`, `Speak`
5. 発行した招待 URL から Bot を対象サーバーへ追加する。

### サーバー側

- Bot を使うサーバーの ID を `DISCORD_GUILD_IDS` に設定する。複数ある場合は `111111111111111111,222222222222222222` のようにカンマ区切りで並べる。
- 音声を流したいボイスチャンネルで Bot が接続・発話できる権限を持つことを確認する。

`DISCORD_GUILD_ID` も互換として読み込めますが、新しく設定する場合は `DISCORD_GUILD_IDS` を使ってください。

## コマンド

- `/join`: 自分がいるボイスチャンネルに Bot を参加させる
- `/list`: 再生可能なローカル音声を選択メニューで表示する
- `/play name:<音声名>`: 再生中でなければ即再生し、再生中ならキュー末尾に追加する
- `/queue`: 現在再生中の音声と待機中キューを表示する
- `/skip`: 現在の音声をスキップして次のキューへ進める
- `/stop`: 現在の再生を停止し、待機中キューも空にする
- `/leave`: ボイスチャンネルから切断し、キュー状態も破棄する

Bot が参加しているボイスチャンネルに Bot 以外のメンバーが 1 分以上いない場合は、自動で切断します。

再生時は FFmpeg のラウドネス正規化を適用し、元ファイルごとの音量差を抑えて、おおむね同じ聴感音量（-16 LUFS）で再生します。

`/list` の選択メニューから曲を選ぶと、その曲を `/play` と同じ挙動で再生またはキュー追加します。Discord の制限により、選択メニューに出る曲は先頭 25 件までです。

## 開発

- ギルドコマンド登録: `mise exec bun -- bun run register`
- Bot 起動: `mise exec bun -- bun run dev`
- テスト実行: `mise exec bun -- bun test`
- 型検査: `mise exec bun -- bun run typecheck`
