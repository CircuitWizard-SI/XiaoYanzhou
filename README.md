# 小研舟

给考前最后几天用的 Android 离线资料架。首页只有三份「重中之重」，合计 47 页。

| 资料 | 页数 |
| --- | ---: |
| 2027 考研政治与英语二考前全覆盖精炼提纲 | 24 |
| 2027 考研数学二高数核心技巧讲义合集 | 20 |
| 重庆大学 840 电路状态方程、图论与均匀传输线高频公式速查表 | 3 |

从 [Releases](../../releases) 下载 APK，适用于 Android 8.0 及以上。三份 PDF 原件随安装包内置。目录可以直达章节，点击底栏页码可以跳页。双指缩放或双击放大，放大后拖动。原尺寸下左右滑动翻页。阅读进度按资料保存在本机。

应用包名为 `com.circuitwizard.xiaoyanzhou`，使用小研舟专用签名，可与研舟同时安装。应用无联网权限。

## 构建和验证

需要 JDK 17、Android SDK 35、Build Tools 35.0.0、Gradle 8.8。从仓库根目录运行 `gradle :app:assembleDebug` 可构建调试 APK。本仓库内置了版本对应的原始 PDF 和章节索引，普通构建无需运行导入脚本。

正式版使用同一份小研舟 PKCS12 私钥。`KEYSTORE_PATH` 指向密钥库文件，`KEYSTORE_PASS` 和 `KEY_PASS` 提供密码，`KEY_ALIAS` 为 `xiaoyanzhou-release`，然后运行 `gradle :app:assembleRelease`。发布证书 SHA-256 为 `5a917edb1b22e0aede6f234c93d43e22e08c65f629873fa0696a53f3dbf16739`。

GitHub Actions 的 **Build signed APK** 可在 `main` 手动运行。它使用两个 Actions Secrets，`XY_KEYSTORE_BASE64` 保存小研舟密钥库的 Base64，`XY_KEYSTORE_PASSWORD` 保存密码。工作流产出签名 APK、校验和及验签报告。

```bash
python scripts/verify_release.py app/build/outputs/apk/release/app-release.apk \
  --build-tools "$ANDROID_HOME/build-tools/35.0.0"
```

更换三份原件时，使用 `pip install pymupdf` 安装导入依赖，更新 `scripts/import_materials.py` 中的章节索引和页数，并用 `python scripts/import_materials.py <附件目录>` 重新导入。
