# 交大全球午餐会 · 讲座导航

学生小组整理的非官方导航。按讲者、主题和学期查找讲座，浏览单位地图，阅读资料并打开学院 B 站回放。每场的出处在讲座详情中。

网页入口为 `dashboard-v3.html`。发布地址见仓库的 Settings → Pages。

## 怎么找一场讲座

研究总览先显示讲座统计和讲者。点击头像或主题关系图中的圆点可直接打开讲座，右侧讲者卡也会跟随当前筛选范围内的选择。点连线能筛选同时涉及两个主题的讲座。原来的 `?view=distribution` 链接会定位到总览中的学期图表。

- 初次了解研究方向时，可点击图表旁的「七个主题介绍」，或往下找到「七个主题都在研究什么？」。选一个主题就能读例子、打开一场讲座或查看这个主题的全部讲座。
- 已经记得讲者或关键词时，在搜索框输入后按回车进入目录。选中多个主题时，结果只包含同时涉及这些主题的讲座。
- 关系图下方的学期图表可以切换「场次」「学期内占比」和「变化曲线」。点格子或曲线上的圆点筛选讲座，匹配的讲座就在图表下方。每场在同一主题里只算一次，涉及多个主题的讲座分别计入相应的行。

## 跨设备浏览

配置公开看板网址后，右上角「分享」为当前页面生成链接和二维码。学期、主题、统计方式及回放筛选会随链接传递，搜索词和「稍后看」只保留在原设备。讲座详情右上角的「分享这场」直接定位到对应讲座。二维码由本地的 qrcode-generator 1.4.4 生成，授权见 `public/vendor/qrcode-1.4.4.js`。

向导在新标签页首次打开看板时静音出场。点「进入看板」或在按钮上按回车即可进入。向导也可以搜讲者、题目和主题，支持拼音、模糊匹配和空格分隔的多个关键词。没有收录回放的讲座会播放鞠躬动画并说明原因。

顶栏「音乐」按钮控制背景音乐，默认关闭。曲目为 AleXZavesa 的 *Minimal Ambient Technology*（Pixabay，文件 `public/audio/bgm.mp3`）；只保留播放开关，不叠加频谱柱、流星或雷霆特效。组件在 `public/guide/components/bgm.js` 与 `bgm.css`。

## 搜索

看板与 3D 地球使用同一套搜索规则。空格、中英文标点、斜杠、连字符以及中文连接词「与、和、及、或、的」会用来拆分概念；常见同义说法通过别名扩展。多个概念之间需要同时满足，同一个概念内原词或别名命中即可；多概念查询会去除共享别名，避免一个词替另一组兜底。英文缩写按完整词边界匹配，避免 `AI` 命中 `Shanghai`、`domain` 等单词内部。

结果按字段权重计算相关度：标题、讲者、主题优先，摘要和讲者履历权重较低，别名命中降权。有搜索词时按相关度排序，同分再按回放与学期倒序；没有搜索词时保持回放优先、同组按学期倒序。看板讲者横栏按每位讲者最相关的一场讲座排序。

看板与 3D 地球都支持拼音与模糊匹配，作为字面与别名匹配之外的补充召回。拼音开头匹配权重为字段权重 ×0.6，字段内或音节匹配为 ×0.4，支持 `rengongzhineng` 与 `ren gong zhi neng` 等写法；看板讲者履历和讲者身份也参与拼音匹配，但权重再乘 0.5。模糊匹配只作用于高权重字段：看板为标题、讲者、主题、回放标题，3D 地球为单位名称、别名、讲者、城市、省份、国家、主题、标题及讲座上的单位/城市字段；摘要和讲者履历不做模糊匹配。看板讲者身份也参与模糊匹配，但权重再乘 0.5。英文、数字和混合缩写的模糊匹配最少 5 个字符，中文保留最少 3 个字符，模糊匹配权重为字段权重 ×0.15（讲者身份为 ×0.075）。纯空格、Tab、换行或纯标点输入视为空查询，不产生筛选条件；无结果时给出提示。

## 一起开发

在 GitHub 上点 Fork，或由仓库管理员在 Settings → Collaborators 邀请队员。已有写权限的队员可直接从 main 建分支。没有写权限时，从自己的 Fork 发起 Pull Request，目标选本仓库 main。

从仓库的 Code 按钮复制 HTTPS 地址并将其设为下方的 `REPO_URL`。

```sh
git clone "$REPO_URL" sjtu-lunch
cd sjtu-lunch
git switch -c feature/my-change
python -m http.server 8899 --bind 127.0.0.1
```

只在新克隆的公开项目目录启动预览。浏览器打开 <http://127.0.0.1:8899/>。页面没有构建依赖。视频播放需要网络，地球使用 WebGL。浏览器无法创建三维画布时可直接进入单位列表。

在另一个终端运行 `node scripts/check-site.cjs`，再提交改动、推送分支并发起 Pull Request。自动检查会核对场次、回放编号、图片路径、主题介绍和示例讲座和单位映射。合并到 main 后，GitHub Pages 从根目录自动更新。请在合并前查看检查结果和桌面、手机截图。

## 讲者地图的加载

本地直接打开 HTML 时，地图使用 `public/atlas/assets/globe-preview.js` 里的三张 WebP 贴图和本地光照。它们由同目录下的地球、地形和星空 JPG 压缩而成。网页也先用这组贴图显示地球，再根据屏幕宽度、显卡支持和网络情况加载 8K 地球。高清贴图下载失败时仍可操作地图。浏览器无法启用 WebGL 时，页面提供单位列表、重新加载和返回看板的入口。

## 维护入口

| 内容 | 文件与约定 |
| --- | --- |
| 页面结构与交互 | `dashboard-v3.html`、`public/dashboard-v3.js`、`public/dashboard-v3.css`。项目站使用相对路径。 |
| 讲座 | `public/catalog.js` 是线上唯一的讲座目录。保留稳定的 id，更新 counts 和 coverageByTerm。日期来源须为活动资料，上传时间另记。 |
| 单位 | `public/atlas/locations.js` 保存单位、坐标、lectureIds 和所在省级地区（`province` / `provinceName` / `provinceShort` / `provinceEn` / `provinceCode`）。`catalog-adapter.js` 关联主目录并按省级地区汇总讲者人数（`LUNCH_DATA.provinces`）。跨单位讲座可在多处出现，汇总按 id 去重。 |
| 省级讲者分布 | 3D 地球上所有有讲者的省级地区按讲者人数着色：同一暖金色系，对数刻度，人越多越亮；数字标签、右侧榜单与悬浮卡片显示的人数都来自 `LUNCH_DATA.provinces`。中国省份用 `assets/china.js`，其他国家的州 / 省 / 邦 / 大区用 `assets/admin1.js`（地图名 `world-admin1`），数据由 `catalog-adapter.js` 与 `locations.js` 关联。新增讲者单位时，在 `locations.js` 填好省级字段；若该省不在 `admin1.js` 里，需要补一份简化后的行政区边界。 |
| 国家与城市局部图 | `assets/country-names-zh.js` 保存世界地图全部国家/地区的中文名，点击任意国家版图（包括没有讲者的国家）都会显示国名。`assets/city-*.js` 是局部放大图使用的城市/城区边界；拥有多位讲者的城市会自动进入右侧「多讲者城市」小图与放大面板。 |
| 人物和主题介绍 | `public/speaker-photos.js` 保存照片来源。`public/lecture-notes.js` 保存主题简介、生活中的例子和讲座导读，按讲座 id 读取原题、主讲人和学期。 |
| 看板娘 | `public/guide/` 保存组件与素材。三段动画均使用无音轨视频。页面中的 setupGuide 负责向导选项和动画。 |
| 队员功能 | 可从 `window.CATALOG.events` 中选取 status 为 linked 的条目。用 `window.LUNCH_DASHBOARD.openLecture(id)` 打开站内详情，或链接到 `dashboard-v3.html?talk=讲座ID`。 |

2026 年 12 月 19 日核对版共 145 场、141 场有回放、64 场有公告。2022 年仅核实春季第 1 期。没有独立出处的 3 条线索和 3 个期号占位不计入图表。讲者单位定位依据小组整理资料；主地球使用城市级位置，上海、北京、深圳、杭州、新加坡、西雅图、萨尔布吕肯、剑桥、锡拉丘兹、悉尼等多讲者城市的局部放大图使用近似校区或办公地点，同址单位稍作避让；放大面板内的城市地图支持滚轮、拖拽和按钮缩放，可复位。香港与深圳点位距离过近，绘制时会以两地中点为重心向外平移，避免两点重叠。省级数字标签在屏幕层随地球缩放，常规视角下始终显示（仅在转到球体背面或被选中范围之外时隐藏）；国外地区显示为「国家—省份」，中国国内只显示省份名称。全部 57 家单位已补充所在国家的一级行政区：共 23 个省级地区、143 位讲者（上海 87、广东 9、浙江 6、北京 4 等）；地球上每个有讲者的地区按人数由暗到亮着色，并显示带人数的数字标签。任意国家版图（包括暂无讲者的国家）均可点击查看中文国名。主题标签和导读由项目组整理。生活中的例子用来解释概念，原始资料见讲座详情。

## 资料与署名

活动与回放来自交大计算机学院、电院及学院 B 站账号。讲者主页、封面和活动海报等来源见各场详情。讲者绘像为艺术转绘。向导和地图组件由项目组提供。

地球使用 [Apache ECharts](https://github.com/apache/echarts) 和 [ECharts GL](https://github.com/ecomfe/echarts-gl)。世界和中国地图来自 ECharts 4.9.0，城市边界来自[阿里云 DataV](https://geo.datav.aliyun.com/areas_v3/bound/)，新加坡区域边界由 [URA Master Plan 2019](https://data.gov.sg/) 整理为离线数据（CC BY 4.0）。西雅图、萨尔布吕肯、剑桥、锡拉丘兹和悉尼的城市边界取自 [OpenStreetMap](https://www.openstreetmap.org/copyright)（© OpenStreetMap contributors，ODbL 1.0），仅保留简化的外轮廓，见 `public/atlas/assets/city-seattle.js`、`city-saarbrucken.js`、`city-cambridge.js`、`city-syracuse.js`、`city-sydney.js`。美国、加拿大、澳大利亚的省级边界取自 [Natural Earth](https://www.naturalearthdata.com/) 1:50m Admin 1（公有领域）；德国、英国、瑞士、新加坡的省级边界取自 [GADM 4.1](https://gadm.org/)（仅用于非商业的教学与学术展示），均做了抽稀简化，见 `public/atlas/assets/admin1.js`。地球纹理源自 NASA Blue Marble Next Generation，星空和 HDR 环境贴图参考 [WHC_DV](https://github.com/fhtcb/WHC_DV)。字体授权见 [FONT-LICENSE.txt](public/fonts/FONT-LICENSE.txt)。
