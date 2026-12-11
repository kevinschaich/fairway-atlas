// The aerial photo blended into the ground is the US national survey (USGS NAIP). It covers the lower 48 states, Hawaii and
// Puerto Rico; asked about anywhere else, the server still answers 200 with an all-black picture.
export function aerialCovers(lat,lon){return lat>17&&lat<50&&lon>-161&&lon<-64;}
// rgba = a small downscaled copy of the photo: blank when nearly every pixel is black (no coverage there).
export function aerialBlank(rgba){let lit=0;const n=rgba.length/4;for(let i=0;i<rgba.length;i+=4)if(rgba[i]+rgba[i+1]+rgba[i+2]>36)lit++;return lit<n*.05;}
