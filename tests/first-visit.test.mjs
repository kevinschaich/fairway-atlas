// What a first-time visitor sees before touching anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {DEFAULT_LIGHTING,daylight,seasonDate,sunWindow}=await import('../src/game/lighting-settings.js');
const {PHYSICS_VERSION}=await import('../src/game/physics-version.js');

test('default light is the course\'s midsummer afternoon, whatever today\'s date is',()=>{
 assert.equal(DEFAULT_LIGHTING.date,'');
 assert.match(seasonDate(56.34),/-06-21$/);assert.match(seasonDate(-37.97),/-12-21$/);
 // St Andrews, Pebble Beach, Royal Melbourne, Singapore: the sun is well up at the default hour, and the hour is not clamped to dusk
 for(const loc of [{lat:56.343,lon:-2.803},{lat:36.568,lon:-121.95},{lat:-37.971,lon:145.033},{lat:1.25,lon:103.83}]){
  const sun=daylight(DEFAULT_LIGHTING,loc),w=sunWindow(DEFAULT_LIGHTING,loc);
  assert.ok(sun.altitude>30,`sun ${sun.altitude.toFixed(1)}° at ${loc.lat}`);assert.ok(DEFAULT_LIGHTING.hour<w.end-1,'default hour sits inside the playable day');}
 // a chosen date still decides: St Andrews in December is low sun
 assert.ok(daylight({...DEFAULT_LIGHTING,date:'2026-12-11'},{lat:56.343,lon:-2.803}).altitude<8);
});

test('the published version file matches the code, so the page does not ask every visitor to reload',()=>{
 assert.equal(JSON.parse(fs.readFileSync(new URL('../public/version.json',import.meta.url))).physics,PHYSICS_VERSION);
});

const {aerialCovers,aerialBlank}=await import('../src/game/aerial.js');
test('the US aerial photo is only asked for, and only used, where it exists',()=>{
 assert.equal(aerialCovers(33.50,-82.02),true,'Augusta');assert.equal(aerialCovers(36.57,-121.95),true,'Pebble Beach');assert.equal(aerialCovers(21.3,-157.8),true,'Hawaii');
 assert.equal(aerialCovers(56.34,-2.80),false,'St Andrews');assert.equal(aerialCovers(-37.97,145.03),false,'Royal Melbourne');assert.equal(aerialCovers(35.0,135.7),false,'Japan');
 const black=new Uint8ClampedArray(64*64*4);for(let i=3;i<black.length;i+=4)black[i]=255;assert.equal(aerialBlank(black),true,'an all-black answer is no photo');
 const turf=new Uint8ClampedArray(64*64*4);for(let i=0;i<turf.length;i+=4){turf[i]=70;turf[i+1]=96;turf[i+2]=52;turf[i+3]=255;}assert.equal(aerialBlank(turf),false);
 const coast=turf.slice();for(let i=0;i<coast.length*.6;i+=4)coast[i]=coast[i+1]=coast[i+2]=0;assert.equal(aerialBlank(coast),false,'a photo that is partly sea or border is still a photo');
});

test('the bundled snapshot holds no access token, and the cache never serves a recorded one',async()=>{
 const {SHORT_LIVED}=await import('../src/game/net-cache.js');
 assert.ok(SHORT_LIVED.test('https://planetarycomputer.microsoft.com/api/sas/v1/token/ai4edataeuwest/esa-worldcover'));
 assert.ok(!SHORT_LIVED.test('https://tiles.mapterhorn.com/16/1/2.webp'));
 const dir=new URL('../public/snapshot/',import.meta.url);
 for(const k of Object.keys(JSON.parse(fs.readFileSync(new URL('index.json',dir),'utf8'))))assert.ok(!fs.readFileSync(new URL(k,dir)).subarray(0,40).toString().includes('msft:expiry'),k+' is a recorded access token');
});

test('the fast row noise gives exactly the values of the plain noise',async()=>{
 const {_rowNoise,_vnoise}=await import('../src/game/gpu/flora.js');const n=_rowNoise();
 for(let j=0;j<40;j++)for(let i=0;i<400;i++){const x=-300+i*1.37+.5,z=120+j*1.37;assert.equal(n(x/15+1.3,z/15),_vnoise(x/15+1.3,z/15));}
});
test('tee scrapes keep 11 cm apart, found through the grid exactly as by comparing every pair',async()=>{
 const {createTeeDivots}=await import('../src/game/tee-divots.js');
 const tee=(id,x)=>({id,kind:'tee',closed:true,points:[[x,0],[x+12,0],[x+12,8],[x,8]],bounds:{minX:x,maxX:x+12,minZ:0,maxZ:8}});
 const marks=createTeeDivots([tee(1,0),tee(2,40),tee(3,6)],[]);assert.ok(marks.length>20);
 for(let a=0;a<marks.length;a++)for(let b=a+1;b<marks.length;b++)assert.ok(Math.hypot(marks[a].x-marks[b].x,marks[a].z-marks[b].z)>=.11);
});
const {explainFailure,nearestPlayable,outlineFor}=await import('../src/game/load-failure.js');
test('a course that cannot open is explained in plain words, and only a network failure offers a retry',()=>{
 const none=explainFailure('MISSING_ROUTING: no mapped hole lines lie within this course boundary.');assert.match(none.title,/mapped this course.s holes/);assert.equal(none.retry,false);
 const both=explainFailure('routing: Editing API: MISSING_ROUTING: no mapped hole lines lie within this course boundary. | Postpass: Timed out after 5 s');assert.match(both.title,/mapped this course.s holes/,'what the loader really throws: the code sits behind the server names');assert.equal(both.retry,false);
 const pin=explainFailure('LOCATION_ONLY: this entry is a mapped point, not a course boundary.');assert.match(pin.title,/pin/);assert.equal(pin.retry,false);
 const net=explainFailure('routing: Editing API: Timed out after 5 s while connecting | Postpass: HTTP 502');assert.match(net.title,/did not answer/);assert.equal(net.retry,true);
 for(const m of ['MISSING_ROUTING: x','LOCATION_ONLY: x','AMBIGUOUS_ROUTING: x','routing: Postpass: HTTP 500'])assert.doesNotMatch(explainFailure(m).title+explainFailure(m).why,/ROUTING|LOCATION_ONLY|HTTP|Postpass/,'no codes or server names in what the player reads');
});
test('a failed course offers the nearest course known to have holes; a point entry opens the outline it sits in',()=>{
 const index=[{id:'way/1',name:'No Holes GC',center:{lat:40,lon:-73}},{id:'way/2',name:'Far Links',m:18,center:{lat:41,lon:-73}},{id:'way/3',name:'Near Links',m:18,center:{lat:40.05,lon:-73}},{id:'node/9',name:'Pin',m:18,center:{lat:40.001,lon:-73},source:{type:'node'}}];
 const near=nearestPlayable(index,index[0].center,'way/1');assert.equal(near.course.id,'way/3');assert.ok(near.km>5&&near.km<6);
 assert.equal(nearestPlayable(index,null,'way/1'),null);
 assert.equal(outlineFor(index,{id:'node/7',center:{lat:40.004,lon:-73}}).id,'way/1');assert.equal(outlineFor(index,{id:'node/7',center:{lat:42,lon:-73}}),null);
});
const {editingQuarters}=await import('../src/game/data-sources.js');
test('a box the editing API refuses is fetched in quarters and joined without duplicates',async()=>{
 const calls=[];const fetcher=async url=>{const b=new URL(url).searchParams.get('bbox').split(',').map(Number);calls.push(b);
  if(b[2]-b[0]>.6)return{ok:false,status:400};   // only the whole box is too big
  return{ok:true,status:200,json:async()=>({version:.6,elements:[{type:'way',id:1,nodes:[1,2]},{type:'node',id:Math.round(b[0]*100+b[1]*10)}]})}};
 const raw=await editingQuarters('https://x',[0,0,1,1],fetcher,{});
 assert.equal(calls.length,4);assert.equal(raw.elements.filter(e=>e.type==='way').length,1,'the way every quarter returned is kept once');assert.equal(raw.elements.filter(e=>e.type==='node').length,4);
});
test('the index knows which courses have holes on the map', () => {
  const index = JSON.parse(fs.readFileSync(new URL('../public/data/course-index.json', import.meta.url), 'utf8'));
  const by = new Map(index.courses.map((c) => [c.id, c]));
  assert.ok(index.courses.every((c) => Number.isInteger(c.m) && c.m >= 0), 'every entry carries a hole count');
  for (const id of ['way/871993734', 'relation/3741806', 'way/1019045811', 'relation/1783123']) assert.ok(by.get(id).m >= 9, id);   // a long course has holes further than 900 m from its centre
  const none = index.courses.filter((c) => c.m === 0).length / index.courses.length;
  assert.ok(none > 0.3 && none < 0.6, 'about half the world\'s courses have no holes mapped: ' + none.toFixed(2));
});
test('grass blades read the ground material cache only once every level is baked', async () => {
  // A blade keeps the reflectance it read when it was scattered. Read from a half-baked cache it is 0, and the blade
  // stands black until the camera moves (St Andrews 2: 18% of the lower frame).
  const grass = fs.readFileSync(new URL('../src/game/gpu/grass.js', import.meta.url), 'utf8');
  const cache = fs.readFileSync(new URL('../src/game/gpu/matcache.js', import.meta.url), 'utf8');
  assert.match(grass, /F\.mclip\[7\]\.x>\.5&&F\.mclip\[7\]\.y>\.5\)\{let mb=mcLean/);
  assert.match(cache, /out\.set\(\[enabled&&ready>0\?1:0,enabled&&ready===MC_L\?1:0,0,0\],28\)/);
});
test('ground away from the waterline is not darkened as wet beach', () => {
  const s = fs.readFileSync(new URL('../src/game/gpu/shaders.js', import.meta.url), 'utf8');
  assert.ok(!s.includes('if(wb>0.){base*=mix(1.,.6,wb*(1.-seabedDrop(xz)/5.));}'), 'the darkening must fade out inland');
});
{
  const { makeWorld } = await import('../src/game/engine.js');
  const ring = (lon, lat, r) => Array.from({ length: 13 }, (_, i) => [lon + Math.cos(i / 12 * 2 * Math.PI) * r, lat + Math.sin(i / 12 * 2 * Math.PI) * r]);
  const hole = { id: 1, number: 1, par: 4, route: [[0, 0], [0.003, 0]], tags: {} };
  const base = { id: 'way/1', name: 'T', boundary: [ring(0.0015, 0, 0.01)], holes: [hole], features: [] };
  test('a hole with no green on the map gets a plain round one, and can be played', () => {
    const w = makeWorld(base, hole);
    assert.equal(w.playable, true);
    assert.ok(w.features.some((f) => f.id === 'estimated-green/1'));
    assert.ok(w.warnings.some((x) => /green is not on the map/.test(x)));
    assert.equal(base.features.length, 0, 'the course itself is not changed');
  });
  test('a hole line that stops short of its mapped green is run on to it', () => {
    const green = { id: 'way/9', kind: 'green', coords: ring(0.00325, 0, 0.0001), holes: [], closed: true, tags: {} };
    const w = makeWorld({ ...base, features: [green] }, hole);
    assert.equal(w.playable, true);
    assert.equal(w.green.id, 'way/9');
    assert.ok(!w.features.some((f) => String(f.id).startsWith('estimated-green')));
    assert.ok(w.warnings.some((x) => /stops \d+ m from its green/.test(x)));
  });
  test('a hole that ends on its mapped green is left alone', () => {
    const green = { id: 'way/9', kind: 'green', coords: ring(0.003, 0, 0.0001), holes: [], closed: true, tags: {} };
    const w = makeWorld({ ...base, features: [green] }, hole);
    assert.equal(w.green.id, 'way/9');
    assert.ok(!w.warnings.some((x) => /green/.test(x) && /not on the map|stops/.test(x)));
  });
}
{
  const { coastalWater } = await import('../src/game/coast.js');
  const coast = { id: 'way/5', kind: 'coastline', closed: false, coords: [[0.03, 0.001], [-0.03, 0.001]] };   // heading west: land to the south
  const green = (lat) => ({ id: 'way/6', kind: 'green', closed: true, coords: [[0, lat], [0.0001, lat], [0.0001, lat + 0.0001], [0, lat]] });
  test('the inferred sea is kept when the course is on the land side of the coastline', () => {
    const sea = coastalWater([coast, green(-0.002)], { lat: 0, lon: 0 });
    assert.equal(sea.length, 1);
    assert.ok(Math.max(...sea[0].coords.map((p) => p[1])) > 0.01, 'the sea lies north of the line');
  });
  test('an inferred sea that would cover a green is dropped', () => {
    assert.equal(coastalWater([coast, green(0.003)], { lat: 0, lon: 0 }).length, 0);
  });
}
