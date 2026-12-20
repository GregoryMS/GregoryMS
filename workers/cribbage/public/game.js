// Card IDs are suit * 13 + rank, with aces low.
export const suits = ['♠','♥','♣','♦']
export const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']
export const rank = c => c % 13
export const suit = c => Math.floor(c/13)
export const label = c => ranks[rank(c)]+suits[suit(c)]
export const value = c => Math.min(rank(c)+1,10)
export const total = cards => cards.reduce((s,c)=>s+value(c),0)
export const deck = () => Array.from({length:52},(_,i)=>i)
const sum = lines => lines.reduce((n,[,points])=>n+points,0)

export function count(hand, cut, crib=false) {
  const cards = [...hand,cut], freq = Array(13).fill(0)
  const ways = [1,...Array(15).fill(0)]
  for (const c of cards) {
    freq[rank(c)]++
    for(let i=15;i>=value(c);i--) ways[i]+=ways[i-value(c)]
  }
  const lines=[]
  if(ways[15]) lines.push([ways[15]===1?'Fifteen':ways[15]+' fifteens',ways[15]*2])
  const pairs = freq.reduce((s,n)=>s+n*(n-1)/2,0)
  if(pairs) lines.push([pairs===1?'Pair':pairs+' pairs',pairs*2])
  let length=0, mult=1
  for(const n of [...freq,0]){
    if(n){ length++; mult*=n }
    else {
      if(length>=3) lines.push([(mult>1?mult+' runs':'Run')+' of '+length,mult*length])
      length=0; mult=1
    }
  }
  if(hand.every(c=>suit(c)===suit(hand[0]))){
    if(suit(cut)===suit(hand[0])) lines.push(['Flush',5])
    else if(!crib) lines.push(['Flush',4])
  }
  if(hand.some(c=>rank(c)===10&&suit(c)===suit(cut))) lines.push(['Nobs',1])
  return {lines,points:sum(lines)}
}

export function peg(pile){
  const lines=[], n=total(pile)
  if(n===15||n===31) lines.push([String(n),2])
  let same=1
  while(same<pile.length && rank(pile.at(-same-1))===rank(pile.at(-1))) same++
  if(same>1) lines.push([['','','Pair','Three of a kind','Four of a kind'][same],same*(same-1)])
  for(let i=pile.length;i>=3;i--){
    const r=pile.slice(-i).map(rank)
    if(new Set(r).size===i && Math.max(...r)-Math.min(...r)===i-1){
      lines.push(['Run of '+i,i]); break
    }
  }
  return {lines,points:sum(lines)}
}

function shuffled(){
  const cards=deck(), u=new Uint32Array(1)
  for(let i=51;i>0;i--){
    do {crypto.getRandomValues(u)} while(u[0]>=Math.floor(2**32/(i+1))*(i+1))
    const j=u[0]%(i+1)
    ;[cards[i],cards[j]]=[cards[j],cards[i]]
  }
  return cards
}
function deal(g){
  const cards=shuffled()
  const hands=[cards.slice(0,6),cards.slice(6,12)].map(h=>h.sort((a,b)=>rank(a)-rank(b)))
  Object.assign(g,{round:g.round+1,dealer:1-g.dealer,phase:'discard',hands,cut:cards[12],
    crib:[],left:[[],[]],pile:[],turn:g.dealer,ready:[false,false],show:0,passed:null,counting:false})
  log(g,g.dealer,'Deal '+g.round)
}
export function start(goal=121){
  const g={round:0,goal,dealer:shuffled()[0]%2,scores:[0,0],back:[0,0],log:[],rev:0}
  deal(g)
  return g
}
function log(g,p,text,points=0){
  g.log.unshift({p,text,points})
  g.log.length=Math.min(g.log.length,120)
}
function award(g,p,text,points){
  log(g,p,text,points)
  if(points){
    g.back[p]=g.scores[p]
    g.scores[p]=Math.min(g.goal,g.scores[p]+points)
    if(g.scores[p]===g.goal){g.phase='over';g.winner=p}
  }
}
export const legal = (g,p) => g.left[p].filter(c=>total(g.pile)+value(c)<=31)
export function showing(g){
  const p=g.show===0?1-g.dealer:g.dealer, crib=g.show===2
  const cards=crib?g.crib:g.hands[p]
  return {p,crib,cards,...count(cards,g.cut,crib)}
}
function showNext(g){
  g.counting=true;g.phase='count';g.ready=[false,false]
  const s=showing(g)
  award(g,s.p,s.crib?'Crib':'Hand',s.points)
}
function playCard(g,p,c){
  g.left[p].splice(g.left[p].indexOf(c),1)
  g.pile.push(c)
  const {points,lines}=peg(g.pile), n=total(g.pile)
  award(g,p,label(c)+' → '+n+lines.filter(([k])=>k!==String(n)).map(([k])=>' · '+k).join(''),points)
  if(g.phase==='over') return
  if(legal(g,1-p).length){g.turn=1-p;return}
  if(n<31 && g.left[1-p].length && g.passed!==1-p){
    log(g,1-p,'Go');g.passed=1-p
  }
  if(legal(g,p).length){g.turn=p;return}
  const done=!g.left[0].length&&!g.left[1].length
  if(n!==31) award(g,p,done?'Last card':'Go · last card',1)
  if(g.phase==='over') return
  if(done){showNext(g);return}
  g.pile=[];g.passed=null
  g.turn=g.left[1-p].length?1-p:p
}
// Invalid moves leave the entire game unchanged. The server assigns the seat.
export function move(g,p,a){
  if(g.phase==='discard' && a.type==='discard'){
    const h=g.hands[p], d=a.cards
    if(h.length!==6||!Array.isArray(d)||d.length!==2||d[0]===d[1]||!d.every(c=>h.includes(c))) return false
    g.crib.push(...d)
    g.hands[p]=h.filter(c=>!d.includes(c))
    if(g.crib.length===4){
      g.left=g.hands.map(h=>[...h]);g.phase='peg'
      log(g,g.dealer,'Starter · '+label(g.cut))
      if(rank(g.cut)===10) award(g,g.dealer,'His heels',2)
    }
  } else if(g.phase==='peg' && g.turn===p && a.type==='play' && legal(g,p).includes(a.card)){
    playCard(g,p,a.card)
  } else if(g.phase==='count' && !g.ready[p] && a.type==='next'){
    g.ready[p]=true
    if(g.ready.every(Boolean)){
      if(++g.show===3) deal(g)
      else showNext(g)
    }
  } else return false
  g.rev++
  return true
}

export function view(g,p){
  const {goal,round,scores,back,log,turn,phase,dealer,ready,winner,rev,show}=g
  const counting=phase==='count'||phase==='over'
  return {goal,round,scores,back,log,turn,phase,dealer,ready,winner,rev,show,me:p,
    hand:phase==='discard'?g.hands[p]:g.left[p],
    theirCount:(phase==='discard'?g.hands:g.left)[1-p].length,
    cut:phase==='discard'?null:g.cut,pile:g.pile,
    shown:counting&&g.counting?showing(g):null}
}

export function computer(g){
  if(g.phase==='count') return {type:'next'}
  if(g.phase==='peg'){
    const utility=c=>peg([...g.pile,c]).points*10 - ([5,21].includes(total(g.pile)+value(c))?3:0) + value(c)/11
    return {type:'play',card:legal(g,1).sort((a,b)=>utility(b)-utility(a))[0]}
  }
  const h=g.hands[1], cuts=deck().filter(c=>!h.includes(c))
  let best=-Infinity, cards
  for(let i=0;i<5;i++) for(let j=i+1;j<6;j++){
    const d=[h[i],h[j]], keep=h.filter(c=>!d.includes(c))
    const cribValue=(rank(d[0])===rank(d[1])||total(d)===15?2:0)+
      d.filter(c=>value(c)===5).length*1.6+(Math.abs(rank(d[0])-rank(d[1]))===1?0.6:0)
    const score=cuts.reduce((s,c)=>s+count(keep,c).points,0)/cuts.length+(g.dealer?1:-1)*cribValue
    if(score>best){best=score;cards=d}
  }
  return {type:'discard',cards}
}
