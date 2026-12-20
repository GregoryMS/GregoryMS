import assert from 'node:assert/strict'
import {start,count,peg,move,view,legal,computer,total,showing} from './public/game.js'
assert.equal(count([4,17,30,49],43).points,29)
assert.equal(count([4,17,30,43],10).points,28)
assert.equal(count([0,1,2,3],18).points,10)
assert.equal(count([0,1,2,3],18,true).points,6)
assert.equal(count([0,1,2,3],5,true).points,11)
assert.equal(count([0,13,1,14],28).points,16)
assert.equal(peg([1,3,2]).points,3)
assert.equal(peg([2,3,1,0]).points,4)
assert.equal(peg([4,17,30]).points,8)
assert.equal(peg([4,17,30,43]).points,12)
assert.equal(peg([9,22,35,0]).points,2)
for(let i=0;i<100;i++){
  const g=start(i%2?61:121)
  assert(!move(g,0,{type:'discard',cards:[g.hands[0][0],g.hands[0][0]]}))
  assert.equal(view(g,1).cut,null)
  assert(!('hands' in view(g,1)))
  while(g.phase!=='over'){
    assert(g.rev<1000)
    if(g.phase==='discard'){
      assert.equal(new Set([...g.hands.flat(),g.cut]).size,13)
      assert(move(g,1,computer(g)))
      assert(move(g,0,{type:'discard',cards:g.hands[0].slice(0,2)}))
      assert.equal(g.turn,1-g.dealer)
    } else if(g.phase==='peg'){
      assert(total(g.pile)<31)
      assert(!move(g,1-g.turn,{type:'play',card:g.left[g.turn][0]}))
      assert(move(g,g.turn,g.turn?computer(g):{type:'play',card:legal(g,0)[0]}))
    } else {
      assert.equal(g.phase,'count')
      assert.equal(showing(g).cards.length,4)
      assert(move(g,0,{type:'next'}))
      assert(!move(g,0,{type:'next'}))
      assert(move(g,1,computer(g)))
    }
  }
  assert.equal(g.scores[g.winner],g.goal)
}
console.log('Scoring cases and 100 complete games passed.')
