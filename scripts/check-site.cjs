// Run with Node 20+ from the repository root. No packages or network required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const browser = {window:{}};
const file = name => fs.readFileSync(name,'utf8');
const site = browser.window;
for (const name of ['catalog.js','speaker-photos.js','lecture-notes.js','atlas/locations.js','atlas/catalog-adapter.js']) {
  vm.runInNewContext(file('public/'+name),browser,{filename:name, timeout:3000});
}
for (const name of ['dashboard-v3.js','atlas/app.js','atlas/institution.js','guide/components/mascot.js','guide/components/bgm.js']) {
  new vm.Script(file('public/'+name),{filename:name});
}
function asset(name) {
  assert(name && !name.includes('..') && fs.statSync('public/'+name).isFile(),name);
  assert(fs.readdirSync(path.dirname('public/'+name)).includes(path.basename(name)),'File name case mismatch: '+name);
}
const {events,counts,topicColors}=site.CATALOG;
const linked=events.filter(row=>row.status==='linked');
const ids=new Set(linked.map(row=>row.id));
const videos=linked.filter(row=>row.bvid);
assert.equal(new Set(events.map(row=>row.id)).size,events.length,'Repeated lecture IDs');
assert.equal(events.length,counts.records);
assert.equal(ids.size,counts.linked);
assert.equal(videos.length,counts.video);
assert.equal(new Set(videos.map(row=>row.bvid)).size,videos.length,'Repeated BV numbers');
assert.equal(linked.filter(row=>row.official).length,counts.official);
assert.equal(linked.filter(row=>row.date).length,counts.date);
assert.equal(new Set(linked.flatMap(row=>row.speakers)).size,counts.knownSpeakers);
for (const row of linked) {
  assert(row.summary && row.speaker && row.sources.length && (row.official || row.bvid),row.id);
  assert(row.categories.length && row.categories.every(topic=>topicColors[topic]),row.id);
  if (row.bvid) assert(row.video.includes(row.bvid) && row.videoCover,row.id);
  [row.videoCover,row.portrait,row.poster].filter(Boolean).forEach(asset);
}
for (const [id,photo] of Object.entries(site.SPEAKER_PHOTOS)) {
  assert(ids.has(id),id);
  asset(photo.src);
  // Some official university or lab pages still serve only HTTP; the photo itself is local.
  assert(/^https?:\/\//.test(photo.url),id);
}
for (const topic of Object.keys(topicColors)) {
  const note=site.LECTURE_NOTES[topic];
  for (const key of ['intro','definition','question','example','reading']) {
    assert(note?.[key]?.trim(),topic+' missing '+key);
  }
  assert(linked.some(row=>row.id===note.event&&row.categories.includes(topic)),topic);
  assert(note.source && /^https:\/\//.test(note.url),topic+' missing further reading');
  if (note.related) {
    assert(note.relatedText?.trim(),topic+' missing related lecture description');
    assert(linked.some(row=>row.id===note.related&&row.categories.includes(topic)),topic+' related lecture');
  }
}
const units=site.ATLAS_LOCATIONS.institutions;
const mapped=new Set(units.flatMap(unit=>unit.lectureIds));
assert.deepEqual(mapped,ids,'Every confirmed lecture needs a valid institution, and vice versa');
assert.equal(site.LUNCH_DATA.meta.lectureCount,linked.length);
for (const unit of units) {
  assert(unit.coord.length===2 && unit.coord.every(Number.isFinite),unit.name);
  assert(site.LUNCH_DATA.countries.some(c=>c.id===unit.countryId),unit.name);
  assert.equal(unit.lectureIds.length,new Set(unit.lectureIds).size,unit.name);
  // Every speaker unit must carry a province-level region (province key, display name, English name, code).
  assert(unit.province && unit.provinceName && unit.provinceShort && unit.provinceEn && unit.provinceCode,unit.name);
}
// Province-level speaker totals: each province groups its units and counts distinct speakers.
const provinceSummary=site.LUNCH_DATA.provinces;
assert(provinceSummary.length>0,'Province summary missing');
assert.equal(new Set(provinceSummary.map(p=>p.id)).size,provinceSummary.length,'Repeated province ids');
for (const prov of provinceSummary) {
  const provUnits=site.LUNCH_DATA.institutions.filter(u=>`${u.countryId}:${u.province}`===prov.id);
  assert.equal(prov.unitCount,provUnits.length,prov.id);
  assert.equal(prov.speakerCount,new Set(provUnits.flatMap(u=>u.speakerNames)).size,prov.id);
  assert(prov.speakerCount>0,prov.id);
  assert.equal(prov.countryId,provUnits[0].countryId,prov.id);
}
// Non-China provinces drawn on the globe need a matching feature in the world-admin1 map.
const registeredMaps={};
vm.runInNewContext(file('public/atlas/assets/admin1.js'),{window:{echarts:{registerMap:(name,geo)=>registeredMaps[name]=geo}},echarts:{registerMap:(name,geo)=>registeredMaps[name]=geo}},{filename:'admin1.js',timeout:3000});
const admin1Names=new Set((registeredMaps['world-admin1']?.features||[]).map(f=>f.properties.name));
for (const prov of provinceSummary.filter(p=>p.countryId!=='china')) {
  assert(admin1Names.has(prov.province),'Missing admin1 feature for '+prov.province);
}
assert.equal(site.LUNCH_DATA.meta.provinceCount,provinceSummary.length);
for (const name of ['index.html','dashboard-v3.html','public/atlas/index.html','public/atlas/institution.html']) {
  for (const [,url] of file(name).matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) {
    if (/^https?:/.test(url)) continue;
    assert(!url.startsWith('/') && fs.existsSync(path.join(path.dirname(name),url)),name+' → '+url);
  }
}


// The opening animation is silent. Music has a separate, opt-in player.
const guideDir='public/guide/assets/';
assert(!/new Audio\(|<audio|\bvoice\b|intro_voice|speechSynthesis/i.test(file('public/guide/components/mascot.js')));
assert(!/intro_voice/.test(file('dashboard-v3.html')+file('public/dashboard-v3.js')));
for (const name of ['mascot_btn.mp4','anim_bow.mp4','anim_search.mp4']) {
  const media=fs.readFileSync(guideDir+name);
  assert(media.includes('vide') && !media.includes('soun'),name+' must contain video only');
}

const board = file('dashboard-v3.html');
assert(!board.includes('data-view="distribution"') && !board.includes('id="view-distribution"'));
for (const id of ['metrics','speakerRibbon','topicMap','topicLegend','spotlight','semesterPanel','heatmap','ridgeAnalysis','topicGuide','pairList','matchedTalks','petToggle']) {
  assert.equal(board.split('id="'+id+'"').length,2,id+' must occur exactly once');
}
assert(board.indexOf('id="topicMap"')<board.indexOf('id="semesterPanel"'));
assert(board.indexOf('id="semesterPanel"')<board.indexOf('id="topicGuide"'));
for (const mode of ['count','share','trend']) assert(board.includes('data-heat="'+mode+'"'));
assert(!board.includes('data-atlas=') && board.includes('id="showNetworkMatches"'));

assert(!/guideEaster|彩蛋|连点.{0,3}[六6]/.test(board), 'Unexpected guide shortcut');
assert(board.includes('id="introTemplate"') && board.includes('id="shareDialog"'));
assert(board.includes('id="guideSearch"') && board.includes('id="guideSuggestions"'), 'Guide search is missing');
assert(board.includes('id="musicToggle"'), 'Music toggle is missing');
for (const name of ['public/guide/components/bgm.js','public/guide/components/bgm.css','public/audio/bgm.mp3']) {
  assert(fs.statSync(name).isFile(),name);
}
assert(file('public/atlas/index.html').includes('id="dense-insets"'), 'Dense-city mini maps are missing');
const atlasPage=file('public/atlas/index.html');
const previewFile='atlas/assets/globe-preview.js';
assert(atlasPage.includes('assets/globe-preview.js') && atlasPage.indexOf('assets/globe-preview.js')<atlasPage.indexOf('src="app.js'));
vm.runInNewContext(file('public/'+previewFile),browser,{filename:previewFile,timeout:3000});
for (const key of ['earth','height','stars']) {
  const src=site.ATLAS_PREVIEW[key];
  assert(src.startsWith('data:image/webp;base64,'),key);
  const bytes=Buffer.from(src.split(',')[1],'base64');
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length,key+' image truncated');
}
for (const name of ['earth-day-graded-seamless.jpg','lake.hdr']) asset('atlas/assets/'+name);
for (const resource of ['intro_bg.jpg','cover_mascot.png','burst_text.png',...Array.from({length:15},(_,i)=>'fly_'+(i+1)+'.png')]) {
  asset('guide/assets/'+resource);
}
const base = file('public/dashboard-v3.js').match(/const publicBoard = '([^']*)'/)[1];
if (base) {
  const target = new URL(base);
  assert.equal(target.protocol,'https:');
  assert(!/\d{8,}/.test(target.hostname),'Use a project URL free of personal identifiers');
  assert(!['127.0.0.1','localhost'].includes(target.hostname));
  const code = require('../public/vendor/qrcode-1.4.4.js')(0,'M');
  code.addData(base+'?talk='+linked[0].id);
  code.make();
  assert(code.createSvgTag().includes('<svg'));
}
console.log('Verified',ids.size,'lectures,',videos.length,'replays,',units.length,'institutions and guide assets.',base?'QR links enabled.':'External sharing paused.');
