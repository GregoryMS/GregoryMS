(() => {
  'use strict';
  const menus={
    algebra:{simplify:'Simplify',expand:'Expand',factor:'Factor',rearrange:'Solve for a variable',steps:'Linear & quadratic steps',derivation:'Differentiation steps'},
    vectors:{gradient:'Gradient',partial:'Partial derivatives',divergence:'Divergence',curl:'Curl',jacobian:'Jacobian',hessian:'Hessian'},
    geometry:{connection:'Christoffel symbols',ricci:'Ricci tensor & scalar',kretschmann:'Kretschmann scalar'},
    analysis:{series:'Taylor, Maclaurin & Laurent',box:'Double & triple integrals',improper:'Improper integral',second:'Second-order ODE',coupled:'Coupled ODEs',eigen:'Eigenvectors & diagonalisation',rref:'Row reduction with steps',fourier:'Fourier series',fft:'Fourier transform & spectrum'},
    models:{lorentz:'Special relativity',metric:'General relativity',quantum:'Quantum states & operators',wave:'Normalise wavefunction',braket:'Bra-ket inner product',commute:'Operator commutator',orbit:'Keplerian orbit',uncertainty:'Uncertainty propagation',natural:'Natural units'}
  };
  const examples={
    simplify:['Expression','(x^2-1)/(x-1)'],expand:['Expression','(x+y)^3'],factor:['Expression','x^2-9'],
    rearrange:['Equation','E=m*c^2','Solve for','m'],
    derivation:['f(x)','sin(x^2)*x'],
    wave:['ψ(x)','sin(x)','Interval','0,pi',null,null,'Numerical normalisation over a finite interval. Use i for complex amplitudes.'],
    steps:['Coefficients a, b, c','1,-5,6',null,null,null,null,'ax² + bx + c = 0. Set a to zero for a linear equation.'],
    gradient:['Scalar field','x^2+y^2+z^2','Coordinates','x,y,z'],
    partial:['Function','x^2*y^3','Differentiate in order','x,y'],
    divergence:['Vector components','x^2;y^2;z^2','Coordinates','x,y,z'],
    curl:['Vector components','-y;x;0','Coordinates','x,y,z'],
    jacobian:['Functions','x*y;x^2+y^2','Coordinates','x,y'],
    hessian:['Function','x^2+x*y+y^2','Coordinates','x,y'],
    series:['f(x)','sin(x)','Centre, highest power, pole order','0,7,0',null,null,'Set the pole order to zero for Taylor series. For a Laurent series about a finite pole, try exp(x)/x^2 with 0,3,2.'],
    box:['Integrand','x*y','Bounds for x, y and optional z','0,1;0,1',null,null,'Separate each pair with a semicolon. Numerical Simpson integration over a rectangular domain.'],
    improper:['f(x)','exp(-x)','Lower, upper','0,inf',null,null,'Numerical double-exponential quadrature. Use -inf or inf. Split at interior singularities. Check convergence independently.'],
    second:['y″ = f(x,y,z) where z = y′','-y','Initial x, y, y′','0,1,0','Target x','pi','Fourth-order Runge–Kutta for non-stiff problems.'],
    coupled:['dy/dx and dz/dx','z;-y','Initial x, y, z','0,1,0','Target x','pi/2','Separate the two rates with a semicolon. Fourth-order Runge–Kutta.'],
    eigen:['Square matrix','2,1;1,2'],rref:['Matrix or augmented matrix','1,2,5;3,4,11'],
    fourier:['Periodic f(x)','sin(x)+0.5*cos(3*x)','Period, harmonics','2*pi,5',null,null,'Numerical coefficients from 2,048 uniformly spaced samples.'],
    fft:['Real samples','0,1,0,-1,0,1,0,-1','Sampling rate (Hz)','8',null,null,'Use a power of two up to 256. Shows the DFT and one-sided amplitude spectrum.'],
    lorentz:['β, Δt (s), Δx (m), rest mass (kg)','0.8,1,0,1','Proper time for dilation (s)','1',null,null,'Boost along x at β = v/c. Metric signature (+ − − −). Momentum and energy use the boost speed.'],
    quantum:['State vector |ψ⟩','[1,i]','Operator A (optional)','[1,0;0,-1]',null,null,'Finite basis. Normalises the amplitudes and computes A|ψ⟩ and its expectation.'],
    braket:['Ket u (conjugated for the bra)','[1,i]','Ket v','[1,-i]'],
    commute:['Matrix A','[0,1;1,0]','Matrix B','[0,-i;i,0]'],
    orbit:['Central mass (kg), semi-major axis (m), e','5.9722e24,7000000,0.01',null,null,null,null,'Newtonian elliptical orbit with negligible satellite mass. Distances are from the centre.'],
    uncertainty:['f(x,y,z)','x*y','Input values','2,3','Standard uncertainties','0.1,0.2','First-order numerical propagation for independent inputs.'],
    natural:['Quantity','1',null,null,null,null,'Set ℏ = c = 1. Energy and mass use eV, time and length use reciprocal eV.'],
    precision:['Expression','sqrt(2)']
  };
  let worker,timeout,generation=0,cleanup;
  const scripts=new Map();
  function load(path){
    if(!scripts.has(path))scripts.set(path,new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=path;script.onload=resolve;
      script.onerror=()=>{scripts.delete(path);reject(Error('Update the offline copy to load this tool.'));};
      document.head.append(script);
    }));
    return scripts.get(path);
  }
  function cancel(){worker?.terminate();worker=null;clearTimeout(timeout);}
  function stop(){generation++;cancel();cleanup?.();cleanup=null;}
  function start(mode,ui){
    const {body,dialog,node,field,button,grid,note,copy,open,typeset,insert,sci}=ui;
    const gen=generation,alive=()=>gen===generation&&dialog.open;
    const options=o=>Object.entries(o);
    function area(title,text,rows=6){
      const label=node('label',title),el=node('textarea');el.value=text;el.rows=rows;el.autocapitalize='off';el.autocomplete='off';el.spellcheck=false;
      el.maxLength=12000;label.append(el);body.append(label);return el;
    }
    function action(label,handler){const el=button(label,handler,'labPrimary');body.append(el);return el;}
    function resultPanel(){
      const mathLine=node('div',null,'labMath'),out=node('output'),actions=node('div',null,'labActions');
      body.append(mathLine,out,actions);
      function clear(){cancel();mathLine.replaceChildren();out.textContent='';actions.replaceChildren();}
      function run(job){
        clear();out.textContent='Calculating…';
        const w=worker=new Worker('assets/calc-studio-worker.js?v=20261212-studio1');
        function error(msg){if(w===worker){cancel();out.textContent=msg;}}
        timeout=setTimeout(()=>error('Time limit reached. Try a smaller problem.'),10000);
        w.onerror=()=>error('Unable to load the maths engine. Check the offline copy.');
        w.onmessage=({data})=>{
          if(!alive()||w!==worker)return;
          if(data.error){error(data.error);return;}
          cancel();out.textContent=data.text;
          if(data.tex)typeset(mathLine,data.tex,'');
          actions.append(button('Copy',e=>copy(e.currentTarget,data.text)));
          if(data.tex)actions.append(button('Copy LaTeX',e=>copy(e.currentTarget,data.tex)));
          if(job.op==='latex'||job.op==='simplify'||job.op==='factor'||job.op==='expand'){
            try{ui.core.evaluate(data.text,sci.getState());actions.append(button('Insert',()=>insert('('+data.text+')')));}catch{}
          }
          if(job.op==='fft'){
            const spectrum=data.text.split('\n').map(s=>Number(s.split(' amplitude ')[1]));
            const chart=node('canvas');chart.width=900;chart.height=300;chart.setAttribute('aria-label','Amplitude against frequency in hertz');
            const g=chart.getContext('2d'),max=Math.max(...spectrum)||1;
            g.fillStyle='#deebe4';g.fillRect(0,0,900,300);g.fillStyle='#594397';
            const width=854/spectrum.length;
            spectrum.forEach((v,i)=>g.fillRect(23+i*width,254-v/max*226,width*.85,v/max*226));
            g.font='23px system-ui';g.fillText('0 Hz',18,286);g.textAlign='right';g.fillText(data.text.split('\n').at(-1).split(' ·')[0],875,286);
            mathLine.append(chart);
          }
        };
        w.postMessage(job);
      }
      return {run,clear,out};
    }
    function digits(){return field('Significant figures',50,[30,50,100,200].map(n=>[n,String(n)]));}
    function form(op){
      cancel();while(body.children.length>(menus[mode]?1:0))body.lastChild.remove();
      if(op==='metric'){action('Open metric tensors',()=>open('geometry'));return;}
      let preset;
      if(mode==='geometry'){
        preset=field('Diagonal metric','sphere',options({sphere:'Unit sphere',polar:'Plane in polar coordinates',flat:'Minkowski spacetime',black:'Schwarzschild · G = c = 1',custom:'Custom'}));
      }
      const [title,example,la,va,lb,vb,hint]=examples[op]||['Diagonal entries','1;sin(x)^2','Coordinates','x,y'];
      const expr=field(title,example);
      let a=la&&field(la,va),b=lb&&field(lb,vb);
      if(op==='natural'){
        a=field('SI unit','kg',options({kg:'kg',m:'m',s:'s',J:'J'}));b=field('Convert to','natural',options({natural:'Natural units',si:'SI'}));
      }
      if(preset){
        preset.onchange=()=>{
          [expr.value,a.value]=({sphere:['1;sin(x)^2','x,y'],polar:['1;r^2','r,t'],flat:['-1;1;1;1','t,x,y,z'],black:['-(1-2*M/r);1/(1-2*M/r);r^2;r^2*sin(u)^2','t,r,u,v'],custom:['','']})[preset.value];panel.clear();
        };
        note('Separate entries with semicolons. One to four coordinates, one letter each. For Schwarzschild, u = θ and v = φ. Symmetric lower index pairs appear once.');
      }
      if(op==='rearrange'){
        b=field('Known values (optional)','');b.placeholder='E=18, c=3';
        const key='gregle-formulas-v1';
        let saved=[];
        try{saved=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
        const list=field('Personal formulas','',[]),msg=node('p');
        function refresh(){
          list.replaceChildren(new Option('Choose a formula',''));
          saved.forEach((s,i)=>list.add(new Option(s.expr+' → '+s.target,i)));
        }
        refresh();
        list.onchange=()=>{
          if(list.value==='')return;
          const row=saved[+list.value];expr.value=row.expr;a.value=row.target;b.value='';panel.clear();
        };
        function store(){
          try{localStorage.setItem(key,JSON.stringify(saved));msg.textContent='Saved on this device.';refresh();}
          catch{msg.textContent='Unable to store formulas.';}
        }
        grid().append(button('Save formula',()=>{
          if(!expr.value.includes('=')||!/^[A-Za-z]$/.test(a.value)){msg.textContent='Enter an equation and target letter.';return;}
          if(!saved.some(s=>s.expr===expr.value&&s.target===a.value))saved.push({expr:expr.value,target:a.value});
          store();
        }),button('Remove selected',()=>{if(list.value!==''){saved.splice(+list.value,1);store();}}));
        body.append(msg);
      }
      const prec=mode==='precision'&&digits();
      if(hint)note(hint);
      if(mode==='algebra'&&op!=='steps')note('Use single-letter symbols and * for multiplication. Check restrictions on denominators and parameters in the original expression.');
      if(mode==='vectors')note('Cartesian coordinates. Separate vector components with semicolons and coordinates with commas.');
      if(['eigen','rref'].includes(op))note('Use commas between entries and semicolons between rows. Up to eight rows.');
      if(mode==='precision')note('Enter the original expression to preserve precision. Use pi, sqrt, log and radians. Complex operations may use standard precision.');
      const run=()=>panel.run({op,expr:expr.value,variable:mode==='geometry'||mode==='vectors'||op==='rearrange'?a.value:'x',a:a?.value,b:b?.value,digits:prec?+prec.value:50,values:op==='rearrange'?b.value:'',methods:mode==='analysis'||mode==='models'||op==='steps'||op==='derivation'});
      action('Calculate',run);const panel=resultPanel();
      for(const el of [expr,a,b,prec].filter(Boolean)){el.oninput=panel.clear;el.onkeydown=e=>{if(e.key==='Enter')run();};}
    }
    function sheets(){
      const key='gregle-worksheets-v1';
      let book;
      try{book=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
      if(!Array.isArray(book))book=[];
      const picker=field('Worksheet','',[]),name=field('Title',''),text=area('Calculations and notes','',7);
      const prec=digits(),status=node('p');body.append(status);
      let sheet;
      function save(){
        sheet.title=name.value;sheet.source=text.value;sheet.precision=+prec.value;
        picker.selectedOptions[0].text=sheet.title||'Untitled';
        try{localStorage.setItem(key,JSON.stringify(book));status.textContent='Saved on this device.';}
        catch{status.textContent='Storage unavailable. Copy this worksheet before closing.';}
      }
      function select(index){
        panel.clear();sheet=book[index];picker.replaceChildren();
        book.forEach((s,i)=>picker.add(new Option(s.title||'Untitled',i)));
        picker.value=index;name.value=sheet.title;text.value=sheet.source;prec.value=sheet.precision;status.textContent='';
      }
      function create(source='',title=''){
        book.push({title,source,precision:50});select(book.length-1);save();
      }
      const buttons=grid();
      buttons.append(button('New sheet',()=>create()),button('Duplicate',()=>create(text.value,name.value+' copy')),button('Copy source',e=>copy(e.currentTarget,text.value)),button('Delete',()=>{
        if(!confirm('Delete this worksheet from this device?'))return;
        book.splice(+picker.value,1);
        if(!book.length)create();else{select(0);save();}
      }));
      picker.onchange=()=>select(+picker.value);
      action('Run worksheet',()=>panel.run({op:'sheet',expr:text.value,digits:+prec.value}));
      const panel=resultPanel();
      if(!book.length)create('# Area of a circle\nr = 3\narea(x) = pi*x^2\narea(r)','Circle example');else select(0);
      for(const el of [name,text,prec])el.oninput=()=>{save();panel.clear();};
      note('One expression per line. Use # for notes, ans for the previous value and f(x) = … for reusable functions. Angles use radians.');
    }
    async function editor(){
      body.append(node('p','Loading equation editor…'));
      await load('assets/calc-libs/editor/mathlive.min.js');
      if(!alive())return;
      MathfieldElement.fontsDirectory=new URL('assets/calc-libs/editor/fonts',document.baseURI).href;
      MathfieldElement.soundsDirectory=null;
      body.replaceChildren();
      const mf=node('math-field');mf.mathVirtualKeyboardPolicy='manual';mf.setAttribute('aria-label','Visual equation');
      mf.setAttribute('math-virtual-keyboard-policy','manual');mf.setAttribute('smart-fence','true');
      body.append(mf);
      const keys=node('div',null,'editKeys');body.append(keys);
      const enter=s=>{mf.focus();if(s.startsWith(':'))mf.executeCommand(s.slice(1));else mf.insert(s,{selectionMode:'placeholder',format:'latex'});sync();};
      const templates=[
        ['a/b','\\frac{#@}{#?}'],['√','\\sqrt{#@}'],['xⁿ','{#@}^{#?}'],['∫','\\int_{#?}^{#?}#?\\,dx'],['2×2','\\begin{bmatrix}#?&#?\\\\#?&#?\\end{bmatrix}'],
        ['7','7'],['8','8'],['9','9'],['÷','\\div'],['⌫',':deleteBackward'],
        ['4','4'],['5','5'],['6','6'],['×','\\times'],['π','\\pi'],
        ['1','1'],['2','2'],['3','3'],['−','-'],['x','x'],
        ['0','0'],['.','.'],['=','='],['+','+'],['( )','\\left(#?\\right)'],
        ['sin','\\sin(#?)'],['cos','\\cos(#?)'],['←',':moveToPreviousChar'],['→',':moveToNextChar'],['Next',':moveToNextPlaceholder']
      ];
      for(const [label,value] of templates){const k=button(label,()=>enter(value));k.onpointerdown=e=>e.preventDefault();keys.append(k);}
      const source=area('LaTeX · paste or edit','',2),row=grid();
      const panel=resultPanel();
      function sync(){if(source.value!==mf.value){source.value=mf.value;panel.clear();}}
      mf.oninput=sync;source.oninput=()=>{mf.value=source.value;panel.clear();};
      row.append(button('Copy LaTeX',e=>copy(e.currentTarget,mf.value)),button('Clear',()=>{mf.value='';sync();}),
        button('Simplify',()=>{
          if(/\\(int|begin|placeholder)|=/.test(mf.value)){panel.out.textContent='Use Simplify for complete scalar expressions only.';return;}
          panel.run({op:'latex',expr:mf.value});
        }),button('Insert on keypad',()=>{
          const value=mf.getValue('ascii-math').replaceAll('⋅','*').replaceAll('**','^');
          try{if(!value)throw Error();ui.core.evaluate(value,sci.getState());insert('('+value+')');}
          catch{panel.out.textContent='Only complete real-number expressions can go on the keypad. Copy LaTeX to keep the full equation.';}
        }));
      note('Tap a placeholder or use Next. Matrices, integrals and equations can be edited and copied as LaTeX.');
    }
    function customise(){
      const ids=ui.loadKeys(),options=Object.entries({...ui.names,tools:'Scientific tools'});
      note('Choose shortcuts for the 18 keys on the alternate keypad. Swipe across the function keys to access it.');
      const status=node('p');
      function save(){try{localStorage.setItem('gregle-science-keys',JSON.stringify(ids));ui.drawKeys();status.textContent='Saved on this device.';}catch{status.textContent='Storage unavailable.';}}
      const slots=ids.map((id,i)=>{
        const el=field('Row '+(1+Math.floor(i/6))+' · Key '+(i%6+1),id,options);
        el.onchange=()=>{ids[i]=el.value;save();};return el;
      });
      body.append(status);action('Restore default keys',()=>{slots.forEach((el,i)=>el.value=ids[i]=ui.defaultKeys[i]);save();});
    }
    if(menus[mode]){
      const list=menus[mode],choose=field('Operation',Object.keys(list)[0],options(list));
      choose.onchange=()=>form(choose.value);form(choose.value);
    }else if(mode==='sheets')sheets();
    else if(mode==='custom')customise();
    else if(mode==='precision')form(mode);
    else {
      const job=mode==='editor'?editor():load('assets/calc-plots.js?v=20261212-studio1').then(()=>{if(alive())cleanup=window.GreglePlots(ui);});
      job.catch(e=>{if(alive())note(e.message);});
    }
  }
  window.GregleStudio={start,stop};
})();
