import {storedReplay,publicFrames} from './championship-replay.js';
import {portraits} from './replay-portraits.js';
import {qualifyingCandidates} from './qualifying-roster.mjs';
const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'"};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const css=`*{box-sizing:border-box}body{background:linear-gradient(135deg,#1a1a2e,#16213e);color:#f4e4c1;font:16px Arial,sans-serif;margin:0;padding:24px}main{max-width:1000px;margin:auto}h1,h2,h3,.button{font-family:'Arial Black',Arial,sans-serif;text-transform:uppercase}h1{text-align:center;font-size:clamp(2.4rem,8vw,4rem);letter-spacing:5px;text-shadow:3px 3px #dc143c;margin:10px}h1 span{color:#dc143c}header{text-align:center}.card{border:5px solid #dc143c;border-radius:15px;padding:20px;margin:22px 0;background:#f4e4c1;color:#1a1a2e;box-shadow:0 10px 30px #0008}.meet{text-align:center}.button,button{display:inline-block;background:#dc143c;color:white;padding:15px 22px;border:3px solid #8c0922;border-radius:8px;font-weight:bold;text-decoration:none;cursor:pointer;font-size:1rem}svg{display:block;width:100%;height:clamp(460px,70vh,800px);background:#151528;border-radius:8px}label{display:block;margin:12px 0}input{width:100%}table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid #aaa;padding:8px;text-align:left}.table{overflow:auto}a{color:inherit}.tag{font-weight:bold;letter-spacing:2px;color:#a00000}small{display:block;line-height:1.5}.legend{display:flex;gap:15px;flex-wrap:wrap}button:focus-visible,a:focus-visible{outline:3px solid #00aaff;outline-offset:3px}`;
function page(body){return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pie vs Pie | Championship replay</title><style>${css}</style><main><header><h1>PIE <span>VS</span> PIE</h1><p>2026 MINCE PIE CHAMPIONSHIP · PREVIEW</p></header>${body}</main></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})}
const safeJSON=x=>JSON.stringify(x).replace(/</g,'\\u003c');
function graph(frames, privateView){
  if(!frames.length)return '<p role="status">Not enough eligible history yet. Check back later.</p>';
  return `<svg id="chart"  role="img" aria-label="${privateView?'Named fighter trajectories':'Delayed aggregate rating bands'}"></svg><div class="legend">${privateView?'Named fighter log-strengths':'<span>● Lower quartile</span><span>● Median</span><span>● Upper quartile</span>'}</div><label>Replay position <input id="position" type="range" min="0" step="1"></label>${privateView?'<label>Playback speed <select id="speed"><option value=".25">¼×</option><option value=".5">½×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></label>':''}<button id="play">Replay championship</button> <button id="previous" aria-label="Previous snapshot">‹</button> <button id="next" aria-label="Next snapshot">›</button> <strong id="stamp"></strong><div id="details" class="table"></div>
<script>
(()=>{
const frames=${safeJSON(frames)}, priv=${privateView}, roster=${safeJSON(privateView?qualifyingCandidates.map(r=>({...r,portrait:portraits[r.id]})):[])}, svg=document.getElementById('chart'), slider=document.getElementById('position'), stamp=document.getElementById('stamp'), details=document.getElementById('details');
const ns='http://www.w3.org/2000/svg';
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const times=frames.map(frame=>Date.parse(priv?frame.time:frame.day+'T00:00:00Z'));
const start=times[0], end=times.at(-1), span=end-start;
const names=priv?[...new Set(frames.flatMap(f=>f.ratings.map(r=>r.name)))].sort():['lower','middle','upper'];
const colors=['#ff8a80','#ffcc55','#88e6ff'];
const color=j=>priv?'hsl('+(j*137.508%360)+' 85% 70%)':colors[j];
const values=frames.map(f=>priv?new Map(f.ratings.map(row=>[row.name,row.log])):new Map(names.map(name=>[name,f[name]])));
let max=2;
for(const scores of values)for(const score of scores.values())max=Math.max(max,Math.abs(score));
const play=document.getElementById('play'), previous=document.getElementById('previous'), next=document.getElementById('next');
slider.min=0; slider.max=span; slider.disabled=!span;
let width,height,clip,cursor,heads=[],position=end,index=frames.length-1,lastDetail=-1,animation=0;
const left=42,top=22,bottom=38;
const x=time=>left+(width-left-16)*(time-start)/Math.max(1,span);
const y=score=>top+(height-top-bottom)*(.5-score/(max*2.2));
function el(tag,attrs,parent=svg,text){
  const n=document.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
  if(text!==undefined)n.textContent=text;
  parent.append(n);return n;
}
function layout(){
  width=Math.max(180,svg.clientWidth);height=svg.clientHeight;
  svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.replaceChildren();
  for(let day=Math.floor(start/86400000)*86400000;day<=end;day+=86400000){
    for(const [a,b,fill] of [[0,8,'#132036'],[8,16,'#3f3740'],[16,24,'#132036']]){
      const l=Math.max(start,day+a*3600000),r=Math.min(end,day+b*3600000);
      if(r>l)el('rect',{x:x(l),y:top,width:x(r)-x(l),height:height-top-bottom,fill});
    }
    if(day>=start)el('line',{x1:x(day),x2:x(day),y1:top,y2:height-bottom,stroke:'#777','stroke-dasharray':'4 5'});
  }
  for(const value of [-max,-max/2,0,max/2,max]){
    el('line',{x1:left,x2:width-16,y1:y(value),y2:y(value),stroke:'#667'});
    el('text',{x:left-5,y:y(value)+4,fill:'#fff','font-size':11,'text-anchor':'end'},svg,value.toFixed(1));
  }
  const ticks=span?Math.max(1,Math.floor((width-left)/145)):0;
  for(let i=0;i<=ticks;i++){
    const time=start+(ticks?span*i/ticks:0);
    el('text',{x:x(time),y:height-12,fill:'#fff','font-size':11,'text-anchor':i===0?'start':i===ticks?'end':'middle'},svg,fmt.format(time).replace(/:[0-9]{2}$/,''));
  }
  const defs=el('defs',{}),clipPath=el('clipPath',{id:'revealed'},defs);
  clip=el('rect',{x:0,y:0,width:0,height},clipPath);
  const trails=el('g',{'clip-path':'url(#revealed)'});
  const portraitClip=el('clipPath',{id:'portrait-mask'},defs);
  el('circle',{r:12},portraitClip);
  const markers=el('g',{});
  heads=names.map((name,j)=>{
    const path=[];let active=false,last;
    for(let i=0;i<frames.length;i++){
      const score=values[i].get(name);
      if(score===undefined){if(active)path.push('L'+x(times[i])+','+y(last));active=false;continue;}
      path.push((active?'L':'M')+x(times[i])+','+y(score));active=true;last=score;
    }
    el('path',{d:path.join(' '),fill:'none',stroke:color(j),'stroke-width':2,'stroke-linejoin':'round'},trails);
    const head=el('g',{},markers);
    el('circle',{r:priv?13:5,fill:priv?'#222538':color(j),stroke:color(j),'stroke-width':2},head);
    if(priv){
      const fallback=el('text',{'text-anchor':'middle',y:4,fill:'#fff','font-size':10},head,name.split(' ').map(word=>word[0]).slice(0,2).join(''));
      const portrait=roster.find(row=>row.name===name)?.portrait;
      if(portrait){
        const masked=el('g',{'clip-path':'url(#portrait-mask)'},head);
        const scale=24/portrait.size;
        const img=el('image',{x:-12-portrait.x*scale,y:-12-portrait.y*scale,width:portrait.width*scale,height:portrait.height*scale},masked);
        img.addEventListener('load',()=>fallback.setAttribute('visibility','hidden'));
        img.setAttribute('href',portrait.url);
      }
    }
    el('title',{},head,name);return head;
  });
  cursor=el('line',{y1:top,y2:height-bottom,stroke:'#fff',opacity:.4,'pointer-events':'none'});
  paint(position,index);
}
function atTime(time){
  let lo=0,hi=times.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(times[mid]<=time)lo=mid+1;else hi=mid;}
  return Math.max(0,lo-1);
}
function paint(time,selected=atTime(time)){
  position=time;index=selected;const px=x(time);
  clip.setAttribute('width',px);cursor.setAttribute('x1',px);cursor.setAttribute('x2',px);
  const interval=times[index+1]-times[index];
  const fraction=interval>0?(time-times[index])/interval:0;
  names.forEach((name,j)=>{
    const a=values[index].get(name),head=heads[j];
    head.style.display=a===undefined?'none':'';
    if(a===undefined)return;
    const b=values[index+1]?.get(name)??a;
    head.setAttribute('transform','translate('+px+' '+y(a+(b-a)*fraction)+')');
  });
  slider.value=Math.round(time-start);
  stamp.textContent=(priv?'Action '+(index+1)+' of '+frames.length+' · ':'')+fmt.format(time);
  previous.disabled=index===0;next.disabled=index===frames.length-1;
  if(lastDetail===index)return;
  lastDetail=index;const f=frames[index];details.replaceChildren();
if(priv){const table=document.createElement('table');for(const row of [['Rank','Fighter','BTL','Log strength','Battles','Judges'],...f.ratings.map(r=>[r.rank,r.name,r.btl.toFixed(4),r.log.toFixed(4),r.played,r.judges])]){const tr=table.insertRow();for(const [col,value] of row.entries()){const cell=tr.insertCell();cell.textContent=value;if(col===1&&value!=='Fighter'){const marker=document.createElement('span');marker.textContent='● ';marker.style.color=color(names.indexOf(value));cell.prepend(marker);const candidate=roster.find(r=>r.name===value);if(candidate){const img=document.createElement('img');img.src='/images/qualifying/'+candidate.id+'-red-neutral.png';img.alt='';img.width=34;img.height=42;img.style.objectFit='contain';img.onerror=()=>img.remove();cell.prepend(img);}}}}details.append(table);const pre=document.createElement('p');pre.textContent=f.events.map(e=>e.action+' · '+e.code+' · '+e.red+' vs '+e.white+' · '+(e.winner||'')+' · '+e.detail).join(' | ');details.append(pre);const weights=document.createElement('table');for(const row of [['Battle','Red','White','Red votes','White votes','Red weight','White weight'],...f.weights.map(w=>[w.code,w.red,w.white,w.red_votes,w.white_votes,w.red_weight.toFixed(3),w.white_weight.toFixed(3)])]){const tr=weights.insertRow();for(const cell of row)tr.insertCell().textContent=cell;}details.append(weights);}}
function pause(){
  cancelAnimationFrame(animation);animation=0;
  play.textContent=position>=end?'Replay championship':'Play';
}
slider.oninput=()=>{paint(start+Number(slider.value));pause();};
function step(delta){const target=Math.max(0,Math.min(index+delta,frames.length-1));paint(times[target],target);pause();}
previous.onclick=()=>step(-1);next.onclick=()=>step(1);
play.disabled=!span;
play.onclick=()=>{
  if(animation){pause();return;}
  if(position>=end)paint(start,0);
  let lastTick=performance.now();
  play.textContent='Pause';
  function tick(now){
    const rate=Number(document.getElementById('speed')?.value??1);
    const time=Math.min(end,position+Math.max(0,now-lastTick)*span*rate/60000);
    lastTick=now;
    paint(time);
    if(time>=end){pause();return;}
    animation=requestAnimationFrame(tick);
  }
  animation=requestAnimationFrame(tick);
};
layout();new ResizeObserver(layout).observe(svg);
})();
</script>`;
}
export async function championshipPage(request,env,privateView=false){
 if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers});
 let frames;
 try {const history=await storedReplay(env.DB);frames=privateView?history:publicFrames(history);}catch{return new Response('Championship replay temporarily unavailable',{status:503,headers});}
 return page(`${privateView?'<p><a href="/admin/standings">← Admin standings</a> · CONFIDENTIAL — organiser only</p>':'<section class="card meet"><p class="tag">MINCE MEET</p><h2>Two pies. One winner.</h2><p>Ready to judge? Your Mince Meet card is your ticket.</p><a class="button" href="/arena/">ENTER THE ARENA →</a></section>'}
<section class="card"><p class="tag">${privateView?'PRIVATE CHAMPIONSHIP HISTORY':'THE RACE FOR THE CRUST'}</p><h2>Championship replay</h2><p>${privateView?'At 1× speed the race lasts one minute. Fighter portraits follow their recorded scores. Use the arrows to inspect each action, including votes at the same instant.':'Blind tasting protected. Coarse daily rating bands are released at least 48 hours after the day ends and only when enough results are available. No individual fighter tracks.'}</p>${graph(frames,privateView)}<small>UK time · winter dawn/dusk bands are approximate (08:00–16:00). Midnight separators.</small></section>`);
}
