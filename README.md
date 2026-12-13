# 交大全球午餐会 · 讲座导航

学生小组整理的非官方导航。按讲者、主题和学期查找讲座，浏览单位地图，阅读资料并打开学院 B 站回放。每场的出处在讲座详情中。

[打开看板](https://b18381035233-del.github.io/sjtu-lunch/) · [讲者地图](https://b18381035233-del.github.io/sjtu-lunch/public/atlas/index.html) · [资料核对报告](https://b18381035233-del.github.io/sjtu-lunch/public/data-audit.html)

## 一起开发

在 GitHub 上点 Fork，或由仓库管理员在 Settings → Collaborators 邀请队员。已有写权限的队员可直接从 main 建分支。没有写权限时，从自己的 Fork 发起 Pull Request，目标选本仓库 main。

```sh
git clone https://github.com/b18381035233-del/sjtu-lunch.git
cd sjtu-lunch
git switch -c feature/my-change
python -m http.server 8899 --bind 127.0.0.1
```

只在新克隆的公开项目目录启动预览。浏览器打开 <http://127.0.0.1:8899/>。页面没有构建依赖。视频播放需要网络，地球使用 WebGL。浏览器无法创建三维画布时可直接进入单位列表。

在另一个终端运行 `node scripts/check-site.cjs`，再提交改动、推送分支并发起 Pull Request。自动检查会核对场次、回放编号、图片路径、手记示例和单位映射。合并到 main 后，GitHub Pages 从根目录自动更新。请在合并前查看检查结果和桌面、手机截图。

## 维护入口

| 内容 | 文件与约定 |
| --- | --- |
| 页面结构与交互 | `dashboard-v3.html`、`public/dashboard-v3.js`、`public/dashboard-v3.css`。项目站使用相对路径。 |
| 讲座 | `public/catalog.js` 是线上唯一的讲座目录。保留稳定的 id，更新 counts 和 coverageByTerm。日期来源须为活动资料，上传时间另记。 |
| 单位 | `public/atlas/locations.js` 保存单位、坐标和 lectureIds。`catalog-adapter.js` 关联主目录。跨单位讲座可在多处出现，汇总按 id 去重。 |
| 人物和手记 | `public/speaker-photos.js` 中给出照片来源。`public/lecture-notes.js` 每条关联一个讲座 id 和背景文献。 |
| 看板娘 | `public/guide/` 保存组件与素材。三段动画均使用无音轨视频。页面中的 setupGuide 负责向导选项和动画。 |
| 队员功能 | 可从 `window.CATALOG.events` 中选取 status 为 linked 的条目。用 `window.LUNCH_DASHBOARD.openLecture(id)` 打开站内详情，或链接到 `dashboard-v3.html?talk=讲座ID`。 |

2026 年 12 月 13 日核对版共 145 场、136 场有回放、64 场有公告。2022 年仅核实春季第 1 期。没有独立出处的 3 条线索和 3 个期号占位不计入图表。讲者单位定位依据小组整理资料，坐标仅表示城市或国家代表位置。主题标签和时间手记由项目组整理。

## 资料与署名

活动与回放来自交大计算机学院、电院及学院 B 站账号。讲者主页、封面和活动海报等来源见各场详情。讲者绘像为艺术转绘。向导和地图组件由项目组提供。

地球使用 [Apache ECharts](https://github.com/apache/echarts) 和 [ECharts GL](https://github.com/ecomfe/echarts-gl)。世界和中国地图来自 ECharts 4.9.0，城市边界来自[阿里云 DataV](https://geo.datav.aliyun.com/areas_v3/bound/)，新加坡区域边界由 [URA Master Plan 2019](https://data.gov.sg/) 整理为离线数据（CC BY 4.0）。地球纹理源自 NASA Blue Marble Next Generation，星空和 HDR 环境贴图参考 [WHC_DV](https://github.com/fhtcb/WHC_DV)。字体授权见 [FONT-LICENSE.txt](public/fonts/FONT-LICENSE.txt)。
