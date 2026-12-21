import {opposite,colour} from './rules.js'

// Numbers represent minutes per player and increment in seconds.
export const controls={'off':'Off','1+0':'1 min','3+0':'3 min','3+2':'3 min + 2 s','5+0':'5 min','5+3':'5 min + 3 s','10+0':'10 min','10+5':'10 min + 5 s','15+10':'15 min + 10 s','30+0':'30 min','60+0':'60 min'}
export function newClock(control,at=null){
  if(typeof control!=='string'||!Object.hasOwn(controls,control)||control==='off')return null
  const [min,inc]=control.split('+').map(Number)
  return {control,w:min*60000,b:min*60000,inc:inc*1000,at}
}
export function remaining(clock,side,turn,now){
  const elapsed=clock.at!=null&&side===turn?Math.max(0,now-clock.at):0
  return Math.max(0,clock[side]-elapsed)
}
export function freeze(clock,side,now){
  if(!clock)return
  clock[side]=remaining(clock,side,side,now)
  clock.at=null
}
export function switchClock(clock,side,now,end){
  if(!clock)return
  freeze(clock,side,now)
  clock[side]+=clock.inc
  if(!end)clock.at=now
}
export function flag(state,game,now){
  const c=state.clock,side=game.turn()
  if(!c||state.end||c.at==null||remaining(c,side,side,now)>0)return false
  freeze(c,side,now)
  const winner=opposite(side)
  const pieces=game.board().flat().filter(p=>p&&p.type!=='k')
  const material=pieces.filter(p=>p.color===winner)
  const loneMinor=material.length===1&&['b','n'].includes(material[0].type)
  const noMate=!material.length||game.isInsufficientMaterial()||
    (loneMinor&&pieces.every(p=>p.color===winner||p.type==='q'))
  state.end=noMate?'Draw on time · insufficient material':colour(winner)+' wins on time'
  return true
}
export function formatTime(ms){
  if(ms>0&&ms<10000)return (Math.ceil(ms/100)/10).toFixed(1)
  const seconds=Math.ceil(ms/1000)
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
}
