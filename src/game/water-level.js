import {clipWater,waterProfile} from './water-geometry.js';
// Resting water level (m) that the engine's ocean and the ground's "under water" test use: sea level for coastal courses,
// otherwise the level of the water beside the hole being played (failing that, the most prominent pond/lake near the tee: largest, closest). undefined when the course has no water.
export function waterLevel(world,box){
 if(!world.features.some(f=>f.kind==='water'&&f.closed))return undefined;
 if(world.features.some(f=>String(f.id).startsWith('coast-water')))return .65;
 let best=null,score=-1,pond=null,beside=null;
 for(const f of world.features){if(f.kind!=='water'||!f.closed||String(f.id).startsWith('coast-water'))continue;const points=clipWater(f.points,box);if(points.length<3)continue;
  const profile=waterProfile(f,points,world.elevation),cx=points.reduce((s,p)=>s+p[0],0)/points.length,cz=points.reduce((s,p)=>s+p[1],0)/points.length;
  const s=Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1]},0))/Math.pow(1+Math.hypot(cx-world.tee.x,cz-world.tee.z)/300,2);
  if(s>score&&!beside){score=s;best=profile.level;pond=points;}
  // All inland water is drawn as one plane, so the water beside the hole being played sets its height. A pond is level: its own
  // shore gives it. A creek falls along its length: take the low end of its shore within 60 m of the tee-to-pin line, so the
  // sheet never stands above a bank the player can see: its very lowest stretch (the 2nd percentile, so one bad elevation
  // sample cannot set it). At the 10th percentile the sheet hung up to 3 m in the air over the creek's lower end, with the
  // dark bed in view beneath it (Augusta 13 tee). Stretches above the sheet are drawn as a stream on the ground.
  const near=shoreBeside(world.route,points);if(near&&(!beside||near.gap<beside.gap)){beside=near;pond=near.points;
   if(profile.river){const h=near.points.map(p=>world.elevation(...p)).filter(Number.isFinite).sort((a,b)=>a-b);best=h.length?h[Math.floor((h.length-1)*.02)]+.05:profile.level;}else best=profile.level;}}
 if(best===null)return undefined;const below=Math.min(best,playableFloor(world,pond)-.35);return beside?below:Math.max(best-2,below);   // without a hole beside it the extent can span the course: lower by 2 m at most
}
function shoreBeside(route,points){if(!route||route.length<2)return null;let gap=Infinity;
 const d=(p,a,b)=>{const vx=b.x-a.x,vz=b.z-a.z,t=Math.max(0,Math.min(1,((p[0]-a.x)*vx+(p[1]-a.z)*vz)/(vx*vx+vz*vz||1)));return Math.hypot(p[0]-a.x-t*vx,p[1]-a.z-t*vz);};
 const near=points.filter(p=>{const m=Math.min(...route.slice(0,-1).map((a,i)=>d(p,a,route[i+1])));if(m<gap)gap=m;return m<60;});
 return near.length>=4?{points:near,gap}:null;
}
// Inland water (a pond or a lake, no coastline): drawn calm, and only where it is mapped.
export const isPond=world=>!world.features.some(f=>String(f.id).startsWith('coast-water'));
// A pond's surface must sit below every green and tee beside it (within 40 m of the shore that set the level), Source terrain is coarse (often 10-30 m), so an island green
// can read level with the lake around it.
function playableFloor(world,pond){let low=Infinity;const xs=pond.map(p=>p[0]),zs=pond.map(p=>p[1]),x0=Math.min(...xs)-40,x1=Math.max(...xs)+40,z0=Math.min(...zs)-40,z1=Math.max(...zs)+40;
 for(const f of world.features){if(!f.closed||!['green','tee'].includes(f.kind))continue;
  const cx=f.points.reduce((s,p)=>s+p[0],0)/f.points.length,cz=f.points.reduce((s,p)=>s+p[1],0)/f.points.length;
  if(cx<x0||cz<z0||cx>x1||cz>z1)continue;
  for(const p of [...f.points,[cx,cz]]){const h=world.elevation(p[0],p[1]);if(Number.isFinite(h)&&h<low)low=h;}}
 return low;
}
