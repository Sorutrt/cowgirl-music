README.md は日本語で記述する

bun を使うには mise を経由する
Windows では `\\?\` 形式のパスを cwd にすると Bun が不安定になることがあるため、通常の `C:\...` パスでコマンドを実行する
Discord の voice を使うときは `@discordjs/voice` を最新寄りに保ち、暗号化ライブラリとして `@noble/ciphers` を入れる
Bun 環境では `@discordjs/voice` の FFmpeg 自動検出が外れることがあるため、必要なら `ffmpeg-static` の実パスを直接使う
作業完了時は `mise exec bun -- bun test` と `mise exec bun -- bun run typecheck` も実行する
テストもすべて終わったら`mise exec bun -- bun run dev`を実行してbotを起動する
