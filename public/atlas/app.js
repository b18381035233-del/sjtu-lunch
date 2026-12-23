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
  const institutionById = new Map(institutions.map((institution) => [institution.id, institution]));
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
    "上海": ["沪", "Shanghai"],
    "北京": ["京", "Beijing"],
    "广东": ["粤", "Guangdong"],
    "浙江": ["浙", "Zhejiang"],
    "四川": ["川", "蜀", "Sichuan"],
    "河南": ["豫", "Henan"],
    "湖北": ["鄂", "Hubei"],
    "香港": ["港", "Hong Kong"],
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
    "音乐": ["语音", "音频", "声音", "声学", "语音编辑", "music", "audio", "sound"],
    "声音": ["语音", "音频", "声学", "sound", "audio", "voice"],
    "语音": ["speech", "voice", "audio", "语音识别", "speech recognition", "ASR", "语音合成", "speech synthesis", "TTS", "语音处理", "speech processing"],
    "视频": ["回放", "视觉", "生成", "video", "videos", "movie", "film", "影片", "录像"],
    "电影": ["视觉", "生成", "movie", "film", "video"],
    "机器人": ["具身", "具身智能", "操作", "3D感知", "自动驾驶", "机械臂", "robot", "robots", "robotics", "embodied ai", "embodied intelligence", "embodied artificial intelligence", "eai"],
    "具身智能": ["embodied AI", "embodied intelligence", "embodied artificial intelligence", "EAI", "physical AI", "物理智能", "具身"],
    "医疗": ["医学", "影像", "健康", "生物", "medical", "healthcare", "health", "medicine", "clinical", "临床"],
    "医学影像": ["medical imaging", "medical image", "medical images", "医学成像", "影像医学", "影像学", "radiology", "放射学"],
    "农业": ["智慧农业", "强化学习", "agriculture", "agricultural", "farming"],
    "芯片": ["算力", "硬件", "FPGA", "GPU", "chip", "chips", "semiconductor", "semiconductors", "integrated circuit", "ic", "集成电路", "半导体", "微芯片"],
    "隐私": ["安全", "可信", "对抗", "privacy", "data privacy", "data protection", "information privacy", "个人信息保护", "数据隐私", "隐私保护", "隐私计算", "privacy-preserving computation", "privacy preserving computation", "privacy computing", "pets", "privacy-enhancing technologies", "privacy enhancing technologies", "隐私增强技术"],
    "自动驾驶": ["驾驶", "BEV", "感知", "智能体", "autonomous driving", "self-driving", "self driving", "driverless", "automated driving", "autonomous vehicle", "autonomous vehicles", "无人驾驶", "智能驾驶", "自动驾驶汽车", "辅助驾驶", "adas"],
    "推荐": ["推荐系统", "个性化", "recommendation", "recommender system", "recommender systems", "recommendation system", "recommendation systems", "personalization", "个性化推荐"],
    "大模型": ["大语言模型", "LLM", "LLMs", "语言模型", "foundation model", "foundation models", "large language model", "large language models", "large model", "large models", "基础模型", "基座模型", "预训练大模型"],
    "人工智能": ["AI", "大模型", "机器学习", "machine learning", "artificial intelligence", "machine intelligence"],
    "机器学习": ["ML", "machine learning", "统计学习", "统计机器学习"],
    "深度学习": ["DL", "deep learning", "深度神经网络", "DNN", "神经网络", "neural network", "neural networks"],
    "计算机视觉": ["CV", "computer vision", "机器视觉", "machine vision", "视觉", "vision"],
    "自然语言处理": ["NLP", "natural language processing", "自然语言理解", "natural language understanding", "NLU", "语言理解"],
    "强化学习": ["RL", "reinforcement learning", "深度强化学习", "deep reinforcement learning", "DRL"],
    "图神经网络": ["GNN", "GNNs", "graph neural network", "graph neural networks"],
    "多模态": ["multimodal", "multi-modal", "multi modal", "多模态大模型", "MLLM", "LMM", "VLM", "vision-language model", "vision language model", "视觉语言模型", "跨模态"],
    "生成式人工智能": ["生成式AI", "AIGC", "generative AI", "GenAI", "generative artificial intelligence"],
    "智能体": ["agent", "agents", "AI agent", "AI agents", "多智能体", "multi-agent", "multi agent"],
    "检索增强生成": ["RAG", "retrieval-augmented generation", "retrieval augmented generation"],
    "安全": ["可信", "隐私", "对抗", "security", "safety", "cybersecurity", "cyber security", "information security", "data security", "network security", "信息安全", "网络安全", "数据安全", "可信计算"],
    "可信": ["trust", "trustworthy", "trusted", "trusted computing", "可信计算"],
    "密码学": ["cryptography", "crypto", "加密", "密码"],
    "联邦学习": ["联邦", "联邦机器学习", "联合学习", "federated learning", "federated", "federated machine learning", "FL"],
    "量子": ["量子计算", "量子性质", "量子信息", "量子技术", "quantum", "quantum computing", "quantum information", "quantum technology"],
    "图": ["图神经网络", "图论", "图表示", "graph", "graph theory", "graph neural network", "graph neural networks", "GNN", "GNNs"],
    "算法": ["algorithm", "algorithms", "算法设计", "algorithm design"],
    "系统": ["system", "systems", "计算机系统", "computer system", "computer systems"],
    "算力": ["计算力", "computing power", "computing", "compute", "HPC", "high performance computing", "高性能计算"],
    "操作系统": ["OS", "operating system", "operating systems", "系统软件", "system software"],
    "软件工程": ["SE", "software engineering", "软件开发", "software development"],
    "数据库": ["DB", "database", "databases", "DBMS", "数据库系统"],
    "计算机网络": ["computer network", "computer networks", "networking", "网络"],
    "计算机体系结构": ["computer architecture", "体系结构", "computer organization"],
    "人机交互": ["HCI", "human-computer interaction", "human computer interaction", "人机协同", "human-ai collaboration", "human ai collaboration"],
    "计算机图形学": ["computer graphics", "graphics", "图形学", "CG"],
    "机器翻译": ["machine translation", "MT", "翻译"],
    "理论计算": ["theoretical computer science", "TCS", "计算理论", "理论计算机科学", "theory"],
  };
  const TALK_TIERS = [
    { id: "low", label: "1 场", min: 1, max: 1, color: "#5cc8ff", glow: "rgba(92,200,255,.78)" },
    { id: "mid", label: "2–3 场", min: 2, max: 3, color: "#91cc75", glow: "rgba(145,204,117,.72)" },
    { id: "high", label: "4+ 场", min: 4, max: Infinity, color: "#ffb454", glow: "rgba(255,180,84,.8)" },
  ];
  // Keep points on the sphere surface; use bump mapping for relief instead of
  // lifting markers above displaced terrain.
  const POINT_ALTITUDE = 0;
  const localFile = location.protocol === "file:";
  const earthUrl = "assets/earth-day-graded-seamless.webp?v=20261220";
  const heightUrl = "assets/earth-height-seamless.webp?v=20261220";
  const starUrl = "assets/starfield.webp?v=20261220";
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
    [earthImage, heightImage, starImage] = await Promise.all([
      loadImage(earthUrl),
      loadImage(heightUrl).catch(() => null),
      loadImage(starUrl).catch(() => null),
    ]);
  }

  async function upgradeTextures() {
    // Optimized WebP textures are already loaded; skip the 6 MB HD replacement.
  }
  const RETURN_VIEW_KEY = "lunchAtlas:returnView";
  const RETURN_VIEW_TTL = 30 * 60 * 1000;
  const provinceByName = new Map();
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
    searchThemeName: "",
    rotationPreferred: false,
    rotating: false,
  };

  // Only restore the previous camera snapshot when returning through browser
  // history (for example, the detail page's back link). A fresh entry into the
  // globe from the dashboard and a normal reload should start at the initial view.
  const requestedUnit = new URLSearchParams(window.location.search).get("unit");
  const savedReturnView = readReturnView();
  const navigationEntry = performance.getEntriesByType("navigation")[0];
  const isHistoryReturn = navigationEntry && navigationEntry.type === "back_forward";
  const returnView = !requestedUnit && isHistoryReturn ? savedReturnView : null;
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
    return `../../dashboard-v3.html?unit=${encodeURIComponent(institution.id)}`;
  }

  function displayLocation(institution) {
    const region = institution.region || institution.country;
    if (institution.locationPrecision === "country") {
      return `${region} · 城市未公开（国家代表位置）`;
    }
    return `${region} · ${institution.city}`;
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

  function mixHexColor(fromHex, toHex, ratio) {
    const from = fromHex.replace("#", "");
    const to = toHex.replace("#", "");
    const t = Math.max(0, Math.min(1, ratio));
    const channels = [0, 2, 4].map((offset) => {
      const start = parseInt(from.slice(offset, offset + 2), 16);
      const end = parseInt(to.slice(offset, offset + 2), 16);
      return Math.round(start + (end - start) * t).toString(16).padStart(2, "0");
    });
    return `#${channels.join("")}`;
  }

  function mixColorStops(stops, ratio) {
    const t = Math.max(0, Math.min(1, ratio));
    for (let i = 0; i < stops.length - 1; i += 1) {
      const [startAt, startColor] = stops[i];
      const [endAt, endColor] = stops[i + 1];
      if (t <= endAt) {
        return mixHexColor(startColor, endColor, endAt === startAt ? 0 : (t - startAt) / (endAt - startAt));
      }
    }
    return stops[stops.length - 1][1];
  }

  function talkDepth(talkCount, maxTalkCount) {
    if (talkCount <= 1) return 0;
    return Math.min(1, Math.log(talkCount) / Math.log(Math.max(2, maxTalkCount)));
  }

  const maxCountryTalkCount = Math.max(1, ...countries.map((country) => Number(country.talkCount) || 0));
  const COUNTRY_HIGHLIGHT_STOPS = [
    [0, "#2f9bff"],
    [0.15, "#22d3c5"],
    [0.32, "#7ed957"],
    [0.48, "#ffd93d"],
    [0.68, "#ff922b"],
    [1, "#ff3b30"],
  ];

  function countryHighlightColor(talkCount) {
    return mixColorStops(COUNTRY_HIGHLIGHT_STOPS, talkDepth(talkCount, maxCountryTalkCount));
  }

  function provinceHighlight(provinceName) {
    const talks = provinceTalkCount(provinceName);
    // Dense provinces span a wider visual range: 4 talks is light gold,
    // around 8 turns amber, and highly frequent provinces are deep orange.
    const depth = talks <= 3 ? 0 : Math.min(1, Math.log(talks / 3) / Math.log(8));
    return {
      color: mixHexColor("#ffe680", "#d94b00", depth),
      depth,
    };
  }

  const provinceTalkCache = new Map();

  function provinceTalkCount(provinceName) {
    if (!provinceTalkCache.has(provinceName)) {
      provinceTalkCache.set(
        provinceName,
        provinceUnits(provinceName).reduce((sum, institution) => sum + (institution.talkCount || 0), 0),
      );
    }
    return provinceTalkCache.get(provinceName);
  }

  function provinceTier(provinceName) {
    return talkTier(provinceTalkCount(provinceName));
  }

  function institutionProvince(institution) {
    return institution.countryId === "china" ? CITY_PROVINCE[institution.city] || null : null;
  }

  function provinceUnits(provinceName) {
    return institutions.filter((institution) => institutionProvince(institution) === provinceName);
  }

  let denseProvinceCache = null;

  function denseProvinceSet() {
    if (!denseProvinceCache) {
      denseProvinceCache = new Set(
        Array.from(provinceByName.keys()).filter((name) => provinceUnits(name).length >= 3),
      );
    }
    return denseProvinceCache;
  }

  function institutionCityKey(institution) {
    return `${institution.countryId}:${institution.city}`;
  }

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
          coord: institution.baseCoord.slice(),
          units: [],
        });
      }
      groups.get(key).units.push(institution);
    });
    return Array.from(groups.values()).filter((group) => group.units.length >= 3);
  }

  function countryUnits(countryId) {
    return institutions.filter((institution) => institution.countryId === countryId);
  }

  let denseCountryCache = null;

  function denseCountrySet() {
    if (!denseCountryCache) {
      denseCountryCache = new Set(cityClusters().map((cluster) => cluster.countryId));
    }
    return denseCountryCache;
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
    const country = countryById.get(countryId);
    return talkTier(country ? country.talkCount : 0);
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
  }

  function closestTargetCoord(coord) {
    const view = globeChart.getOption().globe[0].viewControl;
    const currentBeta = Number(view.beta) || 0;
    // Globe target beta is longitude + 90°. Adding full turns picks the shortest rotation.
    const turns = Math.round((currentBeta - (coord[0] + 90)) / 360);
    return [coord[0] + turns * 360, coord[1]];
  }

  // Set camera angles directly instead of via targetCoord. ECharts GL keeps a
  // stale targetCoord in the option after selection, which would snap the globe
  // back whenever the chart is re-rendered (returning from a detail page, etc.).
  function cameraViewControl(coord, distance) {
    const [longitude, latitude] = closestTargetCoord(coord);
    return {
      targetCoord: null,
      alpha: latitude,
      beta: longitude + 90,
      distance,
      autoRotate: false,
    };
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
    // Countries with lectures use a high-contrast cool-to-warm scale: fewer
    // lectures are cooler (blue/cyan/green), more lectures are warmer
    // (yellow/orange/red). Dense China provinces keep their warm gold scheme.
    return countries.map((country) => {
      const selected = state.selectedCountryId === country.id;
      const hasTalks = country.talkCount > 0;
      const depth = hasTalks ? talkDepth(country.talkCount, maxCountryTalkCount) : 0;
      const highlightColor = countryHighlightColor(country.talkCount);
      return {
        name: country.mapName,
        value: country.talkCount,
        itemStyle: {
          areaColor: hexToRgba(highlightColor, selected ? 0.3 : hasTalks ? 0.12 + 0.07 * depth : 0),
          borderColor: selected ? "#8fe4ff" : hexToRgba(highlightColor, hasTalks ? 0.95 : 0),
          borderWidth: selected ? 1.4 : hasTalks ? 0.95 + 0.25 * depth : 0,
          shadowBlur: selected ? 16 : hasTalks ? 10 + 5 * depth : 0,
          shadowColor: selected ? "rgba(96,210,255,.78)" : hexToRgba(highlightColor, hasTalks ? 0.48 + 0.17 * depth : 0),
        },
        emphasis: {
          itemStyle: {
            areaColor: hexToRgba(highlightColor, selected ? 0.32 : hasTalks ? 0.18 + 0.07 * depth : 0),
            borderColor: "#ffffff",
            borderWidth: selected ? 1.4 : hasTalks ? 1.1 + 0.25 * depth : 0.8,
          },
        },
      };
    });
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
        const selected = interactive && state.selectedProvinceName === province.name;
        const unitCount = provinceUnits(province.name).length;
        const highlight = provinceHighlight(province.name);
        const color = highlight.color;
        const depth = highlight.depth;
        const dense = unitCount >= 3;
        // Only provinces with dense units glow. Dense provinces keep the warm
        // gold scheme, gain a much wider color contrast between provinces with
        // different lecture counts, and stay stronger than country highlights.
        const areaAlpha = selected ? 0.42 : dense ? 0.18 + 0.14 * depth : 0;
        const borderAlpha = selected ? 1 : dense ? 1 : interactive ? 0.18 : 0;
        return {
          name: province.name,
          value: unitCount,
          itemStyle: {
            areaColor: areaAlpha ? hexToRgba(color, areaAlpha) : "rgba(0,0,0,0)",
            borderColor: selected ? color : hexToRgba(color, borderAlpha),
            borderWidth: selected ? 1.9 : dense ? 1.15 + 0.7 * depth : interactive ? 0.14 : 0,
            shadowBlur: selected ? 26 : dense ? 15 + 10 * depth : 0,
            shadowColor: selected
              ? hexToRgba(color, 0.92)
              : hexToRgba(color, dense ? 0.5 + 0.25 * depth : 0.45),
          },
          emphasis: {
            label: { show: false },
            itemStyle: {
              areaColor: hexToRgba(color, selected ? 0.5 : dense ? 0.24 + 0.14 * depth : 0),
              borderColor: color,
              borderWidth: selected ? 1.9 : dense ? 0.9 + 0.25 * depth : 0.7,
            },
          },
          label: {
            show: selected,
            color: "#f4fdff",
            fontSize: 15,
            fontWeight: 600,
            textBorderColor: "#05202f",
            textBorderWidth: 3,
          },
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
      }, provinceSeriesOption()],
    });

    // ECharts GL forwards globe mouse actions to this texture, enabling true polygon clicks.
    mapChart.on("click", (params) => {
      if (params.seriesId === "china-provinces" && state.selectedCountryId === "china") {
        selectProvince(params.name);
        return;
      }
      const country = countryByMapName.get(params.name);
      if (country) selectCountry(country.id);
    });
    mapChart.on("mouseover", (params) => {
      const provinceClickable = params.seriesId === "china-provinces" && state.selectedCountryId === "china";
      if (countryByMapName.has(params.name) || provinceClickable) globeElement.style.cursor = "pointer";
    });
    mapChart.on("mouseout", () => {
      if (!pinElement.classList.contains("is-visible")) globeElement.style.cursor = "grab";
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
    const denseCountries = denseCountrySet();
    const denseProvinces = denseProvinceSet();
    const isHiddenDenseUnit = (item) => {
      if (item.countryId === "china") {
        const province = institutionProvince(item);
        return Boolean(province && denseProvinces.has(province));
      }
      return denseCountries.has(item.countryId);
    };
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
    const countryClusterItems = cityClusters()
      .map((cluster) => {
        const clusterTalkCount = cluster.units.reduce((sum, unit) => sum + (unit.talkCount || 0), 0);
        const tier = talkTier(clusterTalkCount);
        const isChina = cluster.countryId === "china";
        const color = tier.color;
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
        // Keep the base texture as a URL in the option. ECharts GL loses the
        // uploaded texture when re-rendering with an HTMLImageElement after
        // zooming, making the globe turn flat blue.
        baseTexture: earthUrl,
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
          targetCoord: null,
          alpha: returnView ? returnView.alpha : 20,
          beta: returnView ? returnView.beta : 195,
          distance: returnView ? returnView.distance : 172,
          minDistance: 60,
          maxDistance: 320,
          autoRotate: state.rotating,
          autoRotateDirection: "cw",
          autoRotateSpeed: 2.4,
          autoRotateAfterStill: 8,
          damping: 0.18,
          rotateSensitivity: 1.05,
          zoomSensitivity: 1.55,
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
      if (!event.target && performance.now() - lastUnitHoverAt > 90) hideUnitHover();
    });
    globeChart.getZr().on("globalout", hideUnitHover);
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
    return clusters.filter((cluster) => cluster.provinceName === state.selectedProvinceName);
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
  };
  const CITY_INSET_RADIUS_SCALE = { "杭州": 1.7, "北京": 1.5 };
  // 近似真实校区/办公地点坐标。只用于密集城市的局部放大图；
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
  };
  // The detail inset zooms to the urban core instead of the whole prefecture.
  // Each bound is [top-left, bottom-right] and leaves room around the dots.
  const CITY_INSET_BOUNDS = {
    "上海": [[121.18, 31.36], [121.66, 30.98]],
    "北京": [[116.20, 40.05], [116.60, 39.75]],
    "深圳": [[113.90, 22.75], [114.28, 22.48]],
    "杭州": [[119.98, 30.43], [120.40, 30.16]],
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
    const regions = [];
    const highlightedProvince = state.selectedProvinceName || (activeCity && activeCity.provinceName);
    if (china && highlightedProvince) {
      regions.push({
        name: highlightedProvince,
        itemStyle: { areaColor: "rgba(102,204,255,.20)", borderColor: "rgba(228,252,255,.8)", borderWidth: 1.1 },
      });
    }
    // Nearby cities (Shanghai/Hangzhou) would otherwise overlap their labels on
    // the small China overview.
    const overviewLabelPosition = { "上海": "right", "杭州": "left", "深圳": "bottom", "北京": "top" };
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
      map: config.map,
      roam: false,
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

  function updateZoomInset() {
    const panel = document.getElementById("zoom-inset");
    const country = state.selectedCountryId ? countryById.get(state.selectedCountryId) : null;
    const allClusters = country ? getInsetCountryClusters() : [];
    const scopeClusters = country ? getInsetScopeClusters() : [];
    const hasCityFocus = Boolean(state.selectedCityKey || state.selectedProvinceName || state.focusedUnitId);
    if (!country || !scopeClusters.length || !hasCityFocus) {
      panel.hidden = true;
      return;
    }
    const activeCity = getActiveInsetCity() || scopeClusters[0];
    panel.hidden = false;
    document.getElementById("inset-title").textContent = `${activeCity.city} · 局部放大`;
    document.getElementById("inset-overview-caption").textContent = country.id === "china" ? "点击省份放大 / 切换城市" : "点击城市放大";
    document.getElementById("inset-detail-title").textContent = `${activeCity.city} 城市细节`;
    document.getElementById("inset-detail-caption").textContent = `${activeCity.units.length} 家单位 · 按近似地点显示，同址单位稍作避让`;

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
        return;
      }
      const city = getActiveInsetCity();
      if (city) zoomToCity(city.key);
    });
    ["inset-overview", "inset-detail"].forEach((id) => {
      const element = document.getElementById(id);
      element.addEventListener("mouseenter", () => { element.style.cursor = "pointer"; });
      element.addEventListener("mouseleave", () => { element.style.cursor = "default"; });
    });
    document.getElementById("inset-close").addEventListener("click", () => {
      document.getElementById("zoom-inset").hidden = true;
    });
  }

  function initializeDenseInsets() {
    const cards = [
      ["上海", "shanghai", "city-shanghai"],
      ["北京", "beijing", "city-beijing"],
      ["深圳", "shenzhen", "city-shenzhen"],
      ["杭州", "hangzhou", "city-hangzhou"],
    ];
    cards.forEach(([city, slug, map]) => {
      const card = document.querySelector(`.dense-card[data-dense-city="${city}"]`);
      const element = document.getElementById(`dense-map-${slug}`);
      const cluster = cityClusters().find((item) => item.city === city && item.countryId === "china");
      if (!card || !element || !cluster) {
        if (card) card.remove();
        return;
      }
      const count = card.querySelector("b");
      if (count) count.textContent = cluster.units.length;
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
      chart.setOption({
        animation: false,
        geo: {
          map,
          roam: false,
          silent: true,
          boundingCoords: CITY_INSET_BOUNDS[city],
          label: { show: false },
          itemStyle: { areaColor: "#0d2637", borderColor: "rgba(132,187,211,.45)", borderWidth: 0.4 },
          emphasis: { disabled: true },
        },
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
      chart.on("click", () => zoomToCity(cluster.key));
      card.addEventListener("click", () => zoomToCity(cluster.key));
      denseCharts.push({ chart, cluster });
    });
  }

  function updateDenseInsets() {
    const panel = document.getElementById("dense-insets");
    if (!panel) return;
    panel.hidden = Boolean(state.selectedCountryId || state.selectedProvinceName || state.selectedCityKey);
  }

  function showHoverAt(params, name, location, action) {
    lastUnitHoverAt = performance.now();
    const originalEvent = params.event && (params.event.event || params.event);
    if (!originalEvent || typeof originalEvent.clientX !== "number") return;
    const bounds = globeElement.getBoundingClientRect();
    const x = originalEvent.clientX - bounds.left;
    const y = originalEvent.clientY - bounds.top;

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
    pinElement.classList.remove("is-visible");
    hoverCard.classList.remove("is-visible");
    globeElement.style.cursor = "grab";
  }

  function updateTexture() {
    mapChart.setOption({
      series: [
        { id: "world-texture", data: textureData() },
        provinceSeriesOption(),
      ],
    });
    // Satellite stays the base; the transparent map chart is an interactive overlay.
    // Re-assign the texture by URL so ECharts GL re-uploads it; passing the already
    // loaded image element again leaves the globe washed out after zooming.
    globeChart.setOption({
      globe: {
        baseTexture: earthUrl,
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
    state.selectedProvinceName = countryId === "china" && focusedInstitution
      ? institutionProvince(focusedInstitution) : null;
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
        viewControl: cameraViewControl(
          focusedInstitution ? focusedInstitution.baseCoord : country.focus,
          focusedInstitution ? 92 : closeDistance,
        ),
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

  function selectProvince(provinceName) {
    const province = provinceByName.get(provinceName);
    if (!province || state.selectedCountryId !== "china") return;
    stopFocusPulse();
    state.selectedProvinceName = provinceName;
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
    const largeProvinces = ["新疆", "西藏", "青海", "甘肃", "内蒙古", "黑龙江", "四川"];
    const municipalities = ["北京", "上海", "天津", "重庆", "香港", "澳门"];
    const distance = largeProvinces.includes(provinceName) ? 104 : municipalities.includes(provinceName) ? 86 : 94;
    globeChart.setOption({
      globe: {
        atmosphere: { show: false },
        viewControl: cameraViewControl(province.focus, distance),
      },
      series: markerSeries(),
    });
    renderCountryPanel(countryById.get("china"));
    updateCountrySelection();
    document.title = `${provinceName} · 中国省份分区`;
  }

  function zoomToCity(cityKey) {
    const cluster = cityClusters().find((item) => item.key === cityKey);
    if (!cluster) return;
    stopFocusPulse();
    state.selectedCountryId = cluster.countryId;
    state.selectedProvinceName = cluster.provinceName;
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
        viewControl: cameraViewControl(cluster.coord, 68),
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
          ...cameraViewControl([105, 20], 172),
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
  }

  function renderProvinceControls(country) {
    const controls = document.getElementById("province-controls");
    const list = document.getElementById("province-list");
    const visible = country.id === "china";
    controls.hidden = !visible;
    document.getElementById("country-panel").classList.toggle("has-provinces", visible);
    list.replaceChildren();
    if (!visible) return;

    const all = createElement("button", `province-chip${state.selectedProvinceName || state.selectedCityKey ? "" : " is-active"}`);
    all.type = "button";
    all.textContent = "全国";
    all.addEventListener("click", () => selectCountry("china"));
    list.append(all);

    const names = Array.from(new Set(institutions.map(institutionProvince).filter(Boolean)));
    if (state.selectedProvinceName && !names.includes(state.selectedProvinceName)) {
      names.push(state.selectedProvinceName);
    }
    names.sort((a, b) => provinceUnits(b).length - provinceUnits(a).length || a.localeCompare(b, "zh-CN"));
    names.forEach((name) => {
      const button = createElement("button", `province-chip${state.selectedProvinceName === name && !state.selectedCityKey ? " is-active" : ""}`);
      button.type = "button";
      button.textContent = name;
      button.title = `${name}：${provinceUnits(name).length} 家讲者单位`;
      button.addEventListener("click", () => selectProvince(name));
      list.append(button);
    });
  }

  function renderCountryPanel(country) {
    const panel = document.getElementById("country-panel");
    const provinceName = country.id === "china" ? state.selectedProvinceName : null;
    const cityTarget = state.selectedCityKey ? cityClusters().find((cluster) => cluster.key === state.selectedCityKey) : null;
    const units = institutions
      .filter((institution) => institution.countryId === country.id)
      .filter((institution) => !provinceName || institutionProvince(institution) === provinceName)
      .filter((institution) => !state.selectedCityKey || institutionCityKey(institution) === state.selectedCityKey)
      .sort((a, b) => Number(b.id === state.focusedUnitId) - Number(a.id === state.focusedUnitId)
        || b.talkCount - a.talkCount || a.name.localeCompare(b.name, "zh-CN"));
    document.getElementById("country-title").textContent = cityTarget
      ? `${cityTarget.city} · 局部放大`
      : provinceName ? `中国 · ${provinceName}` : country.id === "china" ? "中国（含香港）" : country.name;
    const talkCount = new Set(units.flatMap((institution) => institution.talks.map((talk) => talk.id))).size;
    const summary = document.getElementById("country-summary");
    summary.replaceChildren(
      document.createTextNode(cityTarget ? `${cityTarget.city}局部现有` : provinceName ? `${provinceName}现有` : "这里汇聚了"),
      createElement("strong", "", units.length),
      document.createTextNode("家讲者单位、"),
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
      meta.append(createElement("span", "", institution.locationPrecision === "country" ? "城市未公开" : institution.city));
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
    globeChart.setOption({
      globe: {
        viewControl: {
          targetCoord: null,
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
    state.searchThemeName = "";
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
      const province = institutionProvince(institution);
      const fields = [];
      const add = (raw, weight, type) => addSearchField(fields, raw, weight, type);
      add(institution.name, 140, "name");
      (UNIT_SEARCH_ALIASES[institution.name] || []).forEach((alias) => add(alias, 120, "alias"));
      (institution.speakerNames || []).forEach((speaker) => add(speaker, 120, "speaker"));
      add(institution.city, 70, "city");
      (CITY_SEARCH_ALIASES[institution.city] || []).forEach((alias) => add(alias, 65, "city"));
      if (province) {
        add(province, 60, "province");
        (PROVINCE_SEARCH_ALIASES[province] || []).forEach((alias) => add(alias, 55, "province"));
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

  const ATLAS_ALIAS_GROUPS = new Map(Object.entries(QUERY_SEARCH_ALIASES).map(([key, aliases]) => [
    normalizeSearchText(key),
    [...new Set((aliases || []).map(normalizeSearchText).filter(Boolean))],
  ]));
  const ATLAS_ALIAS_REVERSE = new Map();
  for (const [key, aliases] of ATLAS_ALIAS_GROUPS) {
    for (const alias of aliases) {
      if (alias === key) continue;
      if (!ATLAS_ALIAS_REVERSE.has(alias)) ATLAS_ALIAS_REVERSE.set(alias, new Set());
      ATLAS_ALIAS_REVERSE.get(alias).add(key);
    }
  }
  const ATLAS_MULTI_WORD_ALIASES = [...new Set([
    ...ATLAS_ALIAS_GROUPS.keys(),
    ...[...ATLAS_ALIAS_GROUPS.values()].flat(),
  ])].filter((alias) => /\s/.test(alias)).sort((a, b) => b.length - a.length);
  const ATLAS_ALIAS_KEYS = [...ATLAS_ALIAS_GROUPS.keys()]
    .filter((key) => key.length > 1 && ATLAS_CJK_RE.test(key))
    .sort((a, b) => b.length - a.length);
  const atlasTermRegexCache = new Map();
  const escapeAtlasRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function protectAtlasAliasPhrases(text) {
    let working = text;
    const placeholders = new Map();
    for (const phrase of ATLAS_MULTI_WORD_ALIASES) {
      if (!working.includes(phrase.split(" ")[0])) continue;
      const pattern = new RegExp(`(^|[^a-z0-9])(${escapeAtlasRegex(phrase).replace(/\s+/g, "\\s+")})(?=$|[^a-z0-9])`, "gi");
      working = working.replace(pattern, (match, prefix) => {
        const token = `\uE000${placeholders.size}\uE001`;
        placeholders.set(token, phrase);
        return `${prefix} ${token} `;
      });
    }
    return { text: working, placeholders };
  }

  function normalizeQueryForGroups(query) {
    return normalizeSearchText(query)
      .replace(/([\u4e00-\u9fff])[与和及或](?=[\u4e00-\u9fff])/g, "$1 ")
      .replace(/([\u4e00-\u9fff])的(?=[\u4e00-\u9fff])/g, "$1 ")
      .replace(/\s*[与和及或]\s+/g, " ");
  }

  function segmentAtlasToken(token) {
    if (!ATLAS_CJK_RE.test(token) || ATLAS_ALIAS_GROUPS.has(token)) return [token];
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
    const protectedQuery = protectAtlasAliasPhrases(normalized);
    const tokens = [...new Set(
      protectedQuery.text.split(/\s+/).filter(Boolean)
        .map((token) => protectedQuery.placeholders.get(token) || token)
        .flatMap(segmentAtlasToken),
    )].filter((token) => !["与", "和", "及", "或", "的"].includes(token));
    if (!tokens.length) {
      atlasQueryGroupCache.set(normalized, []);
      return [];
    }
    const directTokens = new Set(tokens);
    const groups = tokens.map((term) => {
      const canonicalKeys = new Set();
      if (ATLAS_ALIAS_GROUPS.has(term)) canonicalKeys.add(term);
      else (ATLAS_ALIAS_REVERSE.get(term) || []).forEach((key) => canonicalKeys.add(key));
      const aliases = [];
      canonicalKeys.forEach((key) => {
        if (key !== term) aliases.push(key);
        for (const alias of ATLAS_ALIAS_GROUPS.get(key) || []) if (alias !== term) aliases.push(alias);
      });
      return [term, ...new Set(aliases.filter((alias) => alias && !directTokens.has(alias)))];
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
      return `讲者：${match.matchedSpeaker} · ${institution.region} · ${institution.city}`;
    }
    if (match.matchedTitle) {
      const title = match.matchedTitle.replace(/^【[^】]*】/, "").trim();
      const shortTitle = title.length > 30 ? `${title.slice(0, 29)}…` : title;
      return `讲题：${shortTitle} · ${institution.talkCount} 场`;
    }
    if (match.matchedTheme) {
      return `主题：${match.matchedTheme} · ${institution.region} · ${institution.talkCount} 场讲座`;
    }
    return `${institution.region} · ${institution.city} · ${institution.talkCount} 场讲座`;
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
      state.searchThemeName = "";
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
    const activeThemeResult = state.searchThemeName
      ? themeResults.find((result) => result.theme.name === state.searchThemeName) || null
      : null;
    if (state.searchThemeName && !activeThemeResult) state.searchThemeName = "";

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

    const visibleThemes = activeThemeResult
      ? [activeThemeResult]
      : themeResults.slice(0, state.searchExpanded ? themeResults.length : Math.min(2, themeResults.length));
    visibleThemes.forEach((result) => {
      const theme = result.theme;
      const expanded = activeThemeResult?.theme.name === theme.name;
      const button = createElement("button", `search-result is-theme${expanded ? " is-expanded" : ""}`);
      button.type = "button";
      button.style.setProperty("--theme-color", theme.color);
      button.title = expanded
        ? `收起${theme.name}主题的全部讲座`
        : `查看${theme.name}主题的全部讲座`;
      button.setAttribute("aria-label", `${expanded ? "收起" : "查看"}${theme.name}主题，${theme.unitIds.size}家单位，${theme.talks.length}场讲座`);
      button.append(createElement("strong", "", theme.name));
      const meta = createElement("span");
      meta.append(createElement("em", "search-theme-badge", "主题"));
      meta.append(document.createTextNode(expanded
        ? ` 已展开全部 ${theme.talks.length} 场讲座 · 点击收起`
        : ` ${theme.unitIds.size} 家单位 · ${theme.talks.length} 场讲座 · 点击查看全部`));
      button.append(meta);
      button.addEventListener("click", (event) => {
        // Re-rendering replaces this button before the document click handler
        // runs; stop propagation so the expanded theme list is not closed.
        event.stopPropagation();
        state.searchActiveIndex = -1;
        state.searchQuery = normalizeSearchText(theme.name);
        state.searchThemeName = expanded ? "" : theme.name;
        state.searchExpanded = !expanded;
        input.value = theme.name;
        renderSearchResults(theme.name);
        if (!expanded) {
          const panel = document.getElementById("search-results");
          if (panel) panel.scrollTop = 0;
        }
        input.focus();
      });
      container.append(button);
    });

    const unitLimit = activeThemeResult
      ? 0
      : state.searchExpanded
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

    const themeLectureIds = activeThemeResult
      ? new Set(activeThemeResult.theme.talks.map((entry) => entry.talk.id))
      : null;
    const scopedLectures = themeLectureIds
      ? mergedLectures.filter((result) => themeLectureIds.has(result.talk.id))
      : mergedLectures;
    const visibleLectures = state.searchExpanded ? scopedLectures : scopedLectures.slice(0, 5);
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
      status.textContent = activeThemeResult
        ? `${activeThemeResult.theme.name}主题：全部 ${visibleLectures.length} 场讲座`
        : totalCount
          ? `找到 ${countryResults.length} 个国家、${themeResults.length} 个主题、${mergedInstitutions.length} 家单位、${mergedLectures.length} 场讲座`
          : "没有找到匹配结果";
    }
  }

  function bindInterface() {
    document.getElementById("reset-view").addEventListener("click", resetView);
    document.getElementById("zoom-in").addEventListener("click", () => zoomGlobe("in"));
    document.getElementById("zoom-out").addEventListener("click", () => zoomGlobe("out"));
    document.getElementById("exit-zoom").addEventListener("click", exitZoom);
    document.getElementById("close-country").addEventListener("click", exitZoom);
    document.getElementById("rotate-toggle").addEventListener("click", toggleRotation);
    const search = document.getElementById("unit-search");
    const searchSubmit = document.getElementById("unit-search-submit");
    const countryToggle = document.getElementById("country-toggle");
    const countryList = document.getElementById("country-list");
    const runCurrentSearch = () => {
      if (!search.value.trim()) {
        clearSearchResults();
        search.focus();
        return;
      }
      state.searchThemeName = "";
      state.searchExpanded = false;
      state.searchActiveIndex = -1;
      renderSearchResults(search.value);
      const results = document.getElementById("search-results");
      if (results) {
        results.hidden = false;
        search.setAttribute("aria-expanded", "true");
      }
      search.focus();
    };
    if (searchSubmit) {
      searchSubmit.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        runCurrentSearch();
      });
    }
    search.addEventListener("input", () => {
      countryList.hidden = true;
      countryToggle.setAttribute("aria-expanded", "false");
      state.searchExpanded = false;
      state.searchActiveIndex = -1;
      state.searchThemeName = "";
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
        event.preventDefault();
        if (visible && state.searchResultElements.length) {
          const index = state.searchActiveIndex >= 0
            ? state.searchActiveIndex
            : 0;
          state.searchResultElements[index].click();
        } else {
          runCurrentSearch();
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
    return {
      x: viewport.x + (clip[0] / clip[3] * 0.5 + 0.5) * viewport.width,
      y: viewport.y + (1 - (clip[1] / clip[3] * 0.5 + 0.5)) * viewport.height,
      opacity: Math.min(1, Math.max(0, (facing - 1) / 10)),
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
    clusterLabelItems = cityClusters()
      .filter((cluster) => cluster.countryId === "china")
      .map((cluster) => {
        const element = createElement("div", "cluster-label", `${cluster.city} ${cluster.units.length}`);
        if (cluster.city === "深圳") element.classList.add("is-top");
        else if (cluster.city === "杭州") element.classList.add("is-bottom");
        clusterLabelLayer.append(element);
        return { cluster, element };
      });
    const frame = () => {
      if (!document.hidden) updateClusterLabels();
      clusterLabelFrame = window.requestAnimationFrame(frame);
    };
    clusterLabelFrame = window.requestAnimationFrame(frame);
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
    } else if (state.selectedProvinceName) {
      document.title = `${state.selectedProvinceName} · 中国省份分区`;
    } else if (state.focusedUnitId && institutionById.has(state.focusedUnitId)) {
      document.title = `${institutionById.get(state.focusedUnitId).name} · 已定位`;
    } else {
      document.title = `${country.name} · 讲者单位星图`;
    }
  }

  function globeBaseTextureReady() {
    try {
      const model = globeChart.getModel().getComponent("globe");
      const view = globeChart.getViewOfComponentModel(model);
      const material = view?._earthMesh?.material;
      const status = material?._textureStatus?.diffuseMap;
      const texture = material?.uniforms?.diffuseMap?.value;
      const image = texture?.image;
      return Boolean(
        status?.enabled
        && image
        && image.complete
        && image.naturalWidth > 1
        && texture.width > 1
        && texture.height > 1,
      );
    } catch (error) {
      return false;
    }
  }

  function waitForGlobeFrame() {
    const globe = globeChart.getModel().getComponent("globe");
    if (!globe?.coordinateSystem?.viewGL) throw new Error("3D 地图组件未能载入。");
    return new Promise((resolve, reject) => {
      const renderer = globeChart.getZr();
      let frameRendered = false;
      let textureReady = globeBaseTextureReady();
      let settled = false;
      const cleanup = () => {
        renderer.off("rendered", onRendered);
        clearInterval(poll);
        clearTimeout(timer);
      };
      const finish = () => {
        if (settled || !frameRendered || !textureReady) return;
        settled = true;
        cleanup();
        requestAnimationFrame(resolve);
      };
      const onRendered = () => {
        frameRendered = true;
        textureReady = globeBaseTextureReady();
        finish();
      };
      const poll = setInterval(() => {
        if (!textureReady && globeBaseTextureReady()) {
          textureReady = true;
          frameRendered = false;
          renderer.refresh();
        }
        finish();
      }, 50);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("地图绘制超时。"));
      }, 20000);
      renderer.on("rendered", onRendered);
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
        get cityClusters() { return cityClusters(); },
        get chart() { return globeChart; },
        get textureChart() { return mapChart; },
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
