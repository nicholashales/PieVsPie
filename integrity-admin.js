// Called exclusively after the existing admin authentication and rate limit.
const fields = ['seq','code','judge_id','revision','action','winner','created_at','method','browser_id','ip_id','disposition','review_flag','notes'];
const auditFields = ['seq','scope','code','judge_id','revision','action','reason','actor','batch_id','created_at'];
const state = "(SELECT action FROM integrity_actions a WHERE a.scope=? AND a.code=e.code AND a.judge_id=e.judge_id ORDER BY a.seq DESC LIMIT 1)";
const filters = {method:"COALESCE(p.method,'unknown') = ?",meet:'e.code = ?',browser:'p.browser_id = ?',ip:'p.ip_id = ?',from:'e.created_at >= ?',until:'e.created_at <= ?'};

export async function integrityAdmin(request,env,{html,plain,esc,download}) {
  const url = new URL(request.url);
  const scope = url.searchParams.get('scope') || (env.SITE_MODE==='test'?'trial':'official');
  if (!['trial','official'].includes(scope)) return plain('Invalid scope',400);
  const prefix = scope==='trial'?'trial_':'';
  if (request.method==='POST') {
    if (request.headers.get('Origin')!==url.origin || !request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) return plain('Invalid form origin',403);
    const raw = await request.text();
    if(raw.length>16000) return plain('Form too large',413);
    const form = new URLSearchParams(raw);
    const reason = form.get('reason')?.trim();
    const action = form.get('action');
    const ids = [...new Set(form.getAll('event'))].map(Number);
    if(!reason || reason.length>500 || !['exclude','reinstate'].includes(action) || !ids.length || ids.length>100 || ids.some(id=>!Number.isSafeInteger(id)||id<1)) return plain('Select 1–100 current votes and enter a reason (1–500 characters).',400);
    const eligibility = action==='exclude'?'reinstate':'exclude';
    const result = await env.DB.prepare(`WITH eligible AS (
      SELECT e.* FROM ${prefix}current_judges e WHERE e.seq IN (SELECT value FROM json_each(?))
      AND e.action<>'remove' AND COALESCE(${state},'reinstate')=?
    ) INSERT INTO integrity_actions(scope,code,judge_id,revision,action,reason,batch_id)
    SELECT ?,code,judge_id,revision,?,?,? FROM eligible WHERE (SELECT COUNT(*) FROM eligible)=?`)
      .bind(JSON.stringify(ids),scope,eligibility,scope,action,reason,crypto.randomUUID(),ids.length).run();
    if(result.meta.changes!==ids.length) return plain('Selection changed. Reload the dashboard and review the current votes.',409);
    return new Response(null,{status:303,headers:{Location:url.pathname+url.search,'Cache-Control':'no-store'}});
  }
  if(request.method!=='GET') return plain('Method not allowed',405);
  const history=url.searchParams.get('view')==='actions';
  const csv=url.pathname.endsWith('.csv');
  const params=new URLSearchParams(url.search);
  const page=Math.max(1,Math.min(10000,parseInt(params.get('page'),10)||1));
  const path='/admin/integrity';
  const link=(changes,suffix='')=>{const query=new URLSearchParams(params);for(const [k,v] of Object.entries(changes))query.set(k,v);return esc(path+suffix+'?'+query);};
  let sql, args;
  if(history){
    sql='SELECT * FROM integrity_actions WHERE scope=? ORDER BY seq DESC';args=[scope];
  } else {
    const clauses=[];args=[scope,scope,scope];
    for(const [key,predicate] of Object.entries(filters)){
      let value=params.get(key)?.trim();if(!value)continue;
      if(key==='from'||key==='until'){
        if(!/^[0-9T:.Z-]+$/.test(value))return plain('Invalid UTC time',400);
        const date=new Date(value.endsWith('Z')?value:value+'Z');if(!Number.isFinite(+date))return plain('Invalid UTC time',400);value=date.toISOString();
      }
      clauses.push(predicate);args.push(value);
    }
    sql=`SELECT e.*,COALESCE(p.method,'unknown') method,p.browser_id,p.ip_id,
      COALESCE(${state},'included') disposition,
      CASE WHEN e.action='add' AND (SELECT COUNT(*) FROM vote_provenance v JOIN ${prefix}judge_events other ON other.operation_id=v.operation_id AND other.action='add'
      WHERE v.scope=? AND v.browser_id=p.browser_id AND v.created_at BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ',p.created_at,'-10 minutes') AND p.created_at)>=6 THEN '6+ votes / browser / 10 min'
      WHEN e.action='add' AND (SELECT COUNT(*) FROM vote_provenance v JOIN ${prefix}judge_events other ON other.operation_id=v.operation_id AND other.action='add'
      WHERE v.scope=p.scope AND v.ip_id=p.ip_id AND v.created_at BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ',p.created_at,'-10 minutes') AND p.created_at)>=12 THEN '12+ votes / IP / 10 min' ELSE '' END review_flag,
      EXISTS(SELECT 1 FROM ${prefix}current_judges c WHERE c.seq=e.seq AND c.action<>'remove') selectable
      FROM ${prefix}judge_events e LEFT JOIN vote_provenance p ON p.scope=? AND p.operation_id=e.operation_id
      ${clauses.length?'WHERE '+clauses.join(' AND '):''} ORDER BY e.seq DESC`;
  }
  const rows=(await env.DB.prepare(sql+' LIMIT ? OFFSET ?').bind(...args,csv?10001:101,csv?0:(page-1)*100).all()).results;
  const cols=history?auditFields:fields;
  if(csv)return download(cols,rows,scope+'-integrity-'+(history?'actions':'votes'));
  const inputs=Object.keys(filters).map(k=>`<label>${esc(({meet:'Mince Meet',method:'Method (qr, manual, unknown)',browser:'Browser ID',ip:'IP identifier',from:'From (UTC)',until:'Until (UTC)'})[k])}<input name="${k}" value="${esc(params.get(k)||'')}"></label>`).join(' ');
  return html(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Vote Integrity</title><style>body{font:15px system-ui;margin:24px;color:#19192b}label{display:inline-grid;gap:3px;margin:5px}td,th{padding:6px;border-bottom:1px solid #ddd;text-align:left}section{overflow:auto}nav{line-height:2}button{padding:7px}</style><h1>Vote Integrity · ${scope}</h1><nav><a href="/admin/integrity?scope=trial">Trial</a> · <a href="/admin/integrity?scope=official">Official</a> · <a href="${link({view:'votes',page:1})}">Vote history</a> · <a href="${link({view:'actions',page:1})}">Administrative history</a> · <a href="${link({},'.csv')}">Export CSV</a></nav>
    ${history?'':`<form><input type=hidden name=scope value="${scope}">${inputs}<button>Filter</button></form><p>Review flags highlight rapid voting. Family members may share a device.</p>`}
    <form method=post><section><table><thead><tr><th></th>${cols.map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>
    ${rows.slice(0,100).map(r=>'<tr><td>'+(r.selectable?'<input aria-label="Select vote '+r.seq+'" type=checkbox name=event value="'+r.seq+'">':'')+'</td>'+cols.map(k=>'<td>'+esc(r[k])+'</td>').join('')+'</tr>').join('')}</tbody></table></section>
    ${history?'':'<label>Reason<input name=reason required maxlength=500></label><button name=action value=exclude>Exclude selected</button> <button name=action value=reinstate>Reinstate selected</button>'}</form>
    ${page>1?'<a href="'+link({page:page-1})+'">Previous</a>':''} ${rows.length>100?'<a href="'+link({page:page+1})+'">Next</a>':''}`);
}
