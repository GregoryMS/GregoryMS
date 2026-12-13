'use strict';
window.GreglePlots=({body,node,field,button,core})=>{
  const modes={
    xy:['Functions','y₁(x) ; y₂(x) …','a*sin(x);0.25*x'],
    surface:['3D surface','z(x,y)','a*sin(x)*cos(y)'],
    polar:['Polar','r(t)','a*cos(3*t)'],
    param:['Parametric','x(t) ; y(t)','3*cos(t);a*sin(2*t)'],
    implicit:['Implicit curve','Equation','x^2+y^2=4*a'],
    region:['Inequality','Region','x^2+y^2<=4*a'],
    vector:['Vector field','Horizontal ; vertical','-y;x'],
    slope:['Direction field','dy/dx','x-y'],
    phase:['Phase portrait','dx/dt ; dy/dt','y;-x-a*y']
  };
  const kind=field('Plot','xy',Object.entries(modes).map(([id,v])=>[id,v[0]]));
  const expr=field(modes.xy[1],modes.xy[2]),canvas=node('canvas');
  const W=1080,H=720,g=canvas.getContext('2d'),colours=['#582ca3','#bc451a','#006969','#935079'];
  canvas.width=W;canvas.height=H;canvas.setAttribute('aria-label','Interactive mathematical plot');
  const row=node('div',null,'plotActions'),caption=node('output',null,'plotCaption');
  body.append(canvas,row,caption);
  const slider=field('Parameter a = 1','1');slider.type='range';slider.min=-5;slider.max=5;slider.step=.05;slider.value=1;
  const limits=field('t range in radians','0,2*pi');
  const feature=field('Inspect first function','features',[['features','Roots, extrema & inflections'],['cross','Intersections with second function'],['tangent','Tangent line'],['area','Shade signed integral']]);
  const point=field('x for tangent','1'),interval=field('Integration bounds','0,pi');
  let mode='xy',cx=0,cy=0,range=12,yaw=.68,pitch=.62,start,trace,frame,fn=[],comparison,scale,ox,oy;
  const X=x=>ox+x*scale,Y=y=>oy-y*scale,rx=u=>(u-ox)/scale,ry=v=>(oy-v)/scale;
  const fmt=x=>Number(x.toPrecision(5)),coord=(x,y)=>'('+fmt(x)+', '+fmt(y)+')';
  function compile(s){
    if(!s.trim())throw Error('Enter an expression.');
    if(/\b[yt]\b/.test(s)&&mode==='xy')throw Error('Use x and parameter a in a function.');
    const code=core.compile(s,{variables:['x','y','t','a'],relativePercent:false});
    const a=Number(slider.value);
    return (x,y=0)=>{try{return code({x,y,t:x,a,angle:'rad'});}catch{return NaN;}};
  }
  function pair(el){
    const p=el.value.split(',').map(s=>compile(s)(0));
    if(p.length!==2||!p.every(Number.isFinite)||p[0]===p[1])throw Error('Enter two different finite bounds.');
    return p;
  }
  function line(u,v,x,y,colour,width=2){
    g.beginPath();g.moveTo(u,v);g.lineTo(x,y);g.strokeStyle=colour;g.lineWidth=width;g.stroke();
  }
  function dot(x,y,c,r=7){
    g.fillStyle=c;g.beginPath();g.arc(X(x),Y(y),r,0,Math.PI*2);g.fill();
  }
  function axes(){
    const raw=range/9,mag=10**Math.floor(Math.log10(raw)),step=mag*[1,2,5,10].find(k=>k*mag>=raw);
    g.font='30px system-ui';g.fillStyle='#344f4c';
    for(let i=0;i<22;i++){
      const x=(Math.ceil(rx(0)/step)+i)*step,u=X(x),y=(Math.ceil(ry(H)/step)+i)*step,v=Y(y);
      if(u>=0&&u<=W){
        line(u,0,u,H,'#c8d8d3');
        if(x)g.fillText(fmt(x),u+4,Math.max(25,Math.min(H-8,oy+26)));
      }
      if(v>=0&&v<=H){
        line(0,v,W,v,'#c8d8d3');
        if(y)g.fillText(fmt(y),Math.max(6,Math.min(W-70,ox+6)),v-5);
      }
    }
    line(ox,0,ox,H,'#536964',3);line(0,oy,W,oy,'#536964',3);
  }
  function curve(sample,colour,n=1300){
    let last;g.strokeStyle=colour;g.lineWidth=5;g.beginPath();
    for(let i=0;i<=n;i++){
      const [x,y]=sample(i/n),u=X(x),v=Y(y);
      if(!Number.isFinite(u+v)){last=null;continue;}
      if(last&&Math.hypot(u-last[0],v-last[1])<H*.65)g.lineTo(u,v);else g.moveTo(u,v);
      last=[u,v];
    }
    g.stroke();
  }
  function surface(f){
    const size=42,cells=[],co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const points=Array.from({length:size+1},(_,i)=>Array.from({length:size+1},(_,j)=>{
      const x=range*(i/size-.5),y=range*(j/size-.5);return [x,y,f(x,y)];
    }));
    const z=points.flat().map(p=>p[2]).filter(Number.isFinite);
    if(!z.length)throw Error('No real surface on this domain.');
    const low=Math.min(...z),high=Math.max(...z),mid=(low+high)/2,span=high-low||1;
    function project([x,y,v]){
      const u=(co*x-si*y)/range,d=(si*x+co*y)/range,h=(v-mid)/span*.53;
      return [W/2+670*u,H/2+450*(sp*d-cp*h),cp*d+sp*h,h];
    }
    const projected=points.map(r=>r.map(project));
    for(let i=0;i<size;i++)for(let j=0;j<size;j++){
      const p=[projected[i][j],projected[i+1][j],projected[i+1][j+1],projected[i][j+1]];
      if(p.some(v=>!Number.isFinite(v[1])))continue;
      cells.push({p,depth:p.reduce((s,v)=>s+v[2],0),h:p.reduce((s,v)=>s+v[3],0)/4});
    }
    for(const {p,depth,h} of cells.sort((a,b)=>a.depth-b.depth)){
      g.beginPath();p.forEach(v=>g.lineTo(v[0],v[1]));g.closePath();
      g.fillStyle='hsl('+(222+160*h)+' 53% '+(52+39*h+depth)+'%)';g.fill();g.strokeStyle='#20294772';g.lineWidth=1.2;g.stroke();
    }
    g.font='bold 31px system-ui';g.fillStyle='#26383c';
    for(const [i,name] of ['x','y','z'].entries()){
      const angle=[[co,sp*si],[-si,sp*co],[0,-cp]][i];
      line(96,H-94,96+angle[0]*60,H-94+angle[1]*60,colours[i],4);
      g.fillText(name,88+angle[0]*79,H-85+angle[1]*79);
    }
    return 'Drag to rotate · x, y from '+fmt(-range/2)+' to '+fmt(range/2)+'\nz from '+fmt(low)+' to '+fmt(high)+' · height scaled to fit';
  }
  function contour(f){
    const step=5,inside=v=>comparison.startsWith('<')?v<=0:v>=0;
    let last;
    for(let j=0;j<=H;j+=step){
      const row=[];
      for(let i=0;i<=W;i+=step){
        const k=i/step,value=f(rx(i),ry(j));row.push(value);
        if(!last||!i)continue;
        const v=[last[k-1],last[k],row[k],row[k-1]];
        if(!v.every(Number.isFinite))continue;
        if(mode==='region'&&inside(v[0])){g.fillStyle='#8061c250';g.fillRect(i-step,j-step,step,step);}
        const corners=[[i-step,j-step],[i,j-step],[i,j],[i-step,j]],hits=[];
        for(let m=0;m<4;m++){
          const n=(m+1)%4;if((v[m]<0)===(v[n]<0))continue;
          hits.push(corners[m].map((u,j)=>u+(corners[n][j]-u)*v[m]/(v[m]-v[n])));
        }
        for(let m=1;m<hits.length;m+=2)line(...hits[m-1],...hits[m],colours[0],4);
      }
      last=row;
    }
  }
  function fieldPlot(){
    const velocity=(x,y)=>mode==='slope'?[1,fn[0](x,y)]:[fn[0](x,y),fn[1](x,y)];
    for(let i=30;i<W;i+=60)for(let j=30;j<H;j+=60){
      const [a,b]=velocity(rx(i),ry(j)),m=Math.hypot(a,b);
      if(!m||!Number.isFinite(m))continue;
      const x=a/m,y=-b/m,u=i+17*x,v=j+17*y;
      line(i-17*x,j-17*y,u,v,'#385392',3);
      if(mode!=='slope')for(const sign of [-1,1])line(u,v,u-10*x+sign*6*y,v-10*y-sign*6*x,'#385392',3);
    }
    if(mode!=='phase')return;
    for(const [x0,y0] of [[range/4,0],[0,range/7],trace||[-range/4,range/6]]){
      for(const sign of [-1,1]){
        let x=x0,y=y0;
        for(let i=0;i<900;i++){
          const [u,v]=velocity(x,y),h=sign*Math.min(.035,range/180/(Math.hypot(u,v)||1));
          const [dx,dy]=velocity(x+h*u/2,y+h*v/2),a=x+h*dx,b=y+h*dy;
          if(!Number.isFinite(a+b)||Math.abs(a-cx)>range||Math.abs(b-cy)>range)break;
          line(X(x),Y(y),X(a),Y(b),colours[1],3);x=a;y=b;
        }
      }
    }
  }
  function inspect(){
    const f=fn[0],h=range/10000,info=[];
    if(feature.value==='area'){
      const [l,r]=pair(interval),n=1024,dx=(r-l)/n;
      let sum=0;
      for(let i=0;i<=n;i++){
        const x=l+i*dx,y=f(x);
        if(!Number.isFinite(y))throw Error('Check the integration interval.');
        sum+=y*(i===0||i===n?1:i%2?4:2);
        line(X(x),Y(0),X(x),Y(y),'#8667ca40',Math.max(1,Math.abs(dx*scale)));
      }
      info.push('Signed integral ≈ '+fmt(sum*dx/3));
    }else if(feature.value==='tangent'){
      const x=compile(point.value)(0),y=f(x),m=(f(x+h)-f(x-h))/(2*h);
      if(!Number.isFinite(y+m)||Math.abs(f(x+h)+f(x-h)-2*y)>h*.01*Math.max(1,Math.abs(m)))throw Error('No clear tangent at this point.');
      line(0,Y(y+m*(rx(0)-x)),W,Y(y+m*(rx(W)-x)),colours[1],4);dot(x,y,colours[1]);
      info.push('Tangent at '+coord(x,y)+' · slope ≈ '+fmt(m));
    }else{
      function scan(label,func,colour){
        const hits=[];let a=rx(0),v=func(a);
        for(let i=1;i<=540&&hits.length<8;i++){
          const b=rx(i*2),w=func(b);
          if(Number.isFinite(v+w)&&((v<0)!==(w<0)||v===0&&w!==0)){
            let l=a,r=b;
            for(let k=0;k<30;k++){const m=(l+r)/2;if((func(m)<0)===(v<0))l=m;else r=m;}
            const x=v===0?a:(r+l)/2,y=f(x);
            if(Number.isFinite(y)&&Math.abs(func(x))<1e-5&&(!hits.length||x-hits.at(-1)>h*5)&&Y(y)>=0&&Y(y)<=H){
              hits.push(x);dot(x,y,colour);
            }
          }
          a=b;v=w;
        }
        if(hits.length)info.push(label+' '+hits.map(x=>coord(Math.abs(x)<1e-9?0:x,Math.abs(f(x))<1e-9?0:f(x))).join('  '));
      }
      if(feature.value==='cross'){
        if(fn.length<2)throw Error('Add a second function after a semicolon.');
        scan('Intersections',x=>f(x)-fn[1](x),colours[2]);
      }else{
        scan('Roots',f,colours[1]);
        scan('Extrema',x=>(f(x+h)-f(x-h))/(2*h),colours[2]);
        scan('Inflections',x=>(f(x+h)+f(x-h)-2*f(x))/(h*h),colours[3]);
      }
      if(!info.length)info.push('No sign changes detected in view.');
    }
    if(trace){const x=trace[0],y=f(x);if(Number.isFinite(y)){dot(x,y,'#151920',10);info.unshift('Trace '+coord(x,y));}}
    return info.join('\n');
  }
  function draw(){
    frame=null;scale=W/range;ox=W/2-cx*scale;oy=H/2+cy*scale;
    g.fillStyle='#e5efec';g.fillRect(0,0,W,H);
    try{
      let parts=expr.value.split(';');
      if(mode==='implicit'||mode==='region'){
        const [l,op,r]=expr.value.replace('≤','<=').replace('≥','>=').split(/(<=|>=|<|>|=)/);
        if(!r||(mode==='implicit')!==(op==='='))throw Error('Use the indicated equality or inequality.');
        comparison=op;parts=['('+l+')-('+r+')'];
      }
      if(['vector','phase','param'].includes(mode)&&parts.length!==2)throw Error('Enter two components separated by a semicolon.');
      if(parts.length>4||mode!=='xy'&&!['param','vector','phase'].includes(mode)&&parts.length>1)throw Error('Too many components.');
      fn=parts.map(compile);
      if(mode==='surface'){caption.textContent=surface(fn[0]);return;}
      axes();
      caption.textContent='Drag to pan · '+fmt(range)+' units wide';
      if(mode==='xy'){
        fn.forEach((f,i)=>curve(t=>[rx(t*W),f(rx(t*W))],colours[i]));
        caption.textContent=inspect();
      }else if(['polar','param'].includes(mode)){
        const [lo,hi]=pair(limits);
        curve(s=>{const t=lo+s*(hi-lo),v=fn[0](t);return mode==='polar'?[v*Math.cos(t),v*Math.sin(t)]:[v,fn[1](t)];},colours[0]);
      }else if(mode==='region'||mode==='implicit')contour(fn[0]);
      else fieldPlot();
    }catch(e){caption.textContent=e.message;}
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
  function reset(){cx=cy=0;range=12;yaw=.68;pitch=.62;trace=null;schedule();}
  row.append(button('− Zoom',()=>{range=Math.min(1e5,range*1.5);schedule();}),button('+ Zoom',()=>{range=Math.max(.0001,range/1.5);schedule();}),button('Reset',reset));
  function fields(){
    limits.parentElement.hidden=!['polar','param'].includes(mode);
    feature.parentElement.hidden=mode!=='xy';point.parentElement.hidden=mode!=='xy'||feature.value!=='tangent';
    interval.parentElement.hidden=mode!=='xy'||feature.value!=='area';schedule();
  }
  kind.onchange=()=>{
    mode=kind.value;expr.parentNode.firstChild.nodeValue=modes[mode][1];expr.value=modes[mode][2];feature.value='features';fields();reset();
  };
  feature.onchange=fields;
  slider.oninput=()=>{slider.parentNode.firstChild.nodeValue='Parameter a = '+slider.value;schedule();};
  for(const el of [expr,limits,point,interval])el.oninput=schedule;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,cx,cy,yaw,pitch];};
  canvas.onpointermove=e=>{
    if(!start)return;
    const dx=(e.clientX-start[0])/canvas.clientWidth,dy=(e.clientY-start[1])/canvas.clientWidth;
    if(mode==='surface'){yaw=start[4]+dx*5;pitch=Math.max(.05,Math.min(1.52,start[5]+dy*4));}
    else {cx=start[2]-dx*range;cy=start[3]+dy*range;}
    schedule();
  };
  canvas.onpointerup=e=>{
    if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<5){
      const box=canvas.getBoundingClientRect();trace=[rx((e.clientX-box.left)*W/box.width),ry((e.clientY-box.top)*H/box.height)];schedule();
    }
    start=null;
  };
  canvas.onpointercancel=()=>start=null;
  body.append(node('p','Radians · use * to multiply. Separate up to four functions with semicolons. Tap to trace or seed a phase trajectory. Markers are numerical estimates from sign changes and may miss tangencies or discontinuities.'));
  fields();
  return ()=>cancelAnimationFrame(frame);
};
