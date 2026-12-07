import {standings, battleWeights} from './standings.js';

// A single SQLite statement gives both audit streams and registered pairings from
// the same database snapshot, even while judges submit concurrent changes.
export async function auditEvents(db) {
  const {results} = await db.prepare(`
    SELECT 'vote' kind,e.seq,e.created_at,e.code,e.judge_id,e.revision,e.action,e.winner,
      e.notes detail,b.red_fighter red,b.white_fighter white,NULL batch
    FROM judge_events e JOIN registered_fights b ON b.fight_code=e.code
    UNION ALL
    SELECT 'moderation',a.seq,a.created_at,a.code,a.judge_id,a.revision,a.action,NULL,
      a.reason,b.red_fighter,b.white_fighter,a.batch_id
    FROM integrity_actions a JOIN registered_fights b ON b.fight_code=a.code
    WHERE a.scope='official'
    ORDER BY 3,1 DESC,2 LIMIT 10001
  `).all();
  if(results.length>10000) throw new Error('Replay audit limit exceeded');
  return results;
}
const key = e => JSON.stringify([e.code,e.judge_id]);

// Every accepted vote gets its own frame, even if several share a timestamp.
// Separate moderation and vote sequences have no common ordering; ties use
// vote-first then sequence order. A moderation batch is one atomic action.
// Moderation applies to the judge across revisions, as in D1.
export function replay(events, {daily=false}={}) {
  const votes=new Map(), excluded=new Set(), pairs=new Map(), frames=[];
  let index=0;
  while(index<events.length) {
    const time=events[index].created_at;
    const day=time.slice(0,10);
    const group=[];
    const first=events[index];
    do {
      const e=events[index++];
      group.push(e);
      pairs.set(e.code,{code:e.code,red:e.red,white:e.white,red_votes:0,white_votes:0});
      if(e.kind==='vote') {
        if(!votes.has(key(e)) || votes.get(key(e)).revision<e.revision) votes.set(key(e),e);
      } else if(e.action==='exclude') excluded.add(key(e));
      else excluded.delete(key(e));
    } while(index<events.length && (daily?events[index].created_at.slice(0,10)===day:first.kind==='moderation'&&first.batch!=null&&events[index].kind==='moderation'&&events[index].batch===first.batch));
    const rows=[...pairs.values()].map(p=>({...p}));
    const byCode=new Map(rows.map(p=>[p.code,p]));
    for(const [k,v] of votes) {
      if(v.action==='remove'||excluded.has(k)) continue;
      const p=byCode.get(v.code);
      if(v.winner===p.red) p.red_votes++;
      else if(v.winner===p.white) p.white_votes++;
    }
    const weights=battleWeights(rows).filter(p=>p.total_weight);
    frames.push({time:daily?day:time,eventNumber:index,ratings:standings(weights).map((r,i)=>({...r,rank:i+1})),weights,
      events:group});
  }
  return frames;
}

// Public release is fixed daily UTC/UK winter buckets, 48h after the
// day ends. No identifiers, counts, endpoints, extrema, individual tracks or
// exact scores. Broad central quantiles, rounded to whole log-strength units.
export function publicReplay(events, now=Date.now()) {
  const cutoff=now-48*3600000;
  const eligible=events.filter(e=>Date.parse(e.created_at.slice(0,10)+'T00:00:00Z')+86400000<=cutoff);
  return replay(eligible,{daily:true}).filter(f=>f.ratings.length>=20&&f.weights.length>=30&&new Set(f.events.map(e=>e.code)).size>=20&&new Set(f.events.flatMap(e=>[e.red,e.white])).size>=20)
    .map(f=>{
      const r=f.ratings.map(x=>x.log).sort((a,b)=>a-b);
      const q=p=>Math.round(r[Math.floor((r.length-1)*p)]);
      return {day:f.time,lower:q(.25),middle:q(.5),upper:q(.75)};
    });
}
