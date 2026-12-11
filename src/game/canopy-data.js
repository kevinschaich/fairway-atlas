// ESA WorldCover v200: categorical 10 m Sentinel-derived land cover, not a tree survey.
export function canopyTiles(bounds){
 const out=[];for(let lat=Math.floor(bounds[1]/3)*3;lat<bounds[3];lat+=3)for(let lon=Math.floor(bounds[0]/3)*3;lon<bounds[2];lon+=3){
 const name=`${lat<0?'S':'N'}${String(Math.abs(lat)).padStart(2,'0')}${lon<0?'W':'E'}${String(Math.abs(lon)).padStart(3,'0')}`;
 out.push({lon,lat,url:`https://ai4edataeuwest.blob.core.windows.net/esa-worldcover/v200/2021/map/ESA_WorldCover_10m_2021_v200_${name}_Map.tif`});}return out;
}
export function sampleCanopy(data,lon,lat){
 for(const t of data?.tiles||[]){const x=(lon-t.origin[0])/t.resolution[0]-.5,y=(lat-t.origin[1])/t.resolution[1]-.5;if(x<0||y<0||x>t.width-1||y>t.height-1)continue;
 const ix=Math.floor(x),iy=Math.floor(y);let trees=0,shrubs=0,grass=0;
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){const c=t.values[Math.min(t.height-1,iy+j)*t.width+Math.min(t.width-1,ix+i)],weight=(i?x-ix:1-x+ix)*(j?y-iy:1-y+iy);if(c===10)trees+=weight;if(c===20)shrubs+=weight;if(c===30)grass+=weight;}
 return {trees,shrubs,grass};}return null;
}
// The box tree cover is read for: the course outline and 500 m around it.
export function canopyBounds(boundary){const points=boundary.flat(),lat=points[0][1],dy=500/111320,dx=dy/Math.cos(lat*Math.PI/180);return[Math.min(...points.map(p=>p[0]))-dx,Math.min(...points.map(p=>p[1]))-dy,Math.max(...points.map(p=>p[0]))+dx,Math.max(...points.map(p=>p[1]))+dy];}
// Reads the WorldCover classes of that box at native resolution (the worker does this in the browser; the packing script
// does the same once per packed course, so a packed course carries its tree cover and asks nobody for it).
export async function canopyToken(fetcher=fetch){const auth=await fetcher('https://planetarycomputer.microsoft.com/api/sas/v1/token/ai4edataeuwest/esa-worldcover',{credentials:'omit',signal:AbortSignal.timeout(8000)});if(!auth.ok)throw Error('WorldCover access HTTP '+auth.status);return(await auth.json()).token;}
export async function readCanopy(bounds,GeoTIFF,token=null){
 const tiles=canopyTiles(bounds);if(tiles.length>4)throw Error('Satellite coverage extent exceeds four tiles.');
 token??=await canopyToken();
 const result=await Promise.all(tiles.map(async tile=>{
  const tiff=await GeoTIFF.fromUrl(tile.url+'?'+token,{allowFullFile:false,blockSize:65536,cacheSize:24,maxRanges:1,credentials:'omit'});
  const image=await tiff.getImage(),origin=image.getOrigin(),resolution=image.getResolution();
  const left=Math.max(0,Math.floor((bounds[0]-origin[0])/resolution[0])),right=Math.min(image.getWidth(),Math.ceil((bounds[2]-origin[0])/resolution[0]));
  const top=Math.max(0,Math.floor((bounds[3]-origin[1])/resolution[1])),bottom=Math.min(image.getHeight(),Math.ceil((bounds[1]-origin[1])/resolution[1]));
  if((right-left)*(bottom-top)>2000000)throw Error('Satellite window exceeds the native-pixel budget.');
  const values=await image.readRasters({window:[left,top,right,bottom],samples:[0],interleave:true});
  return {origin:[origin[0]+left*resolution[0],origin[1]+top*resolution[1]],resolution:resolution.slice(0,2),width:right-left,height:bottom-top,values,url:tile.url};
 }));
 return {source:'ESA WorldCover 2021 v200',resolution:10,tiles:result};
}
// Tree cover in a JSON file: each tile's class bytes as base64 (packCanopy), and back (unpackCanopy).
export function packCanopy(c){return{...c,tiles:c.tiles.map(t=>{let s='';const v=new Uint8Array(t.values.buffer,t.values.byteOffset,t.values.byteLength);for(let i=0;i<v.length;i+=32768)s+=String.fromCharCode(...v.subarray(i,i+32768));return{...t,values:btoa(s)}})};}
export function unpackCanopy(c){return{...c,tiles:c.tiles.map(t=>{if(typeof t.values!=='string')return t;const s=atob(t.values),v=new Uint8Array(s.length);for(let i=0;i<s.length;i++)v[i]=s.charCodeAt(i);return{...t,values:v}})};}
export function fetchCanopy(boundary,signal){
 const bounds=canopyBounds(boundary);
 return new Promise((resolve,reject)=>{signal?.throwIfAborted();const worker=new Worker(new URL('./canopy-worker.js',import.meta.url),{type:'module',name:document.baseURI});const cleanup=()=>{clearTimeout(timeout);signal?.removeEventListener('abort',abort);worker.terminate();};const abort=()=>{cleanup();reject(signal.reason)};const timeout=setTimeout(()=>{cleanup();reject(Error('Satellite tree cover timed out after 20 seconds; using mapped woodland only.'))},20000);signal?.addEventListener('abort',abort,{once:true});worker.onerror=e=>{cleanup();reject(Error('Satellite tree cover: '+e.message))};worker.onmessage=({data})=>{cleanup();if(data.error)reject(Error(data.error));else resolve(data)};worker.postMessage({bounds});});
}
