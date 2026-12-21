import {newClock,flag,freeze,switchClock} from './clock.js'
import {opposite,colour,replay,play,result} from './rules.js'
import files from './assets.js'
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',webmanifest:'application/manifest+json',png:'image/png',txt:'text/plain; charset=utf-8'}
const reply=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store'}})
const fail=(error,status=400)=>reply({error},status)
const lifetime=7*86400000
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>alphabet[v%32]).join('')
const engine='https://unpkg.com/stockfish@17.1.0/src/stockfish-17.1-lite-single-03e3232.wasm'
async function wasm(req,ctx) {
  const key=new Request(new URL(req.url).origin+'/sf17.1.wasm')
  const cache=caches.default
  const hit=await cache.match(key)
  if(hit)return hit
  const source=await fetch(engine,{cf:{cacheEverything:true,cacheTtl:86400}})
  if(!source.ok)return fail('Engine unavailable',503)
  const data=await source.arrayBuffer()
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('')
  if(hash!=='7ca31bedd166148931a1cc84dbd8dd9cf001744e9994caf23a3c6ff4988d7086')return fail('Engine unavailable',503)
  const res=new Response(data,{headers:{'Content-Type':'application/wasm','Cache-Control':'public,max-age=2592000,immutable'}})
  ctx.waitUntil(cache.put(key,res.clone()))
  return res
}
export default {
  async fetch(req,env,ctx) {
    const url=new URL(req.url)
    const path=url.pathname.replace(/^\/chess\//,'/').slice(1)||'index.html'
    if(path.startsWith('api/')){
      if(req.headers.get('Origin')!==url.origin)return fail('Invalid origin',403)
      const create=path==='api/new'
      const room=create?id():path.slice(4)
      if(!/^[A-HJ-NP-Z2-9]{12}$/.test(room))return fail('Check the room code')
      const stub=env.ROOMS.get(env.ROOMS.idFromName(room))
      if(!create&&req.headers.get('Upgrade')==='websocket')return stub.fetch(req)
      if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json')||Number(req.headers.get('Content-Length')??9999)>512)return fail('Bad request')
      const body=await req.json().catch(()=>null)
      if(!body||typeof body.key!=='string'||!/^[-a-f0-9]{36}$/.test(body.key))return fail('Missing player key')
      if(create!==(body.action==='create'))return fail('Bad request')
      return stub.fetch('https://room/'+room,{method:'POST',body:JSON.stringify(body)})
    }
    if(!['GET','HEAD'].includes(req.method))return fail('Method unavailable',405)
    if(path==='sf17.1.wasm')return wasm(req,ctx)
    if(!Object.hasOwn(files,path))return fail('Not found',404)
    const headers={'Content-Type':types[path.split('.').pop()],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; connect-src 'self' wss://chess.gregle.uk wss://gregle.uk; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}
    const data=path.endsWith('.png')?Uint8Array.from(atob(files[path]),c=>c.charCodeAt(0)):files[path]
    return new Response(req.method==='HEAD'?null:data,{headers})
  }
}
export class ChessRoom {
  constructor(ctx){
    this.ctx=ctx
    this.db=ctx.storage.sql
    this.db.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, data TEXT)')
    const row=this.db.exec('SELECT data FROM room WHERE id=1').toArray()[0]
    if(row){this.state=JSON.parse(row.data);this.board=replay(this.state.moves)}
  }
  async alarm(){
    if(this.state?.expiry>Date.now()){await this.ctx.storage.setAlarm(this.state.expiry);return}
    this.state=null
    for(const ws of this.ctx.getWebSockets())ws.close(1000,'Expired')
    await this.ctx.storage.deleteAll()
  }
  webSocketMessage(ws){ws.close(1008,'Receive only')}
  webSocketClose(ws,code){ws.close(code===1000?code:1000)}
  async fetch(req){
    if(req.headers.get('Upgrade')==='websocket'){
      if(!this.state||this.ctx.getWebSockets().length>=8)return fail('Unavailable',409)
      const [client,server]=Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server)
      return new Response(null,{status:101,webSocket:client})
    }
    const {action,key,side,move,ply,control}=await req.json()
    const now=Date.now()
    let s=this.state
    let changed=false
    if(action==='create'){
      if(s)return fail('Try creating another room',409)
      this.board=replay([])
      s=this.state={seats:{[side==='b'?'b':'w']:key},moves:[],end:'',clock:newClock(control)}
      changed=true
    }
    if(!s||s.expiry<=Date.now())return fail('Room not found or expired',404)
    let me=['w','b'].find(c=>s.seats[c]===key)
    if(!me&&action==='join'&&(!s.seats.w||!s.seats.b)){
      me=s.seats.w?'b':'w'
      s.seats[me]=key
      if(s.clock)s.clock.at=now
      changed=true
    }
    if(!me)return fail('This room already has two players',403)
    const ready=Boolean(s.seats.w&&s.seats.b)
    if(flag(s,this.board,now))changed=true
    else if(action==='move'||action==='resign'){
      if(!ready||s.end||ply!==s.moves.length)return fail('The game has changed',409)
      if(action==='resign'){
        freeze(s.clock,this.board.turn(),now)
        s.end=colour(opposite(me))+' wins by resignation'
      }
      else {
        if(me!==this.board.turn())return fail('Wait for your turn',409)
        try{play(this.board,move)}catch{return fail('Illegal move',422)}
        s.moves.push(move)
        s.end=result(this.board)
        switchClock(s.clock,me,now,s.end)
      }
      changed=true
    }
    if(changed){
      s.expiry=Date.now()+lifetime
      this.db.exec('INSERT OR REPLACE INTO room VALUES (1,?)',JSON.stringify(s))
      const alarm=this.ctx.storage.setAlarm(s.expiry)
      for(const ws of this.ctx.getWebSockets()){try{ws.send('update')}catch{}}
      await alarm
    }
    return reply({room:new URL(req.url).pathname.slice(1),me,ready,moves:s.moves,end:s.end,clock:s.clock||null,serverTime:Date.now()})
  }
}
