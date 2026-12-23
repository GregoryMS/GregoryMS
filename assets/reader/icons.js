// Set the installation metadata in the head, before the reader opens its database.
;(() => {
 const root='/assets/dictionary-app/'
 const themes=['clarendon','reading','burgundy','midnight']
 const dark=matchMedia('(prefers-color-scheme: dark)')
 const firstTheme=new URLSearchParams(location.search).get('theme')
 const initial=themes.includes(firstTheme)?firstTheme:'gregle'
 const resolve=theme=>theme==='auto'?(dark.matches?'midnight':'reading'):themes.includes(theme)?theme:'gregle'
 const path=(theme,file)=>resolve(theme)==='gregle'?root+file+'?v=20261015-dictionary':root+resolve(theme)+'/'+file
 const touch=theme=>path(theme,'apple-touch-icon.png')
 let current
 function apply(theme){
  const id=resolve(theme)
  if(current===id)return
  current=id
  // Replace the links so browsers reconsider the icon even after a live switch.
  const links=[
   ['manifest',id==='gregle'?'/dictionary.webmanifest?v=reading4':path(id,'app.webmanifest')],
   ['apple-touch-icon',touch(id),'180x180'],
   ['icon',path(id,'favicon.ico'),'16x16 32x32 48x48','image/x-icon'],
   ...(id==='gregle'?[]:[['icon',path(id,'favicon-16.png'),'16x16','image/png']]),
   ['icon',path(id,'favicon-32.png'),'32x32','image/png'],
   ['icon',path(id,'icon.svg'),'any','image/svg+xml']
  ]
  const group=document.createDocumentFragment()
  for(const [rel,href,sizes,type] of links){
   const link=document.createElement('link')
   link.dataset.readerIcon=id
   link.rel=rel;link.href=href
   if(sizes)link.setAttribute('sizes',sizes)
   if(type)link.type=type
   group.append(link)
  }
  document.head.querySelectorAll('link[data-reader-icon]').forEach(link=>link.remove())
  document.head.append(group)
 }
 window.GregleDictionaryIcons={initial,apply,touch}
 let theme=initial
 try{
  const prefs=JSON.parse(localStorage.getItem('reader-v1'))
  if(prefs)theme=prefs.theme
 }catch{}
 apply(theme)
})()
