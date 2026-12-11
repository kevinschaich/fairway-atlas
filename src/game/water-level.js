import {clipWater,waterProfile} from './water-geometry.js';
// Resting water level (m) that the engine's ocean and the ground's "under water" test use: sea level for coastal courses,
// otherwise the level of the most prominent pond/lake near the tee (largest, closest). undefined when the course has no water.
export function waterLevel(world,box){
 if(!world.features.some(f=>f.kind==='water'&&f.closed))return undefined;
 if(world.features.some(f=>String(f.id).startsWith('coast-water')))return .65;
 let best=null,score=-1,pond=null;
 for(const f of world.features){if(f.kind!=='water'||!f.closed||String(f.id).startsWith('coast-water'))continue;const points=clipWater(f.points,box);if(points.length<3)continue;
  const profile=waterProfile(f,points,world.elevation),cx=points.reduce((s,p)=>s+p[0],0)/points.length,cz=points.reduce((s,p)=>s+p[1],0)/points.length;
  const s=Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1]},0))/Math.pow(1+Math.hypot(cx-world.tee.x,cz-world.tee.z)/300,2);
  if(s>score){score=s;best=profile.level;pond=points;}}
 return best===null?undefined:Math.max(best-2,Math.min(best,playableFloor(world,pond)-.35));
}
// Inland water (a pond or a lake, no coastline): drawn calm, and only where it is mapped.
export const isPond=world=>!world.features.some(f=>String(f.id).startsWith('coast-water'));
// A pond's surface must sit below every green and tee beside it (within 40 m of its extent), and is lowered by 2 m at most. Source terrain is coarse (often 10-30 m), so an island green
// can read level with the lake around it.
function playableFloor(world,pond){let low=Infinity;const xs=pond.map(p=>p[0]),zs=pond.map(p=>p[1]),x0=Math.min(...xs)-40,x1=Math.max(...xs)+40,z0=Math.min(...zs)-40,z1=Math.max(...zs)+40;
 for(const f of world.features){if(!f.closed||!['green','tee'].includes(f.kind))continue;
  const cx=f.points.reduce((s,p)=>s+p[0],0)/f.points.length,cz=f.points.reduce((s,p)=>s+p[1],0)/f.points.length;
  if(cx<x0||cz<z0||cx>x1||cz>z1)continue;
  for(const p of [...f.points,[cx,cz]]){const h=world.elevation(p[0],p[1]);if(Number.isFinite(h)&&h<low)low=h;}}
 return low;
}
