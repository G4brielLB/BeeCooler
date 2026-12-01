// Lógica do painel. Visual, filtros e gráficos vêm do protótipo beecooler_painel_v7
// (especificação: BeeCooler_Dashboard.md, seções v9, v8 e v7); os dados vêm da API (js/api.js).
const C=window.BEE_CONFIG,$=i=>document.getElementById(i),IN='#c2410c',OUT='#2563eb',TZ=-10800;
const NOW=()=>Math.floor(Date.now()/1e3);
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const ico=n=>`<svg class="ic"><use href="#i-${n}"/></svg>`;
const fmt=(t,o)=>new Date(t*1e3).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',...o});
const FF={day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'},HM={hour:'2-digit',minute:'2-digit'},HMS={...HM,second:'2-digit'};
const f=(v,d)=>v==null?'—':v.toFixed(d),nn=a=>a.filter(v=>v!=null),cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const lastv=a=>{for(let i=a.length-1;i>=0;i--)if(a[i]!=null)return a[i];return null};
const dayOf=t=>new Date((t+TZ)*1e3).toISOString().slice(0,10);
const ago=t=>{const s=NOW()-t;return s<90?'1 min':s<5400?Math.round(s/60)+' min':s<172800?Math.round(s/3600)+' h':Math.round(s/86400)+' dias'};
const dur=s=>{const m=Math.max(0,Math.round(s/60));return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min'};
const nodeName=id=>id==null?'—':'N'+String(id).padStart(2,'0');
// Linha de dados: [ts, ...COLS, seq, flags] (ver API.readings)
const COLS=['ti','ri','to','ro','rms','pk','b0','b1','b2','b3','vb'],NC=COLS.length,SEQ=NC+1,FL=NC+2;
const MODE={pk:'max',rms:'q'};
const V={rms:{name:'Vibração RMS',u:'mg',color:'#b45309',dp:1},pk:{name:'Vibração de pico',u:'mg',color:'#7c3aed',dp:1},
 b0:{name:'50–100 Hz',u:'dB',color:'#b45309',dp:1},b1:{name:'100–200 Hz',u:'dB',color:'#0f766e',dp:1},b2:{name:'200–350 Hz',u:'dB',color:'#7c3aed',dp:1},b3:{name:'350–600 Hz',u:'dB',color:'#be185d',dp:1},
 vb:{name:'Tensão da bateria',u:'V',color:'#15803d',dp:3},ti:{name:'Temperatura interna',u:'°C',color:IN,dp:1},to:{name:'Temperatura externa',u:'°C',color:OUT,dp:1},
 ri:{name:'Umidade interna',u:'%',color:IN,dp:1},ro:{name:'Umidade externa',u:'%',color:OUT,dp:1}};
const POWER=['normal','economia','crítico','hibernação'];
// Bits de flags (arquitetura v1.2, seção 5.3) que indicam problema no nó
const FLAGS=[[0,'SHT30 interno','sem leitura válida'],[1,'SHT30 externo','sem leitura válida'],[11,'SHT30 interno encoberto','leitura parada'],
 [2,'ADXL345','DEVID inválido ou erro de SPI'],[3,'FIFO do acelerômetro','overrun na janela'],[8,'Janela de vibração','não executada'],
 [7,'Cartão SD','escrita falhou'],[4,'Relógio (DS1302)','sem hora válida']];
const bit=(fl,b)=>fl!=null&&(fl>>b)&1;
const ALERT_BIT=14; // sensor_ml: previsão de +60 min acima do limite de conforto neste registro (docs/tinyml_guia_uso.md)

const S={nid:null,gid:null,status:null,gw:null,rows:new Map(),from:null,loading:true,busy:false,err:null,okAt:null,maxSeq:undefined,lc:undefined,none:false};
let D={cols:COLS,rows:[],days:[],start:null,end:null};
const TD=dayOf(NOW());
// rg: d/w/m (último dia, semana, mês até agora) ou c (personalizado); hf: filtro de horário sobre qualquer período.
let page=location.hash=='#sistema'?'sys':'tel',sub='cmp',rg='d',W=[0,0],B0=30,cu={d0:dayOf(NOW()-6*86400),d1:TD},hf={on:false,h0:'12:00',h1:'18:00'};
const CHD={},HID={},CHA={};
const dS=d=>Date.parse(d+'T00:00:00Z')/1e3-TZ,mm=s=>{const m=(s||'0:0').split(':');return +m[0]*60+ +m[1]};
const hm=t=>Math.floor((((t+TZ)%86400)+86400)%86400/60);
const lastDay=()=>D.days.length?D.days[D.days.length-1][0]:TD;
// Hora a partir da qual o nó conta como silencioso (RF-11): sessão LoRa de hora em hora; com a agenda
// noturna do sensor_ml (C.NIGHT), das 18h às 6h só nas sessões fixas (18h, 0h, 6h). Folga de NODE_SILENT_MIN−60 min.
function silentAt(lc){const N=C.NIGHT,h=hm(lc)/60;let t=lc+3600;
 if(N&&(h>=N.FROM_H||h<N.TO_H)){const d0=dS(dayOf(lc));t=Math.min(...[0,24].flatMap(o=>N.SESSIONS_H.map(x=>d0+(x+o)*3600)).filter(x=>x>lc+60))}
 return t+(C.NODE_SILENT_MIN-60)*60}

function build(){const rows=[...S.rows.values()].sort((a,b)=>a[0]-b[0]),dm=new Map();
 rows.forEach(r=>{const d=dayOf(r[0]);dm.set(d,(dm.get(d)||0)+1)});
 D={cols:COLS,rows,days:[...dm],start:rows.length?rows[0][0]:null,end:rows.length?rows[rows.length-1][0]:null}}
function merge(rows){rows.forEach(r=>S.rows.set(r[SEQ]!=null?r[SEQ]:'t'+r[0],r))}

function win(){let w;
 if(rg=='c'){let a=cu.d0,b=cu.d1;if(a>b){const z=a;a=b;b=z}w=[dS(a),dS(b)+86400]}
 else w=[NOW()-{d:1,w:7,m:30}[rg]*86400,NOW()];
 const n=(w[1]-w[0])/86400;B0=n<=1.5?30:n<=10?600:3600;return w}
// Intervalo que atravessa a meia-noite (22:00 às 04:00) é aceito.
const ok=t=>{if(t<W[0]||t>W[1])return false;if(!hf.on)return true;const m=hm(t),a=mm(hf.h0),b=mm(hf.h1);return a<=b?m>=a&&m<=b:m>=a||m<=b};
// Agrega em baldes de B0 s; valores ausentes (sentinela) não entram na conta e um balde sem valor vira lacuna.
function agg(rows,cols){const B=B0,M=new Map(),n=cols.length;
 for(const r of rows){if(!ok(r[0]))continue;const k=Math.floor(r[0]/B)*B;let o=M.get(k);if(!o){o={c:Array(n).fill(0),s:Array(n).fill(0)};M.set(k,o)}
  for(let j=0;j<n;j++){const v=r[1+j];if(v==null)continue;const m=MODE[cols[j]];o.s[j]=m=='max'?(o.c[j]?Math.max(o.s[j],v):v):m=='q'?o.s[j]+v*v:o.s[j]+v;o.c[j]++}}
 const A={t:[],v:{},gap:Math.max(3*B,C.GAP_S)};cols.forEach(c=>A.v[c]=[]);
 [...M.keys()].sort((x,y)=>x-y).forEach(k=>{const o=M.get(k);A.t.push(k+B/2);cols.forEach((c,j)=>{const q=o.c[j];A.v[c].push(!q?null:MODE[c]=='max'?o.s[j]:MODE[c]=='q'?Math.sqrt(o.s[j]/q):o.s[j]/q)})});return A}

// Cartões de valor acima do gráfico: último valor do período ou o ponto selecionado.
function rdHtml(id,i){const Cd=CHD[id],j=i==null?Cd.src.t.length-1:i;
 return `<div class="rt">${i==null?'Último valor':'Valor selecionado'} · ${fmt(Cd.src.t[j],FF)}</div><div class="rvs">${Cd.ss.map(s=>`<button class="rv ${s.hid?'off':''} ${i!=null?'hl':''}" data-c="${id}" data-k="${s.key}" style="--c:${s.color}"><small>${s.name}</small><b>${f(s.v[j],s.dp)} <i>${s.u}</i></b></button>`).join('')}</div>`}
function chart(id,title,ic,src,keys,note){
 const pw=$('panel').clientWidth||360,cols=pw>=852?2:1,Wd=Math.max(280,Math.round((pw-(cols-1)*12)/cols-30)),Hh=Wd<420?280:300,pl=Wd<420?46:52,pr=20,pt=26,pb=34,N=src.t.length;
 CHA[id]=[id,title,ic,src,keys,note];
 const ss=N?keys.map(k=>({...V[k],key:k,hid:HID[id+k],v:src.v[k]})).filter(s=>s.v.some(x=>x!=null)):[];
 if(!ss.length){delete CHD[id];return `<section class="card" id="cc-${id}"><h3>${ico(ic)}${title}</h3><div class="hv">Sem dados neste período.</div></section>`}
 let vis=ss.filter(s=>!s.hid);if(!vis.length){ss.forEach(s=>{s.hid=HID[id+s.key]=false});vis=ss}
 const all=nn(vis.flatMap(s=>s.v));let lo=Math.min(...all),hi=Math.max(...all);const pd=(hi-lo)*.15||1;lo-=pd;hi+=pd;
 const x0=src.t[0],x1=Math.max(src.t[N-1],x0+1),X=t=>pl+(t-x0)/(x1-x0)*(Wd-pl-pr),Y=v=>Hh-pb-(v-lo)/(hi-lo)*(Hh-pb-pt);
 const T=(x,y,t,a='start',c='#6b7280',w=400,sz=14)=>`<text x="${x}" y="${y}" font-size="${sz}" font-weight="${w}" fill="${c}" text-anchor="${a}" stroke="#fff" stroke-width="4" paint-order="stroke">${t}</text>`;
 const stp=(hi-lo)/4,dc=stp>=1?0:stp>=.1?1:stp>=.01?2:3;let g='';
 for(let j=0;j<=4;j++){const y=Hh-pb-j/4*(Hh-pb-pt);g+=`<line x1="${pl}" x2="${Wd-pr}" y1="${y}" y2="${y}" stroke="#e8e5dc"/>`+T(pl-6,y+5,(lo+j*stp).toFixed(dc),'end')}
 g+=T(pl-6,12,vis[0].u,'end','#6b7280',600);
 const nt=Wd<420?4:5,sp=x1-x0,lb=t=>cap(fmt(t,sp<=129600?HM:sp<=864000?FF:{day:'2-digit',month:'2-digit'}));
 for(let j=0;j<nt;j++)g+=T(pl+j*(Wd-pl-pr)/(nt-1),Hh-8,lb(x0+j*sp/(nt-1)),j?j==nt-1?'end':'middle':'start');
 vis.forEach(s=>{let cur=[],lt=null,l=-1,a=-1,b=-1;const fl=()=>{if(cur.length==1)g+=`<circle cx="${cur[0][0]}" cy="${cur[0][1]}" r="4" fill="${s.color}"/>`;else if(cur.length>1)g+=`<polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" points="${cur.map(c=>c.join(',')).join(' ')}"/>`;cur=[]};
  src.t.forEach((t,i)=>{const v=s.v[i];if(v==null){fl();return}if(lt!=null&&t-lt>src.gap)fl();cur.push([+X(t).toFixed(1),+Y(v).toFixed(1)]);lt=t;l=i;
   if(a<0||v>s.v[a])a=i;if(b<0||v<s.v[b])b=i});fl();
  const lx=X(src.t[l]),ly=Y(s.v[l]);g+=`<circle cx="${lx}" cy="${ly}" r="5" fill="${s.color}" stroke="#fff" stroke-width="2"/>`+(vis.length==1?T(lx-8,ly-12,s.v[l].toFixed(s.dp),'end',s.color,700,16):'');
  if(vis.length==1)[[a,'Máx',-12],[b,'Mín',22]].forEach(([i,n,o])=>{if(i!=l)g+=`<circle cx="${X(src.t[i])}" cy="${Y(s.v[i])}" r="4" fill="#fff" stroke="${s.color}" stroke-width="2.5"/>`+T(Math.min(Math.max(X(src.t[i]),pl+40),Wd-pr-40),Y(s.v[i])+o,`${n} ${s.v[i].toFixed(s.dp)}`,'middle','#1f2328',700,14)})});
 g+=`<line class="cur" y1="${pt}" y2="${Hh-pb}"/>`+vis.map((s,k)=>`<circle class="mk${k}" r="7" fill="${s.color}" stroke="#fff" stroke-width="3" style="opacity:0"/><text class="ml${k}" font-size="17" font-weight="700" fill="${s.color}" stroke="#fff" stroke-width="5" paint-order="stroke" style="opacity:0"></text>`).join('');
 CHD[id]={ss,vis,src,pl,pr,Wd,x0,x1,X,Y};
 const st=(s,fn)=>{const v=nn(s.v);return fn(v).toFixed(s.dp)};
 return `<section class="card" id="cc-${id}"><h3>${ico(ic)}${title}</h3><div class="rd" id="hv-${id}">${rdHtml(id,null)}</div>
 <svg class="ch" data-c="${id}" viewBox="0 0 ${Wd} ${Hh}">${g}</svg>
 <div class="tw"><table class="stt"><tr><th></th><th>Mín</th><th>Média</th><th>Máx</th></tr>${ss.map(s=>`<tr><td><i style="background:${s.color}"></i>${s.name}</td><td>${st(s,v=>Math.min(...v))}</td><td>${st(s,v=>v.reduce((a,b)=>a+b)/v.length)}</td><td>${st(s,v=>Math.max(...v))}</td></tr>`).join('')}</table></div>
 ${ss.length>1?'<div class="hv" style="margin-top:6px">Toque em uma medida acima para ver só ela; toque de novo para voltar.</div>':''}${note?`<div class="hv" style="margin-top:4px">${note}</div>`:''}</section>`}
const m=(ic,l,v,u,c)=>`<div class="m">${ico(ic)}<div><small>${l}</small><b>${v}</b><span>${u}</span>${c||''}</div></div>`;
const sgn=v=>v==null?'—':(v>0?'+':'')+v.toFixed(1);
const tile=(ic,h,v,s)=>`<div class="card"><h3>${ico(ic)}${h}</h3><div class="m"><div><b>${v}</b></div></div><div class="hv" style="margin-top:4px">${s}</div></div>`;

function empty(){
 if(S.loading)return `<div class="card"><h3>${ico('clock')}Carregando dados da API…</h3></div>`;
 if(!D.rows.length&&S.err&&!S.okAt)return `<div class="card"><h3>${ico('srv')}Não foi possível carregar os dados</h3><p class="hv">Confira a URL em js/config.js e se a API libera CORS para este endereço. Nova tentativa a cada ${C.REFRESH_S} s.</p></div>`;
 if(!D.rows.length)return `<div class="card"><h3>${ico('hex')}Ainda não há registros</h3><p class="hv">${S.none?'A API não listou nenhum nó em GET /v1/nodes.':'O nó '+nodeName(S.nid)+' ainda não tem leituras nos últimos '+C.INITIAL_DAYS+' dias.'}</p></div>`;
 return `<div class="card"><h3>${ico('hex')}Sem dados neste período</h3><p class="hv">Há dados de ${fmt(D.start,FF)} a ${fmt(D.end,FF)}, em ${D.days.length} ${D.days.length==1?'dia':'dias'} de coleta.</p><button class="btn" onclick="goLast()">Ver o último dia com dados</button></div>`}
function goLast(){rg='c';cu.d0=cu.d1=lastDay();hf.on=false;render()}

function vib(A){return chart('c5','Vibração: RMS e pico','wave',A,['rms','pk'],'Medida pelo acelerômetro em janelas de 10 s (RMS e pico, em mg).')+
 chart('c6','Energia por faixa de frequência','wave',A,['b0','b1','b2','b3'],'Nível em dB em quatro faixas de frequência. Toque em uma faixa para ver só ela.')}
function pTel(A){const N=A.t.length;if(!N)return empty();
 const L=k=>lastv(A.v[k]),ti=L('ti'),ri=L('ri'),to=L('to'),ro=L('ro'),dt=ti!=null&&to!=null?ti-to:null,dr=ri!=null&&ro!=null?ri-ro:null;
 const av=(k,u)=>{const v=nn(A.v[k]);return '<small>Média '+(v.length?(v.reduce((a,b)=>a+b)/v.length).toFixed(1):'—')+' '+u+'</small>'};
 let lt=null;for(let i=D.rows.length-1;i>=0;i--)if(ok(D.rows[i][0])){lt=D.rows[i][0];break}
 return `<h2>Interno x Externo</h2><p class="hv">Último registro do período: ${lt==null?'—':fmt(lt,FF)}</p><div class="sum">
 <div class="card top-in"><h3>${ico('hex')}Interno</h3><div class="ms">${m('thermo','Temperatura',f(ti,1),'°C',av('ti','°C'))}${m('drop','Umidade',f(ri,0),'%',av('ri','%'))}</div></div>
 <div class="card top-out"><h3>${ico('sig')}Externo</h3><div class="ms">${m('thermo','Temperatura',f(to,1),'°C',av('to','°C'))}${m('drop','Umidade',f(ro,0),'%',av('ro','%'))}</div></div>
 <div class="card top-n"><h3>${ico('cmp')}Diferença</h3><div class="ms">${m('thermo','Temperatura',sgn(dt),'°C')}${m('drop','Umidade',sgn(dr),'p.p.')}</div>
 ${dt!=null&&dr!=null?`<div class="hv" style="margin-top:8px">Interno ${Math.abs(dt).toFixed(1)} °C ${dt>=0?'mais quente':'mais frio'} e ${Math.abs(dr).toFixed(0)} p.p. ${dr>=0?'mais úmido':'mais seco'} que o externo.</div>`:''}</div></div>
 <div class="seg sbn">${[['cmp','Comparação'],['int','Interno'],['ext','Externo'],['vib','Vibração']].map(([k,n])=>`<button data-s="${k}" class="${sub==k?'on':''}">${n}</button>`).join('')}</div>
 <div class="grid">${sub=='cmp'?chart('a1','Temperatura','thermo',A,['ti','to'])+chart('a2','Umidade','drop',A,['ri','ro']):sub=='int'?chart('i1','Temperatura interna','thermo',A,['ti'])+chart('i2','Umidade interna','drop',A,['ri']):sub=='ext'?chart('e1','Temperatura externa','thermo',A,['to'])+chart('e2','Umidade externa','drop',A,['ro']):vib(A)}</div>`}

function pSys(){if(!D.rows.length&&!S.status&&!S.gw)return empty();
 const A=agg(D.rows,D.cols),st=S.status||{},g=S.gw,nm=nodeName(S.nid),inW=D.rows.filter(r=>ok(r[0])),lr=D.rows[D.rows.length-1],lf=lr?lr[FL]:null;
 const lc=st.last_contact!=null?st.last_contact:D.end,pw=st.power_level!=null?st.power_level:lf!=null?(lf>>9)&3:null;
 const h=st.attempts,sum=h?h.reduce((a,b)=>a+b,0):0,vb=lastv(A.v.vb);
 const ok2=t=>`<em class="tg ok2">${t}</em>`,wa=t=>`<em class="tg wa">${t}</em>`;
 const health=FLAGS.map(([b,n,why])=>{const c=inW.filter(r=>bit(r[FL],b)).length;
  return `<tr><td>${n}</td><td>${lf==null?'—':bit(lf,b)?wa(cap(why)):ok2('Ok')}</td><td>${inW.length?c+' de '+inW.length:'—'}</td></tr>`}).join('');
 return `<h2>Enlace LoRa <small>(nó ${nm})</small></h2><div class="sum">
 ${tile('clock','Último contato',lc==null?'—':ago(lc),lc==null?'Sem contato registrado':fmt(lc,FF)+' · silencioso se não houver contato até '+fmt(silentAt(lc),FF))}
 ${tile('sig','Sinal do último ACK',st.rssi==null?'—':st.rssi+' dBm',st.snr==null?(st.rssi==null?'RSSI/SNR não informados (RSSI por pacote desligado no módulo?)':'SNR não informado'):'SNR '+st.snr+' dB')}
 ${tile('que','Pendentes no nó',st.backlog==null?'—':st.backlog,'Registros ainda não confirmados (backlog)')}
 ${tile('chk','Entrega na 1ª tentativa',sum?Math.round(h[0]/sum*100)+' %':'—',sum?sum+' quadros contabilizados':'Histograma de tentativas não informado')}
 ${tile('srv','Registros',st.max_seq!=null?st.max_seq:'—',`Último seq do nó · ${inW.length} no período`)}
 ${tile('cmp','Sessões falhas seguidas',st.failed_sessions==null?'—':st.failed_sessions,'Sessões LoRa sem ACK desde o último sucesso')}</div>
 <h2>Energia</h2><div class="sum">
 ${tile('batt','Bateria',vb==null?'—':vb.toFixed(2)+' V',st.vbat_load!=null?'Sob carga (STATUS): '+st.vbat_load.toFixed(2)+' V':'Último registro do período')}
 ${tile('wave','Nível de energia',pw==null?'—':cap(POWER[pw]),pw?wa('Nó economizando energia'):pw===0?ok2('Operação normal'):'')}
 ${tile('chk','Carregamento',lf==null?'—':bit(lf,13)?'Carregando':'Não carregando','Pino CHRG do CN3065, último registro')}</div>
 <div class="grid">${chart('s1','Tensão da bateria','batt',A,['vb'],'Leitura do ADC no ciclo do nó.')}
 ${h?`<section class="card"><h3>${ico('chk')}Tentativas até o ACK</h3><div class="hv">Quantos quadros precisaram de 1 a ${h.length} tentativas.</div><div style="display:grid;grid-template-columns:auto 1fr;gap:6px 10px;font-size:14px;align-items:center">${h.map((n,i)=>`<span>${i+1}ª tentativa</span><div><div style="height:10px;background:var(--bd);border-radius:5px;overflow:hidden"><i style="display:block;height:100%;width:${sum?n/sum*100:0}%;background:var(--ac)"></i></div><small>${n} quadros · ${sum?(n/sum*100).toFixed(0):0} %</small></div>`).join('')}</div></section>`:''}</div>
 <h2>Saúde do nó</h2><div class="card tw"><table><tr><th>Componente</th><th>Último registro</th><th>Falhas no período</th></tr>${health}
 <tr><td>Espaço livre no SD</td><td colspan="2">${st.sd_free_mb==null?'—':st.sd_free_mb+' MB'}${st.sd_errors?' · '+st.sd_errors+' erros':''}</td></tr>
 <tr><td>Motivo do último reset</td><td colspan="2">${st.reset_reason==null?'—':esc(st.reset_reason)}${bit(lf,6)?' · último registro é o primeiro após reset':''}</td></tr>
 <tr><td>Firmware</td><td colspan="2">${st.fw_version==null?'—':esc(st.fw_version)}</td></tr></table></div>
 <h2>Central <small>(${esc(S.gid||'—')})</small></h2><div class="sum">${!g?tile('srv','Último heartbeat','—','A API não informou o estado da central'):
 tile('clock','Último heartbeat',g.time==null?'—':ago(g.time),(g.time==null?'':fmt(g.time,FF)+' · ')+'alerta após '+C.GW_SILENT_MIN+' min')+
 tile('que','Fila de envio',f(g.queue,0),`${g.quarantine?wa(g.quarantine+' em quarentena'):'Nenhum item em quarentena'}`)+
 tile('sig','Wi-Fi',g.wifi_rssi==null?'—':g.wifi_rssi+' dBm','RSSI da rede da casa')+
 tile('clock','Relógio (NTP)',g.ntp_ok==null?'—':g.ntp_ok?'Sincronizado':'Sem NTP',g.ntp_ok===false?wa('Hora da central não confiável'):'')+
 tile('srv','Em funcionamento',g.uptime_s==null?'—':ago(NOW()-g.uptime_s),`Memória livre: ${g.free_heap==null?'—':Math.round(g.free_heap/1024)+' KB'} · firmware ${g.fw_version==null?'—':esc(g.fw_version)}`)}</div>`}

// Card do alerta de calor do TinyML (firmware sensor_ml), sempre visível acima das abas.
// Regra do nó (lib/BeeCoolerML, applyAlertRule): a previsão de +60 min passa do limite de conforto, acima
// da T_in atual, em C.ML.CONFIRM registros seguidos; o alerta sai uma vez por subida e se repete a cada
// REALERT_MIN se a condição continuar. Fontes: o last_alert do STATUS (frame EVENT, com previsão, hora
// prevista e limite) e o bit 14 das flags, que marca cada registro com a previsão acima do limite.
// "T interna elevada" (T_in medida acima do limite) é calculada aqui, não no nó.
// Estados: on (alerta), wa (T elevada ou previsão acima do limite ainda sem confirmar), off.
function mlCard(){const R=D.rows,n=R.length,L=n?R[n-1]:null,M=C.ML,H=M.HORIZON_MIN*60,A=S.status&&S.status.last_alert;
 const it=(l,v)=>`<div><small>${l}</small><span>${v}</span></div>`,Tc=v=>v==null?'—':v.toFixed(1)+' °C',hh=t=>fmt(t,HM);
 if(!L)return['',`<div class="mlh">${ico('alert')}<b>Alerta de calor</b></div><div class="mln">${S.loading?'Carregando leituras…':'Sem leituras para avaliar o alerta.'}</div>`];
 // Trechos seguidos com o bit 14 e os alertas que o nó emitiu em cada um (mesma regra do firmware).
 const run=[];let s0=-1;R.forEach((r,i)=>{const b=bit(r[FL],ALERT_BIT);if(b&&s0<0)s0=i;if(!b&&s0>=0){run.push([s0,i-1]);s0=-1}});if(s0>=0)run.push([s0,n-1]);
 const fired=run.flatMap(([a,b])=>{const o=[];for(let i=a+M.CONFIRM-1;i<=b;i++)if(!o.length||R[i][0]-o[o.length-1]>=M.REALERT_MIN*60)o.push(R[i][0]);return o});
 const cur=bit(L[FL],ALERT_BIT)?run[run.length-1]:null,nc=cur?cur[1]-cur[0]+1:0,t0=cur?R[cur[0]][0]:null;
 const lc=S.status&&S.status.last_contact!=null?S.status.last_contact:L[0];
 const old=NOW()>silentAt(lc)?`<div class="mln"><b>Nó sem contato há ${ago(lc)}: o estado pode estar desatualizado.</b></div>`:'';
 const lim=A&&A.comfort_max!=null?A.comfort_max:M.COMFORT_MAX,mist=M.MIST_MIN.join(' a ');
 const now2=it('T interna agora',Tc(L[1]))+it('T externa agora',Tc(L[3]));
 // Alerta: o last_alert é deste trecho (ou mais novo que as leituras) ou o trecho já tem CONFIRM registros.
 const Ac=A&&(cur?A.ts>=t0:A.ts>L[0])?A:null;
 if(Ac||nc>=M.CONFIRM){const ta=Ac?Ac.ts:fired[fired.length-1],tg=Ac&&Ac.target_ts!=null?Ac.target_ts:ta+H,k=Math.max(nc,Ac&&Ac.streak||0);
  const why=Ac&&Ac.t_pred!=null?`Às ${hh(ta)} o modelo previu ${Tc(Ac.t_pred)} para ${hh(tg)}, acima do limite de conforto de ${lim} °C, com a T interna em ${Tc(Ac.t_in)} e subindo.`
   :`A previsão de +${M.HORIZON_MIN} min passou do limite de conforto de ${lim} °C, com a T interna subindo, em ${k} registros seguidos. O valor previsto não chegou à nuvem.`;
  return['on',`<div class="mlh">${ico('alert')}<b>Alerta de calor</b></div>
  <div class="mlw"><b>Motivo:</b> ${why}</div>
  <div class="mlg">${it('Alerta às',fmt(ta,FF))}${Ac&&Ac.t_pred!=null?it('Temperatura prevista',Tc(Ac.t_pred))+it('Para',hh(tg)):it('Calor previsto para',hh(tg))}${it('Registros seguidos',k)}${now2}</div>
  <div class="mla">Ação: ligar a nebulização por ${mist} min e anotar o horário de início e de fim.</div>${old}`]}
 // Atenção: T interna medida acima do limite e/ou previsão acima do limite ainda sem confirmar.
 const hot=L[1]!=null&&L[1]>=lim,miss=M.CONFIRM-nc;
 const obs=cur?`A previsão de +${M.HORIZON_MIN} min passou de ${lim} °C às ${hh(t0)}; o alerta sai se ${miss>1?'os próximos '+miss+' registros confirmarem':'o próximo registro confirmar'}.`:'';
 if(hot||cur){let h0=n-1;if(hot)while(h0>0&&R[h0-1][1]!=null&&R[h0-1][1]>=lim)h0--;
  return['wa',`<div class="mlh">${ico('alert')}<b>${hot?'Temperatura interna elevada':'Previsão acima do limite'}</b></div>
  <div class="mlw">${hot?`A T interna medida está em ${Tc(L[1])}, acima do limite de conforto de ${lim} °C. ${obs}`:obs}</div>
  <div class="mlg">${hot?it('Acima do limite desde',fmt(R[h0][0],FF)):''}${now2}${it('Limite de conforto',lim+' °C')}</div>${old}`]}
 const h=hm(NOW())/60,inWin=h>=M.WINDOW_H[0]&&h<M.WINDOW_H[1];
 const lastF=fired.length?fired[fired.length-1]:null;
 const lastTxt=A&&(lastF==null||A.ts>=lastF)?fmt(A.ts,FF)+(A.t_pred!=null?' · previsão '+Tc(A.t_pred):''):lastF!=null?fmt(lastF,FF):'Nenhum desde '+fmt(D.start,{day:'2-digit',month:'2-digit'});
 const today=Math.max(fired.filter(t=>dayOf(t)==TD).length,A&&dayOf(A.ts)==TD?1:0);
 return['off',`<div class="mlh">${ico('chk')}<b>Sem alerta de calor</b></div>
 <div class="mlw">${inWin?`A cada ciclo de 10 min o modelo prevê a T interna de daqui a ${M.HORIZON_MIN} min e avisa quando ela passa de ${lim} °C subindo, em ${M.CONFIRM} registros seguidos.`:`Fora da janela do modelo (${M.WINDOW_H[0]}h às ${M.WINDOW_H[1]}h): ele volta a prever às ${M.WINDOW_H[0]}h.`}</div>
 <div class="mlg">${it('T interna agora',Tc(L[1]))}${it('Limite de conforto',lim+' °C')}${it('Alertas hoje',today)}${it('Último alerta',lastTxt)}</div>${old}`]}

// Estados do nó (doc. de nuvem, seção 8.2): primeiro a central, depois o nó.
function alerts(){const a=[],n=NOW(),st=S.status||{};
 if(S.err)a.push(['er',`Sem conexão com a API (${esc(S.err)}).${S.okAt?' Mostrando dados de '+fmt(S.okAt,FF)+', sem atualização.':''}`]);
 if(S.gw&&S.gw.time!=null&&n-S.gw.time>C.GW_SILENT_MIN*60)a.push(['wa',`Central ${esc(S.gid)} sem contato: último heartbeat há ${ago(S.gw.time)}. Estado do nó desconhecido.`]);
 else if(S.nid!=null){const lc=st.last_contact!=null?st.last_contact:D.end;
  if(lc!=null&&n>silentAt(lc))a.push(['wa',`Nó ${nodeName(S.nid)} silencioso: último contato há ${ago(lc)}.`]);
  if(st.power_level>=1)a.push(['wa',`Nó ${nodeName(S.nid)} em modo de energia ${POWER[st.power_level]}.`])}
 return a.map(([c,t])=>`<div class="al ${c}">${t}</div>`).join('')}

function syncFp(){const fm=t=>fmt(t,FF);$('fc').style.display=rg=='c'?'':'none';$('hfr').style.display=hf.on?'':'none';
 document.querySelectorAll('#hs button').forEach(b=>b.classList.toggle('on',(b.dataset.q=='x')==hf.on));
 $('cd0').value=cu.d0;$('cd1').value=cu.d1;$('cd0').max=$('cd1').max=TD;$('ch0').value=hf.h0;$('ch1').value=hf.h1;
 $('cdays').innerHTML=D.days.length?'Dias com dados: '+D.days.slice(-14).map(d=>`<button data-d="${d[0]}" class="${rg=='c'&&cu.d0==d[0]&&cu.d1==d[0]?'on':''}">${d[0].slice(8)}/${d[0].slice(5,7)}</button>`).join(''):'';
 $('sumf').textContent='Mostrando de '+fm(W[0])+' até '+fm(W[1]-1)+(hf.on?', das '+hf.h0+' às '+hf.h1:'')+'.'+(S.busy?' Buscando dados do período na API…':'')}
function render(){W=win();const A=agg(D.rows,D.cols),fm=t=>fmt(t,FF);
 if(S.nid!=null&&S.from!=null&&W[0]<S.from&&!S.busy)extend(W[0]);
 $('last').textContent=D.end!=null?'Último dado: '+fm(D.end):S.loading?'Carregando…':'Sem dados';
 $('upd').textContent=(API.isMock?'Demonstração · ':'')+(S.okAt?'Atualizado às '+fmt(S.okAt,HMS):'');
 const[mc,mh]=mlCard();$('ml').className='card ml '+mc;$('ml').innerHTML=mh;
 $('alert').innerHTML=alerts();
 $('foot').textContent=(API.isMock?'Modo de demonstração: leituras do teste LoRa de 05/10/2026 deslocadas para agora; status, heartbeat e alerta do TinyML são ilustrativos. ':'Dados da API BeeCooler (AWS). ')+
  `Nó ${nodeName(S.nid)}, consulta a cada ${C.REFRESH_S} s. Horários de Brasília. Lacunas sem dados aparecem como quebras na linha.`;
 document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.p==page));
 document.querySelectorAll('#rg button').forEach(b=>b.classList.toggle('on',b.dataset.r==rg));
 syncFp();$('panel').innerHTML=page=='tel'?pTel(A):pSys()}

// A cada consulta: GET /v1/nodes; leituras e STATUS só quando max_seq ou o último contato mudam (D61).
async function poll(first){
 try{const ns=await API.nodes(),nd=(C.NODE_ID!=null&&(ns.find(x=>x.node_id==C.NODE_ID)||{node_id:C.NODE_ID}))||ns[0];
  S.none=!nd;
  if(nd){S.nid=nd.node_id;S.gid=nd.gateway_id||C.GATEWAY_ID;
   if(first||nd.max_seq!==S.maxSeq||nd.last_contact!==S.lc){const to=NOW()+300;
    if(first||D.end==null){S.from=NOW()-C.INITIAL_DAYS*86400;merge(await API.readings(S.nid,S.from,to))}
    else{merge(await API.readings(S.nid,D.end-7200,to));
     // Backlog drenado depois de uma queda chega com ts antigo: se ainda falta o max_seq, relê o histórico carregado.
     if(nd.max_seq!=null&&!S.rows.has(nd.max_seq))merge(await API.readings(S.nid,S.from,to))}
    S.status=await API.status(S.nid);S.maxSeq=nd.max_seq;S.lc=nd.last_contact}}
  if(S.gid)S.gw=await API.gateway(S.gid);
  S.err=null;S.okAt=NOW()}
 catch(e){S.err=e.message||String(e);console.error(e)}
 S.loading=false;build();render()}
async function extend(a){S.busy=true;
 // Mesmo com erro, não tenta de novo o mesmo trecho a cada render; o alerta de erro fica na tela.
 try{merge(await API.readings(S.nid,a,S.from))}catch(e){S.err=e.message||String(e);console.error(e)}S.from=a;
 S.busy=false;build();render()}

$('fp').addEventListener('change',e=>{const i=e.target.id,v=e.target.value;if(!v)return;if(i=='cd0')cu.d0=v;if(i=='cd1')cu.d1=v;if(i=='ch0')hf.h0=v;if(i=='ch1')hf.h1=v;render()});
$('fp').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.d){cu.d0=cu.d1=b.dataset.d;rg='c'}else if(b.dataset.q){hf.on=b.dataset.q=='x'}else if(b.id=='clr'){rg='d';hf.on=false}else return;render()});
document.addEventListener('click',e=>{const s=e.target.closest('.sbn button');if(s){sub=s.dataset.s;render()}});
$('tabs').onclick=e=>{const b=e.target.closest('button');if(b){page=b.dataset.p;history.replaceState(null,'',page=='sys'?'#sistema':location.pathname+location.search);render()}};
$('rg').onclick=e=>{const b=e.target.closest('button');if(b){rg=b.dataset.r;render()}};
// Arrastar pela série: linha vertical, ponto e valor em cada série, cartões destacados.
function hover(e){const sv=e.target.closest&&e.target.closest('svg[data-c]');if(!sv||!CHD[sv.dataset.c])return;
 const id=sv.dataset.c,Cd=CHD[id],r=sv.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*Cd.Wd,tt=Cd.x0+(x-Cd.pl)/(Cd.Wd-Cd.pl-Cd.pr)*(Cd.x1-Cd.x0);
 let i=0,bd=1e12;Cd.src.t.forEach((t,j)=>{const d=Math.abs(t-tt);if(d<bd){bd=d;i=j}});
 const px=Cd.X(Cd.src.t[i]),l=sv.querySelector('.cur');l.setAttribute('x1',px);l.setAttribute('x2',px);l.style.opacity=1;
 const top=Math.max(...nn(Cd.vis.map(s=>s.v[i])));Cd.vis.forEach((s,k)=>{const c=sv.querySelector('.mk'+k),t=sv.querySelector('.ml'+k),v=s.v[i];
  if(v==null){c.style.opacity=0;t.style.opacity=0;return}const y=Cd.Y(v),Lf=px>Cd.Wd*.6;
  c.setAttribute('cx',px);c.setAttribute('cy',y);c.style.opacity=1;t.textContent=v.toFixed(s.dp);t.setAttribute('x',Lf?px-12:px+12);t.setAttribute('y',Cd.vis.length>1&&v<top?y+26:y-14);t.setAttribute('text-anchor',Lf?'end':'start');t.style.opacity=1});
 $('hv-'+id).innerHTML=rdHtml(id,i)}
document.addEventListener('pointermove',hover);document.addEventListener('pointerdown',hover);
// No mouse, tirar o cursor volta ao último valor; no celular o valor selecionado permanece.
document.addEventListener('pointerout',e=>{const sv=e.target.closest&&e.target.closest('svg[data-c]');if(!sv||e.pointerType!='mouse'||!CHD[sv.dataset.c])return;
 sv.querySelectorAll('.cur,[class^=mk],[class^=ml]').forEach(n=>n.style.opacity=0);$('hv-'+sv.dataset.c).innerHTML=rdHtml(sv.dataset.c,null)});
document.addEventListener('click',e=>{const b=e.target.closest('.rv');if(!b)return;const id=b.dataset.c,k=b.dataset.k,ks=CHD[id]?CHD[id].ss.map(s=>s.key):[];if(ks.length<2)return;
 const only=ks.every(x=>x==k?!HID[id+x]:HID[id+x]);ks.forEach(x=>HID[id+x]=only?false:x!=k);$('cc-'+id).outerHTML=chart(...CHA[id])});
let lw=innerWidth;addEventListener('resize',()=>{if(Math.abs(innerWidth-lw)>30){lw=innerWidth;render()}});

(async()=>{
 if(new URLSearchParams(location.search).has('mock'))await API.useMock();
 else if(!C.API_BASE){S.loading=false;S.err='API_BASE não configurada em js/config.js';render();return}
 render();await poll(true);
 setInterval(()=>{if(!document.hidden)poll(false)},C.REFRESH_S*1e3);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.okAt&&NOW()-S.okAt>C.REFRESH_S)poll(false)});
})();
