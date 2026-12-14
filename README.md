# 小研舟

小研舟基于研舟的原版学习界面和背诵引擎，内置考前重点资料与 840 电路系统手册，合计 150 页。四科卡片沿用原版的挖空回忆、看题盲背和原文通读，以及口诀、模糊标记、薄弱与收藏、卡片笔记、复习计划和进度备份。

| 资料 | 页数 |
| --- | ---: |
| 2027 考研政治与英语二考前全覆盖精炼提纲 | 24 |
| 2027 考研数学二高数与线代核心技巧分级讲义合集 | 41 |
| 重庆大学 840 电路状态方程、图论与均匀传输线高频公式速查表 | 3 |
| 电路知识点系统梳理手册 | 82 |

从 [Releases](../../releases) 下载 APK，适用于 Android 8.0 及以上。四份 PDF 原件随安装包内置，可从资料库打开，也可由卡片跳到出处。目录可以直达章节，点击底栏页码可以跳页，双指缩放或双击放大。会议专项使用精炼提纲的会议内容，提供按项挖空、会名与时间互背、时间轴通读、单选自测和目录。

应用包名为 `com.circuitwizard.xiaoyanzhou`，使用小研舟专用签名，可与研舟同时安装。应用无联网权限。

原版基线为研舟 [`df41399`](https://github.com/CircuitWizard-SI/Yanzhou-Study/tree/df41399fee5024ef40b449eab5e7f1c0018ccab7)。GitHub 的同账号 fork 请求返回了原仓库，因此这里以该提交的源码为基线，独立保存小研舟的发布记录。

## 1.10.0 政治考前精简

[更新说明](docs/releases/v1.10.0.md) · 肖四马原四套八问和原理 40 问列为必背。另设 10 问自拟预测及 42 问选择题辨析。政治首页可背剩余和查漏。新增内容在 `scripts/recall/sprint.txt`，随 `scripts/build_cards.py` 生成，运行 `node scripts/check_study.cjs` 核对题量、原理和挖空。

## 1.9.0 英语刷词

[更新说明](docs/releases/v1.9.0.md) · [统计口径](docs/wordbook.md) · 英语二新增 319 个真题翻译词，按年份查看整卷和翻译考频，双向抽背后单独安排复习。运行 `node scripts/check_words.cjs` 检查词表、评级和备份合并。

## 1.8.2 分点回背

[更新说明](docs/releases/v1.8.2.md) · 在题干中列清要答的内容，保留对应关系的名称，分开揭晓答案。题库由 `scripts/build_cards.py` 和 `scripts/recall/` 下的逐题校订共同生成，运行 `node scripts/check_study.cjs` 检查遮挡、公式、题目拆分及旧标记迁移。

## 1.8.1 凌晨两点刷新打卡

按设备当地时间，每天 02:00 刷新任务。午夜后到 01:59 仍计入前一天，考试倒计时按自然日更新。[更新说明](docs/releases/v1.8.1.md)

## 1.8.0 逐月飞舟

在小熊灯会掌舵过四渡。航行时收灯、躲礁、蓄力冲刺，停船后再答题改装。可从当前卡组出发，错题隔一段航程再练。[玩法、设计依据与验证](docs/moon-run.md)

## 1.7.0 小熊灯会

首页点「小熊灯会」按学科玩，背诵时点卡组旁的小熊按本组玩。猜词和拼句直接从知识卡出题，支持提示、重练和标模糊。自评、快测和游戏一起点亮花灯，累计解锁小熊贴纸。[玩法说明](docs/releases/v1.7.0.md)

## 1.6.1 政治一页纸勘误

[校订说明](docs/releases/v1.6.1.md) · 第 008 条只背从自然界中分化出人类社会、从客观世界中分化出主观世界。校订依据见卡片揭晓后的出处，内置旧提纲保留原件。重新生成卡片时，`scripts/politics_review.py` 按原条目校订，运行 `node scripts/check_study.cjs` 核对易错项。

## 1.6.0 学习功能

- 首页在四科之间切换，可继续上次的卡片、从专题打开讲义、开始薄弱强化或按计划复习。阅读原件时，点「本页卡片」可回到相关知识点。
- 四科新增 48 道单选快测。每科 12 题，可随机抽 5 题、整组练习或重练错题。答题后可查解析、讲义和知识卡。备份包含快测记录。
- 英语模板用金色标明写作时需要替换的内容。学习卡与快测使用随包提供的 KaTeX 排版字母和公式。中文使用[霞鹜文楷](https://github.com/lxgw/LxgwWenKai)的离线网页字体子集，授权见 [OFL.txt](web/vendor/wenkai/OFL.txt)。
- 「复盘 → 设置备份」可调整主题、字号和动效。系统开启减少动态效果时，应用也会停止装饰动画。

## 时光航迹

「会议年表」按时间排列 41 站，点顶部的年份可跳转，点会议可以进入航图查看详情，再返回年表原位置。另有看事件背时间、看时间背事件两种自测方式。

打开「时光航迹 → 会议航图」即可查看离线中国地图。点击「定位」可揭晓当前会址并放大。点城市标记可跳到对应会议，同一城市有多站时可从列表选择。「上一站」「下一站」按会议顺序移动，足迹线按这个顺序连接。中共一大和南方谈话等跨地条目另有带箭头的会址路线。「全图」返回全国视图，放大后可以拖动地图。

底图来自 [DataV.GeoAtlas 全国行政区划 GeoJSON](https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json)。会址沿用原版研舟的地理资料，补充地点按史料核对。涉及两个主题的 1978 年条目以北京的中央工作会议定位，真理标准讨论仍按全国性事件记忆。[中共五大会址](https://3g.wuhan.gov.cn/sy/whyw/202507/t20250702_2603854.shtml) · [《实践论》《矛盾论》与延安](https://nb.mof.gov.cn/ddjs/lianzhengjianshe/202205/t20220525_3813133.htm) · [七届三中全会](https://cpc.people.com.cn/GB/64162/64168/64559/4527011.html) · [八届九中全会](https://cpc.people.com.cn/GB/64162/64168/64560/65352/4442071.html) · [1978 年中央工作会议](https://dangshi.people.com.cn/n/2014/0827/c85037-25550094.html)

更新底图时下载上面的 GeoJSON，再运行 `python scripts/build_conference_map.py <GeoJSON 文件>`。应用运行时直接读取仓库中的离线底图。

## 构建和验证

卡片复核按原件实际页码覆盖政治第 3–14 页、英语第 15–24 页、数二第 3–28 和 30–41 页以及 840 第 1–3 页。封面、目录和数二第 29 页的考频速查表可在原件中查阅。英二升级表达按 28 篇各两组计数，每组含对照原句、改写及模板，第 19 篇的第二组跳转到原件第 18 页。政治会议卡按题干逐问作答，八大、十九大和二十大等原件只写关键词的地方补齐准确表述。 [八大建设方针](https://dangshi.people.com.cn/n1/2021/0607/c436975-32123822.html) · [十九大与主要矛盾](https://www.ccdi.gov.cn/yaowen/201712/t20171204_151091.html) · [二十大三个务必](https://www.ndrc.gov.cn/fggz/gbzj/xxyd/202211/t20221128_1342213_ext.html)

数学二按原件的四个高数专题和两个线代专题组织。题目前的五种考频色块采用讲义配色；同一卡片内的不同知识点各显示自己的评级。数学库的「高数考频速查表」可打开原件第 29 页。

「840 电路 → 系统手册」按手册五篇、十六章整理公式、方法和典型题，章节标题沿用原件的评级色块。每张卡及跨页小题可打开对应的图、表或题目。「高频速查」保留原来的状态方程、图论、传输线三组卡。

政治卡按原件专题与小节组织。重要度显示在卡片或相应小题旁边，材料触发词可以单独展开。从背诵库或「马原分析题」点「肖四题目映射」可查原件第 5 页。映射表属于参考资料，背诵与复习统计使用原理及其他知识卡。

需要 JDK 17、Android SDK 35、Build Tools 35.0.0、Gradle 8.8。从仓库根目录运行 `gradle :app:assembleDebug` 可构建调试 APK。预览版包名带有 .preview 后缀，可以与正式版并存，两者数据独立。使用 Node.js 18 或更新版本运行 `node scripts/check_study.cjs` 检查卡片、英语替换项和快测。本仓库内置了版本对应的原始 PDF 和章节索引，普通构建无需运行导入脚本。

正式版使用同一份小研舟 PKCS12 私钥。`KEYSTORE_PATH` 指向密钥库文件，`KEYSTORE_PASS` 和 `KEY_PASS` 提供密码，`KEY_ALIAS` 为 `xiaoyanzhou-release`，然后运行 `gradle :app:assembleRelease`。发布证书 SHA-256 为 `5a917edb1b22e0aede6f234c93d43e22e08c65f629873fa0696a53f3dbf16739`。

GitHub Actions 的 **Build signed APK** 可在 `main` 手动运行。它使用两个 Actions Secrets，`XY_KEYSTORE_BASE64` 保存小研舟密钥库的 Base64，`XY_KEYSTORE_PASSWORD` 保存密码。工作流产出签名 APK、校验和及验签报告。

```bash
python scripts/verify_release.py app/build/outputs/apk/release/app-release.apk \
  --build-tools "$ANDROID_HOME/build-tools/35.0.0"
```

更换原件时，使用 `pip install pymupdf` 安装导入依赖。核对 `scripts/import_materials.py` 中的章节索引和页数，运行 `python scripts/import_materials.py <附件目录>` 重新导入；只换数二可加 `--only math2`。再运行 `python scripts/build_cards.py` 更新卡片。高数、线代和 840 的公式卡依据原件手工编排，内容和评级见 `scripts/formula_cards.py` 和 `scripts/math_tiers.py`。普通 APK 构建直接使用仓库中的卡片与原件。
