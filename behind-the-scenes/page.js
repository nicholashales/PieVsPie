const $=s=>document.querySelector(s)
const poses=['red-neutral','red-win','red-lose','white-neutral','white-win','white-lose']
const inputs=['Headshot','Red neutral','Red neutral','Red neutral','Red win + white neutral','Red loss + white neutral']
poses.forEach((v,i)=>$('#flow').insertAdjacentHTML('beforeend','<div><span>'+inputs[i]+' ↓</span><img alt="" src="36-'+v+'.webp"><strong>'+(i+1)+' · '+v.replace('-',' ').replace('lose','loss')+'</strong></div>'))
const names=['The shopping','The contenders','Paper bags ready','Printing card backs','Out of the box','Fighters in disguise','The Mince Meet','Ready to go (times five)','Tied up for Christmas']
for(const i of [0,1,2,3,4,5,8,7])$('#gallery').insertAdjacentHTML('beforeend','<a href="'+i+'.webp"><figure><img loading="lazy" src="'+i+'.webp" alt=""><figcaption>'+names[i]+'</figcaption></figure></a>')
const bags = $('#gallery img[src="2.webp"]')
const frame = document.createElement('div')
frame.style.cssText = 'position:relative;aspect-ratio:4/3;overflow:hidden'
bags.before(frame)
frame.append(bags)
bags.style.cssText = 'position:absolute;left:12.5%;top:-16.666667%;width:75%;max-width:none;aspect-ratio:3/4;transform:rotate(-90deg);height:auto'
bags.alt = 'Paper bags ready'
document.querySelectorAll('.film').forEach(f=>{
 const name=f.dataset.film
 f.innerHTML='<video controls playsinline preload="none" poster="'+name+'.jpg" src="'+name+'.webm"></video>'
})
const rows=[["22 Nov",1.5,1,0.5],["23 Nov",0.75,0,0],["24 Nov",0.75,0,0],["25 Nov",0.6,0,0],["26 Nov",0.9,0,1.25],["27 Nov",1.5,6.5,0.75],["28 Nov",3.5,2,0],["29 Nov",9.5,0,0],["30 Nov",3.5,1.75,0],["1 Dec",1,0.75,1],["2 Dec",0.5,1.25,0],["3 Dec",0,0.75,0],["4 Dec",0,0,0],["5 Dec",0,0,2],["6 Dec",1,2,0.5],["7 Dec",1,1,0],["8 Dec",0,0,0],["9 Dec",0,0,0],["10 Dec",1.75,1.5,0],["11 Dec",1.75,1.5,0],["12 Dec",0.5,7.5,0]]
rows.forEach(d=>d.push(d[1]+d[2]+d[3]))
const colours=['#bc243a','#1460a4','#147249','#182236'],labels=['Artwork','Website','Cards & print','Daily total']
labels.forEach((l,i)=>$('.key').insertAdjacentHTML('beforeend','<span style="border-color:'+colours[i]+';border-bottom-style:'+(i===3?'dashed':'solid')+'">'+l+' · '+rows.reduce((s,d)=>s+d[i+1],0)+' h</span>'))
const canvas=$('canvas'),g=canvas.getContext('2d')
let day=7
const phases=['First sketches','Roster','Props','Review sheets','Dobble','D1 migration','Face review','Six-pose artwork','Site cutover','Print proofs','Qualifying','Admin','No session recorded','Card layout','Printing','Experiment opens','Tasting','Tasting','Bruno reveal','Experiment ends','Finale and results']
function draw(){
 const w=canvas.clientWidth,r=devicePixelRatio||1
 canvas.width=w*r;canvas.height=340*r;g.scale(r,r)
 const x=i=>30+(w-56)*i/20,y=v=>301-24*v
 function label(s,u,v,align='center'){g.fillStyle='#192338';g.textAlign=align;g.fillText(s,u,v)}
 g.font='12px system-ui';g.fillStyle='#f8e6bb';g.fillRect(x(14.5),48,x(19.5)-x(14.5),253)
 label('Hours',8,20,'left');label('The experiment',w-4,17,'right');label('Mon 7 – Fri 11 Dec',w-4,35,'right')
 for(let j=0;j<=10;j+=2){label(j,16,y(j)+4);g.fillStyle='#19233822';g.fillRect(25,y(j),w-40,1)}
 for(let j=0;j<=20;j+=w<540?5:2)label(rows[j][0],x(j),325)
 g.fillStyle='#19233844';g.fillRect(x(day),50,1,251)
 colours.forEach((c,i)=>{
  g.beginPath();g.strokeStyle=c;g.lineWidth=i===3?2:2.7;g.setLineDash(i===3?[5,5]:[])
  rows.forEach((d,j)=>g.lineTo(x(j),y(d[i+1])));g.stroke()
  g.fillStyle=c;g.beginPath();g.arc(x(day),y(rows[day][i+1]),4,0,Math.PI*2);g.fill()
 })
 if(w>540){label('D1 migration',x(5)-5,y(rows[5][4])-10,'right');label('Six poses',x(7),y(9.5)-10);label('Print proofs',x(9)+6,y(3.2),'left');label('Finale',x(20),y(8)-10,'right')}
 const d=rows[day]
 $('output').textContent=d[0]+' · '+phases[day]+' — '+labels.map((l,i)=>l+' '+Number(d[i+1].toFixed(2))+' h').join(' / ')
}
canvas.onpointermove=canvas.onpointerdown=e=>{day=Math.max(0,Math.min(20,Math.round((e.offsetX-30)*20/(canvas.clientWidth-56))));draw()}
canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();day=Math.max(0,Math.min(20,day+(e.key==='ArrowRight'?1:-1)));draw()}}
new ResizeObserver(draw).observe(canvas);draw()
