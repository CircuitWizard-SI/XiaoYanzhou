# 小研舟·临考版

独立的政治与英语二冲刺分支，和原版小研舟并行安装，不覆盖原版、不会读取原版进度。
Android 包名 `com.circuitwizard.xiaoyanzhou.sprint`，版本 1.0.4。原版的 `main` 和发布标签保持不变。

## 仅保留本次资料

- 全部内容只有《2027 考研政治与英语二｜五档评级经典合订》一个 PDF，共 39 页。政治保留肖四五科、马原原理、辨析和原创练习；英语二保留完整讲义和精选，保留图表大作文进阶三段式与完整示范，新增「大作文升级句」附录与抽背入口。
- 资料库可按五档找重点，也可直接打开整册。英语词表的年度数字只表示讲义中的分年收录，不代表整卷词频。所有押题内容皆为原创练习，不是对真实题目的保证。
- 保留随机抽背、快测与订正、进度和错题、学习计划、词书、会议地图和相关小游戏。临考版进度独立；可在临考版的设置中备份，并导入到本分支的其他设备。原版的进度请留在原版。已安装临考版可覆盖更新，保留复习进度。1.0.4 只为新写作附录增添高优先级卡片；原有 451 张卡的内容、评级和进度全部保留。

## iPad

用 Safari 打开专属站点，可选「分享 → 添加到主屏幕」。建议先联网打开一次，让浏览器缓存本期静态资源；若所在宿主禁用服务工作器、无足够浏览器存储，或系统清理缓存，则需要联网。资料入口有逐页浏览、目录和 PDF 按钮，无需 Android 安装包。进度保存在此浏览器本机，可通过 JSON 文件导出备份。

## Android 构建与核验

使用 JDK 17、Gradle 8.8、SDK 35 / build-tools 35.0.0。原版签名不得复用。
```sh
gradle --no-daemon :app:assembleDebug
# 使用独立 PKCS12 密钥签正式安装包，下列变量由发布环境安全传入：
# SPRINT_KEYSTORE_PATH、SPRINT_KEYSTORE_PASS、SPRINT_KEY_ALIAS、SPRINT_KEY_PASS
gradle --no-daemon :app:assembleRelease
python3 scripts/verify_release.py app/build/outputs/apk/release/app-release.apk --build-tools "$ANDROID_HOME/build-tools/35.0.0" --expected-signer "$SPRINT_CERT_SHA256"
```

没有互联网权限；PDF 由原生阅读器处理。Gradle 复制 WebView 界面而排除只用于网站的 PDF 副本和页面图。网站页面 JPG、PDF 副本与离线缓存清单不存入 Git。先安装 PyMuPDF 和 Pillow，再执行 `python3 scripts/sprint_assets.py`、`python3 scripts/sprint_site.py` 即可从仓库内唯一的经典合订 PDF 重建。网站静态根目录为 `web/`，可用 `python3 -m http.server --directory web` 本地预览。新签名密钥及口令不可放进仓库或发布附件。

```sh
python3 scripts/sprint_site.py
node scripts/check_study_clock.cjs
node scripts/check_moon.cjs
node scripts/check_sprint.cjs
python3 scripts/sprint_v103_ratings.py
python3 scripts/check_sprint_browser.py
```
最后一项需 Playwright 和 Chromium（默认使用 Playwright 安装的 Chromium；可通过 CHROMIUM_PATH 指定系统浏览器），可验证触屏 iPad 尺寸布局与离线打开；不替代真实 Safari 测试。升级资料须同步卡片、词库、题库、两端 PDF 和网页缓存清单。评级目录与新增图表模板见 data-build/。本分支不再携带旧版材料、真题原卷或其他科目。
