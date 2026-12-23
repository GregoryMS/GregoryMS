const shapes={
 back:'M15 3 6 12l9 9',search:'M17 17l5 5M10.5 2a8.5 8.5 0 1 0 .001 17A8.5 8.5 0 0 0 10.5 2',
 clear:'M12 2a10 10 0 1 0 .001 20A10 10 0 0 0 12 2M8 8l8 8m0-8-8 8',
 book:'M12 6Q7 2 1.5 4v16Q7 18 12 21q5-3 10.5-1V4Q17 2 12 6v15',
 down:'M5 9l7 7 7-7',up:'M5 15l7-7 7 7',next:'M9 5l7 7-7 7',
 favourites:'M12 2 15 9l7.5.6-5.7 5 1.7 7.2-6.5-4-6.5 4 1.7-7.2-5.7-5L9 9Z',
 history:'M12 2a10 10 0 1 0 .001 20A10 10 0 0 0 12 2M12 6v6l4 2',
 library:'M3 3h4v18H3zM10 3h3v18h-3zM15 4l3-1 4 17-3 1z',
 mark:'M5 22V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v18l-7-5z',
 sound:'M2 9h4l6-5v16l-6-5H2zM16 8q4 4 0 8M19 5q6 7 0 14',
 check:'M3 12l6 6L21 5',plus:'M12 3v18M3 12h18',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
}
export function icon(name,size=23,fill=false){
 return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[name]+'"/></svg>'
}
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
export function plate(word,id){
 let line=''
 if(/^(orbit|orbital|planet|space|star|saturn|gravity|astronomy|cosmos|universe|solar|galaxy|telescope|moon|earth|physics|jupiter|pluto|neptune|mars|eclipse|sky|sun)s?$/i.test(word)){
 line='<g transform="translate(105 61) rotate(-18)"><ellipse rx="104" ry="38" stroke-dasharray="2 2"/><ellipse rx="86" ry="29" stroke-width=".5"/><circle cx="-61" cy="-31" r="3" fill="currentColor"/><circle cx="70" cy="28" r="2.5" fill="currentColor"/>'+
 repeat(6,i=>'<ellipse rx="'+(59+i*2.3)+'" ry="'+(14+i*1.2)+'" stroke-width="'+(i%2?.6:1.5)+'"/>')+
 '<circle r="38" fill="var(--paper)"/><clipPath id="planet'+id+'"><circle r="38"/></clipPath><g clip-path="url(#planet'+id+')">'+
 repeat(39,i=>'<path d="M-39 '+(i*2-42)+'q38 15 78 0" stroke-width="'+(.38+Math.sin(i)*.27+i/42)+'"/>')+
 repeat(28,i=>'<path d="M'+(i*1.6-4)+' -45q45 40 -12 90" stroke-width=".58"/>')+
 '</g>'+repeat(7,i=>'<path d="M-39 '+(11+i)+ ' Q0 '+(20+i)+' 39 '+(11+i)+'" stroke="'+(i%2?'currentColor':'var(--paper)')+'" stroke-width="1.3"/>')+'</g>'
 }else if(/^(book|dictionary|library|thesaurus|read|literature|word|story|novel|archive|poetry|page|language|paper|journal|author|write)s?$/.test(word)){
 line='<g transform="translate(105 16)">'+[1,-1].map(s=>'<g transform="scale('+s+' 1)"><path d="M0 19Q28 -4 82 7v74Q39 68 0 91ZM0 91Q30 75 88 87V14h-6"/>'+repeat(17,i=>'<path d="M8 '+(18+i*3.7)+'q27 -14 '+(i%5===4?41:66)+' -7" stroke-width=".7"/>')+'</g>').join('')+'</g>'
 }
 return line?'<svg class="plate" viewBox="0 0 210 122" aria-hidden="true" stroke="currentColor" fill="none">'+line+'</svg>':''
}
