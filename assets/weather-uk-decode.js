// Decode in a dedicated worker. Transfer a single byte per 1 km cell to the map.
importScripts('vendor/jsfive-0.4.2.min.js');
self.onmessage=({data})=>{
  try {
    const file=new hdf5.File(data,'uk.h5');
    const grid=file.get('where').attrs,meta=file.get('dataset1/data1/what').attrs;
    const dataset=file.get('dataset1/data1/data');
    if(grid.xsize!==1725 || grid.ysize!==2175 || grid.xscale!==1000 || grid.yscale!==1000 ||
       Math.abs(grid.UL_lat-62.920717)>.001 || Math.abs(grid.UL_lon+17.973932)>.001 ||
       !grid.projdef.includes('+proj=tmerc') || dataset.shape.join()!=='2175,1725' ||
       !meta.quantity.startsWith('RATE') || !Number.isFinite(meta.gain) || !Number.isFinite(meta.offset))
      throw Error('Unexpected Met Office grid');
    const values=dataset.value, indices=new Uint8Array(values.length);
    const levels=[.1,1,4,12,24,50,100,200];
    for(let i=0;i<indices.length;i++) {
      if(values[i]===meta.nodata || values[i]===meta.undetect)continue;
      const rate=values[i]*meta.gain+meta.offset;
      let n=0;
      while(n<levels.length && rate>=levels[n])n++;
      indices[i]=n;
    }
    self.postMessage(indices,[indices.buffer]);
  } catch { self.postMessage(null); }
};
