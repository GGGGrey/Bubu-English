# iPad 能听到音乐，听不到角色说话

## 已验证的修复

2026 年 12 月 21 日，2.1.1 的 iPad 自带配音版获得使用者真机反馈，确认配音已恢复。对应源码为 [0c8f98b](https://github.com/GGGGrey/Bubu-English/commit/0c8f98b)，Pages 发布为 [8e7416d](https://github.com/GGGGrey/Bubu-English/commit/8e7416d)。这次反馈没有区分两个入口各自的复测情况，未确定具体 iPadOS 版本或网络故障点。

之前在 Safari 和主屏幕打开，能听到背景音乐、按键音及「找颜色」，野餐等内容缺少人声。2.1 的音乐和按键音由 Web Audio 合成，颜色提示取单个 MP3，其他 524 句分散在 10 个语音包里。旧版拦截 `audio/*.data` 后能复现相同现象。语音包下载、校验、切片或解码失败时，同一包的多句都会受影响。仅凭音效响，无法证明人声正常。

## 后续发布要保留的行为

1. `scripts/recordings.mjs` 在构建时依照 `src/tracks.json` 把源包展开，和原有的 43 个独立 MP3、6 个儿歌开场提示、3 首歌一起输出。普通版播放按句请求带版本的 MP3，失败时绕过旧缓存再试一次。已校验的离线包可以由服务工作线程提供单句。在线播放不等待整包。
2. `ipad.html`、2.2 的 `kids.html` 和 2.3 的 `sing.html` 内容相同，直接内置每句完整 MP3，用本页数据按需解码。保留主屏幕启动清单、触摸唤醒、应用返回前台后的再次唤醒、配音失败提示和家长入口。高清图、语音识别模型、麦克风权限和离线缓存都不是听角色配音的前提。
3. 游戏进度仍用 `bubu.family.v1`，更新只清理本应用范围内的旧缓存。Safari 和添加到主屏幕的应用可能分开存储，优先在原入口联网更新。不要用清除网站数据作为常规修复。
4. 2.2.1 在少量离线资源下载失败时，只为缺失项多试一次，仍须通过内容校验。持续损坏时保留「继续下载」。离线准备进度和正在播放的角色配音应分别检查。更新时可复用校验值未变的内置配音页面。
5. 每次构建和发布都核对独立文件、内置配音、启动清单和离线版本。修改播放代码后要在两个浏览器引擎里验证真实输出。按需中文和双语的先后顺序也要单独确认。

## 验收步骤

```sh
npm run build
npm run check:audio
npm start
# 另开终端，或用 BASE_URL 指向带结尾斜杠的 Pages 网址
npm run test:guided
WEBKIT=1 npm run test:guided
npm run test:ipad
WEBKIT=1 npm run test:ipad
npm run test:songs
WEBKIT=1 npm run test:songs
npm run test:recordings
npm run test:language
npm run test:offline
```

- `check:audio` 比较独立 MP3 和内置音频的文件名、数量及 SHA-256，核对 10 个离线包与 524 句配音的位置及内容，并检查 iPad 启动地址、缓存版本和三个 iPad 入口的一致性。它检查构建是否完整，无法判断原始录音的语言、音量或发音是否正确。修改录音还应运行 `npm run test:dialogue` 并试听。
- `test:ipad` 关闭背景音乐，按内容识别解码后的片段，在浏览器音频渲染线程检测输出。分别拦截语音包、损坏第一句 MP3、拦截所有外部音频，测试因错误切换入口、单独安装两种入口后断网重开。WebKit 自动化不能代替真机试听。
- 2.3 的 `test:songs` 阻断全部站外媒体和同源音频请求，在没有服务工作线程时检查三首歌的输出，验证暂停、恢复、停止节奏、退出、点歌和游戏进度。儿歌通过主声音开关控制。只保存一首歌的解码缓存，整首 MP3 内嵌在网页中。详见[儿歌维护说明](songs.md)。
- 在 iPad 上分别检查 Safari 和主屏幕。长按首页右上角「家长」一秒后松开，依次选「找颜色」「野餐对话」「睡前绘本」，确认能分别听见 **Find blue!**、**What would you like?** 和 **The sun goes down.**。再进甜品屋听指令，切到后台回来点气泡重听。看到「可以离线玩了」后断网重开一次。
- 验证 2.1.1 已有的主屏幕图标、旧版缓存和新入口时，可使用下面的命令。升级测试会拦截新版本的音频网络请求，并核对离线重开的音频内容、偏好和进度。需要在本地 Git 中保留 2.1.1 的发布提交。

```sh
PREVIOUS_DIST=$(mktemp -d)
git archive 8e7416d | tar -x -C "$PREVIOUS_DIST"
PREVIOUS_DIST="$PREVIOUS_DIST" npm run test:upgrade
WEBKIT=1 PREVIOUS_DIST="$PREVIOUS_DIST" npm run test:upgrade
```

- 若回归，记录入口、系统版本、声音偏好、三次试听、在线及离线差异。先比对正式站点与构建产物，检查缓存、请求和解码三步。不要上传孩子的声音。
