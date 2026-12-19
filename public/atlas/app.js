(function () {
  "use strict";

  const data = window.LUNCH_DATA;
  const globeElement = document.getElementById("globe");
  const loadingElement = document.getElementById("loading");
  const pinElement = document.getElementById("map-pin");
  const hoverCard = document.getElementById("hover-card");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!data || !window.echarts) {
    showFatalError(new Error("本地数据或 ECharts 库未正确载入。"));
    return;
  }

  const countries = data.countries;
  const institutions = data.institutions;
  const countryById = new Map(countries.map((country) => [country.id, country]));
  const countryByMapName = new Map(countries.map((country) => [country.mapName, country]));
  // 世界地图中所有国家/地区的中文名（不限于有讲者的国家）。
  const countryNamesZh = window.ATLAS_COUNTRY_NAMES || {};
  // world-admin1 的行政区代码前缀 → 国家 id。
  const ADMIN1_COUNTRY_PREFIX = {
    US: "usa", CA: "canada", AU: "australia", DE: "germany", GB: "uk", CH: "switzerland", SG: "singapore",
  };
  const institutionById = new Map(institutions.map((institution) => [institution.id, institution]));
  // 省级讲者分布（由 catalog-adapter 汇总）：id 形如 "china:上海"、"usa:US-CA"。
  const provinces = Array.isArray(data.provinces) ? data.provinces : [];
  const provinceDataByKey = new Map(provinces.map((province) => [province.id, province]));
  const admin1Provinces = provinces.filter((province) => province.countryId !== "china");
  const admin1ProvinceByMapName = new Map(admin1Provinces.map((province) => [province.province, province]));
  const maxProvinceSpeakers = Math.max(1, ...provinces.map((province) => province.speakerCount || 0));
  const HONG_KONG_UNIT = institutions.find((institution) => institution.city === "香港") || null;
  // 深圳与香港在球面尺度上几乎重合。绘制时以两地中点为重心，把深圳聚合点
  // 和香港单位点沿连线向相反方向平移，避免两个点位互相覆盖。
  const SHENZHEN_HK_DISPLAY_PUSH = 0.6;

  function shenzhenHkDisplayCoord(coord, outward) {
    if (!HONG_KONG_UNIT) return coord.slice();
    const shenzhen = cityClusters().find((cluster) => cluster.city === "深圳");
    if (!shenzhen) return coord.slice();
    const shenzhenLon = shenzhen.coord[0];
    const shenzhenLat = shenzhen.coord[1];
    const hongKongLon = HONG_KONG_UNIT.coord[0];
    const hongKongLat = HONG_KONG_UNIT.coord[1];
    const midLat = (shenzhenLat + hongKongLat) / 2;
    const longitudeScale = Math.max(Math.cos(midLat * Math.PI / 180), 0.25);
    let dx = (shenzhenLon - hongKongLon) * longitudeScale;
    let dy = shenzhenLat - hongKongLat;
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    return [
      coord[0] + outward * dx * SHENZHEN_HK_DISPLAY_PUSH / longitudeScale,
      coord[1] + outward * dy * SHENZHEN_HK_DISPLAY_PUSH,
    ];
  }
  const CITY_PROVINCE = {
    "上海": "上海", "北京": "北京", "深圳": "广东", "成都": "四川",
    "杭州": "浙江", "郑州": "河南", "武汉": "湖北", "香港": "香港",
  };
  const CITY_DETAIL_MAPS = {
    "上海": { map: "city-shanghai", radius: 0.12 },
    "北京": { map: "city-beijing", radius: 0.12 },
    "深圳": { map: "city-shenzhen", radius: 0.10 },
    "杭州": { map: "city-hangzhou", radius: 0.12 },
    "新加坡": { map: "city-singapore", radius: 0.02 },
    "西雅图": { map: "city-seattle", radius: 0.12 },
    "萨尔布吕肯": { map: "city-saarbrucken", radius: 0.12 },
    "剑桥": { map: "city-cambridge", radius: 0.12 },
    "锡拉丘兹": { map: "city-syracuse", radius: 0.12 },
    "悉尼": { map: "city-sydney", radius: 0.12 },
  };
  const COUNTRY_SEARCH_ALIASES = {
    china: ["中国", "china", "prc", "中华人民共和国", "中国大陆"],
    usa: ["美国", "usa", "us", "u.s.", "united states", "united states of america", "america", "美利坚"],
    uk: ["英国", "uk", "u.k.", "united kingdom", "britain", "great britain", "england"],
    germany: ["德国", "germany", "deutschland"],
    singapore: ["新加坡", "singapore", "sg"],
    australia: ["澳大利亚", "australia", "澳洲", "au"],
    canada: ["加拿大", "canada"],
    switzerland: ["瑞士", "switzerland", "schweiz", "suisse"],
  };

  const CITY_SEARCH_ALIASES = {
    "上海": ["Shanghai", "沪"],
    "北京": ["Beijing", "Peking", "京"],
    "深圳": ["Shenzhen", "鹏城"],
    "杭州": ["Hangzhou"],
    "香港": ["Hong Kong", "HK", "港"],
    "新加坡": ["Singapore", "SG"],
    "西雅图": ["Seattle"],
    "洛杉矶": ["Los Angeles", "LA"],
    "纽约": ["New York", "NYC"],
    "剑桥市": ["Cambridge", "Cambridge MA", "Cambridge, Massachusetts"],
    "剑桥": ["Cambridge"],
    "伦敦": ["London"],
    "兰卡斯特": ["Lancaster"],
    "巴尔的摩": ["Baltimore"],
    "哥伦布": ["Columbus"],
    "锡拉丘兹": ["Syracuse"],
    "奥本": ["Auburn"],
    "圣马特奥": ["San Mateo"],
    "山景城": ["Mountain View"],
    "圣克拉拉": ["Santa Clara"],
    "多伦多": ["Toronto"],
    "洛桑": ["Lausanne"],
    "波鸿": ["Bochum"],
    "萨尔布吕肯": ["Saarbrücken", "Saarbrucken"],
    "墨尔本": ["Melbourne"],
    "悉尼": ["Sydney"],
    "郑州": ["Zhengzhou"],
    "武汉": ["Wuhan"],
    "成都": ["Chengdu"],
  };

  const PROVINCE_SEARCH_ALIASES = {
    "china:上海": ["沪", "Shanghai", "SH"],
    "china:北京": ["京", "Beijing", "BJ"],
    "china:广东": ["粤", "Guangdong", "深圳所在省"],
    "china:浙江": ["浙", "Zhejiang", "杭州所在省"],
    "china:四川": ["川", "蜀", "Sichuan"],
    "china:河南": ["豫", "Henan"],
    "china:湖北": ["鄂", "Hubei"],
    "china:香港": ["港", "Hong Kong", "HK"],
    "usa:US-WA": ["华盛顿", "Washington", "WA"],
    "usa:US-CA": ["加州", "California", "Calif", "CA"],
    "usa:US-OH": ["俄亥俄", "Ohio", "OH"],
    "usa:US-NY": ["纽约", "New York", "NY"],
    "usa:US-AL": ["阿拉巴马", "Alabama", "AL"],
    "usa:US-MD": ["马里兰", "Maryland", "MD"],
    "usa:US-MA": ["麻省", "马萨诸塞", "Massachusetts", "MA"],
    "germany:DE-SL": ["萨尔", "Saarland", "SL"],
    "germany:DE-NW": ["北威州", "北莱茵-威斯特法伦", "Nordrhein-Westfalen", "NRW"],
    "uk:GB-CAM": ["Cambridge", "Cambridgeshire", "剑桥"],
    "uk:GB-GTL": ["London", "Greater London", "伦敦"],
    "uk:GB-LAN": ["Lancashire", "兰开夏", "兰卡斯特"],
    "australia:AU-VIC": ["Victoria", "维州", "VIC"],
    "australia:AU-NSW": ["NSW", "新州", "New South Wales"],
    "canada:CA-ON": ["Ontario", "安省", "ON"],
    "switzerland:CH-VD": ["Vaud", "沃州", "VD"],
    "singapore:SG": ["Singapore", "SG"],
  };

  const UNIT_SEARCH_ALIASES = {
    "上海交通大学": ["上海交大", "交大", "上交", "SJTU", "Shanghai Jiao Tong University", "Shanghai Jiaotong University"],
    "复旦大学": ["复旦", "Fudan", "Fudan University"],
    "上海人工智能实验室": ["上海AI实验室", "上海AI Lab", "Shanghai AI Lab", "Shanghai AI Laboratory", "Shanghai Artificial Intelligence Laboratory", "SHLAB", "AI Lab", "AI 实验室"],
    "中兴通讯": ["中兴", "ZTE", "ZTE Corporation"],
    "沐曦集成电路": ["沐曦", "MetaX", "MetaX Integrated Circuits"],
    "阿里云": ["阿里", "Aliyun", "Alibaba Cloud"],
    "阿里巴巴": ["阿里", "Alibaba"],
    "XYZ Robotics（星猿哲科技）": ["XYZ Robotics", "星猿哲", "星猿哲科技", "XYZ"],
    "上海交通大学医学院松江研究院": ["松江研究院", "上海交大医学院松江研究院", "SJTU Medicine Songjiang", "SJTU School of Medicine"],
    "上海人工智能实验室 Shark-NLP": ["Shark-NLP", "SharkNLP", "上海AI Lab Shark-NLP", "上海人工智能实验室Shark-NLP", "AI Lab Shark-NLP", "AI 实验室 Shark-NLP"],
    "上海科学智能研究院": ["科学智能研究院", "上海科学智能研究院"],
    "中国科学院微小卫星创新研究院": ["微小卫星", "中科院微小卫星", "微小卫星创新研究院", "CAS Micro-satellite", "Innovation Academy for Microsatellites"],
    "信息工程大学": ["信工大", "解放军信息工程大学", "Information Engineering University", "PLA Information Engineering University"],
    "华东师范大学": ["华东师大", "华师大", "ECNU", "East China Normal University"],
    "华中农业大学": ["华中农大", "HZAU", "Huazhong Agricultural University"],
    "华为终端": ["华为", "Huawei", "Huawei Device"],
    "华为（ICT）": ["华为", "Huawei", "华为ICT", "Huawei ICT"],
    "华为（无线网络研究部）": ["华为", "Huawei", "无线网络研究部", "Huawei Wireless"],
    "华为（昇腾 CANN）": ["华为", "Huawei", "昇腾", "Ascend", "CANN", "昇腾CANN"],
    "南方科技大学": ["南科大", "SUSTech", "SUSTC", "Southern University of Science and Technology"],
    "同济大学": ["同济", "Tongji", "Tongji University"],
    "商汤": ["商汤科技", "SenseTime"],
    "字节跳动 ByteDance Research": ["字节", "字节跳动", "ByteDance", "ByteDance Research"],
    "微软亚洲研究院 MSRA": ["微软亚研", "微软亚洲研究院", "MSRA", "Microsoft Research Asia"],
    "沐曦北京 AI 研究院": ["沐曦", "MetaX", "沐曦北京", "MetaX Beijing"],
    "沐曦股份": ["沐曦", "MetaX", "沐曦股份"],
    "浙江大学": ["浙大", "ZJU", "Zhejiang University"],
    "深圳计算科学研究院": ["深圳计算院", "SICS", "Shenzhen Institute of Computing Sciences"],
    "点点互动": ["点点", "DianDian", "DianDian Interactive"],
    "电子科技大学": ["电子科大", "成电", "UESTC", "University of Electronic Science and Technology of China"],
    "蚂蚁技术研究院": ["蚂蚁", "蚂蚁集团", "Ant Group", "Ant Research"],
    "香港大学 HKU": ["港大", "HKU", "University of Hong Kong", "The University of Hong Kong"],
    "Amazon": ["亚马逊", "Amazon"],
    "Google": ["谷歌", "Google"],
    "Pokee AI": ["Pokee"],
    "QuarkChain": ["夸克链", "QuarkChain"],
    "TXYZ（AI 学术网站）": ["TXYZ", "txyz.ai", "Path Integral Technology", "Path Integral"],
    "俄亥俄州立大学": ["俄亥俄州立", "OSU", "Ohio State University", "The Ohio State University"],
    "加州大学洛杉矶分校 UCLA": ["UCLA", "加州大学洛杉矶分校", "University of California Los Angeles", "UC Los Angeles"],
    "哥伦比亚大学": ["哥大", "Columbia", "Columbia University"],
    "奥本大学": ["奥本", "Auburn", "Auburn University"],
    "约翰·霍普金斯大学": ["霍普金斯", "JHU", "Johns Hopkins", "Johns Hopkins University"],
    "雪城大学": ["雪城", "Syracuse", "Syracuse University"],
    "麻省理工学院 MIT": ["麻省理工", "MIT", "Massachusetts Institute of Technology"],
    "新加坡国立大学 NUS": ["新国大", "NUS", "National University of Singapore"],
    "Duke-NUS": ["Duke-NUS", "杜克NUS", "杜克-新加坡国立大学医学院", "Duke-NUS Medical School"],
    "南洋理工大学 NTU": ["南洋理工", "NTU", "Nanyang Technological University"],
    "新加坡管理大学 SMU": ["新管大", "SMU", "Singapore Management University"],
    "CISPA 亥姆霍兹信息安全中心": ["CISPA", "亥姆霍兹信息安全中心", "Helmholtz Center for Information Security", "CISPA Helmholtz Center"],
    "萨尔大学": ["萨大", "Saarland", "Saarland University", "UdS", "萨尔兰大学"],
    "马克斯·普朗克安全与隐私研究所 MPI-SP": ["MPI-SP", "马普安全与隐私研究所", "Max Planck Institute for Security and Privacy", "Max Planck"],
    "University of Cambridge": ["Cambridge", "University of Cambridge", "剑桥大学", "剑桥"],
    "伦敦大学学院 UCL": ["UCL", "伦敦大学学院", "University College London"],
    "兰卡斯特大学": ["兰卡斯特", "兰卡", "Lancaster", "Lancaster University"],
    "剑桥大学": ["剑桥", "Cambridge", "University of Cambridge"],
    "墨尔本大学": ["墨大", "墨尔本", "Melbourne", "University of Melbourne"],
    "新南威尔士大学 UNSW": ["新南威尔士", "UNSW", "University of New South Wales"],
    "Viggle AI": ["Viggle"],
    "EPFL": ["洛桑联邦理工学院", "EPFL", "Swiss Federal Institute of Technology Lausanne", "École Polytechnique Fédérale de Lausanne"],
  };
  const THEME_SEARCH_ALIASES = {
    "安全与可信": ["安全", "可信", "隐私", "security", "trust", "privacy"],
    "系统与算力": ["系统", "算力", "芯片", "硬件", "GPU", "FPGA", "systems", "computing"],
    "视觉与生成": ["视觉", "生成", "视频", "图像", "vision", "generative", "video"],
    "大模型与语言": ["大模型", "语言", "LLM", "语言模型", "大语言模型", "AI", "language"],
    "智能体与决策": ["智能体", "决策", "自动驾驶", "机器人", "agent", "decision"],
    "科学与生命": ["科学", "生命", "医学", "医疗", "影像", "健康", "生物", "science", "life", "medical"],
    "理论计算": ["理论", "计算", "算法", "图", "theory"],
  };
  // 查询扩展与看板搜索保持一致；地图自身的单位/城市/省份别名仍保存在各自的表里。
  const QUERY_SEARCH_ALIASES = {
    "午餐会": [""], "午餐": [""], "午间": [""], "讲座": [""], "报告": [""], "讲者": [""],
    "音乐": ["语音", "音频", "声音", "声学", "语音编辑"],
    "声音": ["语音", "音频", "声学"],
    "视频": ["回放", "视觉", "生成", "video"],
    "电影": ["视觉", "生成"],
    "机器人": ["具身", "操作", "3D感知", "自动驾驶", "机械臂", "robot"],
    "医疗": ["医学", "影像", "健康", "生物", "medical"],
    "农业": ["智慧农业", "强化学习"],
    "芯片": ["算力", "硬件", "FPGA", "GPU", "chip"],
    "隐私": ["安全", "可信", "对抗", "privacy"],
    "自动驾驶": ["驾驶", "BEV", "感知", "智能体", "autonomous driving"],
    "推荐": ["推荐系统", "个性化"],
    "大模型": ["大语言模型", "LLM", "语言模型", "foundation model", "large language model"],
    "人工智能": ["AI", "大模型", "机器学习", "artificial intelligence"],
    "安全": ["可信", "隐私", "对抗", "security"],
    "联邦学习": ["联邦", "federated learning", "federated"],
    "量子": ["量子计算", "量子性质", "quantum"],
    "图": ["图神经网络", "图论", "图表示"],
  };
  const TALK_TIERS = [
    { id: "low", label: "1 场", min: 1, max: 1, color: "#fac858", glow: "rgba(250,200,88,.72)" },
    { id: "mid", label: "2–3 场", min: 2, max: 3, color: "#91cc75", glow: "rgba(145,204,117,.72)" },
    { id: "high", label: "4+ 场", min: 4, max: Infinity, color: "#66ccff", glow: "rgba(102,204,255,.78)" },
  ];
  // Keep points on the sphere surface; use bump mapping for relief instead of
  // lifting markers above displaced terrain.
  const POINT_ALTITUDE = 0;
  const localFile = location.protocol === "file:";
  const earthUrl = "assets/earth-day-graded-seamless.jpg?v=8k";
  let earthImage, heightImage, starImage;

  // A file:// WebGL canvas cannot use neighbouring JPEGs or load HDR via XHR.
  // The small data URLs also let slow connections show a textured globe first.
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const timer = setTimeout(() => finish(false), 15000);
      function finish(ok) {
        clearTimeout(timer);
        image.onload = image.onerror = null;
        if (ok) resolve(image);
        else reject(new Error("地球贴图未能载入。"));
      }
      image.onload = () => finish(true);
      image.onerror = () => finish(false);
      image.src = src;
    });
  }

  async function prepareTextures() {
    const preview = window.ATLAS_PREVIEW;
    if (!preview && localFile) throw new Error("缺少离线地图资源。");
    const base = preview ? loadImage(preview.earth).catch(error => {
      if (localFile) throw error;
      return loadImage(earthUrl);
    }) : loadImage(earthUrl);
    [earthImage, heightImage, starImage] = await Promise.all([
      base,
      preview ? loadImage(preview.height).catch(() => null) : null,
      preview ? loadImage(preview.stars).catch(() => null) : null,
    ]);
    delete window.ATLAS_PREVIEW;
  }

  async function upgradeTextures(maxTextureSize) {
    const connection = navigator.connection;
    if (localFile || innerWidth < 800 || maxTextureSize < 8192 || connection?.saveData ||
        /(^|-)2g|3g/.test(connection?.effectiveType || "") || earthImage.naturalWidth >= 8192) return;
    // A failed HD download must leave the already working map in place.
    const image = await loadImage(earthUrl).catch(() => null);
    if (!image || globeChart.isDisposed()) return;
    earthImage = image;
    globeChart.setOption({ globe: { baseTexture: earthImage } });
  }
  const RETURN_VIEW_KEY = "lunchAtlas:returnView";
  const RETURN_VIEW_TTL = 30 * 60 * 1000;
  const provinceByName = new Map();
  const admin1ByName = new Map();
  const provinceByKey = new Map();
  const state = {
    selectedCountryId: null,
    selectedProvinceName: null,
    selectedCityKey: null,
    focusedUnitId: null,
    searchMatches: [],
    searchCountries: [],
    searchLectures: [],
    searchExpanded: false,
    searchActiveIndex: -1,
    searchResultElements: [],
    searchQuery: "",
    rotationPreferred: false,
    rotating: false,
  };

  // The detail page's back link restores this snapshot, so returning to the
  // globe lands directly on the previous camera position instead of rotating
  // from the initial view.
  const requestedUnit = new URLSearchParams(window.location.search).get("unit");
  const returnView = readReturnView();
  if (returnView) {
    state.selectedCountryId = returnView.selectedCountryId || null;
    state.selectedProvinceName = returnView.selectedProvinceName || null;
    state.selectedCityKey = returnView.selectedCityKey || null;
    state.focusedUnitId = returnView.focusedUnitId || null;
    state.rotating = Boolean(returnView.rotating);
    state.rotationPreferred = state.rotating;
  }

  const ATLAS_CJK_RE = /[\u4e00-\u9fff]/;
  const pinyinFn = window.pinyinPro && window.pinyinPro.pinyin ? window.pinyinPro.pinyin : null;
  const ATLAS_FUZZY_FIELD_TYPES = new Set([
    "name", "alias", "speaker", "city", "province", "country", "theme", "title", "unit",
  ]);
  const PINYIN_WEIGHT = 0.6;
  const PINYIN_INNER_WEIGHT = 0.4;
  const FUZZY_WEIGHT = 0.15;
  let institutionSearchIndex = null;
  let countrySearchIndex = null;
  let lectureSearchIndex = null;
  let themeSearchIndex = null;
  let citySearchCache = null;

  let globeChart;
  let mapChart;
  let insetOverviewChart = null;
  let insetDetailChart = null;
  let denseCharts = [];
  let focusPulseTimer = null;
  let focusPulseExpanded = false;
  let lastUnitHoverAt = 0;
  let clusterClickTimer = null;

  function readReturnView() {
    try {
      const raw = sessionStorage.getItem(RETURN_VIEW_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(RETURN_VIEW_KEY);
      const snapshot = JSON.parse(raw);
      if (!snapshot || Date.now() - Number(snapshot.savedAt || 0) > RETURN_VIEW_TTL) return null;
      if (
        !Number.isFinite(snapshot.alpha)
        || !Number.isFinite(snapshot.beta)
        || !Number.isFinite(snapshot.distance)
      ) return null;
      return snapshot;
    } catch (error) {
      return null;
    }
  }

  function saveReturnView() {
    if (!globeChart) return;
    try {
      const view = globeChart.getOption().globe[0].viewControl;
      sessionStorage.setItem(RETURN_VIEW_KEY, JSON.stringify({
        alpha: view.alpha,
        beta: view.beta,
        distance: view.distance,
        selectedCountryId: state.selectedCountryId,
        selectedProvinceName: state.selectedProvinceName,
        selectedCityKey: state.selectedCityKey,
        focusedUnitId: state.focusedUnitId,
        rotating: state.rotating,
        savedAt: Date.now(),
      }));
    } catch (error) {
      // Session storage can be unavailable in private or file modes.
    }
  }

  function showFatalError(error) {
    loadingElement.classList.add("is-loaded");
    document.getElementById("fatal-error").hidden = false;
    document.getElementById("error-detail").textContent = String(error && error.message ? error.message : error);
    const fallback = document.getElementById("atlasFallback");
    if (data?.institutions?.length) {
      document.getElementById("error-message").textContent = error.message === "WebGL unavailable"
        ? "浏览器未能启动 WebGL。你可以从下方的单位列表直接查看讲座。"
        : "地图暂时未能加载。你可以重试，也可以从下方的单位列表直接查看讲座。";
    }
    fallback.replaceChildren();
    for (const unit of data?.institutions || []) {
      const link = createElement("a", "", unit.name + " · " + unit.talkCount + " 场");
      link.href = detailUrl(unit);
      fallback.append(link);
    }
  }

  function detailUrl(institution) {
    return `institution.html?id=${encodeURIComponent(institution.id)}`;
  }

  function displayLocation(institution) {
    const parts = [institution.region || institution.country];
    const provinceName = institution.provinceName
      || (provinceDataByKey.get(institutionProvinceKey(institution)) || {}).name;
    if (provinceName && !parts.includes(provinceName)) parts.push(provinceName);
    if (institution.locationPrecision === "country") {
      parts.push("城市未公开");
      return `${parts.join(" · ")}（国家代表位置）`;
    }
    if (institution.city && !parts.includes(institution.city)) parts.push(institution.city);
    return parts.join(" · ");
  }

  function initializeMetadata() {
    document.getElementById("stat-talks").textContent = data.meta.lectureCount;
    document.getElementById("stat-units").textContent = data.meta.institutionCount;
    document.getElementById("stat-years").textContent = `${data.meta.yearStart}—${data.meta.yearEnd}`;
    document.getElementById("source-name").textContent = data.meta.source;
    document.getElementById("location-note").textContent = data.meta.locationNote;
  }

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function talkTier(talkCount) {
    return TALK_TIERS.find((tier) => talkCount >= tier.min && talkCount <= tier.max) || TALK_TIERS[0];
  }

  function hexToRgba(hex, alpha) {
    const value = hex.replace("#", "");
    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);
    return `rgba(${red},${green},${blue},${alpha})`;
  }

  function provinceKeyOf(countryId, province) {
    return `${countryId}:${province}`;
  }

  function institutionProvince(institution) {
    if (institution.province) return institution.province;
    return institution.countryId === "china" ? CITY_PROVINCE[institution.city] || null : null;
  }

  function institutionProvinceKey(institution) {
    const province = institutionProvince(institution);
    return province ? provinceKeyOf(institution.countryId, province) : null;
  }

  function provinceUnits(provinceKey) {
    return institutions.filter((institution) => institutionProvinceKey(institution) === provinceKey);
  }

  function resolveProvinceKey(value) {
    if (!value) return null;
    return provinceByKey.has(value) ? value : provinceKeyOf("china", value);
  }

  function provinceSpeakerCount(provinceKey) {
    const info = provinceDataByKey.get(provinceKey);
    return info ? info.speakerCount : 0;
  }

  function chineseCountryName(mapName) {
    return countryNamesZh[mapName] || mapName;
  }

  function admin1CountryId(mapName) {
    const prefix = String(mapName || "").split("-")[0];
    return ADMIN1_COUNTRY_PREFIX[prefix] || null;
  }

  // 地区表示：国外为「国家—省份」（如「美国—加州」「英国—剑桥郡」）；中国国内只显示省份名称（如「广东」）。
  function provinceDisplayName(province) {
    const name = province.shortName || province.name;
    if (province.countryId === "china") return name;
    const country = countryById.get(province.countryId);
    if (!country || province.name === country.name) return name;
    return `${country.name}—${name}`;
  }

  // 讲者人数 → 亮度：对数刻度，1 人最暗，讲者最多的省份最亮；同一暖金色系，越亮代表讲者越多。
  function provinceBrightness(count) {
    if (!count) return 0;
    const t = Math.log1p(count) / Math.log1p(maxProvinceSpeakers);
    return Math.min(1, Math.max(0, Math.pow(t, 0.72)));
  }

  function provinceColor(count, options = {}) {
    const t = provinceBrightness(count);
    const lift = options.selected ? 0.16 : options.hovered ? 0.08 : 0;
    const hue = 42 - 4 * t;
    const sat = Math.max(30, 92 - 34 * t);
    const light = Math.min(93, 32 + 54 * t + lift * 42);
    const fillAlpha = Math.min(0.95, 0.32 + 0.60 * t + lift);
    const borderLight = Math.min(96, 57 + 36 * t);
    const borderSat = Math.min(100, sat + 8);
    return {
      t,
      areaColor: `hsla(${hue.toFixed(1)}, ${sat.toFixed(1)}%, ${light.toFixed(1)}%, ${fillAlpha.toFixed(3)})`,
      borderColor: `hsla(${(hue + 4).toFixed(1)}, ${borderSat.toFixed(1)}%, ${borderLight.toFixed(1)}%, ${(0.72 + 0.28 * t).toFixed(3)})`,
      shadowColor: `hsla(${hue.toFixed(1)}, 100%, 72%, ${(0.22 + 0.5 * t).toFixed(3)})`,
      shadowBlur: 5 + 13 * t + lift * 24,
      borderWidth: 0.6 + 0.9 * t + lift,
      // 屏幕层标签与榜单色块沿用同一亮度。
      chipBorder: `hsla(${(hue + 4).toFixed(1)}, ${borderSat.toFixed(1)}%, ${borderLight.toFixed(1)}%, ${(0.55 + 0.4 * t).toFixed(3)})`,
      chipCount: `hsl(${hue.toFixed(1)}, 100%, ${(72 + 22 * t).toFixed(1)}%)`,
      swatch: `hsl(${hue.toFixed(1)}, ${sat.toFixed(1)}%, ${light.toFixed(1)}%)`,
    };
  }

  function institutionCityKey(institution) {
    return `${institution.countryId}:${institution.city}`;
  }

  function cityClusterSpeakerCount(units) {
    return new Set(units.flatMap((unit) => unit.speakerNames || [])).size;
  }

  // 拥有多位讲者的城市：在主地球上聚合成一个城市点，并可在局部放大图中查看单位分布。
  function cityClusters() {
    const groups = new Map();
    institutions.forEach((institution) => {
      if (institution.locationPrecision !== "city") return;
      const key = institutionCityKey(institution);
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          city: institution.city,
          countryId: institution.countryId,
          provinceName: institutionProvince(institution),
          provinceKey: institutionProvinceKey(institution),
          coord: institution.baseCoord.slice(),
          units: [],
        });
      }
      groups.get(key).units.push(institution);
    });
    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        speakerCount: cityClusterSpeakerCount(group.units),
        talkCount: new Set(group.units.flatMap((unit) => unit.talks.map((talk) => talk.id))).size,
      }))
      .filter((group) => group.speakerCount >= 2);
  }

  function countryUnits(countryId) {
    return institutions.filter((institution) => institution.countryId === countryId);
  }

  function dominantTier(units) {
    if (!units.length) return TALK_TIERS[0];
    const counts = new Map(TALK_TIERS.map((tier) => [tier.id, 0]));
    units.forEach((unit) => {
      const id = talkTier(unit.talkCount).id;
      counts.set(id, counts.get(id) + 1);
    });
    return TALK_TIERS.reduce((best, tier) =>
      counts.get(tier.id) > counts.get(best.id) ? tier : best, TALK_TIERS[0]);
  }

  function countryTier(countryId) {
    return dominantTier(countryUnits(countryId));
  }

  function geometryCenter(geometry) {
    let minLongitude = 180;
    let maxLongitude = -180;
    let minLatitude = 90;
    let maxLatitude = -90;
    function visit(node) {
      if (!Array.isArray(node)) return;
      if (typeof node[0] === "number" && typeof node[1] === "number") {
        minLongitude = Math.min(minLongitude, node[0]);
        maxLongitude = Math.max(maxLongitude, node[0]);
        minLatitude = Math.min(minLatitude, node[1]);
        maxLatitude = Math.max(maxLatitude, node[1]);
        return;
      }
      node.forEach(visit);
    }
    visit(geometry.coordinates);
    return [(minLongitude + maxLongitude) / 2, (minLatitude + maxLatitude) / 2];
  }

  function initializeProvinces() {
    const map = echarts.getMap("china");
    if (!map || !map.geoJson) throw new Error("中国省级地图未正确载入。");
    map.geoJson.features.forEach((feature) => {
      const name = feature.properties && feature.properties.name;
      if (!name) return;
      const center = feature.properties.cp || feature.properties.center;
      const focus = Array.isArray(center) && center.length >= 2 ? center : geometryCenter(feature.geometry);
      provinceByName.set(name, { name, focus });
    });
    // 其他国家的省级行政区（州 / 邦 / 省 / 大区）：只包含有讲者的地区。
    const worldAdmin1 = echarts.getMap("world-admin1");
    if (!worldAdmin1 || !worldAdmin1.geoJson) throw new Error("世界省级地图未正确载入。");
    worldAdmin1.geoJson.features.forEach((feature) => {
      const name = feature.properties && feature.properties.name;
      if (!name) return;
      const center = feature.properties.cp;
      const focus = Array.isArray(center) && center.length >= 2 ? center : geometryCenter(feature.geometry);
      admin1ByName.set(name, {
        name,
        focus,
        cn: feature.properties.cn || name,
        cnShort: feature.properties.cnShort || feature.properties.cn || name,
      });
    });
    provinces.forEach((province) => {
      const geo = province.countryId === "china"
        ? provinceByName.get(province.province)
        : admin1ByName.get(province.province);
      provinceByKey.set(province.id, { ...province, focus: geo ? geo.focus.slice() : null });
    });
  }

  function closestTargetCoord(coord) {
    const view = globeChart.getOption().globe[0].viewControl;
    const currentBeta = Number(view.beta) || 0;
    // Globe target beta is longitude + 90°. Adding full turns picks the shortest rotation.
    const turns = Math.round((currentBeta - (coord[0] + 90)) / 360);
    return [coord[0] + turns * 360, coord[1]];
  }

  function renderCountryList() {
    const list = document.getElementById("country-list");
    list.replaceChildren();
    countries.forEach((country) => {
      const button = createElement("button", "country-button");
      button.type = "button";
      button.dataset.countryId = country.id;
      button.style.setProperty("--country-color", "#68b8c8");
      button.setAttribute("aria-label", `放大${country.name}，${country.unitCount}家单位，${country.talkCount}场讲座`);
      button.append(createElement("i"));
      button.append(createElement("span", "", country.name));
      button.append(createElement("small", "", country.unitCount));
      button.addEventListener("click", () => selectCountry(country.id));
      list.append(button);
    });
  }

  function textureData() {
    // Country-level highlight is intentionally off. Dense provinces are
    // highlighted individually by the China province layer below.
    const data = countries.map((country) => {
      const selected = state.selectedCountryId === country.id;
      const hasSpeakers = country.speakerCount > 0;
      return {
        name: country.mapName,
        value: country.talkCount,
        itemStyle: {
          areaColor: "rgba(0,0,0,0)",
          borderColor: selected ? "#8fe4ff" : hasSpeakers ? "rgba(122,204,232,.55)" : "rgba(0,0,0,0)",
          borderWidth: selected ? 1 : hasSpeakers ? 0.75 : 0,
          shadowBlur: selected ? 9 : hasSpeakers ? 4 : 0,
          shadowColor: selected ? "rgba(96,210,255,.58)" : "rgba(122,204,232,.30)",
        },
        emphasis: {
          itemStyle: {
            areaColor: "rgba(0,0,0,0)",
            borderColor: "#c9f5ff",
            borderWidth: selected ? 1 : 1,
          },
        },
      };
    });
    // 没有讲者的国家也放入数据项，保证任意国家版图都可悬停高亮、点击显示国名。
    const listed = new Set(data.map((item) => item.name));
    const worldMap = echarts.getMap("world");
    const features = worldMap && worldMap.geoJson ? worldMap.geoJson.features : [];
    features.forEach((feature) => {
      const mapName = feature.properties && feature.properties.name;
      if (!mapName || listed.has(mapName)) return;
      listed.add(mapName);
      data.push({
        name: mapName,
        value: 0,
        itemStyle: { areaColor: "rgba(0,0,0,0)", borderColor: "rgba(0,0,0,0)", borderWidth: 0, shadowBlur: 0 },
        emphasis: {
          itemStyle: { areaColor: "rgba(0,0,0,0)", borderColor: "#c9f5ff", borderWidth: 1 },
        },
      });
    });
    return data;
  }

  function provinceDataItemStyle(count, selected) {
    const tone = provinceColor(count, { selected });
    return {
      areaColor: tone.areaColor,
      borderColor: tone.borderColor,
      borderWidth: tone.borderWidth,
      shadowBlur: tone.shadowBlur,
      shadowColor: tone.shadowColor,
    };
  }

  function provinceSeriesOption() {
    const interactive = state.selectedCountryId === "china";
    return {
      id: "china-provinces",
      name: "中国省份",
      type: "map",
      map: "china",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      boundingCoords: [[-180, 90], [180, -90]],
      roam: false,
      selectedMode: false,
      silent: !interactive,
      z: 8,
      label: { show: false },
      itemStyle: { areaColor: "rgba(0,0,0,0)", borderColor: "rgba(0,0,0,0)", borderWidth: 0 },
      emphasis: { label: { show: false }, itemStyle: { areaColor: "rgba(0,0,0,0)", borderWidth: 0 } },
      data: Array.from(provinceByName.values()).map((province) => {
        const key = provinceKeyOf("china", province.name);
        const count = provinceSpeakerCount(key);
        const selected = interactive && state.selectedProvinceName === key;
        if (!count) {
          // 没有讲者的省份不着色，只在中国被选中时保留很淡的边界。
          return {
            name: province.name,
            value: 0,
            itemStyle: {
              areaColor: "rgba(0,0,0,0)",
              borderColor: interactive ? "rgba(158,205,224,.22)" : "rgba(0,0,0,0)",
              borderWidth: interactive ? 0.22 : 0,
            },
            emphasis: {
              label: { show: false },
              itemStyle: { areaColor: "rgba(0,0,0,0)", borderColor: "rgba(190,228,240,.5)", borderWidth: 0.4 },
            },
            label: { show: false },
          };
        }
        // 有讲者的省份：填充亮度随讲者人数递增，人越多越亮。
        return {
          name: province.name,
          value: count,
          itemStyle: provinceDataItemStyle(count, selected),
          emphasis: {
            label: { show: false },
            itemStyle: {
              areaColor: provinceColor(count, { selected: true }).areaColor,
              borderColor: "#fff3d0",
              borderWidth: 1.4,
            },
          },
          label: { show: false },
        };
      }),
    };
  }

  function admin1SeriesOption() {
    return {
      id: "world-admin1",
      name: "世界省级讲者分布",
      type: "map",
      map: "world-admin1",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      boundingCoords: [[-180, 90], [180, -90]],
      roam: false,
      selectedMode: false,
      silent: false,
      z: 9,
      label: { show: false },
      itemStyle: { areaColor: "rgba(0,0,0,0)", borderColor: "rgba(0,0,0,0)", borderWidth: 0 },
      emphasis: { label: { show: false }, itemStyle: { areaColor: "rgba(0,0,0,0)", borderWidth: 1 } },
      data: admin1Provinces.map((province) => {
        const selected = state.selectedProvinceName === province.id;
        return {
          name: province.province,
          value: province.speakerCount,
          itemStyle: provinceDataItemStyle(province.speakerCount, selected),
          emphasis: {
            label: { show: false },
            itemStyle: {
              areaColor: provinceColor(province.speakerCount, { selected: true }).areaColor,
              borderColor: "#fff3d0",
              borderWidth: 1.4,
            },
          },
          label: { show: false },
        };
      }),
    };
  }

  function createMapTexture(maxTextureSize) {
    const canvas = document.createElement("canvas");
    const width = Math.min(maxTextureSize, innerWidth < 800 ? 2048 : 4096);
    mapChart = echarts.init(canvas, null, {
      renderer: "canvas",
      width,
      height: width / 2,
      devicePixelRatio: 1,
    });
    mapChart.setOption({
      animation: false,
      backgroundColor: "rgba(0,0,0,0)",
      series: [{
        id: "world-texture",
        name: "世界地图",
        type: "map",
        map: "world",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        boundingCoords: [[-180, 90], [180, -90]],
        roam: false,
        selectedMode: false,
        label: { show: false },
        itemStyle: {
          areaColor: "rgba(0,0,0,0)",
          borderColor: "rgba(0,0,0,0)",
          borderWidth: 0,
        },
        emphasis: {
          label: { show: false },
          itemStyle: { areaColor: "rgba(0,0,0,0)", borderColor: "#a8e3f0", borderWidth: 0.8 },
        },
        data: textureData(),
      }, provinceSeriesOption(), admin1SeriesOption()],
    });

    // ECharts GL forwards globe mouse actions to this texture, enabling true polygon clicks.
    mapChart.on("click", (params) => {
      if (params.seriesId === "china-provinces" && state.selectedCountryId === "china") {
        const key = provinceKeyOf("china", params.name);
        const province = provinceDataByKey.get(key);
        if (province) selectProvince(key);
        else if (provinceByName.has(params.name)) showEmptyProvinceHover(params.name, "china-provinces");
        return;
      }
      if (params.seriesId === "world-admin1") {
        const province = admin1ProvinceByMapName.get(params.name);
        if (province) selectProvince(province.id);
        else if (admin1ByName.has(params.name)) showEmptyProvinceHover(params.name, "world-admin1");
        return;
      }
      if (params.seriesId !== "world-texture" || !params.name) return;
      const country = countryByMapName.get(params.name);
      if (country) selectCountry(country.id);
      else showCountryHover(params.name);
    });
    mapChart.on("mouseover", (params) => {
      if (params.seriesId === "world-admin1") {
        const province = admin1ProvinceByMapName.get(params.name);
        if (province) {
          globeElement.style.cursor = "pointer";
          showProvinceHover(province);
          return;
        }
        if (admin1ByName.has(params.name)) {
          globeElement.style.cursor = "pointer";
          showEmptyProvinceHover(params.name, "world-admin1");
        }
        return;
      }
      if (params.seriesId === "china-provinces" && state.selectedCountryId === "china") {
        const province = provinceDataByKey.get(provinceKeyOf("china", params.name));
        if (province) {
          globeElement.style.cursor = "pointer";
          showProvinceHover(province);
          return;
        }
        if (provinceByName.has(params.name)) {
          globeElement.style.cursor = "pointer";
          showEmptyProvinceHover(params.name, "china-provinces");
        }
        return;
      }
      if (params.seriesId === "world-texture" && params.name) globeElement.style.cursor = "pointer";
    });
    mapChart.on("mouseout", (params) => {
      // 只清理省份悬停卡片，避免打断 3D 单位 / 城市点位的悬停；
      // 从底层世界图移入中国省份时也会先收到 world-texture 的 mouseout，这种不算离开。
      if (provinceHoverKey && (params.seriesId === "world-admin1" || params.seriesId === "china-provinces")) {
        hideUnitHover();
      }
    });
  }

  function markerItem(institution) {
    // Hong Kong is pushed away from the Shenzhen cluster along the line through
    // their midpoint; the cluster uses the opposite direction.
    const coord = institution.city === "香港"
      ? shenzhenHkDisplayCoord(institution.coord, -1)
      : institution.coord;
    return {
      id: institution.id,
      name: institution.name,
      // Keep the verified city coordinate as the anchor. `coord` only adds a
      // tiny display-only offset for units sharing the exact same city point,
      // so overlapping tiers (for example Saarbrücken) remain separately
      // legible and keep their own legend color.
      value: [coord[0], coord[1], POINT_ALTITUDE],
    };
  }

  function withInteractionFallback(items) {
    // ECharts GL may not emit events for a series with only one visible point.
    // Keep compatibility points at the poles with zero size, away from all data regions.
    if (items.length !== 1) return items;
    const hiddenPoint = (latitude) => ({
      id: null,
      name: "",
      value: [0, latitude, POINT_ALTITUDE],
      symbolSize: 0,
      itemStyle: { color: "rgba(0,0,0,0)", borderColor: "rgba(0,0,0,0)", borderWidth: 0, opacity: 0 },
      label: { show: false },
    });
    return items.concat([hiddenPoint(-90), hiddenPoint(90)]);
  }

  function markerSeries() {
    const clusters = cityClusters();
    const clusterKeys = new Set(clusters.map((cluster) => cluster.key));
    // 多讲者城市内的单位由城市聚合点代表；其余城市的单位仍逐点显示。
    const isHiddenDenseUnit = (item) => clusterKeys.has(institutionCityKey(item));
    // Visibility is independent of the selected country/province. Zooming in on
    // one region must not make other regions' points disappear.
    const markerUnits = institutions.filter((item) => !isHiddenDenseUnit(item));
    const backgroundUnits = [];
    const countryFocused = Boolean(state.selectedCountryId);
    const focusedInstitution = state.focusedUnitId ? institutionById.get(state.focusedUnitId) : null;
    const focusLabel = focusedInstitution && focusedInstitution.name.length > 24
      ? `${focusedInstitution.name.slice(0, 23)}…`
      : focusedInstitution ? focusedInstitution.name : "";
    const zoomScale = 1;
    const hitSize = 8;
    const backgroundItems = backgroundUnits.map(markerItem);
    const focusedItems = focusedInstitution ? [markerItem(focusedInstitution)] : [];
    const countryClusterItems = clusters
      .map((cluster) => {
        const tier = dominantTier(cluster.units);
        const isChina = cluster.countryId === "china";
        // Keep Singapore's cluster marker blue so it reads as a "4+ lectures" hub,
        // not as a yellow unit.
        const color = cluster.countryId === "singapore" ? "#66ccff" : tier.color;
        const clusterCoord = cluster.city === "深圳"
          ? shenzhenHkDisplayCoord(cluster.coord, 1)
          : cluster.coord;
        return {
          id: `country-cluster:${cluster.key}`,
          name: `${cluster.city} ${cluster.units.length} 家单位`,
          value: [clusterCoord[0], clusterCoord[1], POINT_ALTITUDE],
          countryId: cluster.countryId,
          cityKey: cluster.key,
          cityName: cluster.city,
          unitCount: cluster.units.length,
          symbolSize: isChina ? 13 : 10,
          itemStyle: {
            color,
            borderColor: "rgba(255,255,255,.88)",
            borderWidth: 1,
            opacity: 1,
            shadowBlur: isChina ? 18 : 0,
            shadowColor: isChina ? hexToRgba(color, 0.85) : "transparent",
          },
          // Dense city labels are rendered in a DOM overlay so they cannot
          // intersect or be clipped by the globe surface.
          label: { show: false },
        };
      });
    const tierGroups = TALK_TIERS.map((tier) => ({
      tier,
      items: markerUnits
        .filter((institution) => talkTier(institution.talkCount).id === tier.id)
        .map(markerItem),
    }));
    const glowSizes = { low: 11, mid: 14, high: 18 };
    const coreSizes = { low: 5.5, mid: 7, high: 9 };
    const glowOpacity = { low: 0.12, mid: 0.14, high: 0.16 };

    const glows = tierGroups.map(({ tier, items }) => ({
      id: `institution-glow-${tier.id}`,
      name: `${tier.label}单位光晕`,
      type: "scatter3D",
      coordinateSystem: "globe",
      data: items,
      symbol: "circle",
      symbolSize: glowSizes[tier.id] * zoomScale,
      distanceToGlobe: 2.6,
      silent: true,
      blendMode: "lighter",
      itemStyle: {
        color: tier.glow,
        opacity: countryFocused ? glowOpacity[tier.id] * 1.5 : glowOpacity[tier.id],
      },
      label: { show: false },
    }));
    const cores = tierGroups.map(({ tier, items }) => ({
      id: `institution-core-${tier.id}`,
      name: `${tier.label}讲者单位`,
      type: "scatter3D",
      coordinateSystem: "globe",
      data: items,
      symbol: "circle",
      symbolSize: coreSizes[tier.id] * zoomScale,
      distanceToGlobe: 3.4,
      silent: true,
      // Dense city clusters overlap heavily. Source-over keeps the tier hue
      // instead of clipping additive overlaps to white.
      blendMode: "source-over",
      itemStyle: {
        color: tier.color,
        borderColor: countryFocused ? "rgba(255,255,255,.72)" : "rgba(255,255,255,.32)",
        borderWidth: countryFocused ? 1 : 0.4,
        opacity: 1,
      },
      label: { show: false },
    }));

    return [
      ...glows,
      {
        id: "institutions-background",
        name: "其他国家单位",
        type: "scatter3D",
        coordinateSystem: "globe",
        data: backgroundItems,
        symbol: "circle",
        symbolSize: 2.8,
        distanceToGlobe: 2.2,
        silent: true,
        blendMode: "source-over",
        itemStyle: { color: "rgba(139,190,207,.75)", opacity: 0.34, borderWidth: 0 },
        label: { show: false },
      },
      ...cores,
      {
        id: "dense-city-halo",
        name: "密集城市光晕",
        type: "scatter3D",
        coordinateSystem: "globe",
        data: withInteractionFallback(countryClusterItems
          .filter((item) => item.countryId === "china")
          .map((item) => ({ ...item, symbolSize: 38, label: { show: false }, itemStyle: { color: "rgba(255,199,111,.13)" } }))),
        symbol: "circle",
        distanceToGlobe: 1.2,
        silent: true,
        blendMode: "lighter",
        label: { show: false },
      },
      {
        id: "dense-country-cluster",
        name: "密集城市单位",
        type: "scatter3D",
        coordinateSystem: "globe",
        data: withInteractionFallback(countryClusterItems),
        symbol: "circle",
        symbolSize: 10,
        distanceToGlobe: 0,
        silent: false,
        tooltip: { show: false },
        blendMode: "source-over",
        label: { show: false },
        // Suppress the 3D series' default emphasis label (it renders the
        // altitude value "0" near the marker on hover).
        emphasis: { label: { show: false } },
      },
      {
        id: "focused-pulse",
        name: "搜索焦点光圈",
        type: "scatter3D",
        coordinateSystem: "globe",
        data: focusedItems,
        symbol: "circle",
        symbolSize: 20,
        animationDurationUpdate: 850,
        animationEasingUpdate: "cubicOut",
        distanceToGlobe: 4.2,
        silent: true,
        blendMode: "lighter",
        itemStyle: {
          color: "rgba(0,0,0,0)",
          borderColor: "#ffe07d",
          borderWidth: 1.2,
          opacity: 0.5,
        },
        label: { show: false },
      },
      {
        id: "focused-unit",
        name: "搜索定位单位",
        type: "scatter3D",
        coordinateSystem: "globe",
        data: focusedItems,
        symbol: "circle",
        symbolSize: 8,
        distanceToGlobe: 4.8,
        silent: true,
        blendMode: "lighter",
        itemStyle: { color: "#ffe36e", borderColor: "#fffbe6", borderWidth: 0.9, opacity: 1 },
        label: {
          show: Boolean(focusedInstitution),
          position: "top",
          distance: 14,
          formatter: focusLabel,
          textStyle: {
            fontSize: 10,
            color: "#f7f7e8",
            backgroundColor: "rgba(4,12,20,.84)",
            borderColor: "rgba(250,200,88,.32)",
            borderWidth: 1,
            borderRadius: 4,
            padding: [5, 8],
          },
        },
      },
      {
        id: "institutions",
        name: "讲者单位交互感应区",
        type: "scatter3D",
        coordinateSystem: "globe",
        data: withInteractionFallback(markerUnits.map(markerItem)),
        symbol: "circle",
        symbolSize: hitSize,
        distanceToGlobe: 5.2,
        silent: false,
        tooltip: { show: false },
        blendMode: "source-over",
        itemStyle: { color: "#ffffff", opacity: 0.01, borderWidth: 0 },
        emphasis: { itemStyle: { opacity: 0.016 }, label: { show: false } },
        label: { show: false },
      },
    ];
  }

  function createGlobe() {
    globeChart = echarts.init(globeElement, null, {
      renderer: "canvas", devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    });
    globeChart.setOption({
      animation: !reducedMotion,
      backgroundColor: "transparent",
      // All globe labels are custom DOM (water-drop pin + card); disable the
      // chart-level tooltip so hovering a cluster never shows a raw "0".
      tooltip: { show: false },
      globe: {
        baseTexture: earthImage,
        heightTexture: heightImage || "none",
        displacementScale: 0.005,
        displacementQuality: "high",
        globeRadius: 100,
        globeOuterRadius: 100,
        shading: "realistic",
        realisticMaterial: {
          roughness: 0.96,
          metalness: 0,
        },
        environment: starImage || "#050b14",
        atmosphere: {
          show: returnView ? returnView.distance > 150 : true,
          offset: 0.08,
          color: "#477a99",
          glowPower: 30,
          innerGlowPower: 0,
        },
        // The ECharts GL post-processing pass produces a thin vertical artifact
        // along the sphere seam on this globe. Disable it and keep the raw
        // WebGL antialiased render instead.
        postEffect: {
          enable: false,
          FXAA: { enable: false },
          depthOfField: { enable: false },
        },
        temporalSuperSampling: {
          enable: false,
        },
        light: {
          main: { color: "#ffffff", intensity: 0.42, alpha: 35, beta: -25, shadow: false },
          ambient: { color: "#e4f0ff", intensity: localFile ? 0.93 : 0.16 },
          ambientCubemap: localFile ? {} : {
            texture: "assets/lake.hdr",
            exposure: 1.1,
            diffuseIntensity: 1.0,
            specularIntensity: 0,
          },
        },
        layers: [{
          type: "blend",
          blendTo: "emission",
          texture: mapChart,
          intensity: 0.95,
        }],
        viewControl: {
          targetCoord: returnView ? null : [105, 20],
          alpha: returnView ? returnView.alpha : undefined,
          beta: returnView ? returnView.beta : undefined,
          distance: returnView ? returnView.distance : 172,
          minDistance: 45,
          maxDistance: 320,
          autoRotate: state.rotating,
          autoRotateDirection: "cw",
          autoRotateSpeed: 1.2,
          autoRotateAfterStill: 8,
          // 手感调校（原来为 0.18 / 1.05 / 1.55）：滚轮每格缩放幅度约为原来的 2.6 倍，
          // 拖拽旋转约为原来的 1.7 倍；damping 略升，让惯性滑行更顺、不急停。
          damping: 0.24,
          rotateSensitivity: 1.7,
          zoomSensitivity: 4,
        },
      },
      series: markerSeries(),
    });

    globeChart.on("mouseover", { seriesId: "institutions" }, (params) => {
      if (params.data && params.data.id) showUnitHover(params);
    });
    globeChart.on("mousemove", { seriesId: "institutions" }, (params) => {
      if (params.data && params.data.id) showUnitHover(params);
    });
    globeChart.on("mouseout", { seriesId: "institutions" }, hideUnitHover);
    globeChart.on("mouseover", { seriesId: "dense-country-cluster" }, showClusterHover);
    globeChart.on("mousemove", { seriesId: "dense-country-cluster" }, showClusterHover);
    globeChart.on("mouseout", { seriesId: "dense-country-cluster" }, hideUnitHover);
    // Clear only over empty space; do not race the 3D hit area on the same mousemove.
    globeChart.getZr().on("mousemove", (event) => {
      if (!event.target && !provinceHoverKey && performance.now() - lastUnitHoverAt > 90) hideUnitHover();
    });
    // zrender 在指针移入 GL 代理图层（纹理省份）时也会触发 globalout；
    // 省份悬停由 mapChart mouseout 与 #globe 的 pointerleave 清理，这里不打断它。
    globeChart.getZr().on("globalout", () => {
      if (!provinceHoverKey) hideUnitHover();
    });
    globeChart.on("click", { seriesId: "institutions" }, (params) => {
      if (!params.data || !params.data.id) return;
      const institution = institutionById.get(params.data.id);
      if (institution) window.location.href = detailUrl(institution);
    });
    globeChart.on("click", { seriesId: "dense-country-cluster" }, (params) => {
      if (!params.data) return;
      if (params.data.cityKey) {
        showClusterHover(params);
        zoomToCity(params.data.cityKey);
        return;
      }
      const countryId = params.data.countryId;
      if (!countryId || !countryById.has(countryId)) return;
      // Show the water-drop label at the cluster before the camera moves.
      showClusterHover(params);
      if (clusterClickTimer) window.clearTimeout(clusterClickTimer);
      clusterClickTimer = window.setTimeout(() => {
        clusterClickTimer = null;
        selectCountry(countryId);
      }, 450);
    });
    // Keep "退出放大" enabled for wheel zoom as well as country/province clicks.
    globeChart.on("finished", updateExitZoomButton);
  }

  function getInsetCountryClusters() {
    if (!state.selectedCountryId) return [];
    return cityClusters()
      .filter((cluster) => cluster.countryId === state.selectedCountryId)
      .sort((a, b) => b.units.length - a.units.length || a.city.localeCompare(b.city, "zh-CN"));
  }

  function getInsetScopeClusters() {
    const clusters = getInsetCountryClusters();
    if (!state.selectedProvinceName) return clusters;
    return clusters.filter((cluster) => cluster.provinceKey === state.selectedProvinceName);
  }

  function getActiveInsetCity() {
    const scope = getInsetScopeClusters();
    if (!scope.length) return null;
    return scope.find((cluster) => cluster.key === state.selectedCityKey) || scope[0];
  }

  function singaporeCampusCoord(institution) {
    const name = institution.name || "";
    if (name.includes("国立")) return [103.7764, 1.2966]; // NUS, Kent Ridge
    if (name.includes("南洋理工")) return [103.6831, 1.3483]; // NTU, Jurong West
    if (name.includes("管理大学")) return [103.8501, 1.2966]; // SMU, Bras Basah
    if (name.toLowerCase().includes("duke")) return [103.8343, 1.2797]; // Duke-NUS, Outram
    return null;
  }

  // Display-only anchors inside the city's land area. The verification point for
  // every unit is still its true city coordinate on the main globe; the inset
  // spreads same-city units around a nearby inland anchor so no dot lands in the
  // sea or a lake.
  const CITY_INSET_ANCHORS = {
    "上海": [121.40, 31.235],
    "北京": [116.40, 39.93],
    "深圳": [114.06, 22.615],
    "杭州": [120.19, 30.31],
    "西雅图": [-122.332, 47.606],
    "萨尔布吕肯": [6.997, 49.240],
    "剑桥": [0.121, 52.205],
    "锡拉丘兹": [-76.147, 43.048],
    "悉尼": [151.215, -33.88],
  };
  const CITY_INSET_RADIUS_SCALE = { "杭州": 1.7, "北京": 1.5 };
  // 近似真实校区/办公地点坐标。只用于多讲者城市的局部放大图；
  // 同一地点或距离过近的单位会适度拉开，保证圆点不重叠。
  const CITY_UNIT_COORDS = {
    "上海": {
      "上海交通大学": [121.437, 31.025],
      "复旦大学": [121.503, 31.300],
      "上海人工智能实验室": [121.443, 31.209],
      "沐曦集成电路": [121.583, 31.220],
      "XYZ Robotics（星猿哲科技）": [121.420, 31.163],
      "上海交通大学医学院松江研究院": [121.227, 31.032],
      "上海人工智能实验室 Shark-NLP": [121.499, 31.205],
      "中国科学院微小卫星创新研究院": [121.594, 31.111],
      "华东师范大学": [121.396, 31.232],
      "商汤": [121.476, 31.166],
      "沐曦股份": [121.622, 31.190],
    },
    "北京": {
      "字节跳动 ByteDance Research": [116.397, 39.984],
      "微软亚洲研究院 MSRA": [116.340, 39.983],
      "沐曦北京 AI 研究院": [116.296, 39.986],
      "点点互动": [116.481, 39.997],
    },
    "深圳": {
      "中兴通讯": [113.944, 22.535],
      "华为终端": [114.038, 22.665],
      "华为（ICT）": [114.078, 22.665],
      "华为（无线网络研究部）": [114.038, 22.635],
      "华为（昇腾 CANN）": [114.078, 22.635],
      "南方科技大学": [113.999, 22.600],
      "深圳计算科学研究院": [114.057, 22.545],
    },
    "杭州": {
      "阿里云": [120.006, 30.295],
      "阿里巴巴": [120.046, 30.295],
      "浙江大学": [120.087, 30.263],
      "蚂蚁技术研究院": [120.026, 30.263],
    },
    "西雅图": {
      "Amazon": [-122.3375, 47.6226],
      "Pokee AI": [-122.3321, 47.6062],
    },
    "萨尔布吕肯": {
      "CISPA 亥姆霍兹信息安全中心": [7.0450, 49.2565],
      "萨尔大学": [7.0414, 49.2550],
    },
    "剑桥": {
      "University of Cambridge": [0.1134, 52.2043],
      "剑桥大学": [0.1218, 52.2053],
    },
    "锡拉丘兹": {
      "雪城大学": [-76.1474, 43.0481],
    },
    "悉尼": {
      "新南威尔士大学 UNSW": [151.2313, -33.9173],
    },
  };
  // The detail inset zooms to the urban core instead of the whole prefecture.
  // Each bound is [top-left, bottom-right] and leaves room around the dots.
  const CITY_INSET_BOUNDS = {
    "上海": [[121.18, 31.36], [121.66, 30.98]],
    "北京": [[116.20, 40.05], [116.60, 39.75]],
    "深圳": [[113.90, 22.75], [114.28, 22.48]],
    "杭州": [[119.98, 30.43], [120.40, 30.16]],
    "西雅图": [[-122.52, 47.79], [-122.17, 47.43]],
    "萨尔布吕肯": [[6.78, 49.36], [7.19, 49.14]],
    "剑桥": [[0.03, 52.27], [0.23, 52.13]],
    "锡拉丘兹": [[-76.26, 43.12], [-76.02, 42.95]],
    "悉尼": [[151.01, -33.76], [151.34, -34.07]],
  };
  // Overview mini-map framing for non-China, non-Singapore countries (world map view).
  const COUNTRY_OVERVIEW_BOUNDS = {
    "usa": [[-125.5, 50.5], [-66, 24]],
    "germany": [[5.5, 55.3], [15.4, 47.1]],
    "uk": [[-8.8, 59.4], [2.2, 49.7]],
    "australia": [[112, -10], [154.8, -44]],
    "canada": [[-141, 70], [-52, 41.5]],
    "switzerland": [[5.7, 48], [10.7, 45.6]],
  };

  function denseCityUnitCoord(cluster, institution) {
    if (!institution) return null;
    const cityCoords = CITY_UNIT_COORDS[cluster.city];
    return cityCoords && cityCoords[institution.name] ? cityCoords[institution.name].slice() : null;
  }

  function cityScatterCoord(cluster, index, institution) {
    // Singapore units use their known campus coordinates in the enlargement.
    if (cluster.city === "新加坡" && institution) {
      const campus = singaporeCampusCoord(institution);
      if (campus) return campus;
    }
    const exact = denseCityUnitCoord(cluster, institution);
    if (exact) {
      const sameBefore = cluster.units.slice(0, index).filter((unit) => {
        const coord = denseCityUnitCoord(cluster, unit);
        return coord && coord[0] === exact[0] && coord[1] === exact[1];
      }).length;
      if (!sameBefore) return exact;
      const ring = Math.floor(sameBefore / 4);
      const position = sameBefore % 4;
      const angle = position * Math.PI / 2 + Math.PI / 4;
      const radius = 0.0035 + ring * 0.003;
      const longitudeScale = Math.max(Math.cos(exact[1] * Math.PI / 180), 0.25);
      return [
        exact[0] + radius * Math.cos(angle) / longitudeScale,
        exact[1] + radius * Math.sin(angle),
      ];
    }
    const anchor = CITY_INSET_ANCHORS[cluster.city];
    if (!anchor) return cluster.coord.slice();
    const count = cluster.units.length;
    if (count === 1) return anchor.slice();
    const ringCapacity = 8;
    const ring = Math.floor(index / ringCapacity);
    const position = index % ringCapacity;
    const inRing = Math.min(ringCapacity, count - ring * ringCapacity);
    const angle = 2 * Math.PI * position / inRing + ring * 0.55 - Math.PI / 2;
    const radius = (0.045 + ring * 0.035) * (CITY_INSET_RADIUS_SCALE[cluster.city] || 1);
    const longitudeScale = Math.max(Math.cos(anchor[1] * Math.PI / 180), 0.25);
    return [
      anchor[0] + radius * Math.cos(angle) / longitudeScale,
      anchor[1] + radius * Math.sin(angle),
    ];
  }

  function insetTooltip(params) {
    if (!params.data) return "";
    const name = params.data.name || "";
    const talkCount = params.data.talkCount ? `<br/>${params.data.talkCount} 场讲座` : "";
    const unitCount = params.data.unitCount ? `<br/>${params.data.unitCount} 家单位` : "";
    return `<strong>${name}</strong>${unitCount}${talkCount}`;
  }

  function renderInsetOverview(country, activeCity, clusters) {
    if (!insetOverviewChart) return;
    const china = country.id === "china";
    const singapore = country.id === "singapore";
    const worldOverview = !china && !singapore;
    const regions = [];
    const selectedProvince = china && state.selectedProvinceName ? provinceByKey.get(state.selectedProvinceName) : null;
    const highlightedProvince = selectedProvince ? selectedProvince.province : (activeCity && activeCity.provinceName);
    if (china && highlightedProvince) {
      regions.push({
        name: highlightedProvince,
        itemStyle: { areaColor: "rgba(102,204,255,.20)", borderColor: "rgba(228,252,255,.8)", borderWidth: 1.1 },
      });
    }
    if (worldOverview) {
      regions.push({
        name: country.mapName,
        itemStyle: { areaColor: "rgba(102,204,255,.20)", borderColor: "rgba(228,252,255,.8)", borderWidth: 1.1 },
      });
    }
    // Nearby cities (Shanghai/Hangzhou, Cambridge/London) would otherwise overlap their labels on
    // the small country overview.
    const overviewLabelPosition = { "上海": "right", "杭州": "left", "深圳": "bottom", "北京": "top", "剑桥": "right", "伦敦": "left" };
    const overviewData = clusters.map((cluster) => ({
      name: cluster.city,
      value: [cluster.coord[0], cluster.coord[1], cluster.units.length],
      cityKey: cluster.key,
      unitCount: cluster.units.length,
      symbolSize: activeCity && activeCity.key === cluster.key ? 10 : 7,
      itemStyle: { color: activeCity && activeCity.key === cluster.key ? "#fff1c4" : "#ffc76f", borderColor: "#2a1b11", borderWidth: 1 },
      label: { position: overviewLabelPosition[cluster.city] || "right", distance: 6 },
    }));
    const geo = {
      map: china ? "china" : singapore ? "city-singapore" : "world",
      roam: false,
      left: china ? 10 : 8,
      right: china ? 10 : 8,
      top: 8,
      bottom: 8,
      aspectScale: china ? 0.86 : 1,
      label: { show: false },
      itemStyle: { areaColor: "#0d2433", borderColor: "rgba(123, 180, 208, .42)", borderWidth: singapore ? 0.35 : 0.55 },
      emphasis: { label: { show: false }, itemStyle: { areaColor: "rgba(91,180,201,.20)", borderColor: "#eafdff" } },
      regions,
    };
    if (worldOverview && COUNTRY_OVERVIEW_BOUNDS[country.id]) {
      geo.boundingCoords = COUNTRY_OVERVIEW_BOUNDS[country.id];
    }
    insetOverviewChart.setOption({
      animationDurationUpdate: reducedMotion ? 0 : 450,
      tooltip: { trigger: "item", confine: true, formatter: insetTooltip, backgroundColor: "rgba(8,18,31,.96)", borderColor: "rgba(151,194,218,.35)", textStyle: { color: "#eef7fb", fontSize: 11 } },
      geo,
      series: [{
        type: "scatter",
        coordinateSystem: "geo",
        data: overviewData,
        symbol: "circle",
        label: {
          show: true,
          position: "right",
          distance: 4,
          formatter: (params) => `${params.name} ${params.data.unitCount}`,
          textStyle: { color: "#ffe5b6", fontSize: 8, backgroundColor: "rgba(11,22,34,.82)", padding: [2, 4], borderRadius: 3 },
        },
        emphasis: { scale: 1.35, label: { show: true, textStyle: { color: "#ffffff" } } },
      }],
    }, true);
    insetOverviewChart.resize();
  }

  function renderInsetDetail(city) {
    if (!insetDetailChart || !city) return;
    const config = CITY_DETAIL_MAPS[city.city] || { map: "world", radius: 0.1 };
    const points = city.units.map((institution, index) => {
      // The main globe keeps the true city coordinate. In this enlargement,
      // same-city units are fanned out slightly so each unit has its own dot.
      const coord = cityScatterCoord(city, index, institution);
      const focused = state.focusedUnitId === institution.id;
      const tier = talkTier(institution.talkCount);
      const coreSize = focused ? 12 : institution.talkCount >= 4 ? 9 : institution.talkCount >= 2 ? 8 : 7;
      return {
        name: institution.name,
        value: coord,
        institutionId: institution.id,
        unitCount: 1,
        talkCount: institution.talkCount,
        symbolSize: coreSize,
        itemStyle: {
          color: focused ? "#ffe36e" : tier.color,
          borderColor: focused ? "#ffffff" : "rgba(255,255,255,.75)",
          borderWidth: focused ? 1.8 : 0.8,
          shadowBlur: focused ? 14 : 7,
          shadowColor: focused ? "rgba(255,227,110,.9)" : tier.glow,
        },
        label: {
          show: focused,
          position: "top",
          distance: 5,
          formatter: institution.name,
          textStyle: { color: "#fffbed", fontSize: 8, backgroundColor: "rgba(9,18,30,.9)", padding: [2, 4], borderRadius: 3 },
        },
      };
    });
    const geo = {
      id: "inset-detail-geo",
      map: config.map,
      roam: true,
      scaleLimit: { min: 1, max: 8 },
      left: 5,
      right: 5,
      top: 5,
      bottom: 5,
      label: (config.map === "world" || config.map === "city-singapore")
        ? { show: false }
        : { show: true, color: "rgba(214,234,244,.40)", fontSize: 6 },
      itemStyle: {
        areaColor: "#102e40",
        borderColor: "rgba(132, 187, 211, .42)",
        borderWidth: config.map === "city-singapore" ? 0.35 : 0.55,
      },
      emphasis: { label: { show: false }, itemStyle: { areaColor: "rgba(100,183,204,.22)", borderColor: "#f0fdff" } },
    };
    const insetBounds = CITY_INSET_BOUNDS[city.city];
    if (insetBounds) geo.boundingCoords = insetBounds;
    else if (config.boundingCoords) geo.boundingCoords = config.boundingCoords;
    insetDetailChart.setOption({
      animationDurationUpdate: reducedMotion ? 0 : 450,
      tooltip: { trigger: "item", confine: true, formatter: insetTooltip, backgroundColor: "rgba(8,18,31,.96)", borderColor: "rgba(151,194,218,.35)", textStyle: { color: "#eef7fb", fontSize: 11 } },
      geo,
      series: [{
        type: "scatter",
        coordinateSystem: "geo",
        data: points,
        symbol: "circle",
        emphasis: {
          scale: 1.4,
          label: { show: true, position: "top", distance: 5, formatter: "{b}", textStyle: { color: "#fff", fontSize: 8, backgroundColor: "rgba(9,18,30,.94)", padding: [2, 4], borderRadius: 3 } },
        },
      }],
    }, true);
    insetDetailChart.resize();
  }

  function renderInsetUnitList(city) {
    const list = document.getElementById("inset-unit-list");
    list.replaceChildren();
    const units = city.units.slice().sort((a, b) =>
      b.talkCount - a.talkCount || a.name.localeCompare(b.name, "zh-CN"));
    units.forEach((institution) => {
      const link = createElement("a", "inset-unit-row");
      link.href = detailUrl(institution);
      link.title = `查看${institution.name}的讲座`;
      link.append(createElement("span", "inset-unit-name", institution.name));
      link.append(createElement("span", "inset-unit-meta", `${institution.talkCount} 场`));
      list.append(link);
    });
    list.hidden = units.length === 0;
  }

  function zoomInsetDetail(factor) {
    if (!insetDetailChart) return;
    insetDetailChart.dispatchAction({
      type: "geoRoam",
      componentType: "geo",
      geoId: "inset-detail-geo",
      zoom: factor,
      originX: insetDetailChart.getWidth() / 2,
      originY: insetDetailChart.getHeight() / 2,
    });
  }

  function updateZoomInset() {
    const panel = document.getElementById("zoom-inset");
    const country = state.selectedCountryId ? countryById.get(state.selectedCountryId) : null;
    const allClusters = country ? getInsetCountryClusters() : [];
    const scopeClusters = country ? getInsetScopeClusters() : [];
    if (!country || !scopeClusters.length) {
      panel.hidden = true;
      return;
    }
    const activeCity = getActiveInsetCity() || scopeClusters[0];
    panel.hidden = false;
    document.getElementById("inset-title").textContent = `${activeCity.city} · 局部放大`;
    document.getElementById("inset-overview-caption").textContent = country.id === "china" ? "点击省份放大 / 切换城市" : "点击城市放大";
    document.getElementById("inset-detail-title").textContent = `${activeCity.city} 城市细节`;
    document.getElementById("inset-detail-caption").textContent = `${activeCity.units.length} 家单位 · 滚轮缩放 / 拖拽 · 点击圆点查看`;

    const tabs = document.getElementById("inset-city-tabs");
    tabs.replaceChildren();
    allClusters.forEach((cluster) => {
      const button = createElement("button", `inset-city-chip${cluster.key === activeCity.key ? " is-active" : ""}`);
      button.type = "button";
      button.textContent = `${cluster.city} ${cluster.units.length}`;
      button.title = `放大到${cluster.city}的局部单位`;
      button.addEventListener("click", () => zoomToCity(cluster.key));
      tabs.append(button);
    });

    renderInsetOverview(country, activeCity, allClusters);
    renderInsetDetail(activeCity);
    renderInsetUnitList(activeCity);
  }

  function initializeInsetCharts() {
    const overviewElement = document.getElementById("inset-overview");
    const detailElement = document.getElementById("inset-detail");
    const insetDpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    insetOverviewChart = echarts.init(overviewElement, null, {
      renderer: "canvas",
      width: 276,
      height: 104,
      devicePixelRatio: insetDpr,
    });
    insetDetailChart = echarts.init(detailElement, null, {
      renderer: "canvas",
      width: 276,
      height: 132,
      devicePixelRatio: insetDpr,
    });
    insetOverviewChart.on("click", (params) => {
      if (params.seriesType === "scatter" && params.data && params.data.cityKey) {
        zoomToCity(params.data.cityKey);
        return;
      }
      if (params.componentType === "geo" && state.selectedCountryId === "china" && provinceByName.has(params.name)) {
        selectProvince(params.name);
        return;
      }
      if (params.componentType === "geo" && state.selectedCountryId === "singapore") {
        const cluster = getInsetCountryClusters()[0];
        if (cluster) zoomToCity(cluster.key);
      }
    });
    insetDetailChart.on("click", (params) => {
      if (params.data && params.data.institutionId) {
        const institution = institutionById.get(params.data.institutionId);
        if (institution) window.location.href = detailUrl(institution);
      }
    });
    document.getElementById("inset-overview").addEventListener("mouseenter", (event) => {
      event.currentTarget.style.cursor = "pointer";
    });
    document.getElementById("inset-overview").addEventListener("mouseleave", (event) => {
      event.currentTarget.style.cursor = "default";
    });
    document.getElementById("inset-zoom-in").addEventListener("click", () => zoomInsetDetail(1.5));
    document.getElementById("inset-zoom-out").addEventListener("click", () => zoomInsetDetail(1 / 1.5));
    document.getElementById("inset-zoom-reset").addEventListener("click", () => {
      const city = getActiveInsetCity();
      if (city) renderInsetDetail(city);
    });
    document.getElementById("inset-close").addEventListener("click", () => {
      document.getElementById("zoom-inset").hidden = true;
    });
  }

  function initializeDenseInsets() {
    const grid = document.getElementById("dense-grid");
    if (!grid) return;
    grid.replaceChildren();
    const clusters = cityClusters().slice().sort((a, b) =>
      b.units.length - a.units.length
      || b.speakerCount - a.speakerCount
      || Number(b.countryId === "china") - Number(a.countryId === "china")
      || a.city.localeCompare(b.city, "zh-CN"));
    clusters.forEach((cluster) => {
      const config = CITY_DETAIL_MAPS[cluster.city];
      const map = config ? config.map : null;
      if (!map) return;
      const card = createElement("button", "dense-card");
      card.type = "button";
      card.dataset.denseCity = cluster.city;
      card.title = `${cluster.city}：${cluster.speakerCount} 位讲者 · ${cluster.units.length} 家单位，点击局部放大`;
      const head = createElement("span", "dense-card-head");
      const countWrap = createElement("span", "dense-card-count");
      countWrap.append(createElement("b", "", String(cluster.speakerCount)));
      countWrap.append(createElement("em", "", "位"));
      head.append(createElement("span", "", cluster.city), countWrap);
      const element = createElement("div", "dense-map");
      element.setAttribute("role", "img");
      element.setAttribute("aria-label", `${cluster.city}讲者单位分布小图`);
      card.append(head, element);
      grid.append(card);
      const chart = echarts.init(element, null, { renderer: "canvas" });
      const points = cluster.units.map((unit, index) => ({
        value: cityScatterCoord(cluster, index, unit),
        symbolSize: 4,
        itemStyle: {
          color: talkTier(unit.talkCount).color,
          borderColor: "rgba(255,255,255,.72)",
          borderWidth: 0.4,
        },
      }));
      const cardGeo = {
        map,
        roam: false,
        silent: true,
        label: { show: false },
        itemStyle: { areaColor: "#0d2637", borderColor: "rgba(132,187,211,.45)", borderWidth: 0.4 },
        emphasis: { disabled: true },
      };
      const cardBounds = CITY_INSET_BOUNDS[cluster.city] || config.boundingCoords;
      if (cardBounds) cardGeo.boundingCoords = cardBounds;
      chart.setOption({
        animation: false,
        geo: cardGeo,
        series: [{
          type: "scatter",
          coordinateSystem: "geo",
          data: points,
          symbol: "circle",
          silent: true,
          label: { show: false },
          emphasis: { disabled: true },
        }],
        tooltip: { show: false },
      });
      card.addEventListener("click", () => zoomToCity(cluster.key));
      denseCharts.push({ chart, cluster });
    });
  }

  function updateDenseInsets() {
    const panel = document.getElementById("dense-insets");
    if (!panel) return;
    panel.hidden = Boolean(state.selectedCountryId || state.selectedProvinceName || state.selectedCityKey);
  }

  let lastPointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  let provinceHoverKey = null;

  function showHoverAtPoint(clientX, clientY, name, location, action) {
    lastUnitHoverAt = performance.now();
    const bounds = globeElement.getBoundingClientRect();
    const x = clientX - bounds.left;
    const y = clientY - bounds.top;

    document.getElementById("hover-name").textContent = name;
    document.getElementById("hover-location").textContent = location;
    document.getElementById("hover-action").textContent = action;
    pinElement.style.left = `${x}px`;
    pinElement.style.top = `${y}px`;
    hoverCard.style.visibility = "hidden";
    hoverCard.classList.add("is-visible");
    const cardWidth = hoverCard.offsetWidth || 238;
    const cardHeight = hoverCard.offsetHeight || 100;
    const placeLeft = x + cardWidth + 50 > bounds.width;
    const cardX = placeLeft ? x - cardWidth - 29 : x + 29;
    const cardY = Math.max(10, Math.min(y - cardHeight - 25, bounds.height - cardHeight - 10));
    hoverCard.style.left = `${Math.max(10, cardX)}px`;
    hoverCard.style.top = `${cardY}px`;
    hoverCard.style.visibility = "visible";
    pinElement.classList.add("is-visible");
    globeElement.style.cursor = "pointer";
  }

  function showHoverAt(params, name, location, action) {
    provinceHoverKey = null;
    const originalEvent = params.event && (params.event.event || params.event);
    if (originalEvent && typeof originalEvent.clientX === "number") {
      lastPointer = { x: originalEvent.clientX, y: originalEvent.clientY };
    }
    showHoverAtPoint(lastPointer.x, lastPointer.y, name, location, action);
  }

  // 省级地区悬停卡：显示该省讲者人数、单位数与讲座数。
  function showProvinceHover(province) {
    const info = provinceByKey.get(province.id) || province;
    provinceHoverKey = info.id;
    showHoverAtPoint(
      lastPointer.x,
      lastPointer.y,
      `${provinceDisplayName(info)} · ${info.speakerCount} 位讲者`,
      `${info.unitCount} 家单位 · ${info.talkCount} 场讲座`,
      info.id === state.selectedProvinceName ? "当前已选中" : "点击放大到该省份",
    );
  }

  // 没有讲者的地区：点击仍显示名称，便于识别。中国省份只显示省名，国外显示「国家—省份」。
  function showEmptyProvinceHover(name, seriesId) {
    provinceHoverKey = "__empty__";
    if (seriesId === "china-provinces") {
      showHoverAtPoint(lastPointer.x, lastPointer.y, name, "暂无讲者", "该省份暂无讲者单位");
      return;
    }
    const meta = admin1ByName.get(name);
    const countryId = admin1CountryId(name);
    const country = countryId ? countryById.get(countryId) : null;
    const regionName = meta ? (meta.cn || meta.cnShort || meta.name) : name;
    const title = country ? `${country.name}—${regionName}` : regionName;
    showHoverAtPoint(
      lastPointer.x,
      lastPointer.y,
      title,
      country ? `${country.name} · 暂无讲者` : "暂无讲者",
      "该地区暂无讲者单位",
    );
  }

  // 没有讲者的国家：点击版图后显示中文国名。
  function showCountryHover(mapName) {
    provinceHoverKey = "__country__";
    showHoverAtPoint(
      lastPointer.x,
      lastPointer.y,
      chineseCountryName(mapName),
      "暂无讲者单位",
      "该国暂无讲者记录",
    );
  }

  function showUnitHover(params) {
    const institution = institutionById.get(params.data.id);
    if (!institution) return;
    showHoverAt(
      params,
      institution.name,
      displayLocation(institution),
      `${institution.talkCount} 场讲座 · ${institution.speakerCount} 位讲者　点击查看`,
    );
  }

  function showClusterHover(params) {
    const data = params.data || {};
    if (data.cityKey) {
      const cluster = cityClusters().find((item) => item.key === data.cityKey);
      if (!cluster) return;
      const talks = new Set(cluster.units.flatMap((unit) => unit.talks.map((talk) => talk.id))).size;
      showHoverAt(
        params,
        `${cluster.city} ${cluster.units.length} 家单位`,
        `${talks} 场讲座 · 同城单位按近似地点显示`,
        "点击进入局部放大",
      );
      return;
    }
    const country = countryById.get(data.countryId);
    if (!country) return;
    showHoverAt(
      params,
      country.name,
      `${country.unitCount} 家单位 · ${country.talkCount} 场讲座`,
      "点击进入局部放大",
    );
  }

  function hideUnitHover() {
    provinceHoverKey = null;
    pinElement.classList.remove("is-visible");
    hoverCard.classList.remove("is-visible");
    globeElement.style.cursor = "grab";
  }

  function updateTexture() {
    mapChart.setOption({
      series: [
        { id: "world-texture", data: textureData() },
        provinceSeriesOption(),
        admin1SeriesOption(),
      ],
    });
    // Satellite stays the base; the transparent map chart is an interactive overlay.
    globeChart.setOption({
      globe: {
        baseTexture: earthImage,
        layers: [{
          type: "blend",
          blendTo: "emission",
          texture: mapChart,
          intensity: 0.95,
        }],
      },
    });
  }

  function stopFocusPulse() {
    if (focusPulseTimer) window.clearInterval(focusPulseTimer);
    focusPulseTimer = null;
    focusPulseExpanded = false;
  }

  function startFocusPulse() {
    stopFocusPulse();
    if (reducedMotion || !state.focusedUnitId) return;
    focusPulseTimer = window.setInterval(() => {
      if (!state.focusedUnitId) return;
      focusPulseExpanded = !focusPulseExpanded;
      globeChart.setOption({
        series: [{
          id: "focused-pulse",
          symbolSize: focusPulseExpanded ? 39 : 23,
          itemStyle: { opacity: focusPulseExpanded ? 0.04 : 0.48 },
        }],
      });
    }, 900);
  }

  function selectCountry(countryId, options = {}) {
    const country = countryById.get(countryId);
    if (!country) return;
    if (clusterClickTimer) {
      window.clearTimeout(clusterClickTimer);
      clusterClickTimer = null;
    }
    const requestedFocus = options.focusUnitId ? institutionById.get(options.focusUnitId) : null;
    const focusedInstitution = requestedFocus && requestedFocus.countryId === countryId ? requestedFocus : null;
    stopFocusPulse();
    state.selectedCountryId = countryId;
    state.selectedProvinceName = focusedInstitution ? institutionProvinceKey(focusedInstitution) : null;
    state.selectedCityKey = null;
    state.focusedUnitId = focusedInstitution ? focusedInstitution.id : null;
    if (!focusedInstitution) {
      document.getElementById("unit-search").value = "";
      clearSearchResults();
    } else {
      document.getElementById("search-results").hidden = true;
    }
    state.rotating = false;
    document.getElementById("country-list").hidden = true;
    document.getElementById("country-toggle").setAttribute("aria-expanded", "false");
    hideUnitHover();
    updateRotationButton();
    updateExitZoomButton();
    updateTexture();
    const closeDistance = ["singapore", "switzerland"].includes(countryId) ? 82 : countryId === "china" ? 100 : 92;
    globeChart.setOption({
      globe: {
        atmosphere: { show: false },
        viewControl: {
          targetCoord: closestTargetCoord(focusedInstitution ? focusedInstitution.baseCoord : country.focus),
          distance: focusedInstitution ? 92 : closeDistance,
          autoRotate: false,
        },
      },
      series: markerSeries(),
    });
    renderCountryPanel(country);
    updateCountrySelection();
    startFocusPulse();
    document.title = focusedInstitution
      ? `${focusedInstitution.name} · 已定位`
      : `${country.name} · 讲者单位星图`;
  }

  const PROVINCE_ZOOM_DISTANCE = {
    "usa:US-CA": 98, "usa:US-WA": 92, "usa:US-NY": 92, "usa:US-OH": 92, "usa:US-AL": 92,
    "usa:US-MD": 86, "usa:US-MA": 86, "germany:DE-SL": 84, "germany:DE-NW": 92,
    "uk:GB-CAM": 74, "uk:GB-GTL": 72, "uk:GB-LAN": 74,
    "australia:AU-VIC": 92, "australia:AU-NSW": 94,
    "canada:CA-ON": 98, "switzerland:CH-VD": 82, "singapore:SG": 82,
  };

  function provinceZoomDistance(province) {
    if (province.countryId !== "china") return PROVINCE_ZOOM_DISTANCE[province.id] || 92;
    const name = province.province;
    const largeProvinces = ["新疆", "西藏", "青海", "甘肃", "内蒙古", "黑龙江", "四川"];
    const municipalities = ["北京", "上海", "天津", "重庆", "香港", "澳门"];
    return largeProvinces.includes(name) ? 104 : municipalities.includes(name) ? 86 : 94;
  }

  // 放大到某个省级地区。参数可以是省份 id（如 "usa:US-CA"），也兼容中国省名（如 "湖北"）。
  function selectProvince(provinceRef) {
    const key = resolveProvinceKey(provinceRef);
    const province = key ? provinceByKey.get(key) : null;
    if (!province) return;
    const country = countryById.get(province.countryId);
    if (!country) return;
    stopFocusPulse();
    // 允许从全球视角或别国直接跳到某个省：先把选中的国家切过去。
    state.selectedCountryId = province.countryId;
    state.selectedProvinceName = key;
    state.selectedCityKey = null;
    state.focusedUnitId = null;
    state.rotating = false;
    document.getElementById("unit-search").value = "";
    clearSearchResults();
    document.getElementById("country-list").hidden = true;
    document.getElementById("country-toggle").setAttribute("aria-expanded", "false");
    hideUnitHover();
    updateRotationButton();
    updateExitZoomButton();
    updateTexture();
    const distance = provinceZoomDistance(province);
    globeChart.setOption({
      globe: {
        atmosphere: { show: false },
        viewControl: {
          targetCoord: closestTargetCoord(province.focus || country.focus),
          distance,
          autoRotate: false,
        },
      },
      series: markerSeries(),
    });
    renderCountryPanel(country);
    updateCountrySelection();
    document.title = `${province.name} · 讲者分布`;
  }

  function zoomToCity(cityKey) {
    const cluster = cityClusters().find((item) => item.key === cityKey);
    if (!cluster) return;
    stopFocusPulse();
    state.selectedCountryId = cluster.countryId;
    state.selectedProvinceName = cluster.provinceKey;
    state.selectedCityKey = cluster.key;
    state.focusedUnitId = null;
    state.rotating = false;
    document.getElementById("unit-search").value = "";
    clearSearchResults();
    document.getElementById("country-list").hidden = true;
    document.getElementById("country-toggle").setAttribute("aria-expanded", "false");
    hideUnitHover();
    updateRotationButton();
    updateExitZoomButton();
    updateTexture();
    globeChart.setOption({
      globe: {
        atmosphere: { show: false },
        viewControl: {
          targetCoord: closestTargetCoord(cluster.coord),
          distance: 68,
          autoRotate: false,
        },
      },
      series: markerSeries(),
    });
    renderCountryPanel(countryById.get(cluster.countryId));
    updateCountrySelection();
    document.title = `${cluster.city} · 局部区域放大`;
  }

  function locateInstitution(institutionId) {
    const institution = institutionById.get(institutionId);
    if (!institution) return;
    clearSearchResults();
    document.getElementById("unit-search").value = institution.name;
    selectCountry(institution.countryId, { focusUnitId: institution.id });
  }

  function resetView() {
    stopFocusPulse();
    state.selectedCountryId = null;
    state.selectedProvinceName = null;
    state.selectedCityKey = null;
    state.focusedUnitId = null;
    state.rotating = state.rotationPreferred;
    hideUnitHover();
    document.getElementById("country-panel").hidden = true;
    document.getElementById("zoom-inset").hidden = true;
    document.getElementById("country-panel").classList.remove("has-focused-unit");
    document.getElementById("country-panel").classList.remove("has-provinces");
    document.getElementById("province-controls").hidden = true;
    document.getElementById("focused-unit-card").hidden = true;
    document.getElementById("unit-search").value = "";
    clearSearchResults();
    updateCountrySelection();
    updateRotationButton();
    updateTexture();
    globeChart.setOption({
      globe: {
        atmosphere: { show: true },
        viewControl: {
          targetCoord: closestTargetCoord([105, 20]),
          distance: 172,
          autoRotate: state.rotating,
        },
      },
      series: markerSeries(),
    });
    // The camera distance is reset above; update the button afterwards so it
    // does not stay enabled at the global view.
    updateExitZoomButton();
    document.title = "全球午餐会 · 讲者单位星图";
    updateDenseInsets();
  }

  function isZoomedView() {
    if (state.selectedCountryId || state.selectedProvinceName || state.selectedCityKey) return true;
    if (!globeChart) return false;
    const distance = Number(globeChart.getOption().globe[0].viewControl.distance);
    return Number.isFinite(distance) && distance < 171.5;
  }

  function updateExitZoomButton() {
    const button = document.getElementById("exit-zoom");
    if (button) button.disabled = !isZoomedView();
  }

  function exitZoom() {
    if (!isZoomedView()) return;
    if (clusterClickTimer) {
      window.clearTimeout(clusterClickTimer);
      clusterClickTimer = null;
    }
    stopFocusPulse();
    state.selectedCountryId = null;
    state.selectedProvinceName = null;
    state.selectedCityKey = null;
    state.focusedUnitId = null;
    hideUnitHover();
    document.getElementById("country-panel").hidden = true;
    document.getElementById("zoom-inset").hidden = true;
    document.getElementById("country-panel").classList.remove("has-focused-unit");
    document.getElementById("country-panel").classList.remove("has-provinces");
    document.getElementById("province-controls").hidden = true;
    document.getElementById("focused-unit-card").hidden = true;
    document.getElementById("unit-search").value = "";
    clearSearchResults();
    updateCountrySelection();
    // Change the camera distance first, with no targetCoord, so the globe keeps
    // the current orientation instead of rotating back to the initial target.
    globeChart.setOption({
      globe: {
        atmosphere: { show: true },
        viewControl: {
          targetCoord: null,
          distance: 172,
          autoRotate: state.rotating,
        },
      },
      series: markerSeries(),
    });
    updateTexture();
    updateRotationButton();
    updateExitZoomButton();
    updateDenseInsets();
    document.title = "全球午餐会 · 讲者单位星图";
  }

  function updateCountrySelection() {
    document.querySelectorAll(".country-button").forEach((button) => {
      const active = button.dataset.countryId === state.selectedCountryId;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    // 全球视角显示「讲者分布 · 省级」榜单；进入某个国家后让位给国家面板。
    const board = document.getElementById("province-board");
    if (board) board.hidden = Boolean(state.selectedCountryId);
  }

  function renderProvinceControls(country) {
    const controls = document.getElementById("province-controls");
    const list = document.getElementById("province-list");
    const countryProvinces = provinces
      .filter((province) => province.countryId === country.id)
      .sort((a, b) => b.speakerCount - a.speakerCount || a.name.localeCompare(b.name, "zh-CN"));
    const visible = countryProvinces.length > 0;
    controls.hidden = !visible;
    document.getElementById("country-panel").classList.toggle("has-provinces", visible);
    list.replaceChildren();
    if (!visible) return;

    const all = createElement("button", `province-chip${state.selectedProvinceName || state.selectedCityKey ? "" : " is-active"}`);
    all.type = "button";
    all.textContent = "全部";
    all.title = `查看${country.name}的全部讲者单位`;
    all.addEventListener("click", () => selectCountry(country.id));
    list.append(all);

    countryProvinces.forEach((province) => {
      const active = state.selectedProvinceName === province.id && !state.selectedCityKey;
      const button = createElement("button", `province-chip${active ? " is-active" : ""}`);
      button.type = "button";
      button.dataset.provinceId = province.id;
      button.append(document.createTextNode(province.shortName || province.name));
      button.append(createElement("b", "", province.speakerCount));
      button.title = `${province.name}：${province.speakerCount} 位讲者 · ${province.unitCount} 家单位 · ${province.talkCount} 场讲座`;
      button.addEventListener("click", () => selectProvince(province.id));
      list.append(button);
    });
  }

  function unitCityLabel(institution, country) {
    if (institution.locationPrecision === "country") return "城市未公开";
    if (country.id === "china") return institution.city;
    const province = provinceByKey.get(institutionProvinceKey(institution));
    const provinceLabel = province ? province.shortName || province.name : "";
    if (!provinceLabel || provinceLabel === institution.city) return institution.city;
    return `${provinceLabel} · ${institution.city}`;
  }

  function renderCountryPanel(country) {
    const panel = document.getElementById("country-panel");
    const provinceKey = state.selectedProvinceName;
    const province = provinceKey ? provinceByKey.get(provinceKey) : null;
    const cityTarget = state.selectedCityKey ? cityClusters().find((cluster) => cluster.key === state.selectedCityKey) : null;
    const units = institutions
      .filter((institution) => institution.countryId === country.id)
      .filter((institution) => !provinceKey || institutionProvinceKey(institution) === provinceKey)
      .filter((institution) => !state.selectedCityKey || institutionCityKey(institution) === state.selectedCityKey)
      .sort((a, b) => Number(b.id === state.focusedUnitId) - Number(a.id === state.focusedUnitId)
        || b.talkCount - a.talkCount || a.name.localeCompare(b.name, "zh-CN"));
    document.getElementById("country-title").textContent = cityTarget
      ? `${cityTarget.city} · 局部放大`
      : province ? provinceDisplayName(province)
      : country.id === "china" ? "中国（含香港）" : country.name;
    const talkCount = new Set(units.flatMap((institution) => institution.talks.map((talk) => talk.id))).size;
    const speakerCount = new Set(units.flatMap((institution) => institution.speakerNames || [])).size;
    const summary = document.getElementById("country-summary");
    summary.replaceChildren(
      document.createTextNode(cityTarget ? `${cityTarget.city}局部现有` : province ? `${province.name}共有` : "这里汇聚了"),
      createElement("strong", "", speakerCount),
      document.createTextNode("位讲者、"),
      createElement("strong", "", units.length),
      document.createTextNode("家单位、"),
      createElement("strong", "", talkCount),
      document.createTextNode("场讲座。"),
    );
    renderProvinceControls(country);

    const focusedInstitution = state.focusedUnitId ? institutionById.get(state.focusedUnitId) : null;
    const focusedCard = document.getElementById("focused-unit-card");
    panel.classList.toggle("has-focused-unit", Boolean(focusedInstitution));
    focusedCard.hidden = !focusedInstitution;
    if (focusedInstitution) {
      document.getElementById("focused-unit-name").textContent = focusedInstitution.name;
      document.getElementById("focused-unit-name").title = `${displayLocation(focusedInstitution)} · ${focusedInstitution.talkCount} 场讲座`;
      document.getElementById("focused-unit-link").href = detailUrl(focusedInstitution);
      document.getElementById("focused-unit-link").setAttribute("aria-label", `查看${focusedInstitution.name}的${focusedInstitution.talkCount}场讲座`);
    }
    const list = document.getElementById("country-units");
    const showUnitList = units.length > 0 && (!focusedInstitution || units.length > 1);
    panel.querySelector(".section-label").hidden = !showUnitList;
    list.hidden = !showUnitList && units.length > 0;
    list.replaceChildren();
    if (!units.length) {
      list.hidden = false;
      list.append(createElement("div", "province-empty", "该省份暂无讲者单位记录"));
    }
    units.forEach((institution) => {
      const link = createElement("a", `country-unit${institution.id === state.focusedUnitId ? " is-focused" : ""}`);
      link.href = detailUrl(institution);
      link.append(createElement("strong", "", institution.name));
      const meta = createElement("span");
      meta.append(createElement("span", "", unitCityLabel(institution, country)));
      meta.append(createElement("em", "", `${institution.talkCount} 场讲座 →`));
      link.append(meta);
      list.append(link);
    });
    panel.hidden = false;
    updateZoomInset();
    updateDenseInsets();
  }

  function updateRotationButton() {
    document.getElementById("rotate-toggle").setAttribute("aria-pressed", String(state.rotating));
  }

  function zoomGlobe(direction) {
    const view = globeChart.getOption().globe[0].viewControl;
    const factor = direction === "in" ? 0.7 : 1.42;
    const distance = Math.max(view.minDistance, Math.min(view.maxDistance, view.distance * factor));
    state.rotating = false;
    globeChart.setOption({
      globe: {
        atmosphere: { show: distance > 150 },
        viewControl: {
          // Keep the current camera angle; only change the distance.
          targetCoord: null,
          distance,
          autoRotate: false,
        },
      },
    });
    updateRotationButton();
    updateExitZoomButton();
    hideUnitHover();
  }

  function toggleRotation() {
    state.rotating = !state.rotating;
    state.rotationPreferred = state.rotating;
    // targetCoord pins the camera to the last selected country. Clear it when
    // starting rotation so the globe turns from the user's current position
    // instead of animating back to that old target first.
    globeChart.setOption({
      globe: {
        viewControl: {
          targetCoord: state.rotating ? null : globeChart.getOption().globe[0].viewControl.targetCoord,
          autoRotate: state.rotating,
        },
      },
    });
    updateRotationButton();
    hideUnitHover();
  }

  function clearSearchResults() {
    state.searchMatches = [];
    state.searchCountries = [];
    state.searchLectures = [];
    state.searchExpanded = false;
    state.searchActiveIndex = -1;
    state.searchResultElements = [];
    state.searchQuery = "";
    const results = document.getElementById("search-results");
    if (results) {
      results.hidden = true;
      results.replaceChildren();
    }
    const input = document.getElementById("unit-search");
    if (input) {
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }
    const status = document.getElementById("search-status");
    if (status) status.textContent = "";
  }

  function normalizeSearchText(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase()
      // Join dotted abbreviations such as U.S. / U.K. before punctuation is
      // converted to spaces.
      .replace(/([a-z])\.([a-z])/g, "$1$2")
      .replace(/([a-z])\.([a-z])/g, "$1$2")
      .replace(/[【】\[\]（）()：:，,。.!！?？—\-_/、·'"“”‘’]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function compactSearchText(value) {
    return normalizeSearchText(value).replace(/\s+/g, "");
  }

  const pinyinCache = new Map();
  const EMPTY_PINYIN = { text: "", syllables: [] };

  function toPinyinData(value) {
    if (!pinyinFn) return EMPTY_PINYIN;
    const key = String(value || "");
    if (!key) return EMPTY_PINYIN;
    if (pinyinCache.has(key)) return pinyinCache.get(key);
    try {
      const syllables = [];
      for (const chunk of key.match(/[\u4e00-\u9fff]+/g) || []) {
        for (const piece of pinyinFn(chunk, { toneType: "none", type: "array" })) {
          const syllable = String(piece || "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, "");
          if (syllable) syllables.push(syllable);
        }
      }
      const result = {
        text: compactSearchText(syllables.join("")),
        syllables,
      };
      pinyinCache.set(key, result);
      return result;
    } catch (error) {
      pinyinCache.set(key, EMPTY_PINYIN);
      return EMPTY_PINYIN;
    }
  }

  function editDistance(left, right) {
    const a = Array.from(left);
    const b = Array.from(right);
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 0; i < a.length; i += 1) {
      const current = [i + 1];
      for (let j = 0; j < b.length; j += 1) {
        current[j + 1] = Math.min(
          previous[j + 1] + 1,
          current[j] + 1,
          previous[j] + (a[i] === b[j] ? 0 : 1),
        );
      }
      previous = current;
    }
    return previous[b.length];
  }

  function fuzzyMinLength(token) {
    return ATLAS_CJK_RE.test(token) ? 3 : 5;
  }

  function fuzzyMatch(token, candidate) {
    if (!token || !candidate) return false;
    const minLength = fuzzyMinLength(token);
    if (token.length < minLength) return false;
    const maxDistance = token.length <= 4 ? 1 : 2;
    const words = candidate.split(" ").filter((word) => word.length >= minLength);
    return words.some((word) => {
      if (word[0] !== token[0]) return false;
      if (Math.abs(word.length - token.length) > maxDistance) return false;
      const distance = editDistance(token, word);
      if (distance <= 1) return true;
      // Two edits are only accepted when the first three characters still
      // match; this keeps googel → Google while rejecting hubei → Huawei.
      return distance === 2 && token.slice(0, 3) === word.slice(0, 3);
    });
  }

  function cleanTalkTitle(raw) {
    let title = String(raw || "").replace(/^【[^】]*】\s*/u, "").trim();
    title = title.replace(/[_\s]*【[^】]*】[\s\S]*$/u, "").trim();
    return title || String(raw || "").trim();
  }

  function addSearchField(fields, raw, weight, type) {
    const text = String(raw || "").trim();
    if (!text) return;
    const norm = normalizeSearchText(text);
    if (!norm) return;
    fields.push({
      raw: text,
      norm,
      compact: norm.replace(/\s+/g, ""),
      fuzzyText: norm,
      hasCjk: ATLAS_CJK_RE.test(text),
      fuzzy: ATLAS_FUZZY_FIELD_TYPES.has(type),
      pyData: undefined,
      weight,
      type,
    });
  }

  function atlasFieldPinyin(field) {
    if (field.pyData === undefined) {
      field.pyData = field.hasCjk ? toPinyinData(field.raw) : EMPTY_PINYIN;
    }
    return field.pyData;
  }

  function atlasPinyinScore(field, compactTerm) {
    if (!field.hasCjk || !compactTerm || ATLAS_CJK_RE.test(compactTerm)) return 0;
    const py = atlasFieldPinyin(field);
    if (!py.text && !py.syllables.length) return 0;
    if (py.text === compactTerm || py.text.startsWith(compactTerm)) {
      return field.weight * PINYIN_WEIGHT;
    }
    if (compactTerm.length >= 3 && py.syllables.some((syllable) =>
      syllable === compactTerm || syllable.startsWith(compactTerm))) {
      return field.weight * PINYIN_INNER_WEIGHT;
    }
    if (compactTerm.length < 4) return 0;
    if (py.text.includes(compactTerm)) return field.weight * PINYIN_INNER_WEIGHT;
    return 0;
  }

  function buildSearchIndexes() {
    if (institutionSearchIndex && countrySearchIndex && lectureSearchIndex && themeSearchIndex) return;
    const catalog = window.CATALOG || {};
    const catalogEvents = Array.isArray(catalog.events)
      ? catalog.events.filter((row) => row && row.status === "linked")
      : [];
    const themesByTalk = new Map();
    catalogEvents.forEach((row) => {
      const categories = Array.isArray(row.categories)
        ? row.categories.filter(Boolean)
        : [];
      if (categories.length) themesByTalk.set(row.id, categories);
    });

    const talkToUnits = new Map();
    institutions.forEach((institution) => {
      (institution.talks || []).forEach((talk) => {
        let entry = talkToUnits.get(talk.id);
        if (!entry) {
          entry = { talk, units: [] };
          talkToUnits.set(talk.id, entry);
        }
        if (!entry.units.some((unit) => unit.id === institution.id)) {
          entry.units.push(institution);
        }
      });
    });

    institutionSearchIndex = institutions.map((institution) => {
      const provinceKey = institutionProvinceKey(institution);
      const province = provinceKey ? provinceByKey.get(provinceKey) : null;
      const fields = [];
      const add = (raw, weight, type) => addSearchField(fields, raw, weight, type);
      add(institution.name, 140, "name");
      (UNIT_SEARCH_ALIASES[institution.name] || []).forEach((alias) => add(alias, 120, "alias"));
      (institution.speakerNames || []).forEach((speaker) => add(speaker, 120, "speaker"));
      add(institution.city, 70, "city");
      (CITY_SEARCH_ALIASES[institution.city] || []).forEach((alias) => add(alias, 65, "city"));
      if (province) {
        add(province.name, 60, "province");
        if (province.shortName && province.shortName !== province.name) add(province.shortName, 60, "province");
        if (province.enName) add(province.enName, 58, "province");
        if (province.code) add(province.code, 55, "province");
        (PROVINCE_SEARCH_ALIASES[province.id] || []).forEach((alias) => add(alias, 55, "province"));
      }
      add(institution.region, 50, "country");
      add(institution.country, 50, "country");
      (COUNTRY_SEARCH_ALIASES[institution.countryId] || []).forEach((alias) => add(alias, 45, "country"));
      const themeNames = new Set();
      (institution.talks || []).forEach((talk) => {
        (themesByTalk.get(talk.id) || []).forEach((name) => themeNames.add(name));
      });
      themeNames.forEach((name) => add(name, 72, "theme"));
      (institution.talks || []).forEach((talk) => add(cleanTalkTitle(talk.title), 140, "title"));
      return { institution, fields };
    });

    countrySearchIndex = countries.map((country) => {
      const fields = [];
      const add = (raw, weight, type) => addSearchField(fields, raw, weight, type);
      add(country.name, 140, "country");
      add(country.mapName, 130, "country");
      (COUNTRY_SEARCH_ALIASES[country.id] || []).forEach((alias) => add(alias, 120, "country"));
      return { country, fields };
    });

    lectureSearchIndex = [];
    const lectureSeen = new Set();
    institutions.forEach((institution) => {
      (institution.talks || []).forEach((talk) => {
        if (lectureSeen.has(talk.id)) return;
        lectureSeen.add(talk.id);
        const fields = [];
        const add = (raw, weight, type) => addSearchField(fields, raw, weight, type);
        add(cleanTalkTitle(talk.title), 140, "title");
        add(talk.speakers, 120, "speaker");
        add(talk.term, 45, "term");
        add(institution.name, 40, "unit");
        add(institution.city, 30, "city");
        const lectureProvince = provinceByKey.get(institutionProvinceKey(institution));
        if (lectureProvince) add(lectureProvince.name, 34, "province");
        (themesByTalk.get(talk.id) || []).forEach((name) => add(name, 72, "theme"));
        lectureSearchIndex.push({ talk, institution, fields });
      });
    });

    const themeColors = catalog.topicColors && typeof catalog.topicColors === "object"
      ? catalog.topicColors
      : {};
    const themeNames = new Set(Object.keys(themeColors));
    catalogEvents.forEach((row) => {
      (row.categories || []).forEach((name) => {
        if (name) themeNames.add(name);
      });
    });
    if (!themeNames.size) Object.keys(THEME_SEARCH_ALIASES).forEach((name) => themeNames.add(name));
    const themeMap = new Map();
    themeNames.forEach((name) => {
      const fields = [];
      addSearchField(fields, name, 72, "theme");
      (THEME_SEARCH_ALIASES[name] || []).forEach((alias) => addSearchField(fields, alias, 72, "theme"));
      themeMap.set(name, {
        name,
        color: themeColors[name] || "#f2c879",
        fields,
        unitIds: new Set(),
        talks: [],
        talkIds: new Set(),
      });
    });
    catalogEvents.forEach((row) => {
      (row.categories || []).forEach((name) => {
        const theme = themeMap.get(name);
        const talkEntry = talkToUnits.get(row.id);
        if (!theme || !talkEntry) return;
        talkEntry.units.forEach((unit) => theme.unitIds.add(unit.id));
        if (!theme.talkIds.has(row.id)) {
          theme.talkIds.add(row.id);
          theme.talks.push(talkEntry);
        }
      });
    });
    themeSearchIndex = Array.from(themeMap.values()).map((theme) => {
      theme.talks.sort((a, b) =>
        String(b.talk.term || "").localeCompare(String(a.talk.term || ""), "zh")
        || String(a.talk.id || "").localeCompare(String(b.talk.id || "")));
      return theme;
    });
  }

  function exactCitySet(normalized, compactQuery) {
    if (!citySearchCache) {
      citySearchCache = Array.from(new Set(institutions.map((institution) => institution.city)))
        .map((city) => ({
          city,
          values: [city, ...(CITY_SEARCH_ALIASES[city] || [])].map((value) => ({
            norm: normalizeSearchText(value),
            compact: compactSearchText(value),
          })),
        }));
    }
    const matches = new Set();
    citySearchCache.forEach((entry) => {
      if (entry.values.some((value) =>
        value.norm === normalized || value.compact === compactQuery)) {
        matches.add(entry.city);
      }
    });
    return matches;
  }

  const ATLAS_ALIAS_KEYS = Object.keys(QUERY_SEARCH_ALIASES)
    .filter((key) => key.length > 1)
    .sort((a, b) => b.length - a.length);
  const atlasTermRegexCache = new Map();
  const escapeAtlasRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function normalizeQueryForGroups(query) {
    return normalizeSearchText(query)
      .replace(/([\u4e00-\u9fff])[与和及或](?=[\u4e00-\u9fff])/g, "$1 ")
      .replace(/([\u4e00-\u9fff])的(?=[\u4e00-\u9fff])/g, "$1 ")
      .replace(/\s*[与和及或]\s+/g, " ");
  }

  function segmentAtlasToken(token) {
    if (!ATLAS_CJK_RE.test(token) || QUERY_SEARCH_ALIASES[token]) return [token];
    let rest = token;
    const parts = [];
    while (rest) {
      const key = ATLAS_ALIAS_KEYS.find((candidate) => rest.startsWith(candidate));
      if (!key) return [token];
      parts.push(key);
      rest = rest.slice(key.length);
    }
    return parts.length > 1 ? parts : [token];
  }

  const atlasQueryGroupCache = new Map();
  function searchQueryGroups(query) {
    const normalized = normalizeQueryForGroups(query);
    if (!normalized) return [];
    if (atlasQueryGroupCache.has(normalized)) return atlasQueryGroupCache.get(normalized);
    const tokens = [...new Set(
      normalized.split(/\s+/).filter(Boolean).flatMap(segmentAtlasToken),
    )].filter((token) => !["与", "和", "及", "或", "的"].includes(token));
    if (!tokens.length) {
      atlasQueryGroupCache.set(normalized, []);
      return [];
    }
    const directTokens = new Set(tokens);
    const groups = tokens.map((term) => {
      const aliases = (QUERY_SEARCH_ALIASES[term] || [])
        .map((alias) => normalizeSearchText(alias))
        .filter((alias) => alias && alias !== term && !directTokens.has(alias));
      return [term, ...new Set(aliases)];
    });
    const result = groups.length > 1
      ? groups.map((group) => {
        const aliasCount = new Map();
        groups.forEach((other) => other.slice(1).forEach((alias) => {
          aliasCount.set(alias, (aliasCount.get(alias) || 0) + 1);
        }));
        return [group[0], ...group.slice(1).filter((alias) => aliasCount.get(alias) === 1)];
      })
      : groups;
    atlasQueryGroupCache.set(normalized, result);
    return result;
  }

  function atlasTermMatches(field, term) {
    if (!field || !term) return false;
    if (!ATLAS_CJK_RE.test(term) && /[a-z0-9]/.test(term)) {
      let pattern = atlasTermRegexCache.get(term);
      if (!pattern) {
        pattern = new RegExp(`(^|[^a-z0-9])${escapeAtlasRegex(term)}(?=$|[^a-z0-9])`, "i");
        atlasTermRegexCache.set(term, pattern);
      }
      return pattern.test(field.norm);
    }
    return field.norm.includes(term) || field.compact.includes(term);
  }

  function atlasFieldScore(field, term, direct) {
    const compactTerm = compactSearchText(term);
    if (atlasTermMatches(field, term)) {
      let score = field.weight * (direct ? 1 : 0.45);
      if (direct && (field.norm === term || field.compact === compactTerm)) {
        if (["title", "name", "theme", "country"].includes(field.type)) score += 60;
        else if (field.type === "speaker") score += 50;
        else score += 10;
      }
      return score;
    }
    if (!direct) return 0;
    const shortLatin = compactTerm.length <= 2 && !ATLAS_CJK_RE.test(compactTerm);
    if (shortLatin) return 0;
    const pyScore = atlasPinyinScore(field, compactTerm);
    if (pyScore) return pyScore;
    if (field.fuzzy && fuzzyMatch(compactTerm, field.fuzzyText)) return field.weight * FUZZY_WEIGHT;
    return 0;
  }

  function scoreSearchRecord(record, groups, compactQuery) {
    let total = 0;
    let matchedTitle = "";
    let matchedSpeaker = "";
    let matchedTheme = "";
    for (const group of groups) {
      let best = 0;
      let bestField = null;
      let directHit = false;
      for (let index = 0; index < group.length; index += 1) {
        const term = group[index];
        const direct = index === 0;
        for (const field of record.fields) {
          const score = atlasFieldScore(field, term, direct);
          if (!score) continue;
          if (direct) directHit = true;
          if (score > best) {
            best = score;
            bestField = field;
          }
        }
      }
      if (!best) return null;
      total += best + (directHit ? 20 : 0);
      if (bestField && bestField.type === "title" && !matchedTitle) matchedTitle = bestField.raw;
      if (bestField && bestField.type === "speaker" && !matchedSpeaker) matchedSpeaker = bestField.raw;
      if (bestField && bestField.type === "theme" && !matchedTheme) matchedTheme = bestField.raw;
    }
    return { score: total, matchedTitle, matchedSpeaker, matchedTheme };
  }

  function searchResultMeta(match) {
    const institution = match.institution;
    if (match.matchedSpeaker) {
      return `讲者：${match.matchedSpeaker} · ${displayLocation(institution)}`;
    }
    if (match.matchedTitle) {
      const title = match.matchedTitle.replace(/^【[^】]*】/, "").trim();
      const shortTitle = title.length > 30 ? `${title.slice(0, 29)}…` : title;
      return `讲题：${shortTitle} · ${institution.talkCount} 场`;
    }
    if (match.matchedTheme) {
      return `主题：${match.matchedTheme} · ${displayLocation(institution)} · ${institution.talkCount} 场讲座`;
    }
    return `${displayLocation(institution)} · ${institution.talkCount} 场讲座`;
  }

  function lectureResultMeta(result) {
    const talk = result.talk;
    const institution = result.institution;
    const speaker = talk.speakers || "讲者未公开";
    const themeText = result.matchedTheme ? `主题：${result.matchedTheme} · ` : "";
    return `${themeText}${speaker} · ${talk.term || "期次未公开"} · ${institution ? institution.name : ""}`;
  }

  function setActiveSearchIndex(index) {
    state.searchActiveIndex = index;
    const input = document.getElementById("unit-search");
    state.searchResultElements.forEach((element, elementIndex) => {
      const active = elementIndex === index;
      element.classList.toggle("is-active", active);
      element.setAttribute("aria-selected", String(active));
    });
    const activeElement = state.searchResultElements[index];
    if (activeElement) {
      input.setAttribute("aria-activedescendant", activeElement.id);
      activeElement.scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function renderSearchResults(query) {
    const input = document.getElementById("unit-search");
    const container = document.getElementById("search-results");
    const status = document.getElementById("search-status");
    const normalized = normalizeSearchText(query);
    if (!normalized) {
      clearSearchResults();
      return;
    }
    buildSearchIndexes();
    const tokens = normalized.split(" ").filter(Boolean);
    const compactQuery = tokens.join("");
    const groups = searchQueryGroups(query);
    if (!groups.length) {
      clearSearchResults();
      return;
    }
    if (normalized !== state.searchQuery) {
      state.searchQuery = normalized;
      state.searchExpanded = false;
      state.searchActiveIndex = -1;
    }

    const countryResults = countrySearchIndex
      .map((record) => {
        const scored = scoreSearchRecord(record, groups, compactQuery);
        if (!scored) return null;
        const exact = record.fields.some((field) =>
          field.compact === compactQuery || field.norm === normalized);
        return { country: record.country, score: scored.score, exact };
      })
      .filter(Boolean)
      .sort((a, b) =>
        Number(b.exact) - Number(a.exact)
        || b.score - a.score
        || b.country.unitCount - a.country.unitCount);
    const exactCountry = countryResults.some((result) => result.exact);
    const exactCities = exactCountry ? new Set() : exactCitySet(normalized, compactQuery);

    const themeResults = exactCountry ? [] : themeSearchIndex
      .map((theme) => {
        const scored = scoreSearchRecord(theme, groups, compactQuery);
        if (!scored) return null;
        const exact = theme.fields.some((field) =>
          field.compact === compactQuery || field.norm === normalized);
        return { theme, score: scored.score, exact };
      })
      .filter(Boolean)
      .sort((a, b) =>
        Number(b.exact) - Number(a.exact)
        || b.score - a.score
        || b.theme.unitIds.size - a.theme.unitIds.size);

    const institutionResults = exactCountry ? [] : institutionSearchIndex
      .map((record) => {
        const scored = scoreSearchRecord(record, groups, compactQuery);
        if (!scored) return null;
        return { institution: record.institution, ...scored };
      })
      .filter((match) => match && (!exactCities.size || exactCities.has(match.institution.city)))
      .sort((a, b) =>
        b.score - a.score
        || b.institution.talkCount - a.institution.talkCount
        || a.institution.name.localeCompare(b.institution.name, "zh-CN"));

    const themeUnitScores = new Map();
    themeResults.forEach((result) => {
      result.theme.unitIds.forEach((id) => {
        const institution = institutionById.get(id);
        if (!institution) return;
        const previous = themeUnitScores.get(id);
        if (!previous || result.score > previous.score) {
          themeUnitScores.set(id, {
            institution,
            score: result.score,
            matchedTitle: "",
            matchedSpeaker: "",
            matchedTheme: result.theme.name,
          });
        }
      });
    });
    const institutionMap = new Map();
    institutionResults.forEach((match) => institutionMap.set(match.institution.id, match));
    themeUnitScores.forEach((match, id) => {
      const existing = institutionMap.get(id);
      if (!existing) institutionMap.set(id, match);
      else if (!existing.matchedTheme) existing.matchedTheme = match.matchedTheme;
    });
    const mergedInstitutions = Array.from(institutionMap.values()).sort((a, b) =>
      b.score - a.score
      || b.institution.talkCount - a.institution.talkCount
      || a.institution.name.localeCompare(b.institution.name, "zh-CN"));

    const lectureResults = exactCountry ? [] : lectureSearchIndex
      .map((record) => {
        const scored = scoreSearchRecord(record, groups, compactQuery);
        if (!scored) return null;
        return {
          talk: record.talk,
          institution: record.institution,
          score: scored.score,
          matchedTheme: scored.matchedTheme,
        };
      })
      .filter(Boolean)
      .sort((a, b) =>
        b.score - a.score
        || String(b.talk.term || "").localeCompare(String(a.talk.term || ""), "zh")
        || String(a.talk.id || "").localeCompare(String(b.talk.id || "")));
    const lectureMap = new Map();
    lectureResults.forEach((result) => lectureMap.set(result.talk.id, result));
    themeResults.forEach((result) => {
      result.theme.talks.forEach((entry) => {
        if (lectureMap.has(entry.talk.id)) return;
        lectureMap.set(entry.talk.id, {
          talk: entry.talk,
          institution: entry.units[0],
          score: result.score,
          matchedTheme: result.theme.name,
        });
      });
    });
    const mergedLectures = Array.from(lectureMap.values()).sort((a, b) =>
      b.score - a.score
      || String(b.talk.term || "").localeCompare(String(a.talk.term || ""), "zh")
      || String(a.talk.id || "").localeCompare(String(b.talk.id || "")));

    state.searchCountries = countryResults.map((result) => result.country);
    state.searchMatches = mergedInstitutions.map((result) => result.institution);
    state.searchLectures = mergedLectures;

    container.replaceChildren();
    countryResults.forEach((result) => {
      const country = result.country;
      const button = createElement("button", "search-result is-country");
      button.type = "button";
      button.title = `放大${country.name}，查看该国单位`;
      button.setAttribute("aria-label", `放大${country.name}，${country.unitCount}家单位，${country.talkCount}场讲座`);
      button.append(createElement("strong", "", country.name));
      const meta = createElement("span");
      meta.append(createElement("em", "search-country-badge", "国家"));
      meta.append(document.createTextNode(` ${country.unitCount} 家单位 · ${country.talkCount} 场讲座 · 点击放大`));
      button.append(meta);
      button.addEventListener("click", () => selectCountry(country.id));
      container.append(button);
    });

    const themeLimit = state.searchExpanded ? themeResults.length : Math.min(2, themeResults.length);
    const visibleThemes = themeResults.slice(0, themeLimit);
    visibleThemes.forEach((result) => {
      const theme = result.theme;
      const button = createElement("button", "search-result is-theme");
      button.type = "button";
      button.style.setProperty("--theme-color", theme.color);
      button.title = `查看${theme.name}主题下的单位与讲座`;
      button.setAttribute("aria-label", `查看${theme.name}主题，${theme.unitIds.size}家单位，${theme.talks.length}场讲座`);
      button.append(createElement("strong", "", theme.name));
      const meta = createElement("span");
      meta.append(createElement("em", "search-theme-badge", "主题"));
      meta.append(document.createTextNode(` ${theme.unitIds.size} 家单位 · ${theme.talks.length} 场讲座 · 点击查看全部`));
      button.append(meta);
      button.addEventListener("click", (event) => {
        // Re-rendering replaces this button before the document click handler
        // runs; stop propagation so the expanded theme list is not closed.
        event.stopPropagation();
        state.searchExpanded = true;
        state.searchActiveIndex = -1;
        state.searchQuery = normalizeSearchText(theme.name);
        input.value = theme.name;
        renderSearchResults(theme.name);
        input.focus();
      });
      container.append(button);
    });

    const unitLimit = state.searchExpanded
      ? mergedInstitutions.length
      : Math.max(0, 8 - countryResults.length - visibleThemes.length);
    const visibleInstitutions = mergedInstitutions.slice(0, unitLimit);
    visibleInstitutions.forEach((match) => {
      const institution = match.institution;
      const button = createElement("button", "search-result");
      button.type = "button";
      button.title = `定位到${institution.name}，不会打开新页面`;
      button.setAttribute("aria-label", `在地球上定位${institution.name}，${displayLocation(institution)}`);
      button.append(createElement("strong", "", institution.name));
      button.append(createElement("span", "", searchResultMeta(match)));
      button.addEventListener("click", () => locateInstitution(institution.id));
      container.append(button);
    });

    const lectureLimit = state.searchExpanded ? 24 : 5;
    const visibleLectures = mergedLectures.slice(0, lectureLimit);
    visibleLectures.forEach((result) => {
      const { talk, institution } = result;
      const button = createElement("button", "search-result is-lecture");
      button.type = "button";
      button.title = `打开这场讲座的介绍：${talk.title}`;
      button.setAttribute("aria-label", `打开讲座${talk.title}，${talk.speakers}，${talk.term}`);
      button.append(createElement("strong", "", cleanTalkTitle(talk.title)));
      const meta = createElement("span");
      meta.append(createElement("em", "search-country-badge", "讲座"));
      meta.append(document.createTextNode(` ${lectureResultMeta(result)}`));
      button.append(meta);
      button.addEventListener("click", () => {
        window.location.href = `../../dashboard-v3.html?talk=${encodeURIComponent(talk.id)}`;
      });
      container.append(button);
    });

    const totalCount = countryResults.length + themeResults.length
      + mergedInstitutions.length + mergedLectures.length;
    const shownCount = countryResults.length + visibleThemes.length
      + visibleInstitutions.length + visibleLectures.length;
    if (!state.searchExpanded && totalCount > shownCount) {
      const more = createElement(
        "button",
        "search-more",
        `查看全部 ${totalCount} 条结果`,
      );
      more.type = "button";
      more.addEventListener("click", (event) => {
        // Re-rendering replaces this button before the document click handler
        // runs; stop propagation so the fresh result list is not closed.
        event.stopPropagation();
        state.searchExpanded = true;
        renderSearchResults(input.value);
      });
      container.append(more);
    }

    if (!countryResults.length && !themeResults.length && !mergedInstitutions.length && !mergedLectures.length) {
      container.append(createElement("div", "search-no-result", "没有找到匹配的国家、主题、单位、城市、讲者或讲题"));
    }

    state.searchResultElements = Array.from(container.querySelectorAll(".search-result"));
    state.searchResultElements.forEach((button, index) => {
      button.id = `search-option-${index}`;
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", "false");
      button.addEventListener("mouseenter", () => setActiveSearchIndex(index));
    });
    if (state.searchActiveIndex >= state.searchResultElements.length) state.searchActiveIndex = -1;

    container.hidden = false;
    input.setAttribute("aria-expanded", "true");
    setActiveSearchIndex(state.searchActiveIndex);
    if (status) {
      status.textContent = totalCount
        ? `找到 ${countryResults.length} 个国家、${themeResults.length} 个主题、${mergedInstitutions.length} 家单位、${mergedLectures.length} 场讲座`
        : "没有找到匹配结果";
    }
  }

  function bindInterface() {
    // 纹理地图（省份多边形）的悬停事件不带稳定的鼠标坐标，这里持续记录指针位置。
    globeElement.addEventListener("pointermove", (event) => {
      lastPointer = { x: event.clientX, y: event.clientY };
    });
    // 省级省份悬停卡片：指针移到面板、标签或页面外时收起。
    // 注意不能依赖 #globe 的 pointerleave —— echarts-gl 的代理图层会让它在地球内部误触发。
    document.addEventListener("pointermove", (event) => {
      if (!provinceHoverKey) return;
      const target = event.target;
      const onGlobe = target === globeElement
        || (target && target.tagName === "CANVAS" && globeElement.contains(target));
      if (!onGlobe) hideUnitHover();
    }, true);
    document.documentElement.addEventListener("pointerleave", () => {
      if (provinceHoverKey) hideUnitHover();
    });
    document.getElementById("reset-view").addEventListener("click", resetView);
    document.getElementById("zoom-in").addEventListener("click", () => zoomGlobe("in"));
    document.getElementById("zoom-out").addEventListener("click", () => zoomGlobe("out"));
    document.getElementById("exit-zoom").addEventListener("click", exitZoom);
    document.getElementById("close-country").addEventListener("click", resetView);
    document.getElementById("rotate-toggle").addEventListener("click", toggleRotation);
    const search = document.getElementById("unit-search");
    const countryToggle = document.getElementById("country-toggle");
    const countryList = document.getElementById("country-list");
    search.addEventListener("input", () => {
      countryList.hidden = true;
      countryToggle.setAttribute("aria-expanded", "false");
      state.searchExpanded = false;
      state.searchActiveIndex = -1;
      if (search.value && !search.value.trim()) search.value = "";
      renderSearchResults(search.value);
    });
    search.addEventListener("keydown", (event) => {
      const results = document.getElementById("search-results");
      const visible = !results.hidden;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (!visible || !state.searchResultElements.length) return;
        event.preventDefault();
        const direction = event.key === "ArrowDown" ? 1 : -1;
        const length = state.searchResultElements.length;
        const current = state.searchActiveIndex;
        const next = current < 0
          ? (direction > 0 ? 0 : length - 1)
          : (current + direction + length) % length;
        setActiveSearchIndex(next);
        return;
      }
      if (event.key === "Enter") {
        if (visible && state.searchResultElements.length) {
          event.preventDefault();
          const index = state.searchActiveIndex >= 0
            ? state.searchActiveIndex
            : 0;
          state.searchResultElements[index].click();
        }
        return;
      }
      if (event.key === "Escape") {
        search.value = "";
        clearSearchResults();
        search.blur();
      }
    });
    countryToggle.addEventListener("click", () => {
      const willOpen = countryList.hidden;
      countryList.hidden = !willOpen;
      countryToggle.setAttribute("aria-expanded", String(willOpen));
      document.getElementById("search-results").hidden = true;
      search.setAttribute("aria-expanded", "false");
      search.removeAttribute("aria-activedescendant");
    });
    document.addEventListener("click", (event) => {
      const results = document.getElementById("search-results");
      if (!results.hidden && !results.contains(event.target) && event.target !== search) {
        results.hidden = true;
        search.setAttribute("aria-expanded", "false");
        search.removeAttribute("aria-activedescendant");
      }
      if (!countryList.hidden && !countryList.contains(event.target) && !countryToggle.contains(event.target)) {
        countryList.hidden = true;
        countryToggle.setAttribute("aria-expanded", "false");
      }
    });
    window.addEventListener("resize", () => {
      globeChart.resize();
      denseCharts.forEach(({ chart }) => chart.resize());
      if (!document.getElementById("zoom-inset").hidden) {
        insetOverviewChart.resize();
        insetDetailChart.resize();
      }
    });
    window.addEventListener("pagehide", saveReturnView);
    window.addEventListener("pageshow", (event) => {
      // If the index page comes back from the back-forward cache, its full
      // state is already intact; do not reuse the stored snapshot later.
      if (event.persisted) {
        try {
          sessionStorage.removeItem(RETURN_VIEW_KEY);
        } catch (error) {
          // ignore unavailable session storage
        }
      }
      // A cached page can restore with a stale zero-height chart container.
      // Re-apply the fixed full-viewport layout and resize after the frame.
      globeElement.style.position = "fixed";
      globeElement.style.inset = "0";
      window.requestAnimationFrame(() => {
        globeChart.resize();
        if (!document.getElementById("zoom-inset").hidden) {
          insetOverviewChart.resize();
          insetDetailChart.resize();
        }
      });
    });
  }

  let clusterLabelLayer = null;
  let clusterLabelItems = [];
  let clusterLabelFrame = 0;
  let clusterLabelScaleValue = 1;

  function matrixMultiplyVector(matrix, vector) {
    const [x, y, z, w] = vector;
    return [
      matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12] * w,
      matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13] * w,
      matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14] * w,
      matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15] * w,
    ];
  }

  function projectGlobePoint(coordinate) {
    const globe = globeChart && globeChart.getModel().getComponent("globe");
    if (!globe || !globe.coordinateSystem) return null;
    const coordinateSystem = globe.coordinateSystem;
    const camera = coordinateSystem.viewGL && coordinateSystem.viewGL.camera;
    if (!camera) return null;
    const point = coordinateSystem.dataToPoint([coordinate[0], coordinate[1], POINT_ALTITUDE]);
    const cameraPosition = camera.position && camera.position.array;
    if (!cameraPosition) return null;
    const length = Math.hypot(point[0], point[1], point[2]) || 1;
    const normalX = point[0] / length;
    const normalY = point[1] / length;
    const normalZ = point[2] / length;
    const facing = normalX * cameraPosition[0]
      + normalY * cameraPosition[1]
      + normalZ * cameraPosition[2]
      - (coordinateSystem.radius || 100);
    if (facing <= 0) return null;
    const view = matrixMultiplyVector(camera.viewMatrix.array, [point[0], point[1], point[2], 1]);
    const clip = matrixMultiplyVector(camera.projectionMatrix.array, view);
    if (clip[3] <= 0) return null;
    const viewport = coordinateSystem.viewGL.viewport;
    // limb：0 在可见半球边缘，1 在正对镜头的位置。省级标签用它做边缘淡出。
    const cameraDistance = Math.hypot(cameraPosition[0], cameraPosition[1], cameraPosition[2]);
    const limb = Math.max(0, Math.min(1, facing / Math.max(1, cameraDistance - (coordinateSystem.radius || 100))));
    return {
      x: viewport.x + (clip[0] / clip[3] * 0.5 + 0.5) * viewport.width,
      y: viewport.y + (1 - (clip[1] / clip[3] * 0.5 + 0.5)) * viewport.height,
      opacity: Math.min(1, Math.max(0, (facing - 1) / 10)),
      limb,
    };
  }

  function clusterLabelScale() {
    const view = globeChart && globeChart.getOption().globe[0].viewControl;
    const distance = Number(view && view.distance) || 172;
    // The globe's apparent size is proportional to 1 / camera distance.
    // Keep the label size strictly proportional, without min/max clamping.
    return 172 / Math.max(distance, 1);
  }

  function applyClusterLabelScale(scale) {
    clusterLabelItems.forEach(({ element }) => {
      const top = element.classList.contains("is-top");
      const bottom = element.classList.contains("is-bottom");
      element.style.fontSize = `${(8 * scale).toFixed(2)}px`;
      element.style.padding = `${(2 * scale).toFixed(2)}px ${(5 * scale).toFixed(2)}px`;
      element.style.borderRadius = `${(3 * scale).toFixed(2)}px`;
      if (top) {
        element.style.transform = `translate(-50%, calc(-100% - ${(7 * scale).toFixed(2)}px))`;
      } else if (bottom) {
        element.style.transform = `translate(-50%, ${(7 * scale).toFixed(2)}px)`;
      } else {
        element.style.transform = `translate(${(9 * scale).toFixed(2)}px, -50%)`;
      }
    });
  }

  function clusterLabelObstacles() {
    const elements = [
      document.querySelector(".topbar"),
      ...document.querySelectorAll(".panel"),
      document.querySelector(".view-controls"),
    ].filter(Boolean);
    return elements
      .filter((element) => !element.hidden && element.getClientRects().length)
      .map((element) => element.getBoundingClientRect());
  }

  function updateClusterLabels() {
    if (!clusterLabelItems.length) return;
    const scale = clusterLabelScale();
    if (Math.abs(scale - clusterLabelScaleValue) > 0.015) {
      clusterLabelScaleValue = scale;
      applyClusterLabelScale(scale);
    }
    const obstacles = clusterLabelObstacles();
    clusterLabelItems.forEach(({ cluster, element }) => {
      const projected = projectGlobePoint(cluster.coord);
      if (!projected || projected.opacity <= 0.02) {
        element.style.visibility = "hidden";
        return;
      }
      element.style.visibility = "visible";
      element.style.opacity = String(projected.opacity);
      element.style.left = `${projected.x}px`;
      element.style.top = `${projected.y}px`;
      // Labels sit below the UI panels in stacking order. Hide them when they
      // would be partially covered by a panel instead of showing a clipped box.
      const rect = element.getBoundingClientRect();
      const covered = obstacles.some((obstacle) =>
        rect.left < obstacle.right
        && rect.right > obstacle.left
        && rect.top < obstacle.bottom
        && rect.bottom > obstacle.top);
      if (covered) element.style.visibility = "hidden";
    });
  }

  function initializeClusterLabels() {
    if (clusterLabelLayer) return;
    clusterLabelLayer = createElement("div", "cluster-label-layer");
    clusterLabelLayer.setAttribute("aria-hidden", "true");
    document.body.append(clusterLabelLayer);
    // 城市聚合标签（“深圳 N 家”）已移除：省级标签统一呈现讲者人数，
    // 国外为「国家—省份」，中国为省名，避免城市“家”标签遮挡省级“位”标签造成口径不一致。
    clusterLabelItems = [];
    const frame = () => {
      if (!document.hidden) {
        updateClusterLabels();
        updateProvinceLabels();
      }
      clusterLabelFrame = window.requestAnimationFrame(frame);
    };
    clusterLabelFrame = window.requestAnimationFrame(frame);
  }

  // ---------- 省级讲者标签（屏幕层，随地球缩放；仅在转到球体背面时隐藏） ----------
  // 标签默认落在该省内部；东部沿海、美国东北部、西欧等拥挤地区的标签锚点移到附近海面或空旷处，
  // 用一条细引线指回省份。坐标为 [经度, 纬度]。
  const PROVINCE_LABEL_LAYOUT = {
    "china:上海": { label: [130.5, 24.0], tip: [122.0, 31.1] },
    "china:浙江": { label: [126.0, 36.5], tip: [120.3, 29.2] },
    "china:北京": { label: [116.4, 45.2], tip: [116.5, 40.3] },
    "china:河南": { label: [104.0, 37.2], tip: [113.5, 34.0] },
    "china:湖北": { label: [106.8, 25.4], tip: [112.4, 31.0] },
    "china:广东": { label: [108.0, 19.6], tip: [113.4, 23.4] },
    "china:香港": { label: [121.8, 18.6], tip: [114.4, 22.2] },
    "singapore:SG": { label: [110.0, 2.2], tip: [103.9, 1.4] },
    "usa:US-WA": { label: [-132.0, 49.5], tip: [-120.8, 47.4] },
    "usa:US-CA": { label: [-131.0, 35.0], tip: [-119.8, 37.0] },
    "usa:US-OH": { label: [-90.5, 36.5], tip: [-82.8, 40.2] },
    "usa:US-AL": { label: [-80.0, 27.5], tip: [-86.8, 32.8] },
    "usa:US-NY": { label: [-76.0, 47.8], tip: [-75.5, 42.9] },
    "usa:US-MA": { label: [-60.0, 45.5], tip: [-71.8, 42.3] },
    "usa:US-MD": { label: [-62.0, 37.5], tip: [-76.7, 39.0] },
    "canada:CA-ON": { label: [-73.0, 54.5], tip: [-85.0, 50.0] },
    "germany:DE-NW": { label: [19.0, 55.5], tip: [7.6, 51.5] },
    "germany:DE-SL": { label: [-6.0, 45.0], tip: [7.0, 49.4] },
    "switzerland:CH-VD": { label: [18.5, 44.0], tip: [6.6, 46.6] },
    "uk:GB-LAN": { label: [-7.6, 57.4], tip: [-2.8, 54.0] },
    "uk:GB-CAM": { label: [4.8, 53.9], tip: [0.12, 52.2] },
    "uk:GB-GTL": { label: [4.4, 50.9], tip: [-0.13, 51.5] },
    "australia:AU-VIC": { label: [144.0, -43.5], tip: [144.8, -36.8] },
    "australia:AU-NSW": { label: [165.0, -30.5], tip: [146.5, -32.5] },
  };

  let provinceLabelLayer = null;
  let provinceLeaderLayer = null;
  let provinceLabelItems = [];
  let provinceLabelScaleValue = 1;
  const SVG_NS = "http://www.w3.org/2000/svg";

  function provinceLabelScale() {
    const view = globeChart && globeChart.getOption().globe[0].viewControl;
    const distance = Number(view && view.distance) || 172;
    // 放大时标签适度变大，但封顶在 1.55 倍，避免近景时数字标签喧宾夺主。
    return Math.min(1.55, Math.max(0.9, 172 / Math.max(distance, 1)));
  }

  function applyProvinceLabelScale(scale) {
    provinceLabelItems.forEach(({ element }) => {
      element.style.fontSize = `${(11 * scale).toFixed(2)}px`;
      element.style.padding = `${(3 * scale).toFixed(2)}px ${(7 * scale).toFixed(2)}px`;
      element.style.borderRadius = `${(7 * scale).toFixed(2)}px`;
      element.style.gap = `${(4.5 * scale).toFixed(2)}px`;
      const count = element.querySelector(".province-label-count");
      if (count) count.style.fontSize = `${(12.5 * scale).toFixed(2)}px`;
    });
    if (provinceLeaderLayer) {
      provinceLeaderLayer.style.setProperty("--leader-width", `${Math.max(1, 1.15 * scale).toFixed(2)}px`);
    }
  }

  function updateProvinceLabels() {
    if (!provinceLabelItems.length) return;
    const scale = provinceLabelScale();
    if (Math.abs(scale - provinceLabelScaleValue) > 0.015) {
      provinceLabelScaleValue = scale;
      applyProvinceLabelScale(scale);
    }
    // 常规视角下省份名称始终显示：只隐藏转到球体背面的标签，不做面板避让或互相遮挡隐藏。
    provinceLabelItems.forEach((item) => {
      const anchor = projectGlobePoint(item.labelCoord);
      const tip = item.tipCoord ? projectGlobePoint(item.tipCoord) : null;
      // 进入某个国家后只保留与该国相关的省级标签，避免球体边缘出现别国的“孤岛”标签。
      const inScope = !state.selectedCountryId || item.province.countryId === state.selectedCountryId;
      const visible = inScope && Boolean(anchor) && anchor.opacity > 0;
      if (visible) {
        item.element.style.visibility = "visible";
        item.element.style.opacity = String(anchor.opacity);
        item.element.style.left = `${anchor.x}px`;
        item.element.style.top = `${anchor.y}px`;
      } else {
        item.element.style.visibility = "hidden";
      }
      const showLeader = visible && Boolean(item.line) && Boolean(tip) && tip.opacity > 0;
      if (item.line) {
        item.line.style.visibility = showLeader ? "visible" : "hidden";
        if (showLeader) {
          item.line.setAttribute("x1", tip.x.toFixed(1));
          item.line.setAttribute("y1", tip.y.toFixed(1));
          item.line.setAttribute("x2", anchor.x.toFixed(1));
          item.line.setAttribute("y2", anchor.y.toFixed(1));
          item.line.style.opacity = String(Math.min(0.85, anchor.opacity, tip.opacity));
        }
      }
      if (item.dot) {
        item.dot.style.visibility = showLeader ? "visible" : "hidden";
        if (showLeader) {
          item.dot.style.left = `${tip.x}px`;
          item.dot.style.top = `${tip.y}px`;
          item.dot.style.opacity = String(Math.min(0.9, anchor.opacity, tip.opacity));
        }
      }
    });
  }

  function initializeProvinceLabels() {
    if (provinceLabelLayer) return;
    provinceLabelLayer = createElement("div", "province-label-layer");
    provinceLabelLayer.setAttribute("aria-hidden", "true");
    provinceLeaderLayer = document.createElementNS(SVG_NS, "svg");
    provinceLeaderLayer.setAttribute("class", "province-leader-layer");
    provinceLeaderLayer.setAttribute("aria-hidden", "true");
    provinceLabelLayer.append(provinceLeaderLayer);
    document.body.append(provinceLabelLayer);
    provinceLabelItems = provinces
      .filter((province) => province.speakerCount > 0)
      .map((province) => {
        const info = provinceByKey.get(province.id) || province;
        const layout = PROVINCE_LABEL_LAYOUT[province.id];
        const tone = provinceColor(province.speakerCount, {});
        const chip = createElement("button", "province-label");
        chip.type = "button";
        chip.dataset.provinceId = province.id;
        chip.style.setProperty("--chip-border", tone.chipBorder);
        chip.style.setProperty("--chip-count", tone.chipCount);
        chip.style.setProperty("--chip-glow", tone.shadowColor);
        const displayName = provinceDisplayName(info);
        chip.title = `${displayName}：${info.speakerCount} 位讲者 · ${info.unitCount} 家单位 · 点击放大`;
        chip.setAttribute("aria-label", `${displayName}，${info.speakerCount} 位讲者，点击放大`);
        chip.append(createElement("span", "province-label-name", displayName));
        chip.append(createElement("span", "province-label-count", String(info.speakerCount)));
        chip.append(createElement("span", "province-label-unit", "位"));
        chip.addEventListener("click", (event) => {
          event.stopPropagation();
          selectProvince(info.id);
        });
        // 鼠标停在数字标签上滚动滚轮时，同样缩放地球，不让标签“吃掉”滚轮。
        chip.addEventListener("wheel", (event) => {
          event.preventDefault();
          zoomGlobe(event.deltaY < 0 ? "in" : "out");
        }, { passive: false });
        provinceLabelLayer.append(chip);
        const labelCoord = layout && Array.isArray(layout.label) ? layout.label : info.focus;
        const tipCoord = layout && Array.isArray(layout.tip) ? layout.tip : null;
        let line = null;
        let dot = null;
        if (tipCoord) {
          line = document.createElementNS(SVG_NS, "line");
          line.setAttribute("class", "province-leader");
          line.setAttribute("stroke", tone.chipBorder);
          provinceLeaderLayer.append(line);
          dot = createElement("i", "province-leader-tip");
          dot.style.setProperty("--tip-color", tone.chipCount);
          provinceLabelLayer.append(dot);
        }
        return { province: info, element: chip, labelCoord, tipCoord, line, dot };
      });
    provinceLabelScaleValue = 1;
    applyProvinceLabelScale(provinceLabelScale());
  }

  // 全球视角右侧的「讲者分布 · 省级」榜单：亮度、人数与地图上的省份一一对应。
  function renderProvinceBoard() {
    const board = document.getElementById("province-board");
    const list = document.getElementById("province-board-list");
    if (!board || !list) return;
    const total = document.getElementById("province-board-total");
    if (total) total.textContent = `${provinces.length} 个地区 · ${data.meta.speakerCount || 0} 位讲者`;
    const rampMax = document.getElementById("legend-ramp-max");
    if (rampMax) rampMax.textContent = `${maxProvinceSpeakers} 位`;
    list.replaceChildren();
    provinces.forEach((province) => {
      const info = provinceByKey.get(province.id) || province;
      const tone = provinceColor(province.speakerCount, {});
      const row = createElement("button", "province-row");
      row.type = "button";
      row.dataset.provinceId = province.id;
      row.title = `${provinceDisplayName(info)}：${province.speakerCount} 位讲者 · ${province.unitCount} 家单位 · ${province.talkCount} 场讲座`;
      const swatch = createElement("i", "province-row-swatch");
      swatch.style.setProperty("--swatch", tone.swatch);
      swatch.style.setProperty("--swatch-alpha", (0.34 + 0.5 * tone.t).toFixed(3));
      swatch.style.setProperty("--swatch-glow", tone.shadowColor);
      row.append(swatch);
      row.append(createElement("span", "province-row-name", provinceDisplayName(info)));
      row.append(createElement("small", "province-row-country", province.enName || ""));
      const count = createElement("b", "province-row-count", String(province.speakerCount));
      count.append(createElement("em", "", "位"));
      row.append(count);
      row.addEventListener("click", () => {
        selectProvince(province.id);
      });
      list.append(row);
    });
  }

  function restoreReturnSelection() {
    if (!returnView || !state.selectedCountryId) return;
    const country = countryById.get(state.selectedCountryId);
    if (!country) return;
    renderCountryPanel(country);
    updateCountrySelection();
    updateRotationButton();
    updateExitZoomButton();
    startFocusPulse();
    if (state.selectedCityKey) {
      const city = cityClusters().find((cluster) => cluster.key === state.selectedCityKey);
      document.title = city ? `${city.city} · 局部区域放大` : `${country.name} · 讲者单位星图`;
    } else if (state.selectedProvinceName && provinceByKey.has(state.selectedProvinceName)) {
      document.title = `${provinceByKey.get(state.selectedProvinceName).name} · 讲者分布`;
    } else if (state.focusedUnitId && institutionById.has(state.focusedUnitId)) {
      document.title = `${institutionById.get(state.focusedUnitId).name} · 已定位`;
    } else {
      document.title = `${country.name} · 讲者单位星图`;
    }
  }

  function waitForGlobeFrame() {
    const globe = globeChart.getModel().getComponent("globe");
    if (!globe?.coordinateSystem?.viewGL) throw new Error("3D 地图组件未能载入。");
    return new Promise((resolve, reject) => {
      const renderer = globeChart.getZr();
      const timer = setTimeout(() => {
        renderer.off("rendered", ready);
        reject(new Error("地图绘制超时。"));
      }, 12000);
      function ready() {
        clearTimeout(timer);
        renderer.off("rendered", ready);
        requestAnimationFrame(resolve);
      }
      renderer.on("rendered", ready);
      renderer.refresh();
    });
  }

  async function initialize() {
    try {
      const stage = document.getElementById("loading-stage");
      stage.textContent = "加载地球和地形…";
      initializeMetadata();
      renderCountryList();
      initializeProvinces();
      const testGL = document.createElement("canvas").getContext("webgl");
      if (!testGL) throw new Error("WebGL unavailable");
      const maxTextureSize = testGL.getParameter(testGL.MAX_TEXTURE_SIZE);
      testGL.getExtension("WEBGL_lose_context")?.loseContext();
      await prepareTextures();
      stage.textContent = "标注讲者所在的地区和单位…";
      createMapTexture(maxTextureSize);
      createGlobe();
      await waitForGlobeFrame();
      initializeClusterLabels();
      initializeProvinceLabels();
      renderProvinceBoard();
      initializeInsetCharts();
      initializeDenseInsets();
      bindInterface();
      updateRotationButton();
      updateExitZoomButton();
      if (requestedUnit && institutionById.has(requestedUnit)) {
        locateInstitution(requestedUnit);
        history.replaceState(null, "", "index.html");
      } else if (returnView) {
        restoreReturnSelection();
      } else {
        const requestedCountry = new URLSearchParams(window.location.search).get("country");
        if (requestedCountry && countryById.has(requestedCountry)) {
          window.setTimeout(() => selectCountry(requestedCountry), 180);
        }
      }
      loadingElement.classList.add("is-loaded");
      upgradeTextures(maxTextureSize);
      // Exposed read-only references make browser smoke tests and future maintenance easier.
      window.lunchAtlas = {
        get selectedCountryId() { return state.selectedCountryId; },
        get selectedProvinceName() { return state.selectedProvinceName; },
        get selectedCityKey() { return state.selectedCityKey; },
        get focusedUnitId() { return state.focusedUnitId; },
        get provinces() { return provinceByName; },
        get provinceData() { return provinceByKey; },
        get provinceLabels() { return provinceLabelItems; },
        get cityClusters() { return cityClusters(); },
        get chart() { return globeChart; },
        get textureChart() { return mapChart; },
        projectGlobePoint,
        selectCountry,
        selectProvince,
        zoomToCity,
        locateInstitution,
        zoomGlobe,
        resetView,
        exitZoom,
      };
    } catch (error) {
      showFatalError(error);
    }
  }

  initialize();
})();
