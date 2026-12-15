(function(root) {
  'use strict';
  const bucket='https://met-office-radar-obs-data.s3.amazonaws.com/';
  const palette=[null,[153,204,255],[0,153,255],[0,204,102],[255,255,51],[255,153,0],[255,0,0],[204,0,153],[102,0,153]];
  function framesFrom(keys,now) {
    const frames=[];
    for(const path of new Set(keys)) {
      const match=/^radar\/(\d{4})\/(\d\d)\/(\d\d)\/\1\2\3(\d\d)(\d\d)_ODIM_ng_radar_rainrate_composite_1km_UK\.h5$/.exec(path);
      if(!match)continue;
      const [,y,m,d,h,min]=match;
      const t=Date.UTC(+y,m-1,+d,+h,+min);
      if(t<=now && now-t<=150*60000)frames.push({path,time:t/1000,hd:{provider:'uk'}});
    }
    frames.sort((a,b)=>a.time-b.time);
    const last=frames.at(-1)?.time;
    if(!last || now/1000-last>2400)throw Error('UK radar delayed');
    return {host:'',frames:frames.filter(f=>last-f.time<=7200)};
  }

  // ODIM composite: Airy transverse Mercator, origin 49°N 2°W, NW grid corner (-405,1550) km.
  const rad=Math.PI/180,a=6377563.396*.999601,b=6356256.909*.999601;
  const n=(a-b)/(a+b),e2=1-b*b/(a*a);
  function project(lat,lon) {
    const p=lat*rad,d=(lon+2)*rad,s=Math.sin(p),c=Math.cos(p),t=Math.tan(p);
    const v=a/Math.sqrt(1-e2*s*s),eta=e2*c*c/(1-e2);
    const u=p-49*rad,w=p+49*rad;
    const M=b*((1+n+1.25*n*n+1.25*n**3)*u-(3*n+3*n*n+21/8*n**3)*Math.sin(u)*Math.cos(w)
      +15/8*(n*n+n**3)*Math.sin(2*u)*Math.cos(2*w)-35/24*n**3*Math.sin(3*u)*Math.cos(3*w));
    const q=d*c,T=t*t;
    const east=400000+v*(q+q**3/6*(1-T+eta)+q**5/120*(5-18*T+T*T+14*eta-58*T*eta));
    const north=-100000+M+v*t*(q*q/2+q**4/24*(5-T+9*eta)+q**6/720*(61-58*T+T*T));
    return [(east+405000)/1000,(1550000-north)/1000];
  }
  function lookup({x,y,z}) {
    const size=256*2**z,out=new Int32Array(65536);
    out.fill(-1);
    const step=z<6?1:8;
    for(let j=0;j<256;j++){
      const lat=Math.atan(Math.sinh(Math.PI*(1-2*(256*y+j+.5)/size)))/rad;
      if(lat<43 || lat>64)continue;
      const at=i=>project(lat,360*(256*x+i+.5)/size-180);
      let left=at(0);
      for(let i=0;i<256;i+=step){
        const right=at(i+step);
        for(let k=0;k<step;k++){
          const col=Math.floor(left[0]+(right[0]-left[0])*k/step);
          const row=Math.floor(left[1]+(right[1]-left[1])*k/step);
          if(col>=0 && col<1725 && row>=0 && row<2175)out[j*256+i+k]=row*1725+col;
        }
        left=right;
      }
    }
    return out;
  }
  if(typeof module!=='undefined' && module.exports){module.exports={framesFrom,project,lookup};return;}
  const decoded=new Map(),tiles=new Map();
  async function decode(path) {
    const response=await fetch(bucket+path,{signal:AbortSignal.timeout(11000)});
    if(!response.ok)throw Error('UK radar file unavailable');
    const bytes=await response.arrayBuffer();
    const worker=new Worker(new URL('assets/weather-uk-decode.js?v=uk1',document.baseURI));
    let timer;
    try {
      return await new Promise((resolve,reject)=>{
        const fail=()=>reject(Error('UK radar decoding failed'));
        timer=setTimeout(fail,8000);
        worker.onmessage=e=>e.data?resolve(e.data):fail();
        worker.onerror=fail;
        worker.postMessage(bytes,[bytes]);
      });
    } finally {clearTimeout(timer);worker.terminate();}
  }
  function pixels(path) {
    if(decoded.has(path))return decoded.get(path);
    const result=decode(path);
    decoded.set(path,result);
    result.catch(()=>{if(decoded.get(path)===result)decoded.delete(path);});
    while(decoded.size>3)decoded.delete(decoded.keys().next().value);
    return result;
  }
  root.GregleUKRadar={
    async load(signal) {
      const now=Date.now(),day=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','/');
      const dates=new Set([day(now),day(now-150*60000)]);
      const lists=await Promise.all([...dates].map(async date=>{
        const response=await fetch(bucket+'?list-type=2&prefix=radar/'+date+'/',{signal,cache:'no-cache'});
        if(!response.ok)throw Error('UK radar unavailable');
        const xml=new DOMParser().parseFromString(await response.text(),'application/xml');
        return Array.from(xml.getElementsByTagName('Key'),el=>el.textContent);
      }));
      return framesFrom(lists.flat(),now);
    },
    createLayer(frame) {
      const Layer=root.L.GridLayer.extend({createTile(coords,done){
        const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
        pixels(frame.path).then(data=>{
          const key=coords.z+'/'+coords.x+'/'+coords.y;
          if(!tiles.has(key))tiles.set(key,lookup(coords));
          const grid=tiles.get(key);
          while(tiles.size>48)tiles.delete(tiles.keys().next().value);
          const ctx=canvas.getContext('2d'),image=ctx.createImageData(256,256);
          for(let i=0;i<grid.length;i++){
            const colour=palette[data[grid[i]]];
            if(!colour)continue;
            image.data.set(colour,i*4);image.data[i*4+3]=255;
          }
          ctx.putImageData(image,0,0);done(null,canvas);
        }).catch(error=>done(error,canvas));
        return canvas;
      }});
      return new Layer({opacity:0,zIndex:300,maxNativeZoom:8,maxZoom:10,noWrap:true,
        keepBuffer:0,updateWhenIdle:true,bounds:[[43,-18],[64,17]],
        attribution:'Radar adapted from <a href="https://registry.opendata.aws/met-office-uk-radar-observations/">Met Office © Crown copyright</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>'});
    }
  };
})(globalThis);
