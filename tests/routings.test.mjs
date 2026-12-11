// Sorting a club's mapped hole lines into courses. Each case is the shape of a real club that used to fail to open.
import test from 'node:test';
import assert from 'node:assert/strict';
import {findRoutings,readHole} from '../src/game/routings.js';
const hole=(id,tags,lat=.2,from=.1)=>({type:'way',id,tags:{golf:'hole',...tags},geometry:[{lon:from,lat},{lon:from+.003,lat}]});
// course on its own row; each next tee is just past the last green
const row=(base,count,lat,tagsOf)=>Array.from({length:count},(_,i)=>hole(base+i,tagsOf(i+1),lat,.1+i*.0032));
const refs=c=>c.holes.map(h=>+h.tags.ref);const upTo=n=>Array.from({length:n},(_,i)=>i+1);
test('hole numbers are read from the ways mappers write them',()=>{
 const n=(tags)=>{const h=readHole({tags});return [h.n,h.label]};
 assert.deepEqual(n({ref:'7'}),[7,'']);assert.deepEqual(n({ref:'1W','golf:course:name':'West Course'}),[1,'West Course']);assert.deepEqual(n({ref:'12E'}),[12,'E']);
 assert.deepEqual(n({ref:'3 - #2'}),[3,'2']);assert.deepEqual(n({ref:'Old 14'}),[14,'Old']);assert.equal(readHole({tags:{name:'East Hole 2'}}).n,2);assert.equal(readHole({tags:{name:'17 Pots'}}).n,17);
 assert.equal(readHole({tags:{name:"L'Albatros - Trou n°12",ref:'12'}}).nameLabel,"L'Albatros");assert.equal(readHole({tags:{name:'Pacific Dunes  Hole 5',ref:'5'}}).nameLabel,'Pacific Dunes');
});
test('Royal Melbourne: refs 1W..18W and 1E..18E are two courses',()=>{const r=findRoutings([...row(100,18,.2,n=>({ref:n+'W','golf:course:name':'West Course'})),...row(200,18,.6,n=>({ref:n+'E','golf:course:name':'East Course'}))]);
 assert.equal(r.length,2);assert.deepEqual(refs(r[0]),upTo(18));assert.ok(r.every(c=>c.complete));assert.deepEqual(r.map(c=>c.name).sort(),['East Course','West Course'])});
test('Pinehurst No. 2: "n - #2" with one stray "2 - #4" is one course of 18',()=>{const r=findRoutings([...row(100,18,.2,n=>({ref:n+' - #2'})),hole(300,{ref:'2 - #4'},.6)]);assert.equal(r[0].holes.length,18);assert.equal(r[0].complete,true);assert.ok(r[0].holes.every(h=>h.id<118))});
test('Bandon Dunes: three courses told apart by hole names; the one the resort is named after is first',()=>{
 const raw=[...row(100,18,.2,n=>({ref:String(n),name:'Pacific Dunes Hole '+n})),...row(200,18,.4,n=>({ref:String(n),name:'Bandon Dunes Hole '+n})),...row(300,18,.6,n=>({ref:String(n),'golf:course:name':'Old Macdonald'})).map(h=>({...h,geometry:[h.geometry[0],{lon:h.geometry[1].lon+.0001,lat:.6}]}))];
 const r=findRoutings(raw,'Bandon Dunes Golf Resort');assert.equal(r.length,3);assert.equal(r[0].name,'Bandon Dunes');assert.ok(r[0].holes.every(h=>h.id>=200&&h.id<218));
 assert.equal(findRoutings(raw)[0].name,'Old Macdonald','with no hint, the longest')});
test('Sunningdale: two unnamed 18s plus practice holes with no number are walked green to tee',()=>{const r=findRoutings([...row(100,18,.2,n=>({ref:String(n)})),...row(200,18,.6,n=>({ref:String(n)})),hole(900,{},.9),hole(901,{},.9)]);
 assert.equal(r.length,2);for(const c of r){assert.deepEqual(refs(c),upTo(18));const base=c.holes[0].id<200?100:200;assert.ok(c.holes.every(h=>h.id>=base&&h.id<base+18),'no hole of the other course')}});
test('Pine Valley: an 18 and a 10-hole short course sharing numbers 1-10',()=>{const r=findRoutings([...row(100,18,.2,n=>({ref:String(n)})),...row(200,10,.6,n=>({ref:String(n)}))]);assert.deepEqual(r.map(c=>c.holes.length),[18,10]);assert.ok(r[0].holes.every(h=>h.id<118))});
test('Streamsong: one course fully named, the other named on a few holes only',()=>{const r=findRoutings([...row(100,18,.2,n=>({ref:String(n),name:'Streamsong Blue'})),...row(200,18,.6,n=>n>13?{ref:String(n),'golf:course:name':'Streamsong Red'}:{ref:String(n)})]);
 assert.equal(r.length,2);assert.deepEqual(r.map(c=>c.name).sort(),['Streamsong Blue','Streamsong Red']);assert.ok(r.every(c=>c.complete))});
test('Half Moon Bay: a named course with one hole left off the map is offered as it is, never padded',()=>{const r=findRoutings(row(100,18,.2,n=>({ref:'Old '+n})).filter(h=>h.tags.ref!=='Old 9'));
 assert.equal(r.length,1);assert.equal(r[0].complete,false);assert.equal(r[0].holes.length,17);assert.ok(!refs(r[0]).includes(9))});
test('Ballybunion: a mislabelled hole spoils its own course only',()=>{const cashen=row(200,18,.6,n=>({ref:String(n),name:'Cashen '+n}));cashen[9].tags.ref='4';
 const r=findRoutings([...row(100,18,.2,n=>({ref:String(n),name:'Old Course '+n})),...cashen]);assert.equal(r[0].name,'Old Course');assert.equal(r[0].complete,true);assert.ok(r[0].holes.every(h=>h.id<118))});
