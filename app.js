'use strict';
// Gerenciador Operacional — celular (só consulta). As regras de cálculo
// seguem o app desktop (period_report, management_legacy, dock_rules).
const SB='https://ixsepuvorkddvnxwdezg.supabase.co/rest/v1';
const KEY='sb_publishable_sEvQlpi_DBf8xv8fTy-uiw_H_nixTVg';
const SHIFTS=['T01','T02','T03'];
const TZ=-3*3600e3;

// ---------- utilidades ----------
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v??'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toUpperCase().trim();
const hdr=v=>String(v??'').trim().toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
function num(x,d=1){let v=Number(x)||0;if(Math.abs(v)<0.5*10**-d)v=0;let t=v.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});if(d===1&&t.endsWith(',0'))t=t.slice(0,-2);return t.replace('-','−');}
const normNumber=v=>{const s=String(v??'').trim();return /^\d+$/.test(s)?(s.replace(/^0+/,'')||'0'):s;};
function parseDT(v){if(!v)return null;let s=String(v).trim().replace(' ','T');if(/^\d{4}-\d{2}-\d{2}$/.test(s))s+='T00:00:00';if(/[+-]\d{2}$/.test(s))s+=':00';if(!/(Z|[+-]\d{2}:?\d{2})$/i.test(s))s+='-03:00';const d=new Date(s);return isNaN(d)?null:d;}
const localISO=d=>new Date(d.getTime()+TZ).toISOString().slice(0,10);
const todayISO=()=>localISO(new Date());
function addDays(iso,n){const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
const ddmm=iso=>iso.slice(8,10)+'/'+iso.slice(5,7);
const ddmmyyyy=iso=>ddmm(iso)+'/'+iso.slice(0,4);
const monthStart=iso=>iso.slice(0,8)+'01';
function daysInMonth(iso){const [y,m]=iso.split('-').map(Number);return new Date(Date.UTC(y,m,0)).getUTCDate();}
const hhmm=d=>new Date(d.getTime()+TZ).toISOString().slice(11,16);
const dtLabel=v=>{const d=parseDT(v);return d?ddmm(localISO(d))+' '+hhmm(d):'—';};
function duration(sec){sec=Math.max(0,Math.floor(sec));const m=Math.floor(sec/60),days=Math.floor(m/1440),h=Math.floor((m%1440)/60),mi=m%60;return days?`${days}d ${String(h).padStart(2,'0')}h ${String(mi).padStart(2,'0')}min`:`${h}h ${String(mi).padStart(2,'0')}min`;}
const cap1=s=>String(s||'').toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase());
const plural=(n,a,b)=>`${n} ${n===1?a:b}`;
const cars=n=>plural(n,'carro','carros');
const vei=n=>plural(n,'veículo','veículos');

// ---------- Supabase ----------
async function get(table,params=''){
  let out=[],off=0;const page=1000;
  for(;;){
    const r=await fetch(`${SB}/${table}?${params}${params?'&':''}limit=${page}&offset=${off}`,{headers:{apikey:KEY,Accept:'application/json'}});
    if(!r.ok)throw new Error(`Não consegui ler ${table} (erro ${r.status}). Verifique a internet e toque em atualizar.`);
    const b=await r.json();out=out.concat(b);
    if(b.length<page)return out;off+=page;
  }
}
const inList=a=>'('+a.map(x=>encodeURIComponent(x)).join(',')+')';

const unit31=v=>/(^|[^A-Z0-9])31M($|[^A-Z0-9])/.test(norm(v));
const MAPA_COLS='remessa,descricao_remessa,origem,cliente,unidade_destino,data_agendamento_destino,data_faturamento,data_fim_carregamento,tipo_carga,tipo_equipamento,transportadora,operacao,status_remessa_geral,peso_t,atualizado_relatorio_em,'+
  'P_PAL:source_payload->>PALETIZADO,P_UD:source_payload->>UNIDADE_DESTINO,P_UD2:source_payload->>UNIDADE_DEST,P_CL:source_payload->>CLIENTE,P_EQ:source_payload->>EQUIPMENT_GROUP_GID,'+
  'P_SRG:source_payload->>STATUS_REMESSA_GERAL,P_DFC:source_payload->>DATA_FIM_CARREGAMENTO,P_TO:source_payload->>TIPO_OPERACAO,P_TPO:source_payload->>TIPO_PEDIDO_OTM,'+
  'P_UE:source_payload->>UNIDADE_EMBARCADORA,P_UO:source_payload->>UNIDADE_ORIGEM,P_SC:source_payload->>_app_scope';
async function getMapa(){
  const rows=await get('mapa_fretes_6','select='+MAPA_COLS+'&or=(origem.ilike.*31M*,cliente.ilike.*31M*,source_payload->>_app_scope.in.(31m,plate_link))');
  return rows.map(m=>{
    const raw={PALETIZADO:m.P_PAL,UNIDADE_DESTINO:m.P_UD,UNIDADE_DEST:m.P_UD2,CLIENTE:m.P_CL,EQUIPMENT_GROUP_GID:m.P_EQ,STATUS_REMESSA_GERAL:m.P_SRG,DATA_FIM_CARREGAMENTO:m.P_DFC,TIPO_OPERACAO:m.P_TO,TIPO_PEDIDO_OTM:m.P_TPO,UNIDADE_EMBARCADORA:m.P_UE,UNIDADE_ORIGEM:m.P_UO,_app_scope:m.P_SC};
    for(const k of Object.keys(m))if(k.startsWith('P_'))delete m[k];
    for(const k of Object.keys(raw))if(raw[k]==null)delete raw[k];
    m.source_payload=raw;return m;
  }).filter(m=>unit31(m.origem||m.source_payload.UNIDADE_EMBARCADORA||m.source_payload.UNIDADE_ORIGEM)||unit31(m.cliente||m.source_payload.CLIENTE)||m.source_payload._app_scope==='plate_link');
}

// ---------- regras compartilhadas ----------
const receiving=r=>{const t=norm(r&&r.tipo_operacao);return t.includes('RECEB')||t.includes('DESCARG');};
function loadType(v){const t=norm(v);if(t.includes('PALET')||t.includes('PALLET'))return 'Paletizada';if(t.includes('ESTIV'))return 'Estivada';return null;}
function mapLoadType(m){const flag=norm((m.source_payload||{}).PALETIZADO);return loadType(flag)||(['SIM','S','TRUE','1'].includes(flag)?'Paletizada':['NAO','N','FALSE','0'].includes(flag)?'Estivada':null)||loadType(m.tipo_carga);}
function group(r){
  const op=hdr(r.tipo_operacao);
  if(receiving(r))return 'RECEBIMENTO';
  const carga=hdr(r.tipo_carga);
  if(op.includes('transfer'))return carga.includes('palet')?'TRANSFERÊNCIA PALETIZADA':'TRANSFERÊNCIA ESTIVADA';
  if(op.includes('vend'))return 'VENDA';
  if(op.includes('receb'))return 'RECEBIMENTO';
  if(op.includes('devol'))return 'DEVOLUÇÃO';
  return null;
}
function isRodo(eq){let v=String(eq||'').trim().toUpperCase();if(v.startsWith('MDB.'))v=v.slice(4).trimStart();return v.split(/[_\s.-]/)[0]==='RODOTREM';}
// export_order.display_remessa: exportação identificada pela descrição da remessa
const ORDER_RE=/(?<![\w.])(\d{3}\.[A-Z]{2,10}\.\d{2})(?!\w)/i;
function displayRemessa(row,...sources){
  const out={...row};const op=norm(row.tipo_operacao);
  out.tipo_operacao={TRANSFERENCIA:'TRANSFERÊNCIA',BONIFICACAO:'BONIFICAÇÃO',EXPORTACAO:'EXPORTAÇÃO'}[op]||String(row.tipo_operacao||'').trim().toUpperCase();
  const all=[row,...sources].filter(Boolean);
  const text=all.map(x=>String(x.descricao_remessa||'')).join(' ');const types=all.map(x=>String(x.tipo_operacao||''));
  const folded=norm(text+' '+types.join(' '));const order=text.match(ORDER_RE);
  if(/\bEXPORT(ACAO|ATION)?\b/.test(folded)||(order&&types.some(t=>t.toUpperCase()==='VENDA')))out.tipo_operacao='EXPORTAÇÃO';
  const d=sources.find(x=>x&&x.descricao_remessa);if(d)out.descricao_remessa=d.descricao_remessa;
  return out;
}
function enrich(rows,transfers,mapa){
  const rec=new Map(transfers.map(r=>[normNumber(r.remessa),r]));
  const mp=new Map(mapa.map(r=>[normNumber(r.remessa),r]));
  return rows.map(src=>{
    const n=normNumber(src.remessa);const ma=mp.get(n)||{};const rc=rec.get(n)||{};
    const row=displayRemessa(src,ma);
    if(!String(row.tipo_operacao||'').trim()&&(rec.has(n)||['RECEBIDO','DESCARREGANDO'].includes(norm(row.status))))row.tipo_operacao='RECEBIMENTO';
    if(!row.data_faturamento&&ma.data_faturamento)row.data_faturamento=ma.data_faturamento;
    if(receiving(row)){
      row.tipo_carga=loadType(row.tipo_carga)||mapLoadType(ma)||loadType(rc.tipo_carga)||row.tipo_carga;
      if(!row.peso)row.peso=rc.peso_t||ma.peso_t||row.peso;
      if(!row.origem)row.origem=rc.origem||ma.origem;
      if(!row.transportadora)row.transportadora=ma.transportadora;
    }
    // peso lançado em kg por engano (nenhum veículo leva mais de 100 t): converte para t
    if(Number(row.peso)>100){row._pesoKg=Number(row.peso);row.peso=Number(row.peso)/1000;}
    row._equip=ma.tipo_equipamento||(ma.source_payload||{}).EQUIPMENT_GROUP_GID||'';
    return row;
  });
}

// metas e resumo por operação (management_legacy._management_summary)
const GROUPS=['RECEBIMENTO','VENDA','TRANSFERÊNCIA ESTIVADA','TRANSFERÊNCIA PALETIZADA','DEVOLUÇÃO'];
const LABELS={'TRANSFERÊNCIA ESTIVADA':'DRP ESTIVADO','TRANSFERÊNCIA PALETIZADA':'DRP PALETIZADO'};
function summary(shift,metas,params,rows){
  const turnos=shift==='Todos'?SHIFTS:[shift];
  const mm=new Map((metas||[]).map(x=>[String(x.operacao||'')+'|'+String(x.turno||''),x]));
  const capPal=Number((params||{}).ton_veiculo_paletizado)||0,capEst=Number((params||{}).ton_veiculo_estivado)||0;
  const real={},seen={};GROUPS.forEach(g=>{real[g]=0;seen[g]=new Set();});
  for(const r of rows){const g=group(r);if(!g)continue;const n=String(r.remessa||r.id);if(seen[g].has(n))continue;real[g]+=Number(r.peso)||0;seen[g].add(n);}
  const ceil=(t,c)=>t>0&&c>0?Math.ceil(t/c):0;
  function one(g,t){
    if(g==='TRANSFERÊNCIA ESTIVADA'){const ton=Number((mm.get('Transferência|'+t)||{}).tons_estivadas)||0;return [ton,ceil(ton,capEst)];}
    if(g==='TRANSFERÊNCIA PALETIZADA'){const ton=Number((mm.get('Transferência|'+t)||{}).tons_paletizadas)||0;return [ton,ceil(ton,capPal)];}
    const op={VENDA:'Venda',RECEBIMENTO:'Recebimento'}[g];if(!op)return [0,0];
    const x=mm.get(op+'|'+t)||{};const pal=Number(x.tons_paletizadas)||0,est=Number(x.tons_estivadas)||0;
    return [pal+est,ceil(pal,capPal)+ceil(est,capEst)];
  }
  const out=[];let mt=0,mc=0,rt=0,rc=0;
  for(const g of GROUPS){
    let a=0,b=0;for(const t of turnos){const [x,y]=one(g,t);a+=x;b+=y;}
    const c=real[g],d=seen[g].size;
    if(g==='DEVOLUÇÃO'&&!c&&!d)continue;
    out.push({group:g,label:LABELS[g]||g,meta_ton:a,meta_carro:b,real_ton:c,real_carro:d});
    mt+=a;mc+=b;rt+=c;rc+=d;
  }
  return {rows:out,meta_ton:mt,meta_carro:mc,real_ton:rt,real_carro:rc,gap_ton:rt-mt};
}
const nice=l=>{let t=String(l).trim();t=t.charAt(0).toUpperCase()+t.slice(1).toLowerCase();return t.replace(/drp/gi,'DRP');};

// ---------- dados em memória ----------
const store={metas:new Map()};
async function base(force){
  if(store.base&&!force)return store.base;
  store.base=(async()=>{
    const [rem,tr,mapa]=await Promise.all([get('remessas','select=*&order=id.asc'),get('sgr_transferencias_recebimento','select=remessa,destino,origem,tipo_carga,peso_t,operacao'),getMapa()]);
    store.stamp=new Date();
    const rows=enrich(rem,tr,mapa);
    return {rows,byNum:new Map(rows.map(r=>[String(r.remessa),r])),transfers:tr,mapa};
  })();
  store.base.catch(()=>{store.base=null;});
  return store.base;
}
async function metasFor(month){
  if(!store.metas.has(month))store.metas.set(month,Promise.all([get('metas_operacionais','select=*&mes_referencia=eq.'+month),get('metas_parametros','select=*&mes_referencia=eq.'+month)]).then(([m,p])=>[m,p[0]||null]));
  return store.metas.get(month);
}
function clearCache(){store.base=null;store.metas=new Map();store.docas=null;store.ref=null;}

// ---------- estado e navegação ----------
const today=todayISO();
const state={tab:'resumo',
  resumo:{start:today,end:today,shift:'Todos',unit:'t'},
  farol:{day:today,shift:'T01'},
  conf:{start:monthStart(today),end:today,shift:'Todos',sort:'ton',all:false},
  docas:{day:today,mode:'todos',allDest:false},
  patio:{day:today,status:'Todas',q:'',open:null},
  fat:{start:today,end:today,scope:'todos',allUf:false,allRem:false},
  itens:{q:'',from:'patio'}};
let shareText='';let renderSeq=0;

const ICON_REFRESH='<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';
const ICON_SHARE='<svg viewBox="0 0 24 24"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/></svg>';
function header(title,controls,canShare=true){
  document.getElementById('top').innerHTML=`<div class="hrow"><div><div class="brand">GERENCIADOR OPERACIONAL</div><h1>${esc(title)}</h1></div><div class="hbtns"><button class="icon" id="refresh" aria-label="Atualizar dados">${ICON_REFRESH}</button>${canShare?`<button class="share" id="share" disabled>${ICON_SHARE}Compartilhar</button>`:''}</div></div>${controls}`;
  document.getElementById('refresh').onclick=()=>{clearCache();render();};
  const s=document.getElementById('share');if(s)s.onclick=()=>doShare();
}
function setShare(text){shareText=text;pendingFile=null;const s=document.getElementById('share');if(s)s.disabled=!text;}
let h2cPromise=null,pendingFile=null;
function loadH2C(){
  if(window.html2canvas)return Promise.resolve(window.html2canvas);
  if(!h2cPromise)h2cPromise=new Promise((ok,ko)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';s.onload=()=>ok(window.html2canvas);s.onerror=()=>{h2cPromise=null;ko(new Error('html2canvas'));};document.head.appendChild(s);});
  return h2cPromise;
}
async function snapshot(){
  const h2c=await loadH2C();
  const realIns=[...document.querySelectorAll('#top input,#view input')];
  const box=document.createElement('div');box.className='shot';
  const top=document.getElementById('top').cloneNode(true);top.removeAttribute('id');
  const v=document.getElementById('view').cloneNode(true);v.removeAttribute('id');
  box.appendChild(top);box.appendChild(v);
  // inputs viram texto (html2canvas desenha mal campos de data)
  [...box.querySelectorAll('input')].forEach((inp,i)=>{
    const val=realIns[i]?realIns[i].value:inp.value;
    if(!val){inp.remove();return;}
    const d=document.createElement('div');d.className='fakein';
    d.textContent=/^\d{4}-\d{2}-\d{2}$/.test(val)?val.split('-').reverse().join('/'):val;
    inp.replaceWith(d);
  });
  box.querySelectorAll('.hbtns,.more').forEach(e=>e.remove());
  document.body.appendChild(box);
  try{
    const c=await h2c(box,{scale:2,backgroundColor:'#ffffff',logging:false});
    return await new Promise(r=>c.toBlob(r,'image/png'));
  }finally{box.remove();}
}
async function doShare(){
  if(!shareText)return;
  const btn=document.getElementById('share');
  if(pendingFile){const f=pendingFile;pendingFile=null;if(btn)btn.classList.remove('ready');try{await navigator.share({files:[f],text:shareText});}catch(e){}return;}
  if(navigator.share&&navigator.canShare){
    if(btn)btn.disabled=true;
    toast('Gerando imagem…');
    let file=null;
    try{const blob=await snapshot();if(blob)file=new File([blob],'gerenciador.png',{type:'image/png'});}
    catch(e){console.warn('snapshot',e);}
    if(btn)btn.disabled=!shareText;
    if(file&&navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file],text:shareText});return;}
      catch(e){
        if(e.name==='AbortError')return;
        if(e.name==='NotAllowedError'){pendingFile=file;if(btn)btn.classList.add('ready');toast('Imagem pronta — toque em Compartilhar de novo');return;}
      }
    }
  }
  if(navigator.share){try{await navigator.share({text:shareText});return;}catch(e){if(e.name==='AbortError')return;}}
  location.href='https://wa.me/?text='+encodeURIComponent(shareText);
}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2200);}
const view=()=>document.getElementById('view');
function bind(id,ev,fn){const el=document.getElementById(id);if(el)el.addEventListener(ev,fn);}
function pills(id,items,current){return `<div class="pills" id="${id}">${items.map(([v,l])=>`<button class="pill${v===current?' on':''}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;}
function bindPills(id,fn){const el=document.getElementById(id);if(el)el.querySelectorAll('button').forEach(b=>b.onclick=()=>fn(b.dataset.v));}
function stampLine(){return store.stamp?`<div class="stamp">Dados atualizados às ${hhmm(store.stamp)} • só consulta</div>`:'';}

async function render(){
  const [tab,arg]=(location.hash||'#patio').slice(1).split('/');
  state.tab=['resumo','farol','conferentes','docas','patio','faturamento','itens'].includes(tab)?tab:'patio';
  if(state.tab==='itens'){if(arg!==undefined)state.itens.q=decodeURIComponent(arg);else state.itens.from='itens';}
  const navTab=state.tab==='itens'&&state.itens.from!=='itens'?state.itens.from:state.tab;
  document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.tab===navTab));
  const seq=++renderSeq;setShare('');
  const screens={resumo:Resumo,farol:Farol,conferentes:Conferentes,docas:Docas,patio:Patio,faturamento:Faturamento,itens:Itens};
  const scr=screens[state.tab];
  scr.header();
  view().innerHTML='<div class="loading">Carregando…</div>';
  try{
    const html=await scr.body();
    if(seq!==renderSeq)return;
    view().innerHTML=html+stampLine();view().scrollTop=0;
    scr.after&&scr.after();
  }catch(e){
    if(seq!==renderSeq)return;
    view().innerHTML=`<div class="err">${esc(e.message||e)}</div>`;
  }
}
window.addEventListener('hashchange',render);

// ======================= RESUMO DIÁRIO =======================
async function calcResumo(start,end,shift){
  const b=await base();
  const begin=start<monthStart(end)?start:monthStart(end);
  const links=await get('farol_remessas',`select=data_referencia,turno,remessa,fracao_carga,tipo_equipamento&data_referencia=gte.${begin}&data_referencia=lte.${end}`);
  const allocated=new Map(),pointings=new Map();
  for(const l of links){
    const d=String(l.data_referencia).slice(0,10);const r=b.byNum.get(String(l.remessa));
    if(!r||d<begin||d>end)continue;
    const f=Number(l.fracao_carga)||1;const rodo=isRodo(l.tipo_equipamento||r.tipo_equipamento);
    if(!allocated.has(d))allocated.set(d,[]);
    allocated.get(d).push([l.turno,{...r,peso:(Number(r.peso)||0)*f,_rodo:rodo,_cars:rodo?2*f:1}]);
    const n=String(r.remessa);if(!pointings.has(n))pointings.set(n,[]);pointings.get(n).push([d,l.turno,f]);
  }
  const totals=new Map();const cap={};SHIFTS.forEach(t=>cap[t]=[0,0]);const days=[];const shiftCars={};SHIFTS.forEach(t=>shiftCars[t]=0);
  let monthly=0,drp=0,elapsed=0,m=null,p=null;
  for(let day=begin;day<=end;day=addDays(day,1)){
    [m,p]=await metasFor(monthStart(day));
    const pointed=allocated.get(day)||[];
    const merged=new Map();
    for(const [t,r] of pointed){
      if(shift!=='Todos'&&shift!==t)continue;
      const n=String(r.remessa);const prev=merged.get(n);
      const c=prev&&r._rodo?Math.min(2,r._cars+prev._cars):r._rodo?r._cars:1;
      merged.set(n,{...r,peso:r.peso+(prev?prev.peso:0),_cars:c});
    }
    const selected=[...merged.values()];const operated=pointed.length>0;
    const s=summary(shift,m,p,selected);
    const cbg={};for(const r of selected){const g=group(r);cbg[g]=(cbg[g]||0)+r._cars;}
    for(const r of s.rows)r.real_carro=Math.round(cbg[r.group]||0);
    if(!operated)for(const r of s.rows){r.meta_ton=0;r.meta_carro=0;}
    if(monthStart(day)===monthStart(end)){
      monthly+=s.real_ton;elapsed+=operated?1:0;
      drp+=s.rows.filter(r=>r.group.startsWith('TRANSFER')).reduce((a,r)=>a+r.real_ton,0);
    }
    if(day<start)continue;
    const values={T01:0,T02:0,T03:0};
    for(const [t,r] of pointed){
      if(!(t in values)||(shift!=='Todos'&&shift!==t))continue;
      const g=group(r);
      if(g){values[t]+=r.peso;shiftCars[t]+=r._cars;}
      const dest=norm(r.destino).replace(/^MDB\./,'');
      if(dest==='SAL_432'&&norm(r.transportadora).includes('FROTA PROPRIA')&&g==='TRANSFERÊNCIA PALETIZADA'){cap[t][0]+=Math.round(r._cars);cap[t][1]+=r.peso;}
    }
    days.push([day,values.T01,values.T02,values.T03,values.T01+values.T02+values.T03]);
    for(const r of s.rows){if(!totals.has(r.label))totals.set(r.label,[0,0,0,0]);const x=totals.get(r.label);x[0]+=r.meta_ton;x[1]+=r.meta_carro;x[2]+=r.real_ton;x[3]+=r.real_carro;}
  }
  const daily=summary(shift,m,p,[]);
  const operating=Number((p||{}).dias_operacao)||0;
  elapsed=Math.min(elapsed,operating);
  const remaining=Math.min(operating-elapsed,daysInMonth(end)-Number(end.slice(8,10)));
  const target=daily.meta_ton*operating;
  const targetD=daily.rows.filter(r=>r.group.startsWith('TRANSFER')).reduce((a,r)=>a+r.meta_ton,0)*operating;
  const needed=(goal,actual)=>remaining>0?num(Math.max(goal-actual,0)/remaining)+' t/dia':'—';
  const all=[0,0,0,0];for(const v of totals.values())v.forEach((x,i)=>all[i]+=x);
  const projection=elapsed?num(drp/elapsed*operating)+' t':'—';
  const capRows=SHIFTS.filter(t=>shift==='Todos'||shift===t).map(t=>[t,cap[t][0],cap[t][1]]);
  const capTot=[capRows.reduce((a,r)=>a+r[1],0),capRows.reduce((a,r)=>a+r[2],0)];
  // texto do WhatsApp (igual ao desktop)
  const [a,bb,c,d]=all;const saldo=v=>(v>=0?'✓ ':'▼ ')+num(v);
  const sd=new Date(start+'T12:00:00Z'),ed=new Date(end+'T12:00:00Z');
  const span=start===end?ddmm(start):start.slice(0,7)===end.slice(0,7)?`${start.slice(8,10)} a ${ddmm(end)}`:`${ddmm(start)} a ${ddmm(end)}`;
  const shiftLabel=shift==='Todos'?'Todos os turnos':shift;
  const lines=[`📊 *RESUMO DIÁRIO | ${span} | ${shiftLabel}*`,`Movimentamos *${num(c)} t em ${cars(d)}*. A meta do período era de ${num(a)} t e ${cars(bb)}.`];
  const deficits=[...totals.entries()].filter(([,v])=>v[2]<v[0]).map(([l])=>l.toLowerCase().replace(/drp/g,'DRP'));
  if(c>=a&&d>=bb)lines.push(`✓ *Meta do período atingida* (+${num(c-a)} t e +${cars(d-bb)}).`);
  else lines.push(`${saldo(c-a).split(' ')[0]} *Saldo de ${num(c-a)} t e ${num(d-bb)} carros*`+(deficits.length?', em '+(deficits.length>1?deficits.slice(0,-1).join(', ')+' e '+deficits.at(-1):deficits[0])+'.':'.'));
  lines.push('','🚚 *DRP | Fechamento do mês*',`Realizado de *${num(drp)} t* até ${ddmm(end)}.`+(elapsed?` No ritmo atual, a projeção é fechar em *${projection}*.`:'')+(remaining>0&&drp<targetD?` Para atingir a meta de *${num(targetD)} t*, precisamos de *${needed(targetD,drp)}*.`:` Meta do mês: *${num(targetD)} t*.`));
  lines.push('','📍 *CAP paletizado para SAL_432*',...capRows.map(([t,n,w])=>n?`${t} · ${cars(n)} · ${num(w)} t`:`${t} · Sem viagens`),`*Total: ${cars(capTot[0])} · ${num(capTot[1])} t*`);
  // avisos (só na tela)
  const pointedEver=new Set(links.map(l=>String(l.remessa)));
  const missing=b.rows.filter(r=>{if(receiving(r)||!group(r))return false;const st=parseDT(r.data_faturamento);if(!st)return false;const dd=localISO(st);return dd>=start&&dd<=end&&!pointedEver.has(String(r.remessa));});
  const doubled=[...pointings.entries()].filter(([,it])=>it.reduce((x,[, ,f])=>x+f,0)>1.0001&&it.some(([dd])=>dd>=start&&dd<=end));
  return {target,monthly,needed,totals,all,days,shiftCars,drp,targetD,projection,capRows,capTot,text:lines.join('\n'),missing,doubled,remaining};
}
const Resumo={
  header(){const s=state.resumo;header('Resumo Diário',`<div class="ctl"><input type="date" id="r-start" value="${s.start}"><span class="sep">a</span><input type="date" id="r-end" value="${s.end}"></div>`+pills('r-shift',[['Todos','Todos'],...SHIFTS.map(t=>[t,t])],s.shift));
    bind('r-start','change',e=>{s.start=e.target.value||today;if(s.end<s.start)s.end=s.start;render();});
    bind('r-end','change',e=>{s.end=e.target.value||today;if(s.end<s.start)s.start=s.end;render();});
    bindPills('r-shift',v=>{s.shift=v;render();});},
  async body(){
    const s=state.resumo;const r=await calcResumo(s.start,s.end,s.shift);setShare(r.text);
    const t=s.unit==='t';
    const sal=v=>`<span class="${v>=0?'ok':'bad'}">${v>=0?'✓':'▼'} ${t?num(Math.abs(v)):Math.abs(v)}</span>`;
    let rows='';
    for(const [l,[a,b,c,d]] of r.totals)rows+=`<tr><td>${esc(nice(l))}</td><td>${t?num(a):b}</td><td class="b">${t?num(c):d}</td><td>${sal(t?c-a:d-b)}</td></tr>`;
    const [a,b,c,d]=r.all;
    rows+=`<tr class="tot"><td>TOTAL</td><td>${t?num(a):b}</td><td>${t?num(c):d}</td><td>${sal(t?c-a:d-b)}</td></tr>`;
    let html=`<div class="grid g2">
      <div class="kpi"><div class="l">Meta do mês</div><div class="v">${num(r.target)} t</div></div>
      <div class="kpi"><div class="l">Realizado no mês</div><div class="v">${num(r.monthly)} t</div></div>
      <div class="kpi"><div class="l">Faltam</div><div class="v">${num(Math.max(r.target-r.monthly,0))} t</div></div>
      <div class="kpi"><div class="l">Necessário</div><div class="v">${r.needed(r.target,r.monthly)}</div></div></div>
    <div class="card"><div class="ch">Resumo por operação<div class="seg" id="r-unit"><button data-v="t" class="${t?'on':''}">t</button><button data-v="c" class="${t?'':'on'}">carros</button></div></div>
      <table><tr><th>Operação</th><th class="meta">Meta</th><th>Real</th><th>Saldo</th></tr>${rows}</table></div>`;
    const shifts=SHIFTS.filter(x=>s.shift==='Todos'||s.shift===x);
    const tot=k=>r.days.reduce((x,dd)=>x+dd[k],0);
    html+=`<div class="card"><div class="ch">Toneladas por turno</div><div class="grid g3" style="padding:10px">${shifts.map(x=>`<div style="text-align:center"><div class="muted" style="font-size:12px">${x}</div><div style="font-size:17px;font-weight:700">${num(tot(SHIFTS.indexOf(x)+1))} t</div><div class="muted" style="font-size:11px">${cars(Math.round(r.shiftCars[x]))}</div></div>`).join('')}</div>`;
    if(r.days.length>1)html+=`<table><tr><th>Dia</th>${shifts.map(x=>`<th>${x}</th>`).join('')}<th>Total</th></tr>${r.days.map(dd=>`<tr><td>${ddmm(dd[0])}</td>${shifts.map(x=>`<td>${num(dd[SHIFTS.indexOf(x)+1])}</td>`).join('')}<td class="b">${num(shifts.reduce((y,x)=>y+dd[SHIFTS.indexOf(x)+1],0))}</td></tr>`).join('')}</table>`;
    html+=`</div><div class="card"><div class="ch">DRP • Fechamento do mês</div><div class="grid g2" style="padding:10px">
      <div class="kpi" style="border:0;padding:0"><div class="l">Realizado</div><div class="v">${num(r.drp)} t</div></div>
      <div class="kpi" style="border:0;padding:0"><div class="l">Meta</div><div class="v">${num(r.targetD)} t</div></div>
      <div class="kpi" style="border:0;padding:0"><div class="l">Projeção</div><div class="v">${r.projection}</div></div>
      <div class="kpi" style="border:0;padding:0"><div class="l">Necessário</div><div class="v ${r.drp<r.targetD?'bad':''}">${r.needed(r.targetD,r.drp)}</div></div></div></div>
    <div class="card"><div class="ch">CAP paletizado → SAL_432<small>${cars(r.capTot[0])} · ${num(r.capTot[1])} t</small></div><div class="list">${r.capRows.map(([x,n,w])=>`<div><span>${x}</span><span class="r">${n?`<b>${cars(n)}</b> · ${num(w)} t`:'<span class="muted">Sem viagens</span>'}</span></div>`).join('')}</div></div>`;
    if(r.doubled.length)html+=`<div class="card"><div class="ch" style="background:#c0262f">Atenção • ${r.doubled.length} apontada(s) mais de uma vez</div><div class="list">${r.doubled.map(([n,it])=>`<div><b>${esc(n)}</b><span class="sub r">${it.sort().map(([dd,tt,f])=>`${ddmm(dd)} ${tt} (${num(f)})`).join(' · ')}</span></div>`).join('')}</div></div>`;
    return html;
  },
  after(){bind('r-miss','click',()=>{state.resumo.allMissing=!state.resumo.allMissing;render();});const el=document.getElementById('r-unit');if(el)el.querySelectorAll('button').forEach(b=>b.onclick=()=>{state.resumo.unit=b.dataset.v;render();});}
};

// ======================= FAROL DO TURNO =======================
const ATIVIDADES=['Expedição CD I','Recebimento','Repack','Paletes','Expedição CD II','Diversos','Triagem'];
function diaria(r){
  const start=parseDT(r.data_apresentacao);if(!start)return '—';
  const done=['CARREGADO','RECEBIDO','REPROVADO'].includes(norm(r.status));
  const end=parseDT(r.data_fim_carregamento)||parseDT(r.data_fim_descarga)||parseDT(r.liberado_em)||(done?null:new Date());
  if(!end)return '—';
  return duration((end-start)/1000)+(done?'':' (em andamento)');
}
const FUNCOES={'AUXILIAR DE OP LOGISTICAS':'Auxiliar','OPERADOR DE TRANSPALETEIRA':'Transpaleteira','OPERADOR DE EMPILHADEIRA':'Empilhadeira','CONFERENTE':'Conferente','APONTAMENTO':'Apontamento','CONTROLADOR DE PATIO':'Controlador de pátio','AUXILIAR ADMINISTRATIVO':'Aux. administrativo','LIDER DE LOGISTICA':'Líder de logística'};
const funcao=f=>FUNCOES[norm(f)]||cap1(f).replace(/ (De|Da|Do|E) /g,m=>m.toLowerCase());
function statusChip(st){
  const map={'Carregado':['#16A34A','transparent'],'No Pátio':['#fff','#073B7A'],'Em Carregamento':['#3b2a00','#FBBF24'],'Recebido':['#0284c7','transparent'],'Descarregando':['#fff','#14B8A6'],'Reprovado':['#fff','#EF4444']};
  const [c,bg]=map[st]||['#4a6378','transparent'];
  return `<span class="chip" style="color:${c};background:${bg};${bg!=='transparent'?'border-color:'+bg:''}">${esc(st||'Agendada')}</span>`;
}
async function calcFarol(day,shift){
  const b=await base();
  const [[m,p],hcs,pres,ativ,links]=await Promise.all([metasFor(monthStart(day)),
    get('cadastro_hc_sumula',`select=*&ativo=eq.true&turno=eq.${shift}&order=nome_colaborador.asc`),
    get('sumula_presenca',`select=hc_id,status&data_referencia=eq.${day}&turno=eq.${shift}`),
    get('farol_atividades',`select=*&data_referencia=eq.${day}&turno=eq.${shift}`),
    get('farol_remessas',`select=*&data_referencia=eq.${day}&turno=eq.${shift}&order=criado_em.asc`)]);
  const byLink=new Map(links.map(l=>[String(l.remessa),l]));
  const rows=links.map(l=>b.byNum.get(String(l.remessa).trim())).filter(Boolean).map(r=>{const f=Number(byLink.get(String(r.remessa)).fracao_carga)||1;return {...r,peso_total:r.peso,peso:(Number(r.peso)||0)*f,fracao_carga:f};});
  const s=summary(shift,m,p,rows);
  let hc=0;for(const a of ativ)for(const k of ['auxiliar','empilhador','transpaleteiro'])hc+=Math.max(0,parseInt(Number(a[k])||0));
  const tonHC=hc>0?s.real_ton/hc:0;
  const perf=s.meta_ton>0?(s.real_ton/s.meta_ton-1)*100:0;
  const hit=s.meta_ton>0?s.real_ton>=s.meta_ton:true;
  const st=new Map(pres.map(x=>[String(x.hc_id),String(x.status||'')]));
  const byFunc=new Map();let present=0;
  for(const h of hcs){const f=String(h.funcao||'Sem função');if(!byFunc.has(f))byFunc.set(f,{hc:0,presente:0,folga:0,falta:0,outros:0});const it=byFunc.get(f);it.hc++;const x=st.get(String(h.id))||'Não validado';
    if(x==='Presente'){it.presente++;present++;}else if(x==='Folga'||x==='Férias')it.folga++;else if(x==='Falta')it.falta++;else if(x==='Atestado'||x==='Afastado')it.outros++;}
  const g=k=>(s.rows.find(r=>r.group===k)||{}).real_ton||0;
  const volumes={'Transferência':g('TRANSFERÊNCIA ESTIVADA')+g('TRANSFERÊNCIA PALETIZADA'),'Vendas':g('VENDA'),'Recebimento':g('RECEBIMENTO'),'Devolução':g('DEVOLUÇÃO')};
  const act=new Map(ativ.map(a=>[String(a.atividade),a]));
  return {s,hc,tonHC,perf,hit,byFunc,present,total:hcs.length,volumes,act,rows};
}
const Farol={
  header(){const s=state.farol;header('Farol do turno',`<div class="ctl"><input type="date" id="f-day" value="${s.day}"></div>`+pills('f-shift',SHIFTS.map(t=>[t,t]),s.shift));
    bind('f-day','change',e=>{s.day=e.target.value||today;render();});bindPills('f-shift',v=>{s.shift=v;render();});},
  async body(){
    const st=state.farol;const f=await calcFarol(st.day,st.shift);const s=f.s;
    const perf=(f.perf>=0?'+':'−')+num(Math.abs(f.perf))+'%';
    const lines=[`🚦 *FAROL | ${ddmm(st.day)} | ${st.shift}*`,`${f.hit?'✓ *META BATIDA*':'▼ *ABAIXO DA META*'} (${perf})`,`Real *${num(s.real_ton)} t* de ${num(s.meta_ton)} t · gap ${num(s.gap_ton)} t`,`${cars(s.real_carro)} de ${s.meta_carro} previstos · HC ${f.hc} · ${num(f.tonHC,2)} t/HC`,''];
    for(const r of s.rows)lines.push(`${r.real_ton>=r.meta_ton?'✓':'▼'} ${nice(r.label)}: ${num(r.real_ton)} de ${num(r.meta_ton)} t (${r.real_carro}/${r.meta_carro} carros)`);
    setShare(lines.join('\n'));
    let html=`<div class="banner ${f.hit?'ok':'bad'}"><div><div class="t">${f.hit?'META BATIDA':'ABAIXO DA META'}</div><div class="sub">Performance ${perf}</div></div><div><div class="big">${num(s.real_ton)} t</div><div class="sub" style="text-align:right">de ${num(s.meta_ton)} t</div></div></div>
    <div class="grid g3">
      <div class="kpi blue"><div class="l">Meta dia</div><div class="v">${num(s.meta_ton)} t</div><div class="s">${cars(s.meta_carro)}</div></div>
      <div class="kpi ${f.hit?'green':'red'}"><div class="l">Real</div><div class="v">${num(s.real_ton)} t</div><div class="s">${cars(s.real_carro)}</div></div>
      <div class="kpi ${f.hit?'green':'red'}"><div class="l">Gap</div><div class="v">${num(s.gap_ton)} t</div></div>
      <div class="kpi"><div class="l">HC dia</div><div class="v">${f.hc}</div><div class="s">produtivo</div></div>
      <div class="kpi"><div class="l">Ton / HC</div><div class="v">${num(f.tonHC,2)}</div></div>
      <div class="kpi"><div class="l">Presentes</div><div class="v">${f.present} de ${f.total}</div><div class="s">Súmula</div></div></div>`;
    html+=`<div class="card"><div class="ch">Meta × Real por operação</div><table><tr><th>Operação</th><th class="meta">Meta t</th><th>Real t</th><th>Carros</th></tr>${s.rows.map(r=>`<tr><td>${esc(nice(r.label))}</td><td>${num(r.meta_ton)}</td><td class="b ${r.meta_ton||r.real_ton?(r.real_ton>=r.meta_ton?'ok':'bad'):'muted'}">${r.meta_ton||r.real_ton?(r.real_ton>=r.meta_ton?'✓ ':'▼ '):''}${num(r.real_ton)}</td><td>${r.real_carro}/${r.meta_carro}</td></tr>`).join('')}<tr class="tot"><td>TOTAL</td><td>${num(s.meta_ton)}</td><td class="${f.hit?'ok':'bad'}">${f.hit?'✓':'▼'} ${num(s.real_ton)}</td><td>${s.real_carro}/${s.meta_carro}</td></tr></table></div>`;
    html+=`<div class="card"><div class="ch">Volumes reais do turno</div><div class="grid g2" style="padding:10px">${Object.entries(f.volumes).map(([k,v])=>`<div class="kpi" style="border:0;padding:0"><div class="l">${k.toUpperCase()}</div><div class="v" style="font-size:16px">${num(v)} t</div></div>`).join('')}</div></div>`;
    const used=ATIVIDADES.filter(a=>{const x=f.act.get(a)||{};return (Number(x.auxiliar)||0)+(Number(x.empilhador)||0)+(Number(x.transpaleteiro)||0)>0;});
    const zero=ATIVIDADES.filter(a=>!used.includes(a));
    const sum=k=>ATIVIDADES.reduce((x,a)=>x+(Number((f.act.get(a)||{})[k])||0),0);
    html+=`<div class="card"><div class="ch">Divisão de pessoas por atividade</div>${used.length?`<table><tr><th>Atividade</th><th>Aux.</th><th>Empil.</th><th>Transp.</th></tr>${used.map(a=>{const x=f.act.get(a)||{};return `<tr><td>${esc(a)}</td><td>${Number(x.auxiliar)||0}</td><td>${Number(x.empilhador)||0}</td><td>${Number(x.transpaleteiro)||0}</td></tr>`;}).join('')}<tr class="tot"><td>TOTAL ${f.hc}</td><td>${sum('auxiliar')}</td><td>${sum('empilhador')}</td><td>${sum('transpaleteiro')}</td></tr></table>${zero.length?`<div class="muted" style="padding:6px 12px;font-size:11px;border-top:1px solid #e3ebf3">${zero.join(', ')}: 0</div>`:''}`:'<div class="empty">Divisão de pessoas ainda não lançada no desktop.</div>'}</div>`;
    html+=`<div class="card"><div class="ch">HC do turno • Súmula</div>${f.byFunc.size?`<table><tr><th>Função</th><th>HC</th><th>Pres.</th><th>Folga</th><th>Falta</th><th>Atest.</th></tr>${[...f.byFunc.entries()].sort().map(([k,v])=>{const bad=v.falta||v.outros;return `<tr class="${bad?'bad':''}"><td>${esc(funcao(k))}</td><td>${v.hc}</td><td>${v.presente}</td><td>${v.folga}</td><td class="${v.falta?'b bad':''}">${v.falta}</td><td class="${v.outros?'b bad':''}">${v.outros}</td></tr>`;}).join('')}</table>`:'<div class="empty">Sem HC cadastrado para o turno.</div>'}</div>`;
    html+=`<div class="card"><div class="ch">Remessas acompanhadas (${f.rows.length})</div>${f.rows.length?`<div class="list">${f.rows.map(r=>`<div><div style="min-width:0"><b>${esc(r.remessa)}</b> <span class="sub">· ${esc(receiving(r)?(r.origem||'—'):(r.destino||'—'))}</span><div class="sub">${esc(nice(group(r)||r.tipo_operacao||'—'))}${norm(r.transportadora).includes('FROTA PROPRIA')?' · CAP':''}${r.fracao_carga===0.5?' · 1 vagão (50%)':''}</div><div class="sub">${esc(cap1(r.responsavel)||'—')} · ${diaria(r)}</div></div><div class="r"><b>${num(r.peso)} t</b><div style="margin-top:3px">${statusChip(r.status)}</div></div></div>`).join('')}</div>`:'<div class="empty">Nenhuma remessa apontada neste turno.</div>'}</div>`;
    return html;
  }
};

// ======================= FAROL DOS CONFERENTES =======================
async function refData(){
  if(!store.ref)store.ref=Promise.all([get('cadastro_conferentes','select=*&ativo=eq.true'),get('cadastro_hc_sumula','select=*&ativo=eq.true'),get('cadastro_equipes','select=*')]);
  store.ref.catch(()=>{store.ref=null;});
  return store.ref;
}
async function attachEquipment(rows){
  const nums=[...new Set(rows.map(r=>normNumber(r.remessa)).filter(Boolean))];const eq=new Map();
  const batches=[];for(let i=0;i<nums.length;i+=150)batches.push(nums.slice(i,i+150));
  await Promise.all(batches.map(async bt=>{for(const r of await get('mapa_fretes_6','select=remessa,tipo_equipamento&remessa=in.'+inList(bt)))if(r.tipo_equipamento)eq.set(normNumber(r.remessa),r.tipo_equipamento);}));
  return rows.map(r=>({...r,tipo_equipamento:eq.get(normNumber(r.remessa))||r.tipo_equipamento}));
}
function auxList(v){if(typeof v==='string'){try{v=JSON.parse(v);}catch{v=[];}}return Array.isArray(v)?v:[];}
function bucket(s){s=String(s||'Sem apontamento').trim();if(s==='Presente')return 'presente';if(['Falta','Atestado','Afastado'].includes(s))return 'ausencia';if(['Folga','Férias'].includes(s))return 'fora';return 'sem';}
function roster(team,master,hcs){
  const turno=String(master.turno||team.turno||'').trim();
  const rows=hcs.filter(r=>r.ativo!==false&&String(r.turno||'').trim()===turno);
  const byId=new Map(rows.map(r=>[String(r.id),r]));
  const byMat=new Map(rows.filter(r=>String(r.matricula||'').trim()).map(r=>[String(r.matricula).trim(),r]));
  const byName=new Map(rows.filter(r=>String(r.nome_colaborador||'').trim()).map(r=>[hdr(r.nome_colaborador),r]));
  let conf=null;const mat=String(master.matricula||'').trim();
  if(mat)conf=byMat.get(mat);if(!conf)conf=byName.get(hdr(master.nome));
  const members=[{hc_id:conf?conf.id:null,nome:master.nome||team.conferente_nome||'Conferente',papel:'Conferente'}];
  const seen=new Set(conf&&conf.id!=null?[String(conf.id)]:[]);
  for(const s of auxList(team.auxiliares)){const cur=byId.get(String(s.hc_id||''));if(!cur)continue;const id=String(cur.id);if(seen.has(id))continue;seen.add(id);members.push({hc_id:cur.id,nome:cur.nome_colaborador||s.nome||'Auxiliar',papel:'Auxiliar'});}
  return members;
}
function productivity(start,endEx,conferentes,hcs,teams,rows,pres,shift){
  const confById=new Map(conferentes.filter(r=>r.ativo!==false).map(r=>[String(r.id),r]));
  const presence=new Map(pres.map(r=>[`${String(r.data_referencia||'').slice(0,10)}|${String(r.turno||'').trim()}|${r.hc_id??''}`,String(r.status||'Não validado')]));
  const dates=[];for(let d=start;d<endEx;d=addDays(d,1))dates.push(d);
  const key=(t,c)=>String(t||'').trim().toUpperCase()+'|'+hdr(c);
  const groups=new Map(),teamMap=new Map();
  const blank=(t,c,reg,members)=>({turno:t,conferente:c,registered:reg,members,remessas:new Set(),est:new Set(),pal:new Set(),cars:new Map(),ton:0,byDay:new Map(dates.map(d=>[d,new Set()])),inc:0});
  for(const team of teams){
    if(team.ativo===false)continue;const master=confById.get(String(team.conferente_id||''));if(!master)continue;
    const turno=String(master.turno||team.turno||'').trim();if(!SHIFTS.includes(turno))continue;if(shift!=='Todos'&&turno!==shift)continue;
    const c=String(master.nome||team.conferente_nome||'').trim();if(!c)continue;
    const id='team:'+team.id;groups.set(id,blank(turno,c,true,roster({...team,turno},master,hcs)));teamMap.set(key(turno,c),id);
  }
  for(const r of rows){
    const turno=String(r.turno||'').trim(),c=String(r.responsavel||'').trim();if(!turno||!c)continue;if(shift!=='Todos'&&turno!==shift)continue;
    const day=String(r.data_remessa||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<start||day>=endEx)continue;
    let id=teamMap.get(key(turno,c));
    if(!id||!groups.has(id)){id=`un:${turno}:${hdr(c)}`;if(!groups.has(id))groups.set(id,blank(turno,c,false,[]));}
    const g=groups.get(id);const n=String(r.remessa||r.id||'').trim();if(!n||g.remessas.has(n))continue;
    g.remessas.add(n);g.cars.set(n,String(r.tipo_equipamento||'').toUpperCase().includes('RODO')?2:1);
    const t=Number(r.peso)||0;g.ton+=t;const cn=hdr(r.tipo_carga);
    if(cn.includes('estiv'))g.est.add(n);else if(cn.includes('palet'))g.pal.add(n);
    if(g.byDay.has(day))g.byDay.get(day).add(n);
  }
  const out=[];
  for(const g of groups.values()){
    let present=0,aus=0,fora=0,sem=0;
    for(const d of dates){
      const ops=(g.byDay.get(d)||new Set()).size;
      for(const m of g.members){
        const s=m.hc_id==null?'Sem apontamento':(presence.get(`${d}|${g.turno}|${m.hc_id}`)||'Sem apontamento');
        const b=bucket(s);if(b==='presente')present++;else if(b==='ausencia')aus++;else if(b==='fora')fora++;else sem++;
        if(m.papel==='Conferente'&&ops&&s!=='Presente')g.inc++;
      }
    }
    const carsOf=set=>[...set].reduce((x,n)=>x+(g.cars.get(n)||1),0);
    const veic=[...g.cars.values()].reduce((x,y)=>x+y,0);
    out.push({...g,veiculos:veic,qtd_est:carsOf(g.est),qtd_pal:carsOf(g.pal),hc_cad:g.registered?g.members.length:0,hc_pres:present/Math.max(dates.length,1),ausencias:aus,fora,sem,ton_hc:present?g.ton/present:0,vei_hc:present?veic/present:0});
  }
  const reg=out.filter(x=>x.registered);
  return {summary:out,totals:{equipes:reg.length,veiculos:out.reduce((a,x)=>a+x.veiculos,0),est:out.reduce((a,x)=>a+x.qtd_est,0),pal:out.reduce((a,x)=>a+x.qtd_pal,0),ton:out.reduce((a,x)=>a+x.ton,0),aus:reg.reduce((a,x)=>a+x.ausencias,0),inc:out.reduce((a,x)=>a+x.inc,0)}};
}
async function calcConf(start,end,shift){
  const endEx=addDays(end,1);
  const sh=shift==='Todos'?'':`&turno=eq.${shift}`;
  const [[conferentes,hcs,teams],rows,pres]=await Promise.all([refData(),
    get('remessas',`select=id,remessa,data_remessa,turno,responsavel,tipo_carga,peso,status&data_remessa=gte.${start}&data_remessa=lt.${endEx}&status=in.(Carregado,Recebido)${sh}&order=data_remessa.asc,id.asc`),
    get('sumula_presenca',`select=data_referencia,turno,hc_id,status&data_referencia=gte.${start}&data_referencia=lt.${endEx}${sh}`)]);
  return productivity(start,endEx,conferentes,hcs,teams,await attachEquipment(rows),pres,shift);
}
const Conferentes={
  header(){const s=state.conf;header('Farol dos conferentes',`<div class="ctl"><input type="date" id="c-start" value="${s.start}"><span class="sep">a</span><input type="date" id="c-end" value="${s.end}"></div>`+pills('c-shift',[['Todos','Todos'],...SHIFTS.map(t=>[t,t])],s.shift));
    bind('c-start','change',e=>{s.start=e.target.value||today;if(s.end<s.start)s.end=s.start;render();});
    bind('c-end','change',e=>{s.end=e.target.value||today;if(s.end<s.start)s.start=s.end;render();});
    bindPills('c-shift',v=>{s.shift=v;render();});},
  async body(){
    const s=state.conf;const d=await calcConf(s.start,s.end,s.shift);const t=d.totals;
    const reg=d.summary.filter(x=>x.registered);const un=d.summary.filter(x=>!x.registered);
    const sorters={ton:(a,b)=>b.ton-a.ton,tonhc:(a,b)=>b.ton_hc-a.ton_hc,veic:(a,b)=>b.veiculos-a.veiculos};
    reg.sort(sorters[s.sort]);
    const max=Math.max(...reg.map(x=>x.ton),1);
    const span=s.start===s.end?ddmm(s.start):`${ddmm(s.start)} a ${ddmm(s.end)}`;
    setShare([`👷 *FAROL DOS CONFERENTES | ${span} | ${s.shift==='Todos'?'Todos os turnos':s.shift}*`,`${vei(t.veiculos)} (${t.est} est · ${t.pal} pal) · *${num(t.ton)} t*`,'',...reg.filter(x=>x.ton>0).map((x,i)=>`${i+1}. ${cap1(x.conferente)} (${x.turno}) — ${num(x.ton)} t · ${vei(x.veiculos)} · ${num(x.ton_hc)} t/HC`),...(un.length?['',`Sem equipe cadastrada: ${vei(un.reduce((a,x)=>a+x.veiculos,0))} · ${num(un.reduce((a,x)=>a+x.ton,0))} t`]:[])].join('\n'));
    let html=`<div class="grid g3">
      <div class="kpi"><div class="l">Veículos</div><div class="v">${t.veiculos}</div><div class="s">${t.est} est · ${t.pal} pal</div></div>
      <div class="kpi"><div class="l">Toneladas</div><div class="v">${num(t.ton)}</div><div class="s">${plural(t.equipes,'equipe','equipes')}</div></div>
      <div class="kpi ${t.inc?'red':''}"><div class="l">Alertas</div><div class="v">${t.inc}</div><div class="s">${plural(t.aus,'ausência','ausências')}</div></div></div>
      <div class="hrow"><span class="muted" style="font-size:12px">Ordenar por</span><div class="seg" id="c-sort">${[['ton','Toneladas'],['tonhc','t/HC'],['veic','Veículos']].map(([v,l])=>`<button data-v="${v}" class="${s.sort===v?'on':''}">${l}</button>`).join('')}</div></div>`;
    const list=s.all?reg:reg.slice(0,8);
    html+=list.map((x,i)=>`<div class="rank"><div class="top"><div style="display:flex;align-items:center;gap:8px;min-width:0"><span class="pos${i<3?' p':''}">${i+1}</span><div style="min-width:0"><div class="name">${esc(cap1(x.conferente))}</div><div class="muted" style="font-size:11px">${x.turno} · equipe de ${x.hc_cad} · ${num(x.hc_pres)} presentes/dia</div></div></div><div style="font-size:17px;font-weight:700;color:#0f3d6e;flex:none">${num(x.ton)} t</div></div><div class="bar"><div style="width:${Math.round(x.ton/max*100)}%"></div></div><div class="row"><span><b>${x.veiculos}</b> veículos (${x.qtd_est} est · ${x.qtd_pal} pal)</span><span><b>${num(x.ton_hc)}</b> t/HC</span></div>${x.inc?`<div class="alert">⚠ ${plural(x.inc,'dia','dias')} com veículo apontado e conferente fora da Súmula</div>`:''}${x.ausencias?`<div class="muted" style="font-size:11px;margin-top:4px">${plural(x.ausencias,'ausência','ausências')} na equipe</div>`:''}</div>`).join('')||'<div class="empty">Nenhuma equipe cadastrada para o filtro.</div>';
    if(reg.length>8)html+=`<button class="more" id="c-all">${s.all?'Mostrar menos':`Ver todos (${reg.length})`}</button>`;
    if(un.length)html+=`<div class="note"><b>Sem equipe cadastrada:</b> ${vei(un.reduce((a,x)=>a+x.veiculos,0))} · ${num(un.reduce((a,x)=>a+x.ton,0))} t apontados para conferentes fora da equipe do turno (${un.sort((a,b)=>b.ton-a.ton).slice(0,4).map(x=>`${esc(cap1(x.conferente))} ${x.turno}`).join(', ')}).</div>`;
    return html;
  },
  after(){const el=document.getElementById('c-sort');if(el)el.querySelectorAll('button').forEach(b=>b.onclick=()=>{state.conf.sort=b.dataset.v;render();});bind('c-all','click',()=>{state.conf.all=!state.conf.all;render();});}
};

// ======================= CONTROLE DE DOCAS =======================
const numKey=v=>{v=String(v??'').trim().toUpperCase().replace(/^MDB\./,'');return v.replace(/^0+/,'')||v;};
const gma=v=>{v=String(v??'').trim().toUpperCase().replace(/^MDB\./,'');return v==='GMA'||unit31(v);};
function isAdjustment(...sources){const f=['operation_text','tipo_operacao','operacao','TIPO_OPERACAO','OPERACAO','TIPO_PEDIDO_OTM'];for(const s of sources){if(!s)continue;for(const rec of [s,s.source_payload||{}])for(const k of f)if(norm(rec[k]).includes('AJUSTE'))return true;}return false;}
function receivingDuration(eq){const t=norm(eq);return t.includes('RODO')?8:t.includes('CARRETA')?4:null;}
function reportAgendas(operational,sgr,brlog,mapa,transfers){
  const index=rows=>{const m=new Map();for(const r of rows)if(r.remessa)m.set(numKey(r.remessa),r);return m;};
  const stamps=mapa.map(r=>parseDT(r.atualizado_relatorio_em)).filter(Boolean);
  const latest=stamps.length?Math.max(...stamps.map(d=>d.getTime())):null;
  const current=mapa.filter(r=>!latest||(parseDT(r.atualizado_relatorio_em)||{getTime:()=>0}).getTime()===latest);
  const op=index(operational),sg=index(sgr),br=index(brlog),mp=index(current),tr=index(transfers);
  const result=[];
  const nonEmpty=o=>Object.fromEntries(Object.entries(o||{}).filter(([,v])=>v!==null&&v!==undefined&&v!==''));
  function resolveDest(n,details){
    const sr=sg.get(n)||{},bl=br.get(n)||{},ma=mp.get(n)||{},o=op.get(n)||{};
    for(const v of [sr.unidade_dest,sr.destino_cliente,o.destino,bl.destino_cliente,ma.unidade_destino,ma.cliente]){const u=String(v||'').trim().toUpperCase().replace(/^MDB\./,'');if(/^[A-Z][A-Z0-9]{0,7}_[A-Z0-9]{2,6}$/.test(u))return u;}
    for(const v of [sr.destino_cliente,o.destino,bl.destino_cliente,ma.cliente,details.destino,details.cidade_destino]){const s=String(v||'').trim();if(s&&!/^\d+$/.test(s))return s;}
    return '';
  }
  function add(n,kind,start,end,agenda,sources){
    const details={};for(const s of sources)Object.assign(details,nonEmpty(s));
    const o=op.get(n)||{};const info={...details,...nonEmpty(o)};
    result.push({key:kind+':'+n,remessa:n,kind,start,end,agenda,details:resolveDest(n,details),operation_text:String(details.tipo_operacao||details.operacao||''),cargo:String(details.tipo_carga||''),transportadora:String(details.transportadora||''),info,yard_status:String(o.status||'').trim(),weight_t:details.peso_t});
  }
  const both=[...new Set([...sg.keys(),...br.keys()])].filter(n=>mp.has(n)).sort();
  for(const n of both){
    const sr=sg.get(n)||{},bl=br.get(n)||{},ma=mp.get(n)||{};
    if(!gma(sr.origem||bl.origem||ma.origem))continue;
    if(isAdjustment(op.get(n)||{},sr,bl,ma))continue;
    const start=sr.data_agenda_origem||bl.data_agenda_origem;
    add(n,'expedicao',start,sr.data_agenda_origem?sr.data_fim_agenda_origem:null,start,[bl,ma,sr]);
  }
  for(const [n,ma] of [...mp.entries()].sort()){
    const sr=sg.get(n)||{},bl=br.get(n)||{},t=tr.get(n)||{};
    if(isAdjustment(op.get(n)||{},sr,bl,ma,t))continue;
    const raw=ma.source_payload||{};
    const dest=ma.cliente||raw.CLIENTE||ma.unidade_destino||raw.UNIDADE_DESTINO||raw.UNIDADE_DEST;
    const known=!!(t.remessa&&gma(t.destino));
    if(!([ma.unidade_destino,raw.UNIDADE_DESTINO,raw.UNIDADE_DEST].some(gma)||gma(dest)||gma(sr.unidade_dest)||gma(bl.destino_cliente)||known))continue;
    if(gma(ma.origem))continue;
    const agenda=ma.data_agendamento_destino||t.data_agendamento_destino||sr.data_agendamento_destino||bl.data_agendamento_destino;
    add(n,'recebimento',agenda,null,agenda,[t,bl,sr,ma]);
  }
  return result;
}
function realized(row){
  const info=row.info||{},raw=info.source_payload||{};
  if(row.kind==='recebimento')return norm(row.yard_status)==='RECEBIDO'||!!info.data_fim_descarga;
  const state=norm(info.status_remessa_geral||raw.STATUS_REMESSA_GERAL);
  return ['CARREGADO','RECEBIDO'].includes(norm(row.yard_status))||!!(info.data_fim_carregamento||raw.DATA_FIM_CARREGAMENTO)||['CARREGADO','EXPEDIDO','FINALIZADO'].some(t=>state.includes(t));
}
function pendingPresentation(row){
  const info=row.info||{},raw=info.source_payload||{};const state=norm(info.status_remessa_geral||raw.STATUS_REMESSA_GERAL);
  const already=['NO_PATIO','EM_CARREGAMENTO','CARREGADO','EXPEDIDO','FINALIZADO'].some(t=>state.includes(t));
  return row.kind==='expedicao'&&!row.yard_status&&!info.data_apresentacao&&!already&&!realized(row);
}
function category(row){if(row.kind==='recebimento')return 'recebimento';const t=String(row.operation_text||'').toUpperCase();if(t.includes('VENDA'))return 'vendas';if(t.includes('TRANSFER'))return 'transferencias';return 'outros';}
async function docasRows(){
  if(!store.docas)store.docas=(async()=>{const b=await base();const [sgr,brlog]=await Promise.all([
      get('sgr_remessas','select=remessa,origem,unidade_dest,destino_cliente,cliente,data_agenda_origem,data_fim_agenda_origem,data_agendamento_destino,tipo_carga,tipo_operacao,transportadora,peso_t'),
      get('brlog_remessas','select=remessa,origem,destino_cliente,data_agenda_origem,transportadora,peso_t')]);
    return reportAgendas(b.rows,sgr,brlog,b.mapa,b.transfers);})();
  store.docas.catch(()=>{store.docas=null;});
  return store.docas;
}
function dockDay(rows,day,mode){
  const items=[],seen=new Set();
  for(const r of rows){
    if(mode!=='todos'&&r.kind!==mode)continue;
    const st=parseDT(r.start)||parseDT(r.agenda);const k=r.remessa+'|'+r.kind;
    if(!st||localISO(st)!==day||seen.has(k)||isAdjustment(r,r.info||{}))continue;seen.add(k);
    let w=Number(r.weight_t)||0;if(!(w>=0&&isFinite(w)))w=0;
    const cat=category(r);
    items.push({r,cat,pal:norm(r.cargo).includes('PALET'),weight:w,done:realized(r),pending:pendingPresentation(r),cap:norm(r.transportadora).includes('FROTA PROPRIA')&&['transferencias','recebimento'].includes(cat),dest:String(r.details||'Não informado')});
  }
  return items;
}
const agg=sel=>({total:sel.length,est:sel.filter(i=>!i.pal).length,pal:sel.filter(i=>i.pal).length,planned:sel.reduce((a,i)=>a+i.weight,0),done:sel.reduce((a,i)=>a+(i.done?i.weight:0),0),doneN:sel.filter(i=>i.done).length,pending:sel.filter(i=>i.pending).length,pending_t:sel.reduce((a,i)=>a+(i.pending?i.weight:0),0)});
const mix=g=>[g.est?plural(g.est,'estivado','estivados'):'',g.pal?plural(g.pal,'paletizado','paletizados'):''].filter(Boolean).join(' · ');
const CATS=[['vendas','Vendas','🚚','saídas para clientes','venda'],['transferencias','Transferências','🔄','saídas para outras filiais','transferência'],['recebimento','Recebimento','📥','entradas agendadas para descarga na unidade','recebimento'],['outros','Outros','📦','demais agendamentos','outros']];
const Docas={
  header(){const s=state.docas;header('Controle de Docas',`<div class="ctl"><input type="date" id="d-day" value="${s.day}"></div>`+pills('d-mode',[['todos','Todos'],['expedicao','Expedição'],['recebimento','Recebimento']],s.mode));
    bind('d-day','change',e=>{s.day=e.target.value||today;render();});bindPills('d-mode',v=>{s.mode=v;render();});},
  async body(){
    const s=state.docas;const rows=await docasRows();const items=dockDay(rows,s.day,s.mode);const total=agg(items);
    const modeLabel={todos:'Todos',expedicao:'Expedição',recebimento:'Recebimento'}[s.mode];
    const show=CATS.filter(c=>(c[0]==='recebimento'&&s.mode!=='expedicao')||(['vendas','transferencias'].includes(c[0])&&s.mode!=='recebimento')||items.some(i=>i.cat===c[0]));
    const lines=[`📋 *CONTROLE DE DOCAS | ${ddmm(s.day)} | ${modeLabel}*`,`*Total agendado: ${vei(total.total)}`+(total.total?` (${mix(total)})`:'')+` · ${num(total.planned)} t previstas · ${num(total.done)} t realizadas*`];
    let trs=`<tr class="tot"><td>Total</td><td>${total.total}</td><td>${total.est}</td><td>${total.pal}</td><td>${num(total.planned)}</td><td>${num(total.done)}</td></tr>`;
    for(const [k,title,icon,desc] of show){
      const sel=items.filter(i=>i.cat===k),g=agg(sel);
      trs+=`<tr><td>${title}${g.pending?`<div class="sub bad" style="font-size:10px">${g.pending} pendente${g.pending>1?'s':''}</div>`:''}</td><td>${g.total}</td><td>${g.est}</td><td>${g.pal}</td><td>${num(g.planned)}</td><td class="b">${num(g.done)}</td></tr>`;
      lines.push('',`${icon} *${title}* — ${desc}`,g.total?`${vei(g.total)} (${mix(g)}) · ${num(g.planned)} t previstas · ${num(g.done)} t realizadas`:'Sem agendamento no dia.');
      const cg=agg(sel.filter(i=>i.cap));
      if(cg.total){trs+=`<tr><td class="muted">↳ CAP frota própria</td><td>${cg.total}</td><td>${cg.est}</td><td>${cg.pal}</td><td>${num(cg.planned)}</td><td class="b">${num(cg.done)}</td></tr>`;lines.push(`↳ *CAP (frota própria):* ${vei(cg.total)} (${mix(cg)}) · ${num(cg.planned)} t previstas · ${num(cg.done)} t realizadas`);}
    }
    if(total.pending){const parts=CATS.filter(c=>items.some(i=>i.pending&&i.cat===c[0])).map(c=>`${items.filter(i=>i.pending&&i.cat===c[0]).length} de ${c[4]}`);const j=parts.length>1?parts.slice(0,-1).join(', ')+' e '+parts.at(-1):(parts[0]||'');
      lines.push('',`⏳ *Pendentes de apresentação* — dos ${vei(total.total)} agendados para o dia, ${total.pending} ainda aguarda${total.pending>1?'m':''} apresentação${j?': '+j:''}. Juntos, representam *${num(total.pending_t)} t previstas*.`);}
    else lines.push('','✓ *Sem pendentes de apresentação.*');
    setShare(lines.join('\n'));
    const names={vendas:'Venda',transferencias:'Transferência',recebimento:'Recebimento',outros:'Outros'};
    const dests=new Map();for(const i of items){if(!dests.has(i.dest))dests.set(i.dest,[]);dests.get(i.dest).push(i);}
    const dl=[...dests.entries()].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
    const shown=s.allDest?dl:dl.slice(0,6);
    let html=`<div class="grid g3">
      <div class="kpi"><div class="l">Agendados</div><div class="v">${total.total}</div><div class="s">${num(total.planned)} t</div></div>
      <div class="kpi green"><div class="l">Realizado</div><div class="v">${num(total.done)} t</div><div class="s">${vei(total.doneN)}</div></div>
      <div class="kpi ${total.pending?'red':''}"><div class="l">Pendentes</div><div class="v">${total.pending}</div><div class="s">${num(total.pending_t)} t</div></div></div>
    <div class="card"><div class="ch">Por tipo</div><table><tr><th>Tipo</th><th>Veíc.</th><th>Est.</th><th>Pal.</th><th>Prev. t</th><th>Real t</th></tr>${trs}</table></div>
    <div class="card"><div class="ch">Por destino</div>${dl.length?`<div class="list">${shown.map(([d,sel])=>{const g=agg(sel);const kinds=[...new Set(sel.map(i=>names[i.cat]))].sort();if(sel.some(i=>i.cap))kinds.push('CAP');return `<div><div style="min-width:0"><b>${esc(d)}</b><div class="sub">${kinds.join(' · ')} · ${vei(g.total)}${mix(g)?' ('+mix(g)+')':''}</div></div><div class="r"><b>${num(g.planned)} t</b><div class="sub ${g.done>=g.planned&&g.planned>0?'ok':g.done>0?'':'bad'}">${num(g.done)} t realizadas</div></div></div>`;}).join('')}</div>${dl.length>6?`<button class="more" id="d-all">${s.allDest?'Mostrar menos':`Ver todos (${dl.length})`}</button>`:''}`:'<div class="empty">Sem agendamento no dia.</div>'}</div>`;
    return html;
  },
  after(){bind('d-all','click',()=>{state.docas.allDest=!state.docas.allDest;render();});}
};

// ======================= PÁTIO (só visualização) =======================
const ACTIVE=['No Pátio','Em Carregamento','Descarregando'];
const STATUS_COLOR={'No Pátio':'#073B7A','Em Carregamento':'#F59E0B','Descarregando':'#14B8A6','Carregado':'#16A34A','Recebido':'#0EA5E9','Reprovado':'#EF4444','Agendada':'#94A3B8','AG. Chegada':'#7C3AED'};
const Patio={
  header(){const s=state.patio;header('Pátio',`<div class="ctl"><input class="search" id="p-q" placeholder="Buscar remessa ou placa" value="${esc(s.q)}" style="flex:2"><input type="date" id="p-day" value="${s.day}" style="flex:1.2"></div>`,false);
    let tm;bind('p-q','input',e=>{clearTimeout(tm);tm=setTimeout(()=>{s.q=e.target.value;s.open=null;Patio.fill();},250);});
    bind('p-day','change',e=>{s.day=e.target.value||today;s.status='Todas';render();});},
  rows:[],
  async body(){
    const s=state.patio;const b=await base();
    this.rows=b.rows.filter(r=>{const a=parseDT(r.data_apresentacao)||parseDT(r.data_agenda);return (a&&localISO(a)===s.day)||(s.day===today&&ACTIVE.includes(r.status));})
      .sort((x,y)=>(ACTIVE.includes(y.status)-ACTIVE.includes(x.status))||String(y.data_apresentacao||'').localeCompare(String(x.data_apresentacao||'')));
    return '<div id="p-sum" style="display:flex;flex-direction:column;gap:10px"></div><div id="p-list" style="display:flex;flex-direction:column;gap:8px"></div>';
  },
  after(){this.fill();},
  fill(){
    const s=state.patio;const q=norm(s.q);
    const match=r=>!q||[r.remessa,r.destino,r.origem,r.placa_cavalo,r.placa_carreta,r.transportadora].some(v=>norm(v).includes(q));
    const base=this.rows.filter(match);
    const counts=new Map();for(const r of base){const k=r.status||'Agendada';counts.set(k,(counts.get(k)||0)+1);}
    const order=['No Pátio','Em Carregamento','Descarregando','Carregado','Recebido','Reprovado','Agendada'];
    const keys=[...counts.keys()].sort((a,b)=>(order.indexOf(a)+1||99)-(order.indexOf(b)+1||99));
    if(s.status!=='Todas'&&!counts.has(s.status))s.status='Todas';
    const tons=k=>base.filter(r=>k==='Todas'||(r.status||'Agendada')===k).reduce((a,r)=>a+(Number(r.peso)||0),0);
    const act=base.filter(r=>ACTIVE.includes(r.status));const live=s.day===today;
    const heroRows=live?act:base;
    const wait=act.map(r=>[r,parseDT(r.data_apresentacao)]).filter(x=>x[1]).sort((a,b)=>a[1]-b[1])[0];
    const ops=new Map();for(const r of heroRows){const k=nice(group(r)||r.tipo_operacao||'Outros').replace(/ (estivada|paletizada)$/,'');ops.set(k,(ops.get(k)||0)+1);}
    const bar=keys.filter(k=>!live||ACTIVE.includes(k)).map(k=>`<div style="flex:${counts.get(k)};background:${STATUS_COLOR[k]||'#94A3B8'}"></div>`).join('');
    const sum=document.getElementById('p-sum');
    if(sum)sum.innerHTML=`<div class="hero">
        <div class="hl">${live?'AGORA NO PÁTIO':'MOVIMENTO DE '+ddmm(s.day)}</div>
        <div class="hn">${heroRows.length}<span>${heroRows.length===1?'veículo':'veículos'}</span><em>${num(heroRows.reduce((a,r)=>a+(Number(r.peso)||0),0))} t</em></div>
        ${live?`<div class="hs">${ACTIVE.filter(k=>counts.get(k)).map(k=>`${counts.get(k)} ${k==='No Pátio'?'aguardando':k==='Em Carregamento'?'carregando':'descarregando'}`).join(' · ')||'Pátio vazio agora'}</div>`:''}
        ${bar?`<div class="hb">${bar}</div>`:''}
        ${ops.size?`<div class="hs">${[...ops.entries()].sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${esc(k)} ${n}`).join(' · ')}</div>`:''}
        ${live&&wait?`<div class="hw">⏱ Maior espera: <b>${esc(wait[0].remessa)}</b> · ${duration((Date.now()-wait[1])/1000)}</div>`:''}
      </div>
      <div class="tiles">${[['Todas',base.length],...keys.map(k=>[k,counts.get(k)])].map(([k,n])=>`<button class="tile${s.status===k?' on':''}" data-v="${esc(k)}" style="--c:${STATUS_COLOR[k]||'#0f3d6e'}"><span class="tl">${esc({'Todas':'Todas do dia','Em Carregamento':'Carregando','AG. Chegada':'Aguard. chegada'}[k]||k)}</span><span class="tn">${n}</span><span class="tt">${num(tons(k))} t</span></button>`).join('')}</div>`;
    sum&&sum.querySelectorAll('.tile').forEach(b=>b.onclick=()=>{s.status=b.dataset.v;s.open=null;this.fill();});
    const list=base.filter(r=>s.status==='Todas'||(r.status||'Agendada')===s.status);
    const el=document.getElementById('p-list');if(!el)return;
    el.innerHTML=list.length?list.map(r=>{const open=s.open===String(r.remessa);const rec=receiving(r);
      return `<div class="ship${open?' open':''}" data-n="${esc(r.remessa)}"><div class="head"><div style="min-width:0"><div class="num">${esc(r.remessa)}</div><div class="muted" style="font-size:12px">${esc([nice(group(r)||r.tipo_operacao||''),String(group(r)||'').startsWith('TRANSFER')?'':loadType(r.tipo_carga)?.toLowerCase(),rec?r.origem:r.destino,r.turno,r.onda].filter(Boolean).join(' · '))}</div></div><div style="text-align:right;flex:none">${statusChip(r.status)}<div style="font-size:14px;font-weight:700;margin-top:4px">${num(r.peso)} t</div></div></div>
      ${open?`<div class="det"><div>Turno<b>${esc(r.turno||'—')}</b></div><div>Transportadora<b>${esc(r.transportadora||'—')}</b></div><div>Agenda<b>${dtLabel(r.data_agenda)}</b></div><div>Apresentação<b>${dtLabel(r.data_apresentacao)}</b></div><div>Liberação<b>${dtLabel(r.liberado_em)}</b></div><div>Tempo na unidade<b>${diaria(r)}</b></div><div>Conferente<b>${esc(cap1(r.responsavel)||'—')}</b></div><div>Placa<b>${esc([r.placa_cavalo,r.placa_carreta].filter(Boolean).join(' / ')||'—')}</b></div>${r.observacao?`<div style="grid-column:1/3">Observação<b>${esc(r.observacao)}</b></div>`:''}<button class="vi" data-n="${esc(r.remessa)}">${ICON_BOX}Ver itens e paletes</button></div>`:''}</div>`;}).join(''):`<div class="empty">Nenhuma remessa para o filtro.${/^\d{5,}$/.test(String(s.q).trim())?`<button class="vi" data-n="${esc(String(s.q).trim())}" style="margin-top:12px">${ICON_BOX}Ver itens da remessa ${esc(String(s.q).trim())}</button>`:''}</div>`;
    el.querySelectorAll('.ship').forEach(c=>c.onclick=()=>{s.open=s.open===c.dataset.n?null:c.dataset.n;this.fill();});
    el.querySelectorAll('.vi').forEach(b=>b.onclick=e=>{e.stopPropagation();openItens(b.dataset.n,'patio');});
  }
};

// ======================= FATURAMENTO =======================
const ICON_BOX='<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>';
function openItens(n,from){state.itens.from=from;location.hash='#itens/'+encodeURIComponent(String(n).trim());}
function brl(v){v=Number(v)||0;const a=Math.abs(v);if(a>=1e6)return 'R$ '+num(v/1e6,2)+' mi';if(a>=1e3)return 'R$ '+num(v/1e3,1)+' mil';return 'R$ '+num(v,0);}
const SCOPES=[['todos','Todos'],['dentro','Dentro UF'],['fora','Fora UF'],['exportacao','Exportação']];
const SCOPE_NAME={todos:'Todos',dentro:'Dentro do estado',fora:'Fora do estado',exportacao:'Exportação',sem:'UF não informada'};
function fatScope(r){
  if(fatOp(r)==='Exportação')return 'exportacao';
  const d=norm(r.dentro_uf);if(d==='SIM')return 'dentro';if(d==='NAO')return 'fora';return 'sem';
}
// A operação do Mapa manda: DRP com descrição "CONTÉM EXPORTAÇÃO" continua sendo transferência.
function fatOp(r){
  const m=norm(r.operacao_mapa),t=norm(r.tipo_operacao);
  if(m.includes('EXPORT'))return 'Exportação';
  if(m.includes('TRANSF')||t.includes('TRANSF'))return 'Transferência';
  if(t.includes('BONIF'))return 'Bonificação';
  if(m.includes('VEND')||t.includes('VEND'))return 'Venda';
  if(t.includes('EXPORT'))return 'Exportação';
  return 'Outros';
}
// Faturamento do dia = já faturado no dia + o que está no pátio/carregando (ainda sem NF).
// Carregado sem NF que terminou de carregar hoje também entra (está aguardando a nota).
function fatPending(r){
  if(parseDT(r.data_faturamento))return false;
  if(r.status==='No Pátio'||r.status==='Em Carregamento')return true;
  if(r.status==='Carregado'){const f=parseDT(r.data_fim_carregamento)||parseDT(r.liberado_em);return !!f&&localISO(f)===today;}
  return false;
}
async function calcFat(start,end,scope){
  const b=await base();
  const live=start<=today&&end>=today;
  const all=[];
  for(const r of b.rows){
    if(receiving(r))continue;
    if(r.origem&&!unit31(r.origem))continue;
    const op=fatOp(r);
    if(op!=='Venda'&&op!=='Exportação')continue; // faturamento só de vendas: sem DRP (transferência) nem bonificação
    const d=parseDT(r.data_faturamento);
    if(d){const day=localISO(d);if(day<start||day>end)continue;all.push({...r,_day:day,_dt:d,_scope:fatScope(r),_op:op,_pend:false});}
    else if(live&&fatPending(r))all.push({...r,_day:today,_dt:parseDT(r.data_apresentacao)||new Date(0),_scope:fatScope(r),_op:op,_pend:true});
  }
  const rows=all.filter(r=>scope==='todos'||r._scope===scope);
  const fat=rows.filter(r=>!r._pend).sort((a,b)=>b._dt-a._dt);
  const pend=rows.filter(r=>r._pend).sort((a,b)=>(b.status==='Em Carregamento')-(a.status==='Em Carregamento')||(b.status==='Carregado')-(a.status==='Carregado')||a._dt-b._dt);
  const sum=list=>({n:list.length,t:list.reduce((a,r)=>a+(Number(r.peso)||0),0),v:list.reduce((a,r)=>a+(Number(r.valor_remessa)||0),0),cx:list.reduce((a,r)=>a+(Number(r.quantidade)||0),0),
    pv:list.reduce((a,r)=>a+(r._pend?Number(r.valor_remessa)||0:0),0)});
  const by=(list,key)=>{const m=new Map();for(const r of list){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return [...m.entries()].map(([k,l])=>[k,sum(l)]).sort((a,b)=>b[1].v-a[1].v);};
  return {live,fat,pend,total:sum(rows),sFat:sum(fat),sPend:sum(pend),
    scopes:['dentro','fora','exportacao','sem'].map(k=>[k,sum(all.filter(r=>r._scope===k))]).filter(([k,x])=>x.n||k!=='sem'),
    ops:by(rows,r=>r._op),ufs:by(rows,r=>String(r.uf_destino||'—').toUpperCase()),days:by(rows,r=>r._day).sort((a,b)=>a[0].localeCompare(b[0]))};
}
const Faturamento={
  header(){const s=state.fat;header('Faturamento',`<div class="ctl"><input type="date" id="ft-start" value="${s.start}"><span class="sep">a</span><input type="date" id="ft-end" value="${s.end}"></div>`+pills('ft-scope',SCOPES,s.scope));
    bind('ft-start','change',e=>{s.start=e.target.value||today;if(s.end<s.start)s.end=s.start;render();});
    bind('ft-end','change',e=>{s.end=e.target.value||today;if(s.end<s.start)s.start=s.end;render();});
    bindPills('ft-scope',v=>{s.scope=v;s.allRem=false;s.allUf=false;render();});},
  async body(){
    const s=state.fat;const f=await calcFat(s.start,s.end,s.scope);const t=f.total,a=f.sFat,p=f.sPend;
    const span=s.start===s.end?ddmm(s.start):`${ddmm(s.start)} a ${ddmm(s.end)}`;
    const L=x=>`${x.n} · ${num(x.t)} t · ${brl(x.v)}`;
    const lines=[`🧾 *FATURAMENTO | ${span} | ${SCOPE_NAME[s.scope]}*`];
    if(f.live)lines.push(`*Previsto: ${plural(t.n,'remessa','remessas')} · ${num(t.t)} t · ${brl(t.v)}*`,`✓ Faturado: ${L(a)}`,`🚚 Pátio/carregando: ${L(p)}`);
    else lines.push(`*${plural(t.n,'remessa','remessas')} · ${num(t.t)} t · ${brl(t.v)}*`);
    if(s.scope==='todos'){lines.push('');for(const [k,x] of f.scopes)lines.push(`${SCOPE_NAME[k]}: ${L(x)}`);}
    if(f.ops.length){lines.push('');for(const [k,x] of f.ops)lines.push(`${k}: ${L(x)}`);}
    if(p.n){lines.push('','*No pátio / carregando*');for(const r of f.pend)lines.push(`• ${r.remessa} · ${cap1(r.destino)} (${r.uf_destino||'—'}) · ${r.status} · ${num(r.peso)} t · ${brl(r.valor_remessa)}`);}
    setShare(t.n?lines.join('\n'):'');
    const V='style="font-size:clamp(13px,3.9vw,16px);line-height:23px"';
    let html=f.live?`<div class="grid g3">
      <div class="kpi green"><div class="l">Faturado</div><div class="v" ${V}>${brl(a.v)}</div><div class="s">${a.n} rem · ${num(a.t)} t</div></div>
      <div class="kpi" style="border-color:#f5d38a;background:#fff8e6"><div class="l">Pátio / carreg.</div><div class="v" ${V}>${brl(p.v)}</div><div class="s">${p.n} rem · ${num(p.t)} t</div></div>
      <div class="kpi blue"><div class="l">Previsto do dia</div><div class="v" ${V}>${brl(t.v)}</div><div class="s">${t.n} rem · ${num(t.t)} t</div></div></div>`
      :`<div class="grid g3">
      <div class="kpi blue"><div class="l">Remessas</div><div class="v">${t.n}</div><div class="s">${num(t.cx,0)} cx</div></div>
      <div class="kpi"><div class="l">Toneladas</div><div class="v">${num(t.t)}</div></div>
      <div class="kpi green"><div class="l">Valor</div><div class="v" ${V}>${brl(t.v)}</div></div></div>`;
    if(!t.n)return html+`<div class="empty">Nenhuma remessa${f.live?' faturada ou no pátio':' faturada'}${s.scope==='todos'?'':' '+SCOPE_NAME[s.scope].toLowerCase()} no período.</div>`;
    const tr=(k,x,cls='')=>`<tr class="${cls}"><td>${esc(k)}</td><td>${x.n}</td><td>${num(x.t)}</td><td class="b">${brl(x.v)}${f.live&&x.pv?`<div class="sub" style="font-weight:500;color:#8a6100;font-size:10px">${brl(x.pv)} no pátio</div>`:''}</td></tr>`;
    const thead='<tr><th></th><th>Rem.</th><th>t</th><th>Valor</th></tr>';
    const tag=f.live?'<small>faturado + pátio</small>':'';
    if(s.scope==='todos')html+=`<div class="card"><div class="ch">Por destino fiscal${tag}</div><table>${thead.replace('<th></th>','<th>Destino</th>')}${f.scopes.map(([k,x])=>tr(SCOPE_NAME[k],x)).join('')}${tr('TOTAL',t,'tot')}</table></div>`;
    html+=`<div class="card"><div class="ch">Por operação${tag}</div><table>${thead.replace('<th></th>','<th>Operação</th>')}${f.ops.map(([k,x])=>tr(k,x)).join('')}</table></div>`;
    const ufs=s.allUf?f.ufs:f.ufs.slice(0,6);
    html+=`<div class="card"><div class="ch">Por UF de destino<small>${plural(f.ufs.length,'estado','estados')}</small></div><table>${thead.replace('<th></th>','<th>UF</th>')}${ufs.map(([k,x])=>tr(k,x)).join('')}</table>${f.ufs.length>6?`<button class="more" id="ft-uf">${s.allUf?'Mostrar menos':`Ver todos (${f.ufs.length})`}</button>`:''}</div>`;
    if(f.days.length>1)html+=`<div class="card"><div class="ch">Por dia</div><table>${thead.replace('<th></th>','<th>Dia</th>')}${f.days.map(([k,x])=>tr(ddmm(k),x)).join('')}</table></div>`;
    const item=r=>`<div class="tap" data-n="${esc(r.remessa)}"><div style="min-width:0"><b>${esc(r.remessa)}</b> <span class="sub">· ${esc(r.destino||'—')}</span><div class="sub">${esc(r._op)} · ${esc(r.uf_destino||'—')} · ${esc(SCOPE_NAME[r._scope])}</div><div class="sub">${r._pend?`${r.status==='Carregado'?'Carregado, aguardando NF':'Chegou '+dtLabel(r.data_apresentacao)}${r.turno?' · '+esc(r.turno):''}`:`Faturada ${dtLabel(r.data_faturamento)}${r.cd?' · '+esc(r.cd):''}`}</div></div><div class="r"><b>${num(r.peso)} t</b><div class="sub">${brl(r.valor_remessa)}</div>${r._pend?`<div style="margin-top:3px">${statusChip(r.status)}</div>`:''}</div></div>`;
    if(f.pend.length)html+=`<div class="card"><div class="ch" style="background:#8a6100">No pátio / carregando<small style="color:#ffe7a8">${num(p.t)} t · ${brl(p.v)}</small></div><div class="list">${f.pend.map(item).join('')}</div></div>`;
    const list=s.allRem?f.fat:f.fat.slice(0,25);
    if(f.fat.length)html+=`<div class="card"><div class="ch">Remessas faturadas<small>toque para ver itens</small></div><div class="list">${list.map(item).join('')}</div>${f.fat.length>25?`<button class="more" id="ft-rem">${s.allRem?'Mostrar menos':`Ver todas (${f.fat.length})`}</button>`:''}</div>`;
    return html;
  },
  after(){
    bind('ft-uf','click',()=>{state.fat.allUf=!state.fat.allUf;render();});
    bind('ft-rem','click',()=>{state.fat.allRem=!state.fat.allRem;render();});
    view().querySelectorAll('.tap').forEach(d=>d.onclick=()=>openItens(d.dataset.n,'faturamento'));
  }
};

// ======================= ITENS DA REMESSA =======================
async function itensDa(n){
  const meta=await get('sgr_itens_meta','select=active_batch_id');
  const batch=meta[0]&&meta[0].active_batch_id;
  const cols='remessa,pedido_ebs,item,descricao_item,familia_item,quantidade_embalagem,unidade_embalagem,peso_por_item,peso_bruto_pedido,qtd_pallet,nfe,cliente,unidade_dest,cidade_destino,estado,tipo_carga,tipo_operacao';
  const keys=[...new Set([n,normNumber(n)])];
  let rows=await get('sgr_itens',`select=${cols}&remessa=in.${inList(keys)}${batch?'&batch_id=eq.'+encodeURIComponent(batch):''}`);
  if(!rows.length&&batch)rows=await get('sgr_itens',`select=${cols}&remessa=in.${inList(keys)}`);
  const skus=[...new Set(rows.map(r=>String(r.item||'').trim()).filter(Boolean))];
  const pal=new Map();
  for(let i=0;i<skus.length;i+=150)for(const p of await get('material_produtos','select=sku,paletizacao&sku=in.'+inList(skus.slice(i,i+150))))if(Number(p.paletizacao)>0)pal.set(String(p.sku).trim(),Number(p.paletizacao));
  const items=new Map();const pedidos=new Map();
  for(const r of rows){
    const k=String(r.item||'').trim();
    if(!items.has(k))items.set(k,{item:k,desc:r.descricao_item||'—',fam:r.familia_item||'',un:String(r.unidade_embalagem||'cx').replace(/^MDB\./i,'').toLowerCase(),cx:0,kg:0,palEst:0,est:false});
    const it=items.get(k);const q=Number(r.quantidade_embalagem)||0,kg=Number(r.peso_por_item)||0;
    it.cx+=q;it.kg+=kg;
    const ped=Number(r.peso_bruto_pedido)||0;
    if(ped>0)it.palEst+=(Number(r.qtd_pallet)||0)*kg/ped;
    const pk=String(r.pedido_ebs||'');pedidos.set(pk,Math.max(pedidos.get(pk)||0,Number(r.qtd_pallet)||0));
  }
  const list=[...items.values()].map(it=>{const p=pal.get(it.item);if(p){it.pal=it.cx/p;it.porPal=p;it.cheios=Math.floor(it.cx/p+1e-9);it.soltas=Math.round(it.cx-it.cheios*p);}else{it.pal=it.palEst;it.est=true;}return it;}).sort((a,b)=>b.pal-a.pal);
  const first=rows[0]||{};
  return {list,rows:rows.length,pedidos:pedidos.size,sgrPal:[...pedidos.values()].reduce((a,x)=>a+x,0),info:first,
    tot:{pal:list.reduce((a,i)=>a+i.pal,0),cx:list.reduce((a,i)=>a+i.cx,0),kg:list.reduce((a,i)=>a+i.kg,0),est:list.some(i=>i.est)}};
}
const Itens={
  header(){const s=state.itens;
    header('Itens da remessa',`<div class="ctl">${s.from&&s.from!=='itens'?'<button class="icon" id="i-back" aria-label="Voltar"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>':''}<input class="search" id="i-q" inputmode="numeric" placeholder="Número da remessa" value="${esc(s.q)}"><button class="icon" id="i-go" aria-label="Buscar"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg></button></div>`);
    const go=()=>{const v=document.getElementById('i-q').value.trim();if(v){if(s.from==='itens'||!s.from)s.from='itens';location.hash='#itens/'+encodeURIComponent(v);}};
    bind('i-go','click',go);bind('i-q','keydown',e=>{if(e.key==='Enter'){e.target.blur();go();}});
    bind('i-back','click',()=>{location.hash='#'+(s.from&&s.from!=='itens'?s.from:'patio');});},
  async body(){
    const n=String(state.itens.q||'').trim();
    if(!n)return '<div class="empty">Digite o número da remessa para ver os itens e os paletes de cada item.</div>';
    const [b,d]=await Promise.all([base(),itensDa(n)]);
    const r=b.byNum.get(n)||b.byNum.get(normNumber(n));
    const info=d.info;
    const dest=r?(receiving(r)?r.origem:r.destino):(info.cliente||info.unidade_dest);
    let html=`<div class="ship open"><div class="head"><div style="min-width:0"><div class="num">${esc(n)}</div><div class="muted" style="font-size:12px">${esc([r?nice(group(r)||r.tipo_operacao||''):cap1(info.tipo_operacao),dest,info.cidade_destino?cap1(info.cidade_destino)+(info.estado?'/'+info.estado:''):r&&r.uf_destino].filter(Boolean).join(' · '))}</div></div><div style="text-align:right;flex:none">${r?statusChip(r.status):''}${r?`<div style="font-size:14px;font-weight:700;margin-top:4px">${num(r.peso)} t</div>`:''}</div></div></div>`;
    if(!d.list.length){setShare('');return html+'<div class="empty">Essa remessa ainda não tem itens no relatório do SGR. Os itens aparecem quando o relatório é importado no desktop.</div>';}
    const t=d.tot;
    html+=`<div class="grid g3">
      <div class="kpi blue"><div class="l">Paletes</div><div class="v">${num(t.pal)}</div><div class="s">${d.sgrPal?'SGR: '+num(d.sgrPal):'&nbsp;'}</div></div>
      <div class="kpi"><div class="l">Itens</div><div class="v">${d.list.length}</div><div class="s">${plural(d.pedidos,'pedido','pedidos')}</div></div>
      <div class="kpi"><div class="l">Caixas</div><div class="v">${num(t.cx,0)}</div><div class="s">${num(t.kg/1000)} t</div></div></div>`;
    const max=Math.max(...d.list.map(i=>i.pal),0.001);
    html+=`<div class="card"><div class="ch">Paletes por item<small>${num(t.pal)} pal no total</small></div><div class="list">${d.list.map(i=>`<div style="flex-direction:column;gap:4px"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><b style="font-size:13px">${esc(i.desc)}</b><div class="sub">${esc(i.item)}${i.fam?' · '+esc(cap1(i.fam)):''}</div></div><div class="r"><b style="font-size:15px;color:#0f3d6e">${i.est?'≈ ':''}${num(i.pal)} pal</b><div class="sub">${num(i.cx,0)} ${esc(i.un)} · ${num(i.kg,0)} kg</div></div></div><div class="bar" style="margin:2px 0 0"><div style="width:${Math.max(2,Math.round(i.pal/max*100))}%"></div></div>${i.porPal?`<div class="sub">${i.cheios?plural(i.cheios,'palete cheio','paletes cheios'):''}${i.cheios&&i.soltas?' + ':''}${i.soltas?`${i.soltas} ${i.un} soltas`:''}${!i.cheios&&!i.soltas?'—':''} · ${num(i.porPal,0)} ${esc(i.un)}/palete</div>`:'<div class="sub">Sem paletização cadastrada: paletes estimados pelo peso do pedido</div>'}</div>`).join('')}</div></div>`;
    if(t.est)html+='<div class="note">Itens com ≈ não têm paletização no cadastro de produtos. O valor foi estimado pela parte do item no peso do pedido.</div>';
    setShare([`📦 *ITENS DA REMESSA ${n}*`,dest?`Destino: ${dest}`:'',`*${num(t.pal)} paletes · ${plural(d.list.length,'item','itens')} · ${num(t.cx,0)} caixas*`,'',...d.list.map(i=>`• ${i.desc} (${i.item}): ${i.est?'≈':''}${num(i.pal)} pal · ${num(i.cx,0)} ${i.un}`)].filter(x=>x!=='').join('\n').replace('\n•','\n\n•'));
    return html;
  }
};

if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
render();
setTimeout(()=>loadH2C().catch(()=>{}),2500);
