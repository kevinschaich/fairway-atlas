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
