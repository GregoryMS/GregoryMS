// Original 48-unit silhouettes. Interior details reverse for the dark pieces.
const base='<path d="M11 37h26l3 5H8z"/>'
const knight='<path d="M11 37c0-10 12-12 13-20l-4 5-9 5q-5 0-5-6l9-12-1-5 7 3C35 5 41 19 38 37Z"/><path class="line" d="M25 11q11 5 8 21M8 23l2-1"/><circle class="eye" cx="17.5" cy="14" r="1.6"/>'
const shapes={
  n:knight,
  p:'<path d="M14 37q6-5 6-12h-3q-2-4 3-6a7 7 0 1 1 8 0q5 2 3 6h-3q0 7 6 12Z"/><path class="line" d="M20 24h8"/>',
  r:'<path d="M11 37v-4l4-3V18l-5-4V6h6v5h5V6h6v5h5V6h6v8l-5 4v12l4 3v4Z"/><path class="line" d="M13 14h22M16 19h16M16 30h16M13 34h22"/>',
  b:'<path d="M11 37q2-4 9-6v-4h-3C9 17 20 12 24 6c4 6 15 11 7 21h-3v4q7 2 9 6Z"/><circle cx="24" cy="6" r="3"/><path class="line" d="m28 12-6 8m-4 4h12m-10 4h8m-8 3h8"/>',
  q:'<path d="M11 37l2-6-7-17 11 10-2-15 6 13 3-16 3 16 6-13-2 15 11-10-7 17 2 6Z"/><path class="line" d="M13 29q11-4 22 0M14 33q10-3 20 0"/>'+[[6,14],[15,9],[24,6],[33,9],[42,14]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.6"/>').join(''),
  k:'<path d="M24 4v10m-4-6h8" stroke-width="3"/><path d="M13 37v-6C0 17 14 12 20 20c-2-10 10-10 8 0 6-8 20-3 7 11v6Z"/><path class="line" d="M20 20l4 8 4-8M13 30q11-5 22 0M14 34q10-4 20 0"/>'
}
export const names={p:'pawn',n:'knight',r:'rook',b:'bishop',q:'queen',k:'king'}
export function piece(c,t){
  return '<svg aria-hidden="true" viewBox="0 0 48 48" class="piece '+c+' type-'+t+'"><g stroke="#151b20" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'+shapes[t]+base+'</g></svg>'
}
export const icon='<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64"><rect width="64" height="64" fill="#142a28"/><path d="M32 0h32v32H32zM0 32h32v32H0z" fill="#22433b"/><g transform="translate(8 9)" fill="#bbefd6" stroke="#0c1e1c" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">'+knight.replace('class="line"','fill="none"').replace('class="eye"','fill="#0c1e1c"')+base+'</g></svg>'
