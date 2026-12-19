// 所有题名、署名、回放和日期直接来自主目录。此处只关联单位和讲座编号。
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
  const regions = countries.map(country => {
    const units = groups.filter(unit => unit.countryId === country.id);
    return {...country, unitCount:units.length, talkCount:new Set(units.flatMap(unit => unit.talks.map(t => t.id))).size};
  }).filter(country => country.unitCount);
  const years = [...mapped].map(id => Number(linked.get(id).term.slice(0,4)));
  window.LUNCH_DATA = {
    institutions:groups, countries:regions,
    meta:{
      lectureCount:mapped.size, institutionCount:groups.length, countryGroupCount:regions.length,
      yearStart:Math.min(...years), yearEnd:Math.max(...years),
      source:'午餐会讲座目录与小组整理的讲者单位表',
      locationNote:'按活动资料或讲者公开履历定位到单位所在城市。主地球使用城市级位置；上海、北京、深圳、杭州等密集城市放大图使用近似校区或办公地点，同一地点或过近单位会稍作避让，避免圆点重叠。香港与深圳点位距离过近，绘制时会以两地中点为重心向外平移，避免两个点重叠。密集城市标签使用屏幕层显示，随地球缩放，并在球体背面或边缘自动隐藏。多单位报告在各单位均可查到，总数按讲座去重。仅有学期的场次保留学期。'
    }
  };
})();
