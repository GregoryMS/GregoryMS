// Draw the toolbar artwork directly so installing/restarting also refreshes Chrome's icon.
function notebookToolbarImages(){
  const images={};
  for(const size of [16,24,32,48]){
    const canvas=new OffscreenCanvas(size,size),c=canvas.getContext('2d');
    if(!c)throw new Error('Toolbar drawing is unavailable.');
    c.scale(size/512,size/512);c.fillStyle='#232323';c.beginPath();c.arc(256,256,256,0,Math.PI*2);c.fill();
    c.strokeStyle='#faf9f6';c.lineWidth=24;c.lineJoin='round';c.lineCap='round';
    c.beginPath();c.roundRect(122,88,280,336,34);c.stroke();
    c.lineWidth=18;c.beginPath();c.moveTo(184,93);c.lineTo(184,419);c.stroke();
    c.fillStyle='#9850ff';c.beginPath();c.moveTo(304,100);c.lineTo(304,198);c.lineTo(334,178);c.lineTo(364,198);c.lineTo(364,100);c.closePath();c.fill();
    for(const [y,end] of [[264,350],[310,350],[356,306]]){c.beginPath();c.moveTo(234,y);c.lineTo(end,y);c.stroke();}
    for(const y of [166,234,302,370]){c.beginPath();c.moveTo(104,y);c.lineTo(142,y);c.stroke();}
    images[size]=c.getImageData(0,0,size,size);
  }
  return images;
}
async function refreshNotebookToolbarIcon(){
  try{await chrome.action.setIcon({imageData:notebookToolbarImages()});}
  catch{await chrome.action.setIcon({path:{16:'toolbar-16.png',24:'toolbar-24.png',32:'toolbar-32.png',48:'toolbar-48.png'}});}
}
