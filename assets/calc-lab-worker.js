'use strict';
// Only expression trees with known arithmetic operations enter the numerical engine.
importScripts('calc-libs/math-15.3.0.js');
const functions = new Set('sin cos tan asin acos atan sqrt cbrt exp log log10 abs sign round ceil floor conj re im arg complex det inv transpose dot cross norm mean median std variance sum min max combinations permutations factorial'.split(' '));
function parse(text,units=false) {
  if (!text || text.length>300) throw Error('Enter up to 300 characters.');
  const tree=math.parse(text);
  tree.traverse(node=>{
    if (node.isConstantNode && typeof node.value==='number' || node.isParenthesisNode || node.isArrayNode) return;
    if (node.isOperatorNode && ['+','-','*','/','^','!','%','.*','./','to','in'].includes(node.op)) return;
    if (node.isSymbolNode && (functions.has(node.name)||['x','y','z','pi','e','i'].includes(node.name)||units && math.Unit.isValuelessUnit(node.name))) return;
    if (node.isFunctionNode && functions.has(node.name)) return;
    throw Error('Use numbers, supported functions and valid symbols.');
  });
  return tree;
}
function real(v) {
  if (!Number.isFinite(v)) throw Error('A finite real value is required.');
  return v;
}
const fmt=v=>math.format(v,{precision:14});
function number(text) {return real(parse(text).evaluate());}
function numeric(mode,expr,a,b) {
  const code=parse(expr).compile(), f=x=>real(code.evaluate({x}));
  const left=number(a);
  if (mode==='slope') {
    const h=Math.cbrt(Number.EPSILON)*Math.max(1,Math.abs(left)), v=f(left);
    const l=(v-f(left-h))/h,r=(f(left+h)-v)/h;
    if (Math.abs(l-r)>0.001*Math.max(1,Math.abs(l),Math.abs(r))) throw Error('The one-sided slopes disagree.');
    return real((l+r)/2);
  }
  const right=number(b);
  function simpson(n) {
    const h=(right-left)/n;
    let total=f(left)+f(right);
    for(let i=1;i<n;i++) total+=(i%2?4:2)*f(left+i*h);
    return real(total*h/3);
  }
  let last=simpson(64);
  for(let n=128;n<=8192;n*=2) {
    const next=simpson(n);
    if(Math.abs(next-last)<1e-10*Math.max(1,Math.abs(next)))return next;
    last=next;
  }
  throw Error('No convergence. Check the interval for singularities.');
}
function symbolic(mode,expr,a) {
  if(!self.nerdamer)importScripts('calc-libs/algebra-2.1.0.js');
  const parts=expr.split(';').map(s=>s.trim());
  if(parts.length>3 || parts.some(s=>!s || s.split('=').length>2))throw Error('Use one equation or up to three linear equations.');
  for(const line of parts)for(const side of line.split('=')){
    if(!/^[\dA-Za-z+*/^().\s-]+$/.test(side))throw Error('Use ordinary arithmetic in x, y or z.');
    parse(side);
  }
  if(mode==='solve' && parts.length>1) {
    const result=nerdamer.solveEquations(parts).toString();
    return {text:result.replace(/=>/g,'=').replace(/[{}\[\]]/g,'')||'No unique solution found.'};
  }
  if(parts.length>1 || mode!=='solve' && expr.includes('='))throw Error('Enter one expression in x.');
  if(mode==='limit'){number(a);if(!/^[0-9+*/^(). pi-]+$/.test(a))throw Error('Use a numerical limit point.');}
  const query={solve:'solve('+expr+',x)',diff:'diff('+expr+',x)',integrate:'integrate('+expr+',x)',limit:'limit('+expr+',x,'+a+')',exact:expr}[mode];
  const answer=nerdamer(query), raw=answer.toString();
  if(/(?:limit|integrate|solve|diff)\(/.test(raw)||raw==='{}'||raw.length>1600)throw Error('No closed form found. Try a simpler expression.');
  const suffix=mode==='integrate'?' + C':'';
  return {text:raw+suffix,tex:answer.toTeX ? answer.toTeX()+suffix : ''};
}
function run({mode,expr,a,b}) {
  expr=expr.trim().replaceAll('π','pi').replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-').replaceAll('√','sqrt').replace(/\bln\(/g,'log(');
  if(['solve','diff','integrate','limit','exact'].includes(mode))return symbolic(mode,expr,a);
  if(['area','slope'].includes(mode)){
    const value=numeric(mode,expr,a,b);
    return {text:'≈ '+fmt(value),value};
  }
  if(mode==='ode') {
    const eq=parse(expr).compile(), f=(x,y)=>real(eq.evaluate({x,y}));
    const [start,initial]=a.split(',').map(number), end=number(b);
    real(initial);
    function rk(n) {
      const h=(end-start)/n;
      let y=initial;
      for(let i=0;i<n;i++){
        const x=start+i*h,k=f(x,y),l=f(x+h/2,y+h*k/2),m=f(x+h/2,y+h*l/2),p=f(x+h,y+h*m);
        y=real(y+h*(k+2*l+2*m+p)/6);
      }
      return y;
    }
    const value=rk(512);
    if(Math.abs(value-rk(256))>1e-7*Math.max(1,Math.abs(value)))throw Error('No convergence. Try a shorter interval.');
    return {text:'y('+end+') ≈ '+fmt(value),value};
  }
  if(mode==='stats') {
    const values=expr.split(/[,\s]+/).map(number);
    return {text:'n = '+values.length+'\nMean = '+fmt(math.mean(values))+'\nMedian = '+fmt(math.median(values))+'\nPopulation σ = '+fmt(math.std(values,'uncorrected'))+'\nRange = '+fmt(math.max(values)-math.min(values))};
  }
  if(mode==='binomial'){
    const n=number(expr),p=number(a),k=number(b);
    if(!Number.isInteger(n)||n<0||n>1000||p<0||p>1||!Number.isInteger(k)||k<0||k>n)throw Error('Use 0 ≤ k ≤ n ≤ 1000 and probability from 0 to 1.');
    const value=real(math.combinations(n,k)*p**k*(1-p)**(n-k));
    return {text:'P(X = '+k+') = '+fmt(value),value};
  }
  if(mode==='polar'){
    const r=number(expr),theta=number(a);
    expr='('+r+')*exp(i*('+theta+'))';
  }
  if(mode==='units')expr=expr.replace(/\bmin\b/g,'minute');
  const tree=parse(expr,mode==='units'), result=tree.evaluate();
  let text=fmt(result);
  if(/Infinity|NaN/.test(text))throw Error('Undefined or outside the numerical range.');
  if(mode==='complex'||mode==='polar'){
    const z=math.complex(result),{r,phi}=z.toPolar();
    text=fmt(z)+'\n'+fmt(r)+' ∠ '+fmt(phi)+' rad\n'+fmt(r)+' exp(i × '+fmt(phi)+')';
  }
  return {text,tex:tree.toTex(),value:Number.isFinite(result)?result:null};
}
self.onmessage=({data})=>{
  try {self.postMessage(run(data));}
  catch(error){self.postMessage({error:String(error.message||error).slice(0,180)});}
};
