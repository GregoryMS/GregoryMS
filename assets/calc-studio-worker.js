'use strict';
// Each job runs in a disposable worker. Precision and CAS state never leak to the keypad.
const fail=message=>{throw Error(message);};
const clean=s=>s.trim().replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-').replaceAll('π','pi').replace(/\bln\(/g,'log(');
const allowed=new Set('sin cos tan asin acos atan sqrt cbrt exp log log10 abs sinh cosh tanh floor ceil round sign factorial det inv transpose dot cross norm mean sum'.split(' '));
function numericTree(s,scope) {
  const tree=math.parse(clean(s));
  tree.traverse(n=>{
    if(n.isConstantNode && (typeof n.value==='number'||math.isBigNumber(n.value))||n.isParenthesisNode||n.isArrayNode)return;
    if(n.isOperatorNode&&['+','-','*','/','^','!','%'].includes(n.op))return;
    if(n.isFunctionNode&&(allowed.has(n.name)||typeof scope.get(n.name)==='function'))return;
    if(n.isSymbolNode&&(allowed.has(n.name)||scope.has(n.name)||['pi','e','i'].includes(n.name)))return;
    fail('Check names and operators. Define variables before using them.');
  });
  return tree;
}
function worksheet(source,digits){
  importScripts('calc-libs/math-15.3.0.js');
  if(![30,50,100,200].includes(digits))fail('Choose a precision.');
  math.config({number:'BigNumber',precision:digits+16});
  const scope=new Map(),rows=[];
  for(const [i,line] of source.split('\n').entries()){
    const s=line.trim();if(!s)continue;
    if(s.startsWith('#')){rows.push(s.slice(1).trim());continue;}
    try{
      if(s.length>500||i>100)fail('Keep each calculation under 500 characters and use up to 100 lines.');
      const match=s.match(/^([A-Za-z]\w*)(?:\(([A-Za-z]\w*)\))?\s*=\s*(.+)$/);
      const [,name,arg,expr]=match||[null,null,null,s];
      const local=new Map(scope);
      if(name && (allowed.has(name)||['pi','i','e','ans'].includes(name)||name in Object.prototype))fail('Choose another variable name.');
      if(arg)local.set(arg,0);
      const code=numericTree(expr,local).compile();
      if(arg){
        scope.set(name,value=>{const vars=new Map(local);vars.set(arg,value);return code.evaluate(vars);});
        rows.push(s);continue;
      }
      const result=code.evaluate(scope);
      if(typeof result==='function')fail('Provide function arguments.');
      const text=math.format(result,{precision:digits,lowerExp:-12,upperExp:digits});
      if(/NaN|Infinity/.test(text))fail('Undefined or outside the supported range.');
      if(name)scope.set(name,result);
      scope.set('ans',result);rows.push((name||s)+' = '+text);
    }catch(e){fail('Line '+(i+1)+' · '+e.message);}
  }
  if(!rows.length)fail('Enter a calculation.');
  return {text:rows.join('\n\n')};
}
function check(s) {
  if(!s||s.length>500||!/^[A-Za-z0-9+*/^().!\s-]+$/.test(s))fail('Use explicit multiplication (*) and powers (^).');
  for(const [name] of s.matchAll(/[a-zA-Z]+/g))
    if(name.length>1&&name!=='pi'&&!allowed.has(name))fail('Use single letters for variables and * to multiply.');
  return s;
}
const cas=s=>nerdamer(s);
const simple=s=>cas('simplify('+s+')').toString();
const diff=(s,v)=>cas('diff(('+s+'),'+v+')').toString();
const total=terms=>terms.map(t=>'('+t+')').join('+')||'0';
function geometry(op,source,vars){
  const fields=source.split(';').map(s=>check(s.trim())),n=vars.length;
  const map=fn=>vars.map((v,i)=>fn(i,v));
  const d=(v,i)=>diff(v,vars[i]);
  const jac=fields.map(s=>map(i=>d(s,i)));
  const matrix=rows=>rows.map(row=>'[ '+row.join(' ,  ')+' ]').join('\n');
  if(op==='jacobian')return matrix(jac);
  if(op==='partial')return vars.reduce(diff,fields[0]);
  if(op==='gradient')return matrix(jac.slice(0,1));
  if(op==='hessian')return matrix(jac[0].map(s=>map(i=>d(s,i))));
  if(n!==fields.length)fail('Enter one component per coordinate.');
  if(op==='divergence')return simple(total(map(i=>jac[i][i])));
  if(op==='curl'){
    if(n!==3)fail('Curl needs three coordinates.');
    return matrix([map(i=>simple('('+jac[(i+2)%3][(i+1)%3]+')-('+jac[(i+1)%3][(i+2)%3]+')'))]);
  }
  // Diagonal metric, arbitrary signature. Γ^i_jk and the coordinate-basis Ricci contraction.
  if(fields.some(s=>simple(s)==='0'))fail('The metric is singular.');
  const gamma=map(i=>map(j=>map(k=>{
    const terms=[];
    if(i===k)terms.push(jac[i][j]);
    if(i===j)terms.push(jac[i][k]);
    if(j===k)terms.push('-('+jac[j][i]+')');
    return terms.length?simple('('+total(terms)+')/(2*('+fields[i]+'))'):'0';
  })));
  const lines=[];
  gamma.forEach((slice,i)=>slice.forEach((row,j)=>row.forEach((value,k)=>{
    if(j<=k&&value!=='0')lines.push('Γ^'+vars[i]+'_{'+vars[j]+vars[k]+'} = '+value);
  })));
  if(op==='connection')return lines.join('\n')||'All coefficients vanish.';
  if(op==='kretschmann'){
    const contractions=[];
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++)for(let l=k+1;l<n;l++){
      const terms=[d(gamma[i][l][j],k),'-('+d(gamma[i][k][j],l)+')'];
      for(let m=0;m<n;m++){
        terms.push('('+gamma[i][k][m]+')*('+gamma[m][l][j]+')','-('+gamma[i][l][m]+')*('+gamma[m][k][j]+')');
      }
      const value=simple(total(terms));
      if(value!=='0')contractions.push(simple('2*('+value+')^2*('+fields[i]+')/(('+fields[j]+')*('+fields[k]+')*('+fields[l]+'))'));
    }
    return 'K = '+cas('factor('+simple(total(contractions))+')').toString();
  }
  const ricci=map(i=>map(j=>{
    const terms=[];
    for(let k=0;k<n;k++){
      terms.push(d(gamma[k][i][j],k),'-('+d(gamma[k][i][k],j)+')');
      for(let l=0;l<n;l++){
        function product(a,b,sign){if(a!=='0'&&b!=='0')terms.push(sign+'('+a+')*('+b+')');}
        product(gamma[k][i][j],gamma[l][k][l],'');
        product(gamma[l][i][k],gamma[k][j][l],'-');
      }
    }
    return simple(total(terms));
  }));
  const scalar=simple(total(map(i=>'('+ricci[i][i]+')/('+fields[i]+')')));
  return 'Ricci tensor\n'+matrix(ricci)+'\n\nScalar curvature R = '+scalar;
}
function compute(job){
  const {op,expr,variable='x',digits=50}=job;
  if(job.methods){importScripts("calc-methods.js?v=20261212-studio1");return methods(job);}
  if(op==='precision'||op==='sheet')return worksheet(expr,digits);
  importScripts('calc-libs/algebra-2.1.0.js');
  let s=clean(expr);
  if(op==='latex'){
    if(!s||s.length>700)fail('Enter a shorter expression.');
    const value=nerdamer.convertFromLaTeX(s);
    return {text:value.toString(),tex:value.toTeX?.()};
  }
  const vars=variable.replace(/\s/g,'').split(',');
  if(vars.length>4||vars.some(v=>!/^([a-zA-Z])$/.test(v)||['e','i'].includes(v)))fail('Use up to four single-letter coordinates. e and i are reserved.');
  if(op==='rearrange'){
    const sides=s.split('=');
    if(sides.length!==2||vars.length!==1)fail('Enter an equation and one target variable.');
    sides.forEach(check);
    const roots=cas('solve('+s+','+vars[0]+')').elements;
    if(!Array.isArray(roots)||!roots.length)fail('No isolated solution found.');
    const values=job.values?.trim();
    let extra='';
    if(values){
      const replacements=values.split(',').map(entry=>{
        const [v,x]=entry.trim().split('=').map(t=>t.trim());
        if(!/^[A-Za-z]$/.test(v)||!x||!Number.isFinite(Number(x))||vars.includes(v))fail('Enter known values like m=2, c=3.');
        return [v,x];
      });
      extra='\n\nSubstitution\n'+roots.map(root=>{
        let value=root.toString();
        for(const [v,x] of replacements)value=cas('subst(('+value+'),'+v+',('+x+'))').toString();
        return vars[0]+' = '+value;
      }).join('\n');
    }
    return {text:roots.map(r=>vars[0]+' = '+r).join('\n')+extra,tex:roots.map(r=>vars[0]+'='+r.toTeX()).join('\\quad ')};
  }
  if(['simplify','expand','factor'].includes(op)){
    const answer=cas(op+'('+check(s)+')');
    return {text:answer.toString(),tex:answer.toTeX?.()};
  }
  if(op!=='partial'&&new Set(vars).size!==vars.length)fail('Coordinates must be distinct.');
  return {text:geometry(op,s,vars)};
}
self.onmessage=({data})=>{
  try{self.postMessage(compute(data));}catch(e){self.postMessage({error:String(e.message||e).slice(0,180)});}
};
