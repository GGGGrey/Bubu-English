# 布布儿歌舞台

[拍手歌](https://ggggrey.github.io/Bubu-English/sing.html#clap)　·　[开车歌](https://ggggrey.github.io/Bubu-English/sing.html#go)　·　[颜色歌](https://ggggrey.github.io/Bubu-English/sing.html#colors)

<img src="clap.jpg" width="47%" alt="拍手时对应的英文词亮起"> <img src="rose.jpg" width="47%" alt="Red, red rose 对应一朵红玫瑰">

## 每首歌给孩子留一段

| 曲目 | 录音 | 节拍和动作 |
| --- | --- | --- |
| Clap & Freeze! | [拍手歌 MP3](../public/audio/song-clap.mp3) | 102 BPM，约 28 秒。第 4 拍进入 Clap, clap, clap your hands!，第 8 拍交给孩子，接着唱 Wave, wave, wave hello!。第 25、41 拍定住。 |
| Go, Go, Stop! | [开车歌 MP3](../public/audio/song-go.mp3) | 110 BPM，约 30 秒。Go, go, go! / Off we go! / Roll, roll, roll! / And… Stop!。第二段把回答留给孩子。第 17、33、49 拍停车。 |
| Blue Sky | [颜色歌 MP3](../public/audio/song-colors.mp3) | 108 BPM，约 30 秒。三拍子。Blue, blue sky. / Red, red rose. / Yellow, yellow sun! 每句后留一小节接唱。结尾跟着 Blue, red, yellow! 换图。 |

带孩子玩时可以把双手腾出来，坐着也能做动作。大人先做一遍，孩子只看、只指或只唱一个词都可以。点一下画面中央也能加入一声鼓或琴音。同一拍只会响应一次，停车或定住后暂时不出声。游戏不会采集声音或影像，也不会根据播放次数判断孩子会不会唱。

## 音乐制作和维护

三首使用本项目原创旋律、英文短句和合成演唱。以自制的布布、露米合成角色音色及另外生成的清唱素材为基础，逐词安排音高、时值和换气。配器以数字合成的拨弦、低音、木琴、铃声和打击乐为主。成品已离线混音，浏览器不需要运行人声模型。合成人声仍可能带有电子音色。没有使用现成儿歌伴奏或儿童录音。

- `src/score.ts` 以第一记乐器声为第 0 拍，开头留白 90 毫秒。每句的 `starts` 是句内各词相对于这一句的拍数。`echo` 对应让孩子接唱的段落。唱词、图片和颜色跟随实际音频时钟。只有主动关闭游戏声音时，画面才使用页面时钟。
- `src/songs.ts` 处理暂停、后台中断、恢复、动作和打节拍。`src/sound.ts` 复用经验证的单个 MP3 解码、主音量和取消逻辑。儿歌时停掉环境音乐。第一次开场和英中双语模式使用 `cue-<曲目>.mp3` 和对应的 `-zh`，歌曲始终用英文。暂停歌曲会记住位置，开场提示暂停后会从该提示开头重放。
- `src/catalog.ts` 原有的 0 至 9 不换编号，儿歌占 10 至 12。`playOrder` 决定普通游戏中的播放顺序。`src/playlist.ts` 保留普通进度 `nextRound`，为点歌另存 `nextSong`。直接打开 `sing.html` 从下一首开始，指定 `#clap`、`#go` 或 `#colors` 时该曲优先。`sing.html#play` 打开新版游戏首页。
- 更换歌曲请一起校对起拍、总拍数、停车时刻、画面和提示。当前文件为单声道 24 kHz、64 kbps MP3。新曲目应添加到 `scripts/check-audio.mjs` 的必备音频核对列表。不要将歌曲拆成运行时拼接的片段。
- 执行 `npm run build`、`npm run test:songs`、`WEBKIT=1 npm run test:songs` 和 [iPad 回归检查](ipad-audio.md)。在 iPad 上还应分别检查 Safari 与主屏幕版。让孩子实际玩时，重点观察能否主动接动作，不要求跟上每个节拍。
