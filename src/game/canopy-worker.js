import './net-cache.js';
import * as geotiffModule from './vendor/geotiff.js';
// The vendored file is a UMD bundle: unbundled (dev) it sets self.GeoTIFF, but the production build wraps it as CommonJS,
// so the global is never set and the library arrives as the module's exports instead.
const GeoTIFF=self.GeoTIFF??(geotiffModule.fromUrl?geotiffModule:geotiffModule.default);
import {readCanopy} from './canopy-data.js';
self.onmessage=async({data:{bounds}})=>{try{
 const data=await readCanopy(bounds,GeoTIFF);self.postMessage(data,data.tiles.map(t=>t.values.buffer));
 }catch(e){self.postMessage({error:'Satellite tree cover unavailable: '+e.message+' · using mapped woodland only.'})}};
