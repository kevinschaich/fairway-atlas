// Builds the bunker sand and lip geometry of a hole off the main thread (lip.js prebuildBunkers).
import {buildBunkers} from './lip.js';
self.onmessage=({data})=>{const out=buildBunkers(data);self.postMessage(out,[out.sand.pos.buffer,out.sand.nrm.buffer,out.sand.uv.buffer,out.sand.col.buffer,out.ribbon.buffer])};
