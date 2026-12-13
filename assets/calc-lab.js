(() => {
  'use strict';
  const $=id=>document.getElementById(id), sci=window.GregleScientific, core=window.GregleCalc;
  const page=$('calcPage'),dialog=$('lab'),body=$('labBody'),preview=$('labPreview'),entry=$('expression');
  const active=()=>page.matches('.scientific-only:not(.emulator-active,.ti89-active,.tinspire-active,.evo-active)');
  function node(tag,text,cls) {
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function button(label,fn,cls) {
    const el=node('button',label,cls); el.type='button';el.onclick=fn; return el;
  }
  function field(label,value,choices) {
    const wrap=node('label',label),el=node(choices?'select':'input');
    if(choices)for(const [id,title] of choices)el.add(new Option(title,id));
    else {el.maxLength=300;el.autocapitalize='off';el.spellcheck=false;el.autocomplete='off';}
    el.value=value;wrap.append(el);body.append(wrap);return el;
  }
  const key='gregle-lab-v1', prefs={style:'auto',digits:14,pretty:true,live:true,vars:{}};
  try {Object.assign(prefs,JSON.parse(localStorage.getItem(key)||'{}'));}catch{}
  function save(){try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}}
  function format(v) {
    if(!Number.isFinite(v))return 'Undefined';
    if(prefs.style==='auto')return Number(v.toPrecision(prefs.digits)).toString();
    if(prefs.style==='normal')return Number(v.toPrecision(prefs.digits)).toLocaleString('en-GB',{useGrouping:false,maximumSignificantDigits:prefs.digits});
    if(prefs.style==='scientific')return v.toExponential(prefs.digits-1);
    const [m,p]=v.toExponential(prefs.digits-1).split('e'),power=Math.floor(Number(p)/3)*3;
    return Number((Number(m)*10**(Number(p)-power)).toPrecision(prefs.digits))+'e'+power;
  }
  function resolve(text) {
    return text.replace(/(?:\d+\.?\d*|\.\d+)[Ee][+-]?\d+|[Aa][Nn][Ss]|[A-Z]/g,name=>{
      if(!/^[A-Z]$/.test(name))return name;
      if(!Number.isFinite(prefs.vars[name]))throw Error('Set '+name+' in Variables first.');
      return '('+prefs.vars[name]+')';
    });
  }
  const normal=s=>s.replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-').replaceAll('π','pi').replaceAll('√','sqrt');
  function tex(s) {
    try {return window.math?.parse(normal(s)).toTex({parenthesis:'keep',implicit:'show'})||'';}catch{return '';}
  }
  function typeset(target,latex,fallback) {
    if(latex && window.katex)try{
      window.katex.render(latex,target,{output:'mathml',throwOnError:true,trust:false,maxExpand:200,maxSize:10});
      return true;
    }catch{}
    target.textContent=fallback;return false;
  }
  const rendered=new WeakMap();
  function decorate(el,item,part,fraction) {
    if(!active())return false;
    if(part==='expression'){
      if(!prefs.pretty)return false;
      if(rendered.has(item)){el.append(rendered.get(item).cloneNode(true));return true;}
      if(!typeset(el,tex(item.expression),item.expression))return false;
      rendered.set(item,el.firstChild.cloneNode(true));return true;
    }
    if(fraction)return false;
    const text=format(item.value);
    if(prefs.pretty && /e[+-]?\d+$/.test(text))typeset(el,text.replace(/e([+-]?\d+)$/,'\\times 10^{$1}'),text);
    else el.textContent=text;
    return true;
  }
  let previous=entry.value,undo=[],redo=[],restoring=false;
  let pendingResult=null;
  function beforeResult(){pendingResult=sci.snapshot();}
  function forget(){undo=[];redo=[];pendingResult=null;}
  function travel(from,to) {
    if(!from.length)return;
    const step=from.pop();
    to.push({text:previous,state:step.state?sci.snapshot():null});
    restoring=true;
    try{
      if(step.state)sci.restoreResult(step.state,step.text);
      else sci.restoreEntry(step.text);
    }finally{restoring=false;}
  }
  const back=()=>travel(undo,redo),forward=()=>travel(redo,undo);
  let timer;
  function update(){
    if(!active())return;
    const state=sci.getState(),s=entry.value;
    if(s!==previous||pendingResult){
      if(!restoring){undo.push({text:previous,state:pendingResult});if(undo.length>100)undo.shift();redo=[];}
      previous=s;pendingResult=null;
    }
    preview.hidden=true;
    clearTimeout(timer);
    if(!s||sci.hasError()||!prefs.live&&!prefs.pretty)return;
    timer=setTimeout(()=>{
      if(!active()||s!==entry.value)return;
      preview.replaceChildren();
      if(prefs.pretty && /[\/÷^√]|sqrt|cbrt/.test(s)){
        const line=node('span');
        if(typeset(line,tex(s),''))preview.append(line);
      }
      if(prefs.live)try{
        const v=core.evaluate(resolve(s),state);
        if(format(v)!==s)preview.append(node('strong','≈ '+format(v)));
      }catch{}
      preview.hidden=!preview.childElementCount;
      const log=$('homeTranscript');log.scrollTop=log.scrollHeight;
    },65);
  }
  const names={history:'History',variables:'Variables',constants:'Physical constants',physics:'Physics',display:'Display',exact:'Exact answer',solve:'Equation solver',diff:'Differentiate',integrate:'Integrate',area:'Definite integral',slope:'Numerical derivative',limit:'Limit',ode:'Differential equation',graph:'Plot a function',complex:'Complex numbers',polar:'Polar to rectangular',matrix:'Matrices & vectors',stats:'Statistics',binomial:'Binomial probability',bases:'Number bases',units:'Unit arithmetic'};
  const extra={editor:'Equation editor',algebra:'Symbolic algebra',precision:'High precision',sheets:'Worksheets',graphs:'Advanced graphs',vectors:'Vector calculus',geometry:'Metric tensors',analysis:'Advanced maths',models:'Physics lab',custom:'Customise keys'};
  Object.assign(names,extra);
  const groups=[
    ['Workspace',['editor','sheets','algebra','precision','graphs','vectors','geometry','analysis','models','custom']],
    ['Calculator',['history','variables','display','exact']],
    ['Science',['physics','constants','units','graph']],
    ['Algebra & calculus',['solve','diff','integrate','area','slope','limit','ode']],
    ['More maths',['complex','polar','matrix','stats','binomial','bases']]
  ];
  let worker,timeout;
  function stop(){worker?.terminate();worker=null;clearTimeout(timeout);}
  function close(){dialog.close();if($('scientificMenu').open)$('scientificMenu').close();}
  function insert(s){close();sci.insert(s,'',{literal:true});}
  function grid(){const g=node('div',null,'labGrid');body.append(g);return g;}
  function note(s){body.append(node('p',s));}
  function open(mode='tools',arg) {
    if(!active())return;
    window.GregleStudio?.stop();
    stop();body.replaceChildren();$('labBack').hidden=mode==='tools';
    $('labTitle').textContent=names[mode]||'Scientific tools';
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    if(mode==='tools'){
      const row=grid();row.append(button('↶ Undo',()=>{close();back();}),button('↷ Redo',()=>{close();forward();}));
      row.children[0].disabled=!undo.length;row.children[1].disabled=!redo.length;
      for(const [label,items] of groups){
        body.append(node('h3',label));const g=grid();
        for(const id of items)g.append(button(names[id],()=>open(id)));
      }
      body.append(button(keys.hidden?'Show main keypad':'Show tools keypad',()=>{swap();close();}));
      note('Swipe the function keys to switch keypads. Hold a key for alternatives. Swipe left on the display to erase or pull down at the top for history.');
    }else if(Object.hasOwn(extra,mode)){
      window.GregleStudio.start(mode,{body,dialog,node,field,button,grid,note,copy,open,typeset,insert,close,sci,core,names,defaultKeys,loadKeys,drawKeys});
    }else if(mode==='display'){
      const style=field('Notation',prefs.style,[['auto','Automatic'],['normal','Normal'],['scientific','Scientific'],['engineering','Engineering']]);
      const digits=field('Significant figures',prefs.digits,Array.from({length:15},(_,i)=>[i+1,String(i+1)]));
      const pretty=field('Textbook display',String(prefs.pretty),[['true','On'],['false','Off']]);
      const live=field('Live answer',String(prefs.live),[['true','On'],['false','Off']]);
      for(const el of [style,digits,pretty,live])el.onchange=()=>{
        Object.assign(prefs,{style:style.value,digits:+digits.value,pretty:pretty.value==='true',live:live.value==='true'});save();sci.renderHistory();update();
      };
      note('Display rounding leaves stored values and calculations at full precision.');
    }else if(mode==='history')historyView();
    else if(mode==='variables')variables();
    else if(mode==='constants')constantsView();
    else if(mode==='physics')physics(arg);
    else if(mode==='bases')bases();
    else if(mode==='graph')plot();
    else solver(mode,arg);
  }
  $('labBack').onclick=()=>open();$('labDone').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('close',()=>{if(!dialog.open){stop();window.GregleStudio?.stop();}});
  for(const el of document.querySelectorAll('[data-lab]'))el.onclick=()=>open(el.dataset.lab);
  async function copy(el,s) {
    const title=el.textContent;
    try{await navigator.clipboard.writeText(s);el.textContent='Copied';}catch{el.textContent='Unavailable';}
    setTimeout(()=>el.textContent=title,1400);
  }
  function historyView(){
    const search=field('Find a calculation','');search.type='search';
    const list=node('div');body.append(list);
    function render(){
      list.replaceChildren();
      for(const item of sci.history().sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned))){
        if(!(item.expression+' '+item.value).toLowerCase().includes(search.value.toLowerCase()))continue;
        const card=node('article'),line=node('div',null,'labMath'),actions=node('div',null,'labActions');
        const formula=tex(item.expression),value=format(item.value);
        typeset(line,formula,item.expression);
        card.append(line,node('strong',(item.angle?item.angle.toUpperCase()+' · ':'')+'= '+value),actions);
        actions.append(button(item.pinned?'Unpin':'Pin',()=>{sci.changeHistory(item,'pin');render();}),
          button('Edit',()=>{close();sci.restoreEntry(item.expression);}),
          button('Copy',e=>copy(e.currentTarget,String(item.value))),
          button('LaTeX',e=>copy(e.currentTarget,(formula||item.expression)+' = '+(tex(value)||value))),
          button('Exact',()=>open('exact',item)),
          button('Delete',()=>{sci.changeHistory(item,'delete');render();}));
        list.append(card);
      }
      if(!list.children.length)list.append(node('p','No matching calculations.'));
    }
    search.oninput=render;render();
  }
  function variables(){
    const letter=field('Variable','A',Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>[c,c]));
    const state=sci.getState(),value=field('Value or expression',state.hasAnswer?state.ans:'');
    const result=node('p');body.append(result);
    const actions=grid();
    function refresh(){
      result.textContent=Object.entries(prefs.vars).map(([k,v])=>k+' = '+format(v)).join(' · ')||'No stored variables.';
      actions.children[1].disabled=!Number.isFinite(prefs.vars[letter.value]);
    }
    letter.onchange=()=>{value.value=prefs.vars[letter.value]??(state.hasAnswer?state.ans:'');refresh();};
    actions.append(button('Store',()=>{try{
      if(!value.value.trim())throw Error('Enter a value.');
      prefs.vars[letter.value]=core.evaluate(resolve(value.value),state);save();refresh();update();
    }catch(e){result.textContent=e.message;}}),button('Insert',()=>insert(letter.value)),
    button('Clear variable',()=>{delete prefs.vars[letter.value];save();refresh();update();}));
    refresh();note('Use capital letters on the keypad or keyboard. Lowercase e is Euler’s number. Use × for multiplication before E.');
  }
  const constants=[
    ['c','Speed of light',299792458,'m/s'],['G','Gravitational constant',6.67430e-11,'m³/(kg·s²)'],
    ['h','Planck constant',6.62607015e-34,'J·s'],['ℏ','Reduced Planck constant',6.62607015e-34/(2*Math.PI),'J·s'],
    ['kᴮ','Boltzmann constant',1.380649e-23,'J/K'],['e','Elementary charge',1.602176634e-19,'C'],
    ['Nᴬ','Avogadro constant',6.02214076e23,'mol⁻¹'],['R','Gas constant',8.31446261815324,'J/(mol·K)'],
    ['mₑ','Electron mass',9.1093837139e-31,'kg'],['mₚ','Proton mass',1.67262192595e-27,'kg'],
    ['mₙ','Neutron mass',1.67492750056e-27,'kg'],['g₀','Standard gravity',9.80665,'m/s²'],['M☉','Solar mass',1.98847e30,'kg']
  ];
  function constantsView(){
    const search=field('Search by symbol, name or unit','');search.type='search';
    note('Tap to insert the numerical value in SI units.');
    const list=node('div',null,'labList');body.append(list);
    search.oninput=()=>{
      list.replaceChildren();
      for(const [symbol,name,value,unit] of constants)if([symbol,name,unit].join(' ').toLowerCase().includes(search.value.toLowerCase()))
        list.append(button(symbol+' · '+name+'\n'+core.format(value)+' '+unit,()=>insert('('+value+')')));
    };search.oninput();
  }
  // Each relationship has the form q0 = coefficient × product(qi ^ exponent).
  const laws={
    schwarzschild:['Schwarzschild radius · rₛ = 2GM/c²',2*6.67430e-11/299792458**2,['Radius','m'],['Mass','kg',1]],
    relativity:['Rest energy · E = mc²',299792458**2,['Energy','J'],['Mass','kg',1]],
    force:['Force · F = ma',1,['Force','N'],['Mass','kg',1],['Acceleration','m/s²',1]],
    energy:['Kinetic energy · K = mv²/2',.5,['Energy','J'],['Mass','kg',1],['Speed','m/s',2]],
    gravity:['Gravity · F = Gm₁m₂/r²',6.67430e-11,['Force','N'],['Mass 1','kg',1],['Mass 2','kg',1],['Distance','m',-2]],
    ohm:['Ohm’s law · V = IR',1,['Voltage','V'],['Current','A',1],['Resistance','Ω',1]],
    power:['Electrical power · P = VI',1,['Power','W'],['Voltage','V',1],['Current','A',1]],
    capacitor:['Capacitance · Q = CV',1,['Charge','C'],['Capacitance','F',1],['Voltage','V',1]],
    heat:['Heating · Q = mcΔT',1,['Heat','J'],['Mass','kg',1],['Specific heat','J/(kg·K)',1],['Temperature change','K',1]],
    'ideal-gas':['Ideal gas · pV = nRT',8.31446261815324,['Pressure','Pa'],['Amount','mol',1],['Temperature','K',1],['Volume','m³',-1]],
    oscillation:['Spring · T = 2π√(m/k)',2*Math.PI,['Period','s'],['Mass','kg',.5],['Spring constant','N/m',-.5]],
    waves:['Wave speed · v = fλ',1,['Speed','m/s'],['Frequency','Hz',1],['Wavelength','m',1]],
    photon:['Photon energy · E = hf',6.62607015e-34,['Energy','J'],['Frequency','Hz',1]],
    decay:['Half-life · t½ = ln(2)/λ',Math.LN2,['Half-life','s'],['Decay rate','s⁻¹',-1]]
  };
  const units={kg:{g:.001,'M☉':1.98847e30},m:{km:1000,cm:.01,mm:.001,nm:1e-9},J:{kJ:1000,eV:1.602176634e-19},'m³':{L:.001},Pa:{kPa:1000,atm:101325},Hz:{kHz:1000,MHz:1e6,GHz:1e9},s:{ms:.001,min:60,h:3600},A:{mA:.001},'m/s':{'km/h':1/3.6}};
  function physics(id='schwarzschild'){
    const law=field('Relationship',id,Object.entries(laws).map(([k,v])=>[k,v[0]]));
    law.onchange=()=>open('physics',law.value);
    const [,coefficient,...qs]=laws[id];
    const target=field('Solve for','0',qs.map(([name],i)=>[i,name]));
    const fields=qs.map(([name,unit])=>{
      const val=field(name,''),sel=node('select');sel.setAttribute('aria-label',name+' units');
      for(const [label,scale] of Object.entries({[unit]:1,...units[unit]}))sel.add(new Option(label,scale));
      val.parentElement.className='labQuantity';val.after(sel);
      return [val,sel];
    });
    const result=node('output'),use=button('Insert value',()=>insert('('+result.dataset.value+')'));
    body.append(result,use);
    function solve(){
      const i=+target.value;use.disabled=true;
      fields.forEach(([el],j)=>{el.disabled=j===i;if(j===i)el.value='';el.placeholder=j===i?'Unknown':'Enter value';});
      try{
        const vals=fields.map(([el,sel],j)=>{
          if(j===i)return 1;
          if(!el.value.trim())throw Error('Enter the known values.');
          const v=core.evaluate(resolve(el.value),sci.getState())*Number(sel.value);
          if(v<0 && !['ohm','power','capacitor','heat','force'].includes(id))throw Error('Use non-negative magnitudes.');
          return v;
        });
        if(qs.some((q,j)=>j!==i&&q[2]<0&&vals[j]===0))throw Error('A denominator cannot be zero.');
        if(qs[i][2]<0&&vals[0]===0)throw Error('No unique finite solution.');
        const product=vals.slice(1).reduce((p,v,j)=>p*v**qs[j+1][2],coefficient);
        if(!Number.isFinite(product)||i && !product)throw Error('No unique finite solution.');
        const value=(i?(vals[0]/product)**(1/qs[i][2]):product)/Number(fields[i][1].value);
        if(!Number.isFinite(value))throw Error('Check the values and units.');
        result.textContent=qs[i][0]+' = '+format(value)+' '+fields[i][1].selectedOptions[0].text;
        result.dataset.value=value;use.disabled=false;
      }catch(e){result.textContent=e.message;}
    }
    target.onchange=solve;
    for(const [el,sel] of fields){el.oninput=solve;sel.onchange=solve;}
    solve();note('Constants are included. Insert copies the magnitude in the selected unit.');
  }
  function linkFormula(article,id){
    if(laws[id])article.append(button('Solve with this formula',()=>open('physics',id),'formula-launch'));
    if(id==='si-constants')article.append(button('Browse constants',()=>open('constants'),'formula-launch'));
  }
  function bases(){
    const base=field('Input base',10,[[2,'Binary'],[8,'Octal'],[10,'Decimal'],[16,'Hexadecimal']]),input=field('Integer','255');
    const out=node('output');body.append(out);
    function show(){
      try{
        const raw=input.value.trim().toLowerCase(),digits=raw.replace(/^-/,'');
        if(!digits||[...digits].some(c=>!('0123456789abcdef'.slice(0,+base.value)).includes(c)))throw Error();
        const n=BigInt(({2:'0b',8:'0o',10:'',16:'0x'})[base.value]+digits)*(raw.startsWith('-')?-1n:1n);
        out.textContent=[2,8,10,16].map(b=>'Base '+b+'   '+n.toString(b).toUpperCase()).join('\n');
      }catch{out.textContent='Enter a valid integer for this base.';}
    }
    input.oninput=base.onchange=show;show();
  }
  const examples={
    solve:['Equation in x or linear system','x^2-5*x+6=0','Separate equations with semicolons, e.g. x+y=5; x-y=1. Use x, y and z.'],
    diff:['f(x)','x^3*sin(x)'],integrate:['f(x)','x^2+sin(x)'],
    area:['f(x)','sin(x)','Numerical integration over a smooth interval.','Lower bound','0','Upper bound','pi'],
    slope:['f(x)','x^3','','At x','2'],limit:['f(x)','sin(x)/x','Two-sided limit.','As x approaches','0'],
    ode:['dy/dx','y','First-order initial value problem · fourth-order Runge–Kutta.','Initial x, y','0, 1','Target x','1'],
    complex:['Expression','exp(i*pi/4)','Use i, exp, abs, arg, conj, re or im.'],
    polar:['Magnitude','2','','Angle in radians','pi/4'],
    matrix:['Expression','det([1,2;3,4])','Separate rows with semicolons. Try inv, transpose, norm, dot or cross.'],
    stats:['Values','2, 3, 5, 7, 11','Separate values with commas or spaces.'],
    binomial:['Trials','10','','Success probability','0.5','Number of successes','3'],
    units:['Quantity expression','5 km / (20 min) to m/s','Include units and use “to” for conversion.'],
    exact:['Expression','sqrt(3)/2','Symbolic simplification. Use pi for π and explicit multiplication.']
  };
  // Convert nested degree-mode trig functions before sending them to the CAS.
  function radians(s) {
    const stack=[];
    return s.replace(/\b(a?sin|a?cos|a?tan)\(|[()]/g,(token,fn)=>{
      if(token===')')return stack.pop()||')';
      if(!fn){stack.push(')');return '(';}
      if(fn.startsWith('a')){stack.push(')*180/pi)');return '('+token;}
      stack.push(')*pi/180)');return token+'(';
    });
  }
  function solver(mode,item){
    const [label,example,hint,first,a,second,b]=examples[mode],state=sci.getState();
    const last=item||(!state.expression && sci.history()[0]);
    let initial=example;
    if(mode==='exact'){
      initial=normal(item?(item.resolved||item.expression):state.expression||last?.resolved||last?.expression||example);
      if(!item && state.expression)try{initial=normal(resolve(state.expression)).replace(/ans/gi,'('+state.ans+')');}catch{}
      if((last?.angle||state.angle)==='deg')initial=radians(initial);
      initial=initial.replace(/\blog\(/g,'log10(');
    }
    const expr=field(label,initial),left=first&&field(first,a),right=second&&field(second,b);
    if(hint)note(hint);
    if(mode==='matrix'){
      const examples=grid();
      for(const [title,v] of [['Inverse','inv([1,2;3,4])'],['Multiply','[1,2;3,4]*[5;6]'],['Dot product','dot([1,2,3],[4,5,6])'],['Cross product','cross([1,0,0],[0,1,0])']])
        examples.append(button(title,()=>{expr.value=v;run();}));
    }
    if(!['stats','units','binomial'].includes(mode))note('Angles in radians. Use * for multiplication, ^ for powers and log for natural logarithms.');
    const submit=button('Calculate',run,'labPrimary'),out=node('output'),mathLine=node('div',null,'labMath');
    body.append(submit,mathLine,out);const actions=grid();
    function clear(){stop();actions.replaceChildren();mathLine.replaceChildren();out.textContent='';}
    function run(){
      clear();out.textContent='Calculating…';
      const w=worker=new Worker('assets/calc-lab-worker.js?v=20261212-lab1');
      function fail(msg){stop();out.textContent=msg;}
      timeout=setTimeout(()=>fail('Time limit reached. Try a simpler expression.'),6500);
      w.onerror=()=>fail('Could not load the maths tools. Update the offline copy.');
      w.onmessage=({data})=>{
        if(w!==worker)return;
        stop();if(data.error){out.textContent=data.error;return;}
        if(data.tex)typeset(mathLine,data.tex,'');
        out.textContent=data.text;
        actions.append(button('Copy',e=>copy(e.currentTarget,data.text)));
        if(data.tex)actions.append(button('Copy LaTeX',e=>copy(e.currentTarget,data.tex)));
        if(Number.isFinite(data.value))actions.append(button('Insert value',()=>insert('('+data.value+')')));
      };
      w.postMessage({mode,expr:expr.value,a:left?.value,b:right?.value});
    }
    for(const el of [expr,left,right].filter(Boolean)){el.oninput=clear;el.onkeydown=e=>{if(e.key==='Enter')run();};}
    if(mode==='exact')run();
  }
  function plot(){
    const expr=field('f(x) · radians','sin(x)'),canvas=node('canvas'),out=node('output');
    canvas.width=960;canvas.height=640;canvas.setAttribute('aria-label','Function plot');
    let cx=0,cy=0,range=12,start,fn;
    const g=canvas.getContext('2d');
    function draw(trace){
      g.fillStyle='#e4efe8';g.fillRect(0,0,960,640);
      const scale=960/range,x0=480-cx*scale,y0=320+cy*scale,step=10**Math.floor(Math.log10(range/3));
      const line=(x,y,u,v,colour,w)=>{g.strokeStyle=colour;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();};
      for(let x=x0%(step*scale);x<960;x+=step*scale)line(x,0,x,640,'#c3d5cd',2);
      for(let y=y0%(step*scale);y<640;y+=step*scale)line(0,y,960,y,'#c3d5cd',2);
      line(0,y0,960,y0,'#536e62',3);line(x0,0,x0,640,'#536e62',3);
      g.font='22px system-ui';g.fillStyle='#25433a';
      const tick=v=>Number(v.toPrecision(4)).toString();
      for(let x=x0%(step*scale);x<940;x+=step*scale){
        if(x>=5 && Math.abs(x-x0)>1)g.fillText(tick((x-x0)/scale),x+4,Math.min(630,Math.max(24,y0+25)));
      }
      for(let y=y0%(step*scale);y<635;y+=step*scale){
        if(y>=22 && Math.abs(y-y0)>1)g.fillText(tick((y0-y)/scale),Math.min(890,Math.max(6,x0+6)),y-4);
      }
      if(!fn)return;
      let prev;
      const val=x=>fn({x:(x-x0)/scale,angle:'rad'});
      for(let x=0;x<=960;x++){
        try{const y=y0-val(x)*scale;if(Math.abs(prev-y)<480)line(x-1,prev,x,y,'#6634a4',5);prev=y;}catch{prev=undefined;}
      }
      out.textContent='Centre ('+format(cx)+', '+format(cy)+') · Grid '+format(step);
      if(trace!=null){
        line(trace,0,trace,640,'#b14619',3);
        try{out.textContent='x = '+format((trace-x0)/scale)+'   y = '+format(val(trace));}catch{out.textContent='Undefined';}
      }
    }
    expr.oninput=()=>{try{fn=core.compile(expr.value,{variables:['x']});draw();}catch(e){fn=null;draw();out.textContent=e.message;}};
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,cx,cy];};
    canvas.onpointermove=e=>{
      if(!start)return;
      cx=start[2]-(e.clientX-start[0])*range/canvas.clientWidth;
      cy=start[3]+(e.clientY-start[1])*range/canvas.clientWidth;draw();
    };
    canvas.onpointerup=e=>{if(start && Math.hypot(e.clientX-start[0],e.clientY-start[1])<5)draw(e.offsetX*960/canvas.clientWidth);start=null;};
    canvas.onpointercancel=()=>start=null;
    body.append(canvas,out);
    const row=grid();row.append(button('− Zoom out',()=>{range=Math.min(1e8,range*2);draw();}),button('+ Zoom in',()=>{range=Math.max(1e-8,range/2);draw();}),button('Reset view',()=>{cx=cy=0;range=12;draw();}));
    note('Drag to pan or tap to trace. Each grid square uses the same scale on both axes.');expr.oninput();
  }
  const controls=$('scientificControls'),keys=controls.querySelector('.scientific-function-keys');
  const alt=node('div',null,'scientific-function-keys labAlt');alt.hidden=true;keys.after(alt);
  const defaultKeys=['history','variables','constants','physics','exact','graph','solve','diff','integrate','area','limit','complex','matrix','stats','units','bases','display','tools'];
  function loadKeys(){
    try{
      const ids=JSON.parse(localStorage.getItem('gregle-science-keys'));
      if(Array.isArray(ids)&&ids.length===18&&ids.every(id=>id==='tools'||Object.hasOwn(names,id)))return ids;
    }catch{}
    return defaultKeys.slice();
  }
  function drawKeys(){
    alt.replaceChildren();
    for(const id of loadKeys()){
      const label={history:'Hist',variables:'A–Z',constants:'Const',physics:'Phys',exact:'Exact',graph:'Plot',solve:'Solve',diff:'d/dx',integrate:'∫',area:'∫ₐᵇ',limit:'lim',complex:'ℂ',matrix:'Mat',stats:'Stats',units:'Units',bases:'Base',display:'View',tools:'Tools',editor:'Edit',algebra:'CAS',sheets:'Sheet',precision:'Prec',graphs:'3D',vectors:'∇',geometry:'Metric',analysis:'Adv',models:'Lab',custom:'Keys',slope:'Slope',ode:'ODE',polar:'r∠θ',binomial:'Binom'}[id];
      const el=button(label||names[id].slice(0,5),()=>open(id));el.setAttribute('aria-label',names[id]||'Scientific tools');alt.append(el);
    }
  }
  drawKeys();
  const shiftKey=$('scientificShift');
  const shifted=()=>shiftKey.getAttribute('aria-pressed')==='true';
  function syncSwitcher(){
    const label=keys.hidden?'‹ Keys':shifted()?'Keypad':'Tools';
    const action=keys.hidden?'Show main keypad':shifted()?'Show tools keypad':'Tools';
    switcher.textContent=label;
    switcher.setAttribute('aria-label',action);
    switcher.title=action;
  }
  function swap(){
    keys.hidden=!keys.hidden;
    alt.hidden=!keys.hidden;
    syncSwitcher();
  }
  // Read Shift on the key itself, before the keypad consumes the one-shot modifier.
  const switcher=button('Tools',()=>keys.hidden||shifted()?swap():open(),'labSwitch');
  $('scientificMenuOpen').before(switcher);
  new MutationObserver(syncSwitcher).observe(shiftKey,{attributes:true,attributeFilter:['aria-pressed']});
  syncSwitcher();
  function swipe(el,fn){
    let start;
    el.addEventListener('touchstart',e=>{
      const p=e.touches[0];start=e.touches.length===1?[p.clientX,p.clientY,el.scrollTop]:null;
    },{passive:true});
    el.addEventListener('touchend',e=>{
      if(!start||!active())return;
      const p=e.changedTouches[0],dx=p.clientX-start[0],dy=p.clientY-start[1];
      if(fn(dx,dy,start[2])&&e.cancelable)e.preventDefault();start=null;
    },{passive:false});
    el.addEventListener('touchcancel',()=>start=null);
  }
  for(const el of [keys,alt])swipe(el,(x,y)=>{if(Math.abs(x)>50&&Math.abs(x)>1.5*Math.abs(y)){swap();return true;}});
  swipe($('homeTranscript'),(x,y,top)=>{
    if(x< -55&&Math.abs(x)>Math.abs(y)*1.6){sci.insert('','backspace');return true;}
    if(top<=0&&y>65&&y>Math.abs(x)*1.6){open('history');return true;}
  });
  let hold,repeat,blocked,origin;
  function cancel(){clearTimeout(hold);clearInterval(repeat);origin=null;}
  controls.addEventListener('pointerdown',e=>{
    cancel();blocked=null;
    const el=e.target.closest('button');
    if(!el||!active()||!e.isPrimary)return;
    origin=[e.clientX,e.clientY];
    const action=el.dataset.scientificAction;
    if(action==='backspace'||(el.dataset.shiftLabel&&action!=='clear')||['copy','recall','menu'].includes(action)){
      hold=setTimeout(()=>{
        blocked=el;
        if(action==='backspace'){
          const erase=()=>{if(entry.value)sci.insert('','backspace');else cancel();};
          repeat=setInterval(erase,90);erase();
        }else if(action==='copy'||action==='recall')open('history');
        else if(action==='menu')open();
        else {
          open();$('labTitle').textContent='Choose function';body.replaceChildren();
          const choices=grid();
          for(const [label,value] of [[el.dataset.primaryLabel,el.dataset.primaryInsert],[el.dataset.shiftLabel,el.dataset.shiftInsert]]){
            if(value!=null)choices.append(button(label,()=>{close();sci.insert(value);}));
          }
        }
      },460);
    }
  });
  controls.addEventListener('click',e=>{
    if(blocked&&e.target.closest('button')===blocked){e.preventDefault();e.stopImmediatePropagation();blocked=null;}
  },true);
  window.addEventListener('pointermove',e=>{if(origin&&Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>14)cancel();});
  for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,cancel);
  document.addEventListener('keydown',e=>{
    if(!active()||dialog.open||$('scientificMenu').open||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z')return;
    e.preventDefault();e.shiftKey?forward():back();
  });
  window.GregleLab={resolve,decorate,update,linkFormula,beforeResult,forget};
  let loaded=false;
  function initialise(){
    if(loaded||!active())return;
    loaded=true;
    for(const file of ['math-15.3.0','katex-0.19.1']){
      const script=node('script');script.src='assets/calc-libs/'+file+'.js';
      script.onload=()=>{if(active()){sci.renderHistory();update();}};
      document.head.append(script);
    }
    update();
  }
  new MutationObserver(initialise).observe(page,{attributes:true,attributeFilter:['class']});
  initialise();
})();
