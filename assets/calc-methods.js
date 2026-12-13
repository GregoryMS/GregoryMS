'use strict';
const finite=v=>Number.isFinite(v)?v:fail('Expected a finite real value. Check the domain and units.');
const fmt=v=>math.format(v,{precision:11});
const list=s=>s.split(',').map(v=>finite(numericTree(v,new Map()).evaluate()));
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max?n:fail('Enter a whole number from '+min+' to '+max+'.');
const axis=['x','y','z'];
function evaluator(source,names=axis){
  const scope=new Map(names.map(n=>[n,0]));
  const code=numericTree(source,scope).compile();
  return (...values)=>{names.forEach((v,i)=>scope.set(v,values[i]));return finite(code.evaluate(scope));};
}
function series(expr,a,b){
  importScripts('calc-libs/algebra-2.1.0.js');
  const [centre,degree,pole=0]=list(a);
  integer(degree,0,12);integer(pole,0,6);
  const shift='(x-('+centre+'))';
  let current=simple('('+check(expr)+')*'+shift+'^'+pole),factorial=1;
  const terms=[],steps=[];
  for(let i=0;i<=degree+pole;i++){
    if(i) {current=diff(current,'x');factorial*=i;}
    const c=simple('subst(('+current+'),x,('+centre+'))/'+factorial);
    if(/NaN|undefined|infinity|Infinity|subst|limit|\bx\b/.test(c))fail('Not analytic after removing the specified pole.');
    if(c!=='0'){
      terms.push('('+c+')*'+shift+'^('+(i-pole)+')');
      steps.push('a['+(i-pole)+'] = '+c);
    }
  }
  const answer=cas(terms.join('+')||'0');
  return {text:answer.toString()+'\n\n'+steps.join('\n'),tex:answer.toTeX?.()};
}
function integrateBox(expr,a){
  const bounds=a.split(';').map(list);
  if(bounds.length<2||bounds.length>3||bounds.some(p=>p.length!==2))fail('Specify two or three bound pairs.');
  const fn=evaluator(expr,axis.slice(0,bounds.length));
  function estimate(n){
    const x=[];
    function pass(j){
      if(j===bounds.length)return fn(...x);
      const [l,r]=bounds[j],h=(r-l)/n;
      let sum=0;
      for(let i=0;i<=n;i++){x[j]=l+h*i;sum+=(i===0||i===n?1:i%2?4:2)*pass(j+1);}
      return sum*h/3;
    }
    return pass(0);
  }
  let last=estimate(8);
  for(let n of [16,32,64]){
    const next=estimate(n);
    if(Math.abs(next-last)<1e-7*Math.max(1,Math.abs(next)))return 'Integral ≈ '+fmt(next);
    last=next;
  }
  fail('No convergence. Try a smaller smooth region.');
}
function improper(expr,a){
  const fn=evaluator(expr,['x']),edges=a.toLowerCase().split(',').map(s=>s.trim()==='inf'?Infinity:s.trim()==='-inf'?-Infinity:list(s)[0]);
  const [l,r]=edges;
  if(edges.length!==2||!(l<r))fail('Use increasing bounds, e.g. 0,inf.');
  // Tanh–sinh on finite intervals and exponential double-exponential maps on infinite intervals.
  function estimate(h){
    let sum=0,tail=0;
    for(let k=-Math.floor(3.1/h);k<=Math.floor(3.1/h);k++){
      const t=k*h,u=Math.PI/2*Math.sinh(t),du=Math.PI/2*Math.cosh(t);
      let x,w;
      if(isFinite(l)&&isFinite(r)){x=l+(r-l)/(1+Math.exp(-2*u));w=(r-l)*du/(2*Math.cosh(u)**2);}
      else if(isFinite(l)){x=l+Math.exp(u);w=du*Math.exp(u);}
      else if(isFinite(r)){x=r-Math.exp(u);w=du*Math.exp(u);}
      else{x=Math.sinh(u);w=du*Math.cosh(u);}
      if(x===l||x===r)continue;
      const term=fn(x)*w;
      if(Math.abs(t)>2.9)tail+=Math.abs(term)*h;
      sum+=term*h;
    }
    if(tail>1e-5*Math.max(1,Math.abs(sum)))fail('Tail has not converged.');
    return finite(sum);
  }
  const m=estimate(.025),v=estimate(.0125);
  if(Math.abs(m-v)>1e-6*Math.max(1,Math.abs(v)))fail('No numerical convergence.');
  return 'Integral ≈ '+fmt(v);
}
function odeSystem(expr,a,b,second){
  const [x0,...initial]=list(a),end=list(b)[0],parts=second?['z',expr]:expr.split(';');
  if(initial.length!==2||parts.length!==2)fail('Supply x₀, y₀, z₀ and two rates.');
  const functions=parts.map(s=>evaluator(s)),rate=(x,state)=>functions.map(f=>f(x,...state));
  function solve(n){
    let y=initial,h=(end-x0)/n;
    for(let i=0;i<n;i++){
      const x=x0+h*i,add=(k,w)=>y.map((v,j)=>v+w*h*k[j]);
      const k=rate(x,y),l=rate(x+h/2,add(k,.5)),m=rate(x+h/2,add(l,.5)),p=rate(x+h,add(m,1));
      y=y.map((v,j)=>finite(v+h*(k[j]+2*l[j]+2*m[j]+p[j])/6));
    }
    return y;
  }
  const low=solve(512),v=solve(1024);
  if(v.some((x,i)=>Math.abs(x-low[i])>1e-7*Math.max(1,Math.abs(x))))fail('Reduce the integration interval.');
  return 'y('+end+') ≈ '+fmt(v[0])+'\n'+(second?'y′':'z')+'('+end+') ≈ '+fmt(v[1]);
}
function linear(op,expr,a){
  const A=expr.split(';').map(list),rows=A.length,cols=A[0].length;
  if(rows>8||cols>9||A.some(r=>r.length!==cols))fail('Use a rectangular matrix of up to 8 × 9.');
  if(op==='rref'){
    const steps=[];
    for(let i=0,j=0;i<rows&&j<cols;j++){
      let p=i;
      for(let k=i+1;k<rows;k++)if(Math.abs(A[k][j])>Math.abs(A[p][j]))p=k;
      if(Math.abs(A[p][j])<1e-12)continue;
      if(p!==i){[A[i],A[p]]=[A[p],A[i]];steps.push('R'+(i+1)+' ↔ R'+(p+1));}
      const pivot=A[i][j];A[i]=A[i].map(v=>v/pivot);
      if(pivot!==1)steps.push('R'+(i+1)+' ÷ '+fmt(pivot));
      for(let k=0;k<rows;k++)if(k!==i&&Math.abs(A[k][j])>1e-12){
        const scale=A[k][j];A[k]=A[k].map((v,l)=>v-scale*A[i][l]);
        steps.push('R'+(k+1)+' − ('+fmt(scale)+') R'+(i+1));
      }
      i++;
    }
    return A.map(row=>fmt(row)).join('\n')+'\n\n'+steps.join('\n');
  }
  if(rows!==cols)fail('Use a square matrix.');
  const {values,eigenvectors}=math.eigs(A);
  const P=math.transpose(eigenvectors.map(x=>x.vector));
  let result='Eigenvalues '+fmt(values)+'\n'+eigenvectors.map(v=>'λ = '+fmt(v.value)+'   v = '+fmt(v.vector)).join('\n');
  if(eigenvectors.length===rows&&math.abs(math.det(P))>1e-12){
    result+='\n\nA = P D P⁻¹\nP = '+fmt(P)+'\nD = '+fmt(math.diag(eigenvectors.map(v=>v.value)))+'\nP⁻¹ = '+fmt(math.inv(P));
  }else result+='\nNo independent eigenbasis found.';
  return result;
}
function fourier(op,expr,a){
  if(op==='fft'){
    const x=list(expr),fs=list(a)[0],n=x.length;
    if(n<2||n>256||(n&(n-1))||fs<=0)fail('Use 2, 4, 8, …, 256 samples and a positive sampling rate.');
    return math.fft(x).slice(0,n/2+1).map((z,i)=>fmt(i*fs/n)+' Hz · '+fmt(z)+'   amplitude '+fmt(math.abs(z)*(i&&i<n/2?2:1)/n)).join('\n');
  }
  const [T,count]=list(a),f=evaluator(expr,['x']);integer(count,1,32);
  if(!(T>0))fail('Use a positive period.');
  const samples=Array.from({length:2048},(_,i)=>f(T*i/2048));
  const terms=[];
  for(let k=0;k<=count;k++){
    let c=0,s=0;
    samples.forEach((v,i)=>{const t=2*Math.PI*k*i/2048;c+=v*Math.cos(t);s+=v*Math.sin(t);});
    c*=2/2048;s*=2/2048;
    if(!k)terms.push(Math.abs(c)<1e-13?'0':fmt(c/2));
    else for(const [v,name] of [[c,'cos'],[s,'sin']])if(Math.abs(v)>1e-10)terms.push(fmt(v)+' '+name+'('+fmt(2*Math.PI*k/T)+' x)');
  }
  return 'f(x) ≈ '+terms.join(' + ').replaceAll('+ -','− ');
}
function quantum(op,expr,a){
  const parse=s=>numericTree(s,new Map()).evaluate();
  const A=parse(expr),B=a&&parse(a),dot=(u,v)=>math.dot(u,v);
  if(op==='commute')return '[A, B] = '+fmt(math.subtract(math.multiply(A,B),math.multiply(B,A)));
  if(op==='braket')return '⟨u|v⟩ = '+fmt(dot(A,B));
  const norm=math.norm(A);
  if(!norm)fail('The zero vector cannot be normalised.');
  const ket=math.divide(A,norm);
  return 'Normalised |ψ⟩ = '+fmt(ket)+(B?'\nA|ψ⟩ = '+fmt(math.multiply(B,ket))+'\n⟨A⟩ = '+fmt(dot(ket,math.multiply(B,ket))):'');
}
function physicsTool(op,expr,a,b){
  const c=299792458,G=6.67430e-11,hbar=1.0545718176461565e-34,eV=1.602176634e-19;
  const nums=list(expr),[u,v,w,q]=nums;
  if(op==='lorentz'){
    if(nums.length!==4||Math.abs(u)>=1||q<0)fail('Enter β, Δt, Δx and rest mass with |β| < 1.');
    const g=1/Math.sqrt(1-u*u),s=(c*v)**2-w*w,tau=a?list(a)[0]:1;
    if(tau<0)fail('Enter a non-negative proper time.');
    return 'γ = '+fmt(g)+'\nΔt′ = '+fmt(g*(v-u*w/c))+' s\nΔx′ = '+fmt(g*(w-u*c*v))+' m\ns² = '+fmt(s)+' m² ('+(s>0?'timelike':s<0?'spacelike':'null')+')\np = '+fmt(g*q*u*c)+' kg·m/s\nE = '+fmt(g*q*c*c)+' J\nTime dilation · γΔτ = '+fmt(g*tau)+' s';
  }
  if(op==='orbit'){
    if(nums.length!==3||u<=0||v<=0||w<0||w>=1)fail('Use M > 0, a > 0 and 0 ≤ e < 1.');
    const mu=G*u,r=v*(1-w),R=v*(1+w);
    return 'Period = '+fmt(2*Math.PI*Math.sqrt(v**3/mu))+' s\nPeriapsis = '+fmt(r)+' m\nApoapsis = '+fmt(R)+' m\nPeriapsis speed = '+fmt(Math.sqrt(mu*(2/r-1/v)))+' m/s\nApoapsis speed = '+fmt(Math.sqrt(mu*(2/R-1/v)))+' m/s\nEscape speed at periapsis = '+fmt(Math.sqrt(2*mu/r))+' m/s';
  }
  if(op==='natural'){
    if(nums.length!==1)fail('Enter one quantity.');
    const [scale,unit]=({kg:[c*c/eV,'eV'],J:[1/eV,'eV'],m:[eV/(hbar*c),'eV⁻¹'],s:[eV/hbar,'eV⁻¹']})[a];
    return b==='si'?fmt(u/scale)+' '+a:fmt(u*scale)+' '+unit;
  }
}
function uncertainty(expr,a,b){
  const x=list(a),sig=list(b);
  if(x.length>3||sig.length!==x.length||sig.some(s=>s<0))fail('Match each input with a non-negative standard uncertainty.');
  const f=evaluator(expr,axis.slice(0,x.length));
  const terms=x.map((v,i)=>{
    const h=Math.cbrt(Number.EPSILON)*(Math.abs(v)||1),l=x.slice(),r=x.slice();
    l[i]-=h;r[i]+=h;return (f(...r)-f(...l))*sig[i]/(2*h);
  });
  return fmt(f(...x))+' ± '+fmt(Math.hypot(...terms))+'\nSigned contributions: '+fmt(terms);
}
function methods({op,expr,a,b}){
  const s=clean(expr);
  importScripts('calc-libs/math-15.3.0.js');
  if(op==='series')return series(s,a,b);
  let text;
  if(op==='wave')text=wavefunction(s,a);
  else if(op==='derivation')text=derivativeSteps(s);
  else if(op==='steps')text=polynomialSteps(s);
  else if(op==='box')text=integrateBox(s,a);
  else if(op==='improper')text=improper(s,a);
  else if(op==='second'||op==='coupled')text=odeSystem(s,a,b,op==='second');
  else if(op==='eigen'||op==='rref')text=linear(op,s,a);
  else if(op==='fft'||op==='fourier')text=fourier(op,s,a);
  else if(op==='quantum'||op==='braket'||op==='commute')text=quantum(op,s,a);
  else if(op==='uncertainty')text=uncertainty(s,a,b);
  else text=physicsTool(op,s,a,b);
  if(!text||/NaN|Infinity/.test(text))fail('Check the input and units.');
  return {text};
}
function polynomialSteps(expr){
  const [a,b,c]=list(expr);
  if(!Number.isFinite(c))fail('Enter coefficients a, b, c.');
  const eq='('+a+')x² + ('+b+')x + ('+c+') = 0\n';
  if(!a){
    if(!b)return eq+(c?'Contradiction. No solution.':'Identity. Every x is a solution.');
    return eq+'1. Subtract c from both sides.\n'+b+'x = '+(-c)+'\n2. Divide by '+b+'.\nx = '+fmt(-c/b);
  }
  const D=b*b-4*a*c,r=math.sqrt(D);
  return eq+'1. Find the discriminant.\nD = b² − 4ac = '+fmt(D)+'\n2. Substitute into the quadratic formula.\nx = ('+(-b)+' ± √('+fmt(D)+')) / '+fmt(2*a)+'\n3. Evaluate both signs.\nx₁ = '+fmt(math.divide(math.add(-b,r),2*a))+'\nx₂ = '+fmt(math.divide(math.subtract(-b,r),2*a));
}
function wavefunction(expr,a) {
  const [l,r]=list(a);
  if(!(r>l))fail('Enter increasing, finite bounds.');
  const scope=new Map([['x',0]]),code=numericTree(expr,scope).compile();
  function integrate(n){
    const dx=(r-l)/n;let sum=0;
    for(let j=0;j<=n;j++){
      scope.set('x',l+j*dx);
      sum+=(j===0||j===n?1:j%2?4:2)*math.abs(code.evaluate(scope))**2;
    }
    return finite(dx*sum/3);
  }
  const coarse=integrate(512),v=integrate(1024);
  if(v<=0||Math.abs(v-coarse)>1e-7*v)fail('Require a non-zero, convergent norm over this interval.');
  return '∫ |ψ|² dx ≈ '+fmt(v)+'\nNormalised ψ(x) ≈ '+fmt(1/Math.sqrt(v))+' × ('+expr+')';
}
function derivativeSteps(s){
  const tree=numericTree(s,new Map([['x',0]])),steps=[];
  function visit(n){
    if(n.isParenthesisNode)return visit(n.content);
    if(n.isSymbolNode||n.isConstantNode)return;
    for(const arg of n.args||[])visit(arg);
    const rule=n.isFunctionNode?'Chain rule for '+n.name:({'+':'Sum rule','-':'Difference or sign rule','*':'Product rule','/':'Quotient rule','^':'Power and chain rules'})[n.op];
    if(!rule||n.op==='^'&&n.args[1].filter(t=>t.name==='x').length)fail('Use sums, products, quotients, constant powers or standard functions.');
    steps.push(rule+'\nd/dx ('+n.toString()+') = '+math.derivative(n,'x').toString());
  }
  visit(tree);
  return ['Differentiate with respect to x. Constants have derivative 0 and d/dx (x) = 1.',...steps,'Result: '+math.derivative(tree,'x').toString()].join('\n\n');
}
