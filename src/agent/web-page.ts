export const WEB_PAGE = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Trend &amp; Prediction Agent</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--bg:#f4f6fb;--card:#fff;--ink:#172033;--mute:#6b7488;--line:#e3e7f0;--brand:#0f766e;--bad:#b42318;--badbg:#fdeceb;--warnbg:#fef6e0;--ok:#15803d}
@media(prefers-color-scheme:dark){:root{--bg:#0e1320;--card:#171e30;--ink:#e8ecf6;--mute:#93a0ba;--line:#273049;--brand:#2dd4bf;--bad:#f87171;--badbg:#3a1614;--warnbg:#33290d;--ok:#4ade80}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
header{background:var(--brand);color:#fff;padding:12px 24px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}header h1{margin:0;font-size:19px}
#mode{margin-left:auto;font-size:12px;padding:3px 10px;border-radius:99px;background:rgba(255,255,255,.2)}
main{max-width:1000px;margin:0 auto;padding:16px;display:grid;grid-template-columns:300px 1fr;gap:16px}
@media(max-width:800px){main{display:block}}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:14px}
h2{margin:0 0 10px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
textarea,button{font:inherit;width:100%;padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}
button{background:var(--brand);color:#fff;border:0;cursor:pointer;margin-top:8px}button.sec{background:var(--bg);color:var(--ink);border:1px solid var(--line)}
button:disabled{opacity:.6;cursor:wait}
.chips button{width:auto;display:inline-block;margin:3px 4px 0 0;font-size:12.5px;padding:4px 9px}
.box{border-left:4px solid var(--brand);padding:8px 12px;border-radius:6px;background:var(--bg);margin:8px 0}
.box.warn{border-color:#d4a017;background:var(--warnbg)}.box.err{border-color:var(--bad);background:var(--badbg)}
.tag{font-size:11px;padding:1px 7px;border-radius:99px;border:1px solid var(--line);color:var(--mute)}
.mut{font-size:12px;color:var(--mute)}pre{background:var(--bg);padding:10px;border-radius:8px;overflow:auto;font-size:12.5px;margin:6px 0 0}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid var(--line);padding:4px 6px;text-align:left}
nav{display:flex;gap:6px;margin-left:24px}nav button{width:auto;margin:0;background:rgba(255,255,255,.15);border:0;color:#fff;padding:5px 14px}nav button.on{background:#fff;color:#0f766e;font-weight:600}
#dashview,#essview{display:none;max-width:1150px;margin:0 auto;padding:16px}
.leg{font-size:12px;color:var(--mute)}.leg i{display:inline-block;width:18px;height:0;border-top:2px solid;vertical-align:middle;margin:0 4px 0 10px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px}.kpi .v{font-size:26px;font-weight:650;line-height:1.2}.kpi .l{font-size:12px;color:var(--mute)}.kpi .s{font-size:11.5px;color:var(--mute);margin-top:2px}
.badge{font-size:11.5px;font-weight:600;padding:2px 9px;border-radius:99px;white-space:nowrap}
.b-high{background:var(--badbg);color:var(--bad)}.b-watch{background:var(--warnbg);color:#8a6100}.b-low{background:rgba(21,128,61,.12);color:var(--ok)}.b-none{background:var(--bg);color:var(--mute);border:1px solid var(--line)}
@media(prefers-color-scheme:dark){.b-watch{color:#f3d27a}}
.bar{height:8px;background:var(--bg);border-radius:4px;width:90px;display:inline-block;vertical-align:middle;border:1px solid var(--line);overflow:hidden}.bar i{display:block;height:100%;background:var(--brand)}.bar i.h{background:var(--bad)}.bar i.w{background:#d4a017}
.filters button{width:auto;display:inline-block;margin:0 4px 6px 0;padding:4px 12px;font-size:13px}.filters button.on{background:var(--brand);color:#fff;border-color:var(--brand)}
#dashview input[type=date],#essview input[type=date]{font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}
.tw{overflow-x:auto}td.n{text-align:right;white-space:nowrap}
</style></head><body>
<header><div><h1>Trend &amp; Prediction Agent</h1><div style="font-size:13px;opacity:.9">HSS patient risk and ESS flower demand, routed to the right model</div></div><nav><button id="tabask" class="on">Ask</button><button id="tabdash">HSS Dashboard</button><button id="tabess">ESS Dashboard</button></nav><span id="mode"></span></header>
<main id="askview">
<div>
 <div class="card"><h2>Use cases</h2>
  <p><b>HSS</b> <span class="tag">classification 0/1</span><br><span class="mut">Will this patient cross the SpO2 / BP limit tomorrow? Baseline: same status as today.</span></p>
  <p><b>ESS</b> <span class="tag">regression</span><br><span class="mut">How many units of a flower will sell? Baseline: same day last week.</span></p></div>
 <div class="card"><h2>Model evaluation</h2><span class="mut">Baseline vs model on the test period</span>
  <button class="sec" id="evh">Evaluate HSS</button><button class="sec" id="eve">Evaluate ESS</button></div>
</div>
<div>
 <div class="card"><h2>Ask</h2><textarea id="q" rows="3" placeholder="e.g. Is patient P003 at risk tomorrow?"></textarea>
  <button id="go">Ask</button>
  <div class="chips" id="chips"></div></div>
 <div class="card" id="out" style="display:none"></div>
</div></main>
<div id="dashview">
 <div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
  <div><b>Patient risk, all patients</b><div class="mut" id="dsub"></div></div>
  <div style="margin-left:auto"><label class="mut">Readings up to </label><input type="date" id="ddate"> <button class="sec" id="dgo" style="width:auto;display:inline-block;margin:0 0 0 6px">Refresh</button></div></div>
 <div id="dbody">Loading...</div>
</div>
<div id="essview">
 <div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
  <div><b>Flower demand forecast, all flowers</b><div class="mut" id="esub"></div></div>
  <div style="margin-left:auto"><label class="mut">Forecast for </label><input type="date" id="edate"> <button class="sec" id="ego" style="width:auto;display:inline-block;margin:0 0 0 6px">Refresh</button></div></div>
 <div id="ebody">Loading...</div>
</div>
<script>
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const EX=['Will patient P003 be at risk after 2026-11-10?','How many roses will we sell on 2026-11-07?','Forecast marigold demand for 2026-11-08 (Diwali)','Forecast lilies for tomorrow','Is patient P003 at risk?','Is this patient at risk?','What is the capital of France?'];
$('chips').innerHTML=EX.map(e=>'<button class="sec">'+esc(e)+'</button>').join('');
document.querySelectorAll('.chips button').forEach(b=>b.onclick=()=>{$('q').value=b.textContent;ask();});
fetch('status').then(r=>r.json()).then(s=>$('mode').textContent='engine: '+s.mode);
function show(html){$('out').style.display='block';$('out').innerHTML=html;}
async function call(url,opt){const b=document.querySelectorAll('button');b.forEach(x=>x.disabled=true);
 try{const r=await fetch(url,opt),j=await r.json().catch(()=>({}));return{ok:r.ok,status:r.status,body:j};}
 catch(e){return{ok:false,status:0,body:{message:String(e)}};}finally{b.forEach(x=>x.disabled=false);}}
function route(r){return '<div class="mut">Routed to <b>'+esc((r.domain||'').toUpperCase())+'</b>'+['patientId','flower','date'].filter(k=>r[k]).map(k=>' &middot; '+k+': '+esc(r[k])).join('')+'</div>';}
function err(res){return '<div class="box '+(res.status===501?'warn':'err')+'"><b>'+(res.status===501?'Model not built yet':'Error '+res.status)+'</b><br>'+esc(res.body.message||'Request failed')+'</div>';}
function kv(o){return '<table>'+Object.entries(o).map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc(v)+'</td></tr>').join('')+'</table>';}
function hssCard(r){const hi=r.riskNextDay===1;
 return '<div class="box '+(hi?'err':'')+'"><b>'+(hi?'Flag for review':'No flag')+'</b>: patient '+esc(r.patientId)+', risk on '+esc(r.predictsFor)+' <span class="tag">probability '+esc(r.probability)+'</span><br><span class="mut">Based on readings up to '+esc(r.asOfDate)+'. Baseline (same status as today) says '+(r.baselineRiskNextDay?'risk':'no risk')+'.'+(r.actualNextDay===null||r.actualNextDay===undefined?'':' What actually happened next day: '+(r.actualNextDay?'risk':'no risk')+'.')+'</span></div>'+
 '<table><tr><th>Vital</th><th>Today</th><th>Avg previous 7 days</th><th>Change</th></tr>'+r.drivers.map(d=>'<tr><td>'+esc(d.feature)+'</td><td>'+d.today+'</td><td>'+d.avg7d+'</td><td>'+(d.change>0?'+':'')+d.change+'</td></tr>').join('')+'</table><div class="mut" style="margin-top:6px">'+esc(r.disclaimer)+'</div>';}
function essCard(r){
 return '<div class="box"><b>'+esc(r.flower)+' on '+esc(r.date)+': forecast '+r.forecastUnits+' units</b><br><span class="mut">Baseline (same day last week): '+r.baselineUnits+' &middot; Linear regression: '+r.linearUnits+(r.actualUnits===null||r.actualUnits===undefined?'':' &middot; Actual sold: '+r.actualUnits)+'</span></div>'+kv(r.features)+(r.caveats||[]).map(c=>'<div class="box warn mut">'+esc(c)+'</div>').join('');}
async function ask(){const q=$('q').value.trim();if(!q)return;show('Thinking...');
 const res=await call('ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:q})});
 if(!res.ok){show(err(res));return;}const d=res.body;
 if(d.outcome==='clarify'){show('<div class="box warn"><b>Need more information</b><br>'+esc(d.question)+'</div>'+route(d.route));return;}
 show(route(d.route)+(d.route.domain==='hss'?hssCard(d.result):essCard(d.result)));}
async function evaluate(dom){show('Evaluating...');const res=await call('evaluate/'+dom);
 if(!res.ok){show(err(res));return;}const d=res.body;
 const cols=[['Baseline',d.baseline],['Model',d.model],...Object.entries(d.others||{})];
 const keys=[...new Set(cols.flatMap(c=>Object.keys(c[1])))];
 show('<b>'+dom.toUpperCase()+' evaluation</b><div class="mut">Train: '+esc(d.trainPeriod)+'<br>Test: '+esc(d.testPeriod)+'</div><table><tr><th>Metric</th>'+cols.map(c=>'<th>'+esc(c[0])+'</th>').join('')+'</tr>'+
  keys.map(k=>'<tr><td>'+esc(k)+'</td>'+cols.map(c=>'<td>'+esc(c[1][k]??'')+'</td>').join('')+'</tr>').join('')+'</table>'+
  (d.weekly?'<h2 style="margin-top:14px">Rolling one-week WAPE (%)</h2><table><tr><th>Week starting</th><th>Baseline</th><th>Model</th></tr>'+d.weekly.map(w=>'<tr><td>'+esc(w.week)+'</td><td>'+w.baseline+'</td><td>'+w.model+'</td></tr>').join('')+'</table>':'')+
  '<h2 style="margin-top:14px">Notes</h2>'+(d.notes||[]).map(n=>'<div class="mut" style="margin:3px 0">'+esc(n)+'</div>').join('')+
  '<h2 style="margin-top:14px">Data gaps found</h2><table><tr><th>Gap</th><th>Rows</th><th>What we did</th></tr>'+d.gaps.map(g=>'<tr><td>'+esc(g.issue)+'</td><td>'+g.rowsAffected+'</td><td>'+esc(g.action)+'</td></tr>').join('')+'</table>');}

function setTab(t){const v={ask:'askview',dash:'dashview',ess:'essview'},b={ask:'tabask',dash:'tabdash',ess:'tabess'};
 for(const k in v){$(v[k]).style.display=k===t?(k==='ask'?'':'block'):'none';$(b[k]).className=k===t?'on':'';}
 if(t==='dash'&&!dashData)loadDash();if(t==='ess'&&!essData)loadEss();}
$('tabask').onclick=()=>setTab('ask');$('tabdash').onclick=()=>setTab('dash');$('tabess').onclick=()=>setTab('ess');
let dashData=null,filter='all';
async function loadDash(){$('dbody').innerHTML='Loading...';const q=$('ddate').value?'?date='+$('ddate').value:'';
 const res=await call('dashboard/hss'+q);if(!res.ok){$('dbody').innerHTML=err(res);return;}dashData=res.body;
 $('ddate').min=dashData.earliest;$('ddate').max=dashData.latest;$('ddate').value=dashData.date;renderDash();}
$('dgo').onclick=loadDash;
function spark(se,thr){const v=se.filter(x=>x!==null);if(v.length<2)return '<span class="mut">n/a</span>';
 const lo=Math.min(...v,thr??1e9)-1,hi=Math.max(...v,thr??-1e9)+1,w=120,h=30,n=se.length,X=i=>3+i*(w-6)/(n-1),Y=x=>h-3-((x-lo)/(hi-lo))*(h-6);
 let seg='',pts=[];se.forEach((x,i)=>{if(x===null){if(pts.length)seg+='<polyline fill="none" stroke="currentColor" stroke-width="1.6" points="'+pts.join(' ')+'"/>';pts=[];}else pts.push(X(i).toFixed(1)+','+Y(x).toFixed(1));});
 if(pts.length)seg+='<polyline fill="none" stroke="currentColor" stroke-width="1.6" points="'+pts.join(' ')+'"/>';
 const last=se.length-1,lv=se[last];
 return '<svg width="'+w+'" height="'+h+'" style="vertical-align:middle">'+(thr!=null?'<line x1="0" x2="'+w+'" y1="'+Y(thr)+'" y2="'+Y(thr)+'" stroke="#b42318" stroke-dasharray="3 3" stroke-width="1"/>':'')+seg+(lv!==null?'<circle cx="'+X(last)+'" cy="'+Y(lv)+'" r="2.6" fill="currentColor"/>':'')+'</svg>';}
function kpi(l,v,s,cls){return '<div class="kpi"><div class="l">'+l+'</div><div class="v" '+(cls?'style="color:var(--'+cls+')"':'')+'>'+v+'</div><div class="s">'+(s||'')+'</div></div>';}
function renderDash(){const d=dashData,k=d.kpis,m=d.model,o=d.outcomes;
 $('dsub').textContent='Evening of '+d.date+', predicting risk on '+d.predictsFor+(d.inTrainingPeriod?' (inside the training period, so not an out-of-sample test)':'');
 let h='<div class="kpis">'+
  kpi('Patients monitored',k.monitored,k.scored+' scored, '+k.noData+' without usable data')+
  kpi('Flagged for review',k.flagged,k.flaggedPct+'% of scored patients','bad')+
  kpi('New warnings',k.newWarnings,'flagged but not over the limit today (the baseline misses these)')+
  kpi('Over the limit today',k.atRiskToday,'SpO2 &lt; 92 or systolic &ge; 160')+
  kpi('On watch',k.watch,'probability 0.20 to '+d.threshold)+
  kpi('Average risk',k.avgProbability,'mean probability across scored patients')+
  kpi('No usable data',k.noData,'silence is not "well"; check the device',k.noData?'bad':'')+
  kpi('Model recall',m.recall+'%','baseline '+m.baselineRecall+'%; missed '+m.missed+' vs '+m.baselineMissed)+
  kpi('Model precision',m.precision+'%','baseline '+m.baselinePrecision+'%; '+m.falseAlarms+' false alarms')+'</div>';
 if(o)h+='<div class="card"><h2>What actually happened next day ('+d.predictsFor+')</h2>'+
  '<span class="badge b-high">Caught '+o.caught+'</span> <span class="badge b-watch">Missed '+o.missed+'</span> <span class="badge b-none">False alarms '+o.falseAlarms+'</span> <span class="badge b-low">Correctly clear '+o.correctClear+'</span></div>';
 const P=d.patients,cnt=f=>f==='all'?P.length:P.filter(p=>f==='nodata'?p.status==='no_data':p.band===f).length;
 h+='<div class="card"><div class="filters">'+[['all','All'],['high','Flagged'],['watch','Watch'],['low','Low'],['nodata','No data']].map(([f,l])=>'<button class="sec '+(filter===f?'on':'')+'" data-f="'+f+'">'+l+' ('+cnt(f)+')</button>').join('')+'</div>'+
  '<div class="tw"><table><tr><th>Patient</th><th>Risk tomorrow</th><th>Status</th><th class="n">SpO2 today / 7d avg</th><th class="n">Systolic BP</th><th class="n">Heart rate</th><th>SpO2, last 14 days <span class="mut">(dashed = 92 limit)</span></th>'+(o?'<th>Actual</th>':'')+'</tr>';
 for(const p of P){if(filter==='nodata'?p.status!=='no_data':filter!=='all'&&p.band!==filter)continue;
  if(p.status==='no_data'){h+='<tr><td><b>'+esc(p.patientId)+'</b></td><td colspan="2"><span class="badge b-none">No data</span> <span class="mut">'+esc(p.reason)+(p.lastReadingDate?' (last readings '+esc(p.lastReadingDate)+')':'')+'</span></td><td colspan="3"></td><td>'+spark(p.series.spo2,92)+'</td>'+(o?'<td></td>':'')+'</tr>';continue;}
  const v=p.vitals,ch=x=>(x>0?'+':'')+x,cls=p.band==='high'?'h':p.band==='watch'?'w':'';
  h+='<tr><td><b>'+esc(p.patientId)+'</b></td><td><span class="bar"><i class="'+cls+'" style="width:'+Math.round(p.probability*100)+'%"></i></span> '+p.probability.toFixed(2)+'</td>'+
   '<td><span class="badge b-'+p.band+'">'+(p.band==='high'?'Flag for review':p.band==='watch'?'Watch':'Low')+'</span>'+(p.riskToday?' <span class="badge b-high">over limit today</span>':p.newWarning?' <span class="badge b-watch">new warning</span>':'')+'</td>'+
   '<td class="n">'+v.spo2[0]+' / '+v.spo2[1]+' <span class="mut">('+ch(v.spo2[2])+')</span></td><td class="n">'+v.sys[0]+' <span class="mut">('+ch(v.sys[2])+')</span></td><td class="n">'+v.hr[0]+' <span class="mut">('+ch(v.hr[2])+')</span></td>'+
   '<td>'+spark(p.series.spo2,92)+'</td>'+(o?'<td>'+(p.actualNextDay===null?'':p.actualNextDay?'<span class="badge b-high">risk</span>':'<span class="badge b-low">ok</span>')+'</td>':'')+'</tr>';}
 h+='</table></div><div class="mut" style="margin-top:8px">Brackets show change versus the patient\'s own previous 7 days. '+esc(d.disclaimer)+'</div></div>';
 h+='<div class="card"><h2>Data quality</h2><table><tr><th>Gap</th><th>Rows</th><th>Handling</th></tr>'+d.dataQuality.map(g=>'<tr><td>'+esc(g.issue)+'</td><td>'+g.rowsAffected+'</td><td>'+esc(g.action)+'</td></tr>').join('')+'</table></div>';
 $('dbody').innerHTML=h;document.querySelectorAll('.filters button').forEach(b=>b.onclick=()=>{filter=b.dataset.f;renderDash();});}

let essData=null,eflt='all';
async function loadEss(){$('ebody').innerHTML='Loading...';const q=$('edate').value?'?date='+$('edate').value:'';
 const res=await call('dashboard/ess'+q);if(!res.ok){$('ebody').innerHTML=err(res);return;}essData=res.body;
 $('edate').min=essData.earliest;$('edate').max=essData.latest;$('edate').value=essData.date;renderEss();}
$('ego').onclick=loadEss;
function lineChart(rows,sel){const W=760,H=200,L=38,R=8,T=10,B=22,n=rows.length;if(n<2)return '';
 const all=rows.flatMap(r=>[r.actual,r.baseline,r.model]),lo=Math.floor(Math.min(...all)*0.9/10)*10,hi=Math.ceil(Math.max(...all)*1.05/10)*10;
 const X=i=>L+i*(W-L-R)/(n-1),Y=v=>T+(H-T-B)*(1-(v-lo)/(hi-lo)),pl=(k,c,dash)=>'<polyline fill="none" stroke="'+c+'" stroke-width="'+(k==='actual'?2:1.6)+'"'+(dash?' stroke-dasharray="4 3"':'')+' points="'+rows.map((r,i)=>X(i).toFixed(1)+','+Y(r[k]).toFixed(1)).join(' ')+'"/>';
 const si=rows.findIndex(r=>r.date===sel);
 let g='';for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4;g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="var(--line)"/><text x="'+(L-4)+'" y="'+(Y(v)+4)+'" text-anchor="end" font-size="10" fill="var(--mute)">'+Math.round(v)+'</text>';}
 return '<svg viewBox="0 0 '+W+' '+H+'" width="100%" style="max-width:'+W+'px">'+g+(si>=0?'<line x1="'+X(si)+'" x2="'+X(si)+'" y1="'+T+'" y2="'+(H-B)+'" stroke="var(--brand)" stroke-dasharray="2 3"/>':'')+
  pl('baseline','#8a94a8',true)+pl('actual','var(--ink)')+pl('model','var(--brand)')+
  '<text x="'+L+'" y="'+(H-6)+'" font-size="10" fill="var(--mute)">'+rows[0].date+'</text><text x="'+(W-R)+'" y="'+(H-6)+'" text-anchor="end" font-size="10" fill="var(--mute)">'+rows[n-1].date+'</text></svg>';}
function bars(se,fc){const v=se.filter(x=>x!==null).concat(fc!=null?[fc]:[]);if(!v.length)return '';const hi=Math.max(...v),w=150,h=34,n=se.length+(fc!=null?1:0),bw=(w-2)/n;
 return '<svg width="'+w+'" height="'+h+'" style="vertical-align:middle">'+se.map((x,i)=>x===null?'':'<rect x="'+(1+i*bw)+'" y="'+(h-1-(x/hi)*(h-4))+'" width="'+(bw-1)+'" height="'+((x/hi)*(h-4))+'" fill="#8a94a8"/>').join('')+(fc!=null?'<rect x="'+(1+se.length*bw)+'" y="'+(h-1-(fc/hi)*(h-4))+'" width="'+(bw-1)+'" height="'+((fc/hi)*(h-4))+'" fill="var(--brand)"/>':'')+'</svg>';}
function renderEss(){const d=essData,k=d.kpis,m=d.model,F=d.flowers;
 $('esub').textContent=(d.isFuture?'Tomorrow, ':'')+d.date+(d.inTrainingPeriod?' (inside the training period, so not an out-of-sample test)':'')+'. Model: random forest. Baseline: same day last week.';
 const sg=x=>(x>0?'+':'')+x;
 let h='<div class="kpis">'+
  kpi('Total forecast',k.totalForecast+' units',sg(k.vsLastWeekPct)+'% vs same day last week ('+k.totalBaseline+')')+
  kpi('Flowers on an event',k.flowersOnEvent,k.event?esc(k.event)+': expect large swings':'no event today')+
  kpi('Promotions',k.flowersOnPromo,'flowers with a planned promotion')+
  kpi('Stockouts, last 7 days',k.stockouts7,k.stockoutsFlowers+' flowers; sales understate demand',k.stockouts7?'bad':'')+
  kpi('Waste, last 7 days',k.wasted7+' units',k.wastedPct+'% of stock sold or thrown away')+
  kpi('Model WAPE',m.wape+'%','baseline '+m.baselineWape+'%; MAE '+m.mae+' vs '+m.baselineMae+' units')+
  kpi('Error cut',m.errorCut+'%','vs baseline (linear regression WAPE '+m.linearWape+'%)','ok')+
  kpi('Rolling 1-week WAPE',m.weeklyWape+'%','baseline '+m.baselineWeeklyWape+'%, avg of weekly scores')+'</div>';
 if(k.actualTotal!==null)h+='<div class="card"><h2>What actually sold on '+d.date+'</h2><span class="badge b-none">Actual '+k.actualTotal+' units</span> <span class="badge b-low">Model off by '+k.modelAbsError+'</span> <span class="badge b-watch">Baseline off by '+k.baselineAbsError+'</span> <span class="mut">(sum of absolute errors across flowers)</span></div>';
 h+='<div class="card"><h2>Total daily units, test period '+esc(m.testPeriod.split(' (')[0])+'</h2><div class="leg"><i style="border-color:var(--ink)"></i>Actual<i style="border-color:var(--brand)"></i>Model<i style="border-color:#8a94a8;border-top-style:dashed"></i>Baseline (same day last week)<i style="border-color:var(--brand);border-top-style:dotted"></i>Selected day</div>'+lineChart(d.chart,d.date)+'</div>';
 h+='<div class="card"><h2>Forecast by flower</h2><div class="tw"><table><tr><th>Flower</th><th class="n">Forecast</th><th class="n">Range</th><th class="n">Baseline</th><th class="n">vs last week</th><th>Last 28 days <span class="mut">(green = forecast)</span></th><th class="n">Stockouts 7d</th><th class="n">Waste 7d</th><th class="n">Test WAPE</th><th>Notes</th>'+(k.actualTotal!==null?'<th class="n">Actual</th>':'')+'</tr>';
 for(const f of F){if(f.status!=='forecast'){h+='<tr><td><b>'+esc(f.flower)+'</b></td><td colspan="9"><span class="badge b-none">No forecast</span> <span class="mut">'+esc(f.reason)+'</span></td></tr>';continue;}
  const tags=[f.event?'<span class="badge b-watch">'+esc(f.event)+'</span>':'',f.promotion?'<span class="badge b-low">promotion</span>':'',f.stockoutYesterday?'<span class="badge b-high">stockout yesterday</span>':''].join(' ');
  h+='<tr><td><b>'+esc(f.flower)+'</b></td><td class="n"><b style="font-size:17px">'+f.forecast+'</b></td><td class="n mut">'+f.low+' to '+f.high+'</td><td class="n">'+f.baseline+'</td><td class="n">'+sg(f.vsLastWeekPct)+'%</td><td>'+bars(f.series.units,f.forecast)+'</td>'+
   '<td class="n">'+f.stockouts7+'</td><td class="n">'+f.wasted7+'</td><td class="n">'+f.testWape+'% <span class="mut">(base '+f.testBaselineWape+'%)</span></td><td>'+tags+'</td>'+(k.actualTotal!==null?'<td class="n">'+f.actual+'</td>':'')+'</tr>';}
 h+='</table></div><div class="mut" style="margin-top:8px">'+d.caveats.map(esc).join(' ')+'</div></div>';
 h+='<div class="card"><h2>Rolling one-week WAPE (%)</h2><table><tr><th>Week starting</th><th class="n">Baseline</th><th class="n">Model</th></tr>'+m.weekly.map(w=>'<tr><td>'+esc(w.week)+'</td><td class="n">'+w.baseline+'</td><td class="n">'+w.model+'</td></tr>').join('')+'</table></div>';
 h+='<div class="card"><h2>Data quality</h2><table><tr><th>Gap</th><th>Rows</th><th>Handling</th></tr>'+d.dataQuality.map(g=>'<tr><td>'+esc(g.issue)+'</td><td>'+g.rowsAffected+'</td><td>'+esc(g.action)+'</td></tr>').join('')+'</table></div>';
 $('ebody').innerHTML=h;}
$('go').onclick=ask;$('evh').onclick=()=>evaluate('hss');$('eve').onclick=()=>evaluate('ess');
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))ask();});
</script></body></html>`;
