// MET Norway publishes one Nordic radar file for each observation. Only request
// the first timestamp of each file. Later time steps are extrapolations.
(function(root){
  'use strict';
  const base='https://thredds.met.no/thredds/';
  const prefix='radarnowcasting/yrwms-nordic.mos.pcappi-0-rr.noclass-clfilter-novpr-clcorr-block.nordiclcc-1000.';
  const layer='lwe_precipitation_rate';
  function framesFrom(paths,now=Date.now()){
    const frames=[];
    for(const file of new Set(paths)){
      if(!file?.startsWith(prefix))continue;
      const match=/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)00Z\.nc$/.exec(file.slice(prefix.length));
      if(!match)continue;
      const [,year,month,day,hour,minute]=match;
      const time=Date.parse(year+'-'+month+'-'+day+'T'+hour+':'+minute+':00Z');
      if(!Number.isFinite(time) || time>now || now-time>150*60000)continue;
      frames.push({time:time/1000,path:'no:'+time,hd:{provider:'no',endpoint:base+'wms/'+file,time:new Date(time).toISOString()}});
    }
    frames.sort((a,b)=>a.time-b.time);
    const latest=frames.at(-1)?.time;
    if(!latest || now/1000-latest>1800)throw Error('MET Norway radar is delayed');
    return {host:'',frames:frames.filter(f=>latest-f.time<=7200).slice(-25)};
  }
  function legend(frame){
    return frame.hd.endpoint+'?request=GetLegendGraphic&layer='+layer+'&palette=rainbow&colorscalerange=0.1,100&logscale=true&format=image/png';
  }
  function createLayer(frame){
    return root.L.tileLayer.wms(frame.hd.endpoint,{
      layers:layer,styles:'raster/rainbow',format:'image/png',transparent:true,version:'1.1.1',
      time:frame.hd.time,colorscalerange:'0.1,100',logscale:true,belowmincolor:'transparent',abovemaxcolor:'extend',
      tileSize:512,opacity:0,zIndex:300,maxNativeZoom:7,maxZoom:10,updateWhenIdle:true,
      keepBuffer:0,noWrap:true,bounds:[[53.14,-8.08],[73.06,40.73]],
      attribution:'Radar: <a href="https://thredds.met.no/thredds/catalog/radarnowcasting/catalog.html">MET Norway</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>'
    });
  }
  async function load(signal){
    const response=await fetch(base+'catalog/radarnowcasting/catalog.xml',{signal});
    if(!response.ok)throw Error('Nordic radar catalogue unavailable');
    const xml=new DOMParser().parseFromString(await response.text(),'application/xml');
    return framesFrom(Array.from(xml.getElementsByTagName('dataset'),item=>item.getAttribute('urlPath')));
  }
  const api={load,createLayer,framesFrom,legend};
  if(typeof module!=='undefined' && module.exports)module.exports=api;
  else root.GregleNorwayRadar=api;
})(globalThis);
