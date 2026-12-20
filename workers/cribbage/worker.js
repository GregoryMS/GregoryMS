import {DurableObject} from 'cloudflare:workers'
import {start,move,view} from './public/game.js'
import assets from './assets.js'

const error = (message,status=400)=>Response.json({error:message},{status})
const ttl=48*3600*1000

export class Table extends DurableObject {
  async request(data) {
    const {action,key,goal,rev,move:attempt}=data
    const store=this.ctx.storage
    let room=store.kv.get('game')
    if(room && room.until<Date.now()) room=null
    let changed=false
    if(action==='create'){
      if(room) return error('Room already exists.',409)
      room={keys:[key],game:start(goal===61?61:121)}
      changed=true
    }
    if(!room) return error('Room missing or expired. Check your invite code.',404)
    if(action==='join' && room.keys.length===1 && room.keys[0]!==key){
      room.keys.push(key); changed=true
    }
    const seat=room.keys.indexOf(key)
    if(seat<0) return error('This private table is full.',403)
    const waiting=room.keys.length===1
    if(action==='move' && !waiting && (rev===room.game.rev || (attempt?.type==='discard' && room.game.phase==='discard' && room.game.hands[seat].length===6 && rev===room.game.rev-1))){
      if(!attempt||!move(room.game,seat,attempt)) return error('Invalid play. Refresh your hand.')
      changed=true
    }
    if(changed){
      room.until=Date.now()+ttl
      store.kv.put('game',room)
      await store.setAlarm(room.until)
    }
    if(waiting) return Response.json({waiting:true,goal:room.game.goal})
    return Response.json(view(room.game,seat))
  }
  async alarm(){
    const store=this.ctx.storage, room=store.kv.get('game')
    if(room && room.until>Date.now()) await store.setAlarm(room.until)
    else await store.deleteAll()
  }
}
export default {
  async fetch(request,env){
    const url=new URL(request.url)
    if(url.hostname==='gregle.uk') url.pathname=url.pathname.replace(/^\/cribbage\//,'/')
    if(url.pathname==='/favicon.ico')url.pathname='/icon.svg'
    if(url.pathname==='/table' && request.method==='POST'){
      if(request.headers.get('origin')!==url.origin || request.headers.get('content-type')!=='application/json') return error('Invalid request.',403)
      if(Number(request.headers.get('content-length'))>1024) return error('Request too large.',413)
      const data=await request.json().catch(()=>null)
      if(typeof data?.code!=='string'||!/^[A-Z2-9]{8}$/.test(data.code)||
         typeof data.key!=='string'||!/^[a-f0-9-]{36}$/.test(data.key)||
         !['create','join','read','move'].includes(data.action)) return error('Check your room code.')
      return env.TABLES.getByName(data.code).request(data)
    }
    if(!['GET','HEAD'].includes(request.method)) return error('Unsupported method.',405)
    const asset=assets[url.pathname==='/'?'/index.html':url.pathname]
    if(!Array.isArray(asset)) return error('Page missing.',404)
    const [type,body]=asset
    return new Response(request.method==='HEAD'?null:type==='image/png'?Uint8Array.from(atob(body),c=>c.charCodeAt(0)):body,
      {headers:{'Content-Type':type,'Cache-Control':'no-cache, no-transform','Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' 'sha256-"+assets.scriptHash+"'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'"}})
  }
}
