import test from 'node:test'
import assert from 'node:assert/strict'
import {replay,result,play} from './rules.js'
import {ChessRoom} from './dist/worker.js'
import {DatabaseSync} from 'node:sqlite'
const game=moves=>replay(moves.split(' '))
test('castling, promotion and en passant',()=>{
  assert.equal(game('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1').get('f1').type,'r')
  assert.equal(game('a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2 b7a8n').get('a8').type,'n')
  assert.equal(game('e2e4 a7a6 e4e5 d7d5 e5d6').get('d5'),undefined)
  assert.throws(()=>play(replay([]),'e2e5'))
})
test('mate and repetition after restoring',()=>{
  assert.equal(result(game('f2f3 e7e5 g2g4 d8h4')),'Black wins by checkmate')
  assert.equal(result(game('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')),'Draw by repetition')
})
test('room seats, move validation, restart, expiry and resignation',async()=>{
  const db=new DatabaseSync(':memory:')
  const ctx={getWebSockets:()=>[],storage:{setAlarm(){},deleteAll(){db.exec('DELETE FROM room')},sql:{exec:(sql,...a)=>{
    const rows=db.prepare(sql).all(...a)
    return {toArray:()=>rows}
  }}}}
  let room=new ChessRoom(ctx)
  const [a,b,c]=Array.from({length:3},()=>crypto.randomUUID())
  const call=(key,action,move,ply=0)=>room.fetch(new Request('https://room/ABCDEFGH2345',{method:'POST',body:JSON.stringify({key,action,move,ply})}))
  assert.equal((await call(a,'create')).status,200)
  assert.equal((await call(a,'move','e2e4')).status,409)
  const data=await (await call(b,'join')).json()
  assert.equal(data.me,'b');assert(!JSON.stringify(data).includes(a))
  assert.equal((await call(c,'join')).status,403)
  assert.equal((await call(b,'move','e7e5')).status,409)
  assert.equal((await call(a,'move','e2e6')).status,422)
  assert.equal((await call(a,'move','e2e4')).status,200)
  room=new ChessRoom(ctx)
  assert.equal((await call(b,'move','e7e5')).status,409)
  assert.deepEqual((await (await call(b,'move','e7e5',1)).json()).moves,['e2e4','e7e5'])
  assert.equal((await (await call(b,'resign',null,2)).json()).end,'White wins by resignation')
  assert.equal((await call(a,'move','g1f3',2)).status,409)
  room.state.expiry=1;await room.alarm()
  assert.equal((await call(a,'read')).status,404)
})

import {newClock,remaining,switchClock,freeze,flag,formatTime} from './clock.js'
test('a clock charges only the moving side, adds increments, pauses and stops',()=>{
  assert.equal(newClock('off'),null)
  assert.equal(newClock('not-a-preset'),null)
  const c=newClock('3+2',1000)
  assert.equal(remaining(c,'w','w',11000),170000)
  assert.equal(remaining(c,'b','w',11000),180000)
  switchClock(c,'w',11000,false)
  assert.equal(c.w,172000)
  freeze(c,'b',18000)
  assert.equal(remaining(c,'b','b',60000),173000)
  c.at=60000
  switchClock(c,'b',61000,true)
  assert.equal(c.at,null)
  assert.equal(c.b,174000)
  assert.equal(formatTime(9980),'10.0')
  assert.equal(formatTime(0),'00:00')
  assert.equal(formatTime(61000),'01:01')
})
test('time expires at the deadline, and a bare king cannot win on time',()=>{
  const state={clock:newClock('1+0',10)}
  const g=replay([])
  assert.equal(flag(state,g,60009),false)
  assert.equal(flag(state,g,60010),true)
  assert.equal(state.end,'Black wins on time')
  assert.equal(state.clock.w,0)
  g.load('8/8/8/8/8/2k5/8/K6R w - - 0 1')
  const draw={clock:newClock('1+0',0)}
  assert.equal(flag(draw,g,60000),true)
  assert.match(draw.end,/^Draw/)
})
test('online clocks wait for a second seat, reject late moves and persist the result',async()=>{
  const db=new DatabaseSync(':memory:')
  const ctx={getWebSockets:()=>[],storage:{setAlarm(){},sql:{exec:(sql,...a)=>{
    const rows=db.prepare(sql).all(...a)
    return {toArray:()=>rows}
  }}}}
  let room=new ChessRoom(ctx)
  const [a,b]=[crypto.randomUUID(),crypto.randomUUID()]
  const request=async(key,action,extra={})=>(await room.fetch(new Request('https://room/ABCDEFGH2345',{
    method:'POST',body:JSON.stringify({action,key,...extra})
  }))).json()
  assert.equal((await request(a,'create',{control:'3+2'})).clock.at,null)
  assert.ok((await request(b,'join',{control:'off'})).clock.at)
  const first=await request(a,'move',{ply:0,move:'e2e4',clock:{b:1}})
  assert.equal(first.clock.b,180000)
  assert.equal(first.clock.inc,2000)
  room.state.clock.at-=180001
  const late=await request(b,'move',{ply:1,move:'e7e5'})
  assert.equal(late.end,'White wins on time')
  assert.deepEqual(late.moves,['e2e4'])
  room=new ChessRoom(ctx)
  assert.equal((await request(a,'read')).clock.b,0)
  assert.equal((await request(b,'read')).end,late.end)
})
