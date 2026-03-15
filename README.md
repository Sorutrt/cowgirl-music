# cowgirl-music

TypeScript と Bun で作る、ローカル音声ファイル再生用の Discord ボイス Bot です。

## セットアップ

1. `mise install` で実行環境を入れる。
2. `mise exec bun -- bun install` で依存を入れる。
3. `.env.example` を `.env` にコピーして Discord の値を設定する。
4. `AUDIO_DIR` にローカル音声ファイルを置いたフォルダのパスを設定する。

## コマンド

- `/join`
- `/list`
- `/play name:<音声名>`
- `/stop`
- `/leave`

## 開発

- ギルドコマンド登録: `mise exec bun -- bun run register`
- Bot 起動: `mise exec bun -- bun run dev`
- テスト実行: `mise exec bun -- bun test`
- 型検査: `mise exec bun -- bun run typecheck`
