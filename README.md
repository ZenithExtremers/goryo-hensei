# Sックス♥トレイン

手持ちの音楽ファイルから譜面を自動で作る、6レーンの音ゲー（GitHub Pages の PWA）。

- 遊ぶ：https://zenithextremers.github.io/goryo-hensei/
- 曲・譜面・最高点は端末の中（IndexedDB・localStorage）だけに保存し、どこにも送らない
- ファイル：index.html（画面）・analyze.js（解析と自動譜面）・art.js（6人と背景）・game.js（遊び・判定）・editor.js（創作譜面とコード）・sw.js（オフラインと更新）
- 譜面の形：`[時刻(秒), レーン0〜5, 長さ(秒・0ならタップ), フリック0/1]`
- ファイルを変えたら sw.js の `CACHE` の版を上げる
