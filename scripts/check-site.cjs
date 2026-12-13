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
for (const name of ['dashboard-v3.js','atlas/app.js','atlas/institution.js','guide/components/mascot.js']) {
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
  assert(photo.url.startsWith('https://'),id);
}
for (const topic of Object.keys(topicColors)) {
  const note=site.LECTURE_NOTES[topic];
  assert(linked.some(row=>row.id===note.event&&row.categories.includes(topic)),topic);
}
const units=site.ATLAS_LOCATIONS.institutions;
const mapped=new Set(units.flatMap(unit=>unit.lectureIds));
assert.deepEqual(mapped,ids,'Every confirmed lecture needs a valid institution, and vice versa');
assert.equal(site.LUNCH_DATA.meta.lectureCount,linked.length);
for (const unit of units) {
  assert(unit.coord.length===2 && unit.coord.every(Number.isFinite),unit.name);
  assert(site.LUNCH_DATA.countries.some(c=>c.id===unit.countryId),unit.name);
  assert.equal(unit.lectureIds.length,new Set(unit.lectureIds).size,unit.name);
}
for (const name of ['index.html','dashboard-v3.html','public/atlas/index.html','public/atlas/institution.html']) {
  for (const [,url] of file(name).matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) {
    if (/^https?:/.test(url)) continue;
    assert(!url.startsWith('/') && fs.existsSync(path.join(path.dirname(name),url)),name+' → '+url);
  }
}
console.log('Verified',ids.size,'lectures,',videos.length,'replays,',units.length,'institutions.');

// Guide playback must be silent, including browsers that ignore muted autoplay.
const guideDir='public/guide/assets/';
assert(!fs.readdirSync(guideDir).some(name=>/\.(wav|mp3|ogg|m4a)$/i.test(name)));
assert(!/new Audio\(|<audio|playIntroVoice/.test(file('public/guide/components/mascot.js')));
for (const name of ['mascot_btn.mp4','anim_bow.mp4','anim_search.mp4']) {
  const media=fs.readFileSync(guideDir+name);
  assert(media.includes('vide') && !media.includes('soun'),name+' must contain video only');
}
