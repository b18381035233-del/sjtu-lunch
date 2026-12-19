// 所有题名、署名、回放和日期直接来自主目录。此处只关联单位和讲座编号，
// 并按每个单位所属的国家一级行政区（省 / 州 / 邦 / 大区）汇总讲者人数。
(() => {
  if (!window.ATLAS_LOCATIONS || !window.CATALOG) return;
  const {institutions, countries} = window.ATLAS_LOCATIONS;
  const linked = new Map(window.CATALOG.events.filter(row => row.status === 'linked').map(row => [row.id, row]));
  const mapped = new Set();
  const groups = institutions.map(unit => {
    const rows = unit.lectureIds.map(id => linked.get(id)).filter(Boolean);
    const speakerNames = [...new Set(rows.flatMap(row => row.speakers))];
    const talks = rows.map(row => {
      mapped.add(row.id);
      return {
        id: row.id, title: row.title, term: row.term, date: row.date || '',
        speakers: row.speaker, bv: row.bvid, cover: row.videoCover,
        url: row.video || row.official, sourceNote: row.term + ' · ' + row.issueLabel,
        links: row.sources.filter(source => source.url === row.video || source.url === row.official)
      };
    }).sort((a,b) => Number(!!b.bv) - Number(!!a.bv) || b.term.localeCompare(a.term, 'zh') || b.id.localeCompare(a.id));
    return {...unit, talks, talkCount:talks.length, speakerNames, speakerCount:speakerNames.length};
  }).filter(unit => unit.talkCount);

  // 省级汇总：同一省内所有单位的讲者按姓名去重，讲者数决定地图上的明暗。
  const provinceMap = new Map();
  for (const unit of groups) {
    if (!unit.province) continue;
    const id = unit.countryId + ':' + unit.province;
    let prov = provinceMap.get(id);
    if (!prov) {
      prov = {id, countryId: unit.countryId, province: unit.province,
        name: unit.provinceName || unit.province, shortName: unit.provinceShort || unit.provinceName || unit.province,
        enName: unit.provinceEn || unit.province, code: unit.provinceCode || unit.province,
        speakers: new Set(), talks: new Set(), unitIds: []};
      provinceMap.set(id, prov);
    }
    unit.speakerNames.forEach(name => prov.speakers.add(name));
    unit.talks.forEach(talk => prov.talks.add(talk.id));
    prov.unitIds.push(unit.id);
  }
  const provinces = [...provinceMap.values()].map(prov => ({
    id: prov.id, countryId: prov.countryId, province: prov.province,
    name: prov.name, shortName: prov.shortName, enName: prov.enName, code: prov.code,
    speakerCount: prov.speakers.size, unitCount: prov.unitIds.length, talkCount: prov.talks.size,
    speakerNames: [...prov.speakers].sort((a, b) => a.localeCompare(b, 'zh-CN'))
  })).sort((a, b) => b.speakerCount - a.speakerCount || b.unitCount - a.unitCount || a.id.localeCompare(b.id));

  const regions = countries.map(country => {
    const units = groups.filter(unit => unit.countryId === country.id);
    const provs = provinces.filter(prov => prov.countryId === country.id);
    const speakers = new Set(units.flatMap(unit => unit.speakerNames));
    return {...country, unitCount: units.length, provinceCount: provs.length, speakerCount: speakers.size,
      talkCount: new Set(units.flatMap(unit => unit.talks.map(t => t.id))).size};
  }).filter(country => country.unitCount);
  const years = [...mapped].map(id => Number(linked.get(id).term.slice(0,4)));
  window.LUNCH_DATA = {
    institutions:groups, countries:regions, provinces,
    meta:{
      lectureCount:mapped.size, institutionCount:groups.length, countryGroupCount:regions.length,
      provinceCount:provinces.length, speakerCount:new Set(groups.flatMap(unit => unit.speakerNames)).size,
      yearStart:Math.min(...years), yearEnd:Math.max(...years),
      source:'午餐会讲座目录与小组整理的讲者单位表',
      locationNote:'每个讲者单位都标到所在国家的一级行政区（省 / 州 / 邦 / 大区）：中国到省，美国到州，德国到联邦州，英国细化到郡（剑桥郡 / 大伦敦 / 兰开夏郡），澳大利亚到州，加拿大到省，瑞士到州，新加坡为全国。按活动资料或讲者公开履历定位到单位所在城市。主地球使用城市级位置；上海、北京、深圳、杭州等密集城市放大图使用近似校区或办公地点，同一地点或过近单位会稍作避让，避免圆点重叠。密集城市标签使用屏幕层显示，随地球缩放，并在球体背面或边缘自动隐藏。多单位报告在各单位均可查到，总数按讲座去重。仅有学期的场次保留学期。'
    }
  };
})();
