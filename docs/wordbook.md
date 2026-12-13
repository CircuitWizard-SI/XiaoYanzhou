# 英语二刷词

小研舟从 2010 至 2026 年英语二翻译原文中选取 319 个单词，中文释义由项目整理。内置词表与用户导入的资料分开，同一英文词共用掌握状态。

## 考频和评级

统计依据为 [17 套英语二试卷](https://github.com/Allenchu-Lab/Master-English-II/tree/078cd9f57816cd92902955527f359855fd7f9300/content/source-pdfs) 的文字层。整卷包括说明、题干、选项、写作要求和翻译原文。翻译单列第 46 题待译原文的子集。统计英文单词出现次数，不区分大小写及同形词义，同一处出现可匹配不同词条。图中未识别的文字、排版断行和原卷转录可能造成偏差。不能把出现次数等同于设题次数。

按整卷中出现的年份数分档。夯为 12 至 17 年，顶级为 8 至 11 年，人上人为 5 至 7 年，NPC 为 2 至 4 年，拉完了为 1 年。零年只表示这组样本未命中。评级是小研舟的备考参考，独立于个人复习等级。

## 数据复现

使用 [ECDICT](https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a) 的词形与本地导入参考释义，保留[许可](../web/vendor/ECDICT-LICENSE.txt)。用 Poppler 的 pdftotext 加 -raw 将上列试卷逐年导出成 2010.txt 至 2026.txt，再执行以下命令。

```sh
python scripts/build_words.py /path/to/ecdict.csv /path/to/texts
node scripts/check_words.cjs
```

网页识别仅选取本地词典能匹配的单词，扫描件可能出现漏识别、误识别和例句混入。确认后的词名和首次匹配页码可随学习进度导出到安卓端，文件本身不进入备份。
