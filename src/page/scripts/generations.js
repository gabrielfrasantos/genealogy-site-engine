(function(){"use strict";var SX=JSON.parse(document.getElementById("site").textContent);
var dataEl=document.getElementById("data"),root=document.getElementById("geracoes");
if(!dataEl||!root)return;
var D=JSON.parse(dataEl.textContent);
/* optional per-person audit from family-search-audit (KV key "audit"); null when the site has none */
var AU=null;try{AU=JSON.parse((document.getElementById("audit")||{}).textContent||"null")}catch(e){AU=null}
var AP=AU&&AU.people&&typeof AU.people==="object"?AU.people:{},HASAU=Object.keys(AP).length>0;
var P=D.people.map(function(e,i){return{i:i,id:e[0],n:e[1],s:e[2],L:!!e[3],g:e[4],f:e[5],m:e[6],by:e[7]||null,bx:!!e[8],o:e[9],sp:!!e[12],ns:e[14],ev:e[13]||[],dx:[]}});
var DOCS=D.docs.map(function(d,k){(d[5]||[]).forEach(function(i){P[i]&&P[i].dx.push(k)});return{k:d[4],p:d[5]||[]}});
var byId={};P.forEach(function(q){byId[q.id]=q});
var REC={b:1,n:1,m:1,d:1,v:1,c:1,p:1,g:1,s:1};
var REG=SX.map.palette,UNK="#C4C9D2";
var BC=["#2f7d4f","#c9a227","#dd7a2a","#b23b3b"];
var RM=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function pc(x){return Math.round(x*100)+"%"}
function band(c){return c>=.8?0:c>=.5?1:c>=.2?2:3}
function pt(){return(document.documentElement.lang||"pt").indexOf("en")!==0}

/* ---- link strength: child ci -> parent pi ---- */
function link(ci,pi){var c=P[ci],p=P[pi];
  if(c.L)return{v:1,k:"living"};
  if(c.dx.some(function(k){var d=DOCS[k];return REC[d.k]&&d.p.indexOf(pi)>=0}))return{v:.95,k:"rec"};
  if(c.ns!=null||p.ns!=null)return{v:.3,k:"shared"};
  if(c.dx.some(function(k){return REC[DOCS[k].k]}))return{v:.6,k:"part"};
  return{v:.3,k:"none"}}

/* ---- walk every path from the root: Ahnentafel slots, line confidence ---- */
var SL={},G={},MAXG=1;
(function walk(i,a,g,conf,weak,depth){
  if(i<0||!P[i]||depth>45)return;
  var q=P[i];(SL[i]=SL[i]||[]).push({a:a,g:g,c:conf,w:weak});
  (G[g]=G[g]||[]).push({a:a,i:i});if(g>MAXG)MAXG=g;
  [[q.f,0],[q.m,1]].forEach(function(x){var pi=x[0];
    if(pi==null||pi<0||!P[pi]){if(!q.L||depth<3)(G[g+1]=G[g+1]||[]).push({a:2*a+x[1],i:-1,child:i,side:x[1]});return}
    var l=link(i,pi),nw=(!weak||l.v<weak.v)?{v:l.v,k:l.k,c:i,p:pi}:weak;
    walk(pi,2*a+x[1],g+1,conf*l.v,nw,depth+1)})
})(D.root||0,1,1,1,null,0);
Object.keys(G).forEach(function(g){if(+g>MAXG)delete G[g]});

/* ---- person score: baptism/birth, marriage, death ---- */
function pscore(q){if(q.L)return null;
  var cov={B:0,M:0,D:0},gen=0,tree=q.ns!=null&&q.ns>0;
  q.dx.forEach(function(k){var t=DOCS[k].k;
    if(t==="b"||t==="n")cov.B=1;else if(t==="m")cov.M=1;else if(t==="d"||t==="p")cov.D=1;else if(REC[t])gen++;else tree=true});
  var s=0;["B","M","D"].forEach(function(e){if(!cov[e]&&gen>0){cov[e]=1;gen--}s+=cov[e]?1/3:(tree?1/9:0)});
  return Math.min(1,s)}
var INFO={};
P.forEach(function(q){var sl=SL[q.i];if(!sl)return;var b=sl[0];sl.forEach(function(x){if(x.c>b.c)b=x});
  INFO[q.id]={c:b.c,w:b.w,ps:pscore(q),au:AP[q.id]||null,nums:sl.map(function(x){return x.a}).sort(function(a,b){return a-b}),n:sl.length,slots:sl}});
window.__gx={INFO:INFO,P:P,G:G};

/* ---- text ---- */
var T={pt:{nav:"Gerações",h:"Gerações",intro:("Escolha uma geração para ver todos os antepassados dela lado a lado, em ordem de Ahnentafel: lado paterno à esquerda, materno à direita. Cada pessoa traz duas notas: a confiança da linha, ou seja, o quanto está provado que ela é mesmo antepassada de "+SX.root.name+", e a documentação da própria pessoa. Clique em alguém para abrir o perfil."),
  gen:"Geração",genS:"G",found:function(a,b){return a+" de "+b+" "+(b===1?"lugar":"lugares")+" encontrados"},avg:"confiança média da linha",avgP:"documentação média",
  pat:"Lado paterno",mat:"Lado materno",grid:"Cartões",table:"Tabela",viewAria:"Modo de exibição",gensAria:"Escolher geração",
  father:"Pai",mother:"Mãe",of:"de",unknown:"desconhecido",unknownF:"desconhecida",living:function(s){return s==="F"?"Viva":"Vivo"},
  line:"linha",doc:"doc.",bands:["Comprovada","Provável","Fraca","Especulativa"],
  thN:"Nº",thName:"Nome",thDates:"Datas",thPlace:"Nascimento",thLine:"Confiança da linha",thPers:"Documentação",thWeak:"Elo mais fraco",
  weak:"Elo mais fraco",K:{rec:"um registro está anexado aos dois",part:"há registros do filho, mas nenhum anexado a este pai ou mãe",shared:"vem da árvore compartilhada do FamilySearch, não verificada aqui",none:"sem registros anexados",living:"pessoa viva"},
  rel:"Confiabilidade",lineConf:"Confiança da linha",persConf:"Documentação da pessoa",slots:function(n){return"Aparece em "+n+" lugares da árvore (casamento entre parentes)"},
  note:"Estimativa a partir dos documentos anexados neste site; não é uma prova.",method:"Como as notas são calculadas",
  showTree:"Mostrar na árvore",colorBy:"Cor",colorPlace:"Local de nascimento",colorConf:"Confiança",
  aud:"Auditoria do FamilySearch",audS:"aud.",thAud:"Auditoria",avgA:"nota média da auditoria",
  audParts:function(d,c,l){return"Documentos "+d+"/4 · Coerência "+c+"/4 · Elo com os pais "+l+"/2"},
  audLine:"Confiança da linha na auditoria",audProblems:"Problemas encontrados",audLeads:"Onde procurar",
  audPartial:"Nota parcial: auditada apenas como parente de outra pessoa.",audWhen:function(d){return"Auditoria de "+d+", na árvore do FamilySearch."},
  audLabels:{"Proven":"Comprovada","Probable (strong)":"Provável (forte)","Probable":"Provável","Hypothesis":"Hipótese","Weak":"Fraca"},
  audNote:"<p><b>Auditoria do FamilySearch</b> é a nota de 0 a 10 calculada pelo family-search-audit na árvore do FamilySearch, não só com o que está anexado aqui: documentos (0–4), coerência de datas e relações (0–4) e prova do elo com os pais (0–2, cada pai ou mãe conferido nos nomes do registro). 9–10 Comprovada, 7–8,9 Provável (forte), 5–6,9 Provável, 3–4,9 Hipótese, abaixo de 3 Fraca. Os problemas e sugestões vêm em inglês, como a ferramenta os escreve.</p>",
  methodHTML:("<p><b>Confiança da linha</b> multiplica a força de cada elo pai/mãe → filho, de "+SX.root.name+" até a pessoa. Um elo vale <b>95%</b> quando um batismo, casamento, óbito ou outro registro está anexado ao filho e ao pai (ou mãe); <b>60%</b> quando o filho tem registros, mas nenhum anexado a esse pai ou mãe; <b>30%</b> quando só há árvores ou compilações, nenhum documento, ou a pessoa vem da árvore compartilhada do FamilySearch sem verificação. Elos que passam por pessoas vivas valem 100%. Quando alguém aparece em mais de um lugar, vale o melhor caminho.</p><p><b>Faixas:</b> Comprovada ≥ 80%, Provável 50–79%, Fraca 20–49%, Especulativa abaixo de 20%.</p><p><b>Documentação da pessoa</b> olha três fatos: batismo ou nascimento, casamento e óbito. Cada um vale ⅓ quando há um registro; quando só há uma árvore, vale um terço disso.</p><p><b>Limite:</b> um registro anexado a duas pessoas indica, mas não prova, que ele as nomeia como pai e filho. As notas são estimativas automáticas a partir do que está anexado aqui.</p>")},
 en:{nav:"Generations",h:"Generations",intro:("Pick a generation to see all of its ancestors side by side, in Ahnentafel order: father's side on the left, mother's on the right. Each person carries two scores: line confidence, meaning how well it is proven that they really are "+SX.root.name+"'s ancestor, and how well their own life is documented. Click anyone to open their profile."),
  gen:"Generation",genS:"G",found:function(a,b){return a+" of "+b+" "+(b===1?"slot":"slots")+" found"},avg:"average line confidence",avgP:"average documentation",
  pat:"Father's side",mat:"Mother's side",grid:"Cards",table:"Table",viewAria:"Display mode",gensAria:"Choose generation",
  father:"Father",mother:"Mother",of:"of",unknown:"unknown",unknownF:"unknown",living:function(){return"Living"},
  line:"line",doc:"docs",bands:["Proven","Probable","Weak","Speculative"],
  thN:"No.",thName:"Name",thDates:"Dates",thPlace:"Birthplace",thLine:"Line confidence",thPers:"Documentation",thWeak:"Weakest link",
  weak:"Weakest link",K:{rec:"a record is attached to both",part:"the child has records, but none attached to this parent",shared:"from the shared FamilySearch tree, not checked here",none:"no records attached",living:"living person"},
  rel:"Reliability",lineConf:"Line confidence",persConf:"Person documentation",slots:function(n){return"Appears in "+n+" places in the tree (cousin marriage)"},
  note:"Estimated from the documents attached on this site; not a proof.",method:"How the scores are worked out",
  showTree:"Show in tree",colorBy:"Colour",colorPlace:"Birthplace",colorConf:"Confidence",
  aud:"FamilySearch audit",audS:"audit",thAud:"Audit",avgA:"average audit score",
  audParts:function(d,c,l){return"Documents "+d+"/4 · Consistency "+c+"/4 · Parent link "+l+"/2"},
  audLine:"Line confidence in the audit",audProblems:"Problems found",audLeads:"Where to look next",
  audPartial:"Partial score: audited only as someone else's relative.",audWhen:function(d){return"Audit of "+d+", on the FamilySearch tree."},
  audLabels:{},
  audNote:"<p><b>FamilySearch audit</b> is the 0–10 score family-search-audit works out on the FamilySearch tree, not only from what is attached here: documents (0–4), consistency of dates and relationships (0–4) and proof of the parent link (0–2, each parent checked against the names in the record). 9–10 Proven, 7–8.9 Probable (strong), 5–6.9 Probable, 3–4.9 Hypothesis, below 3 Weak.</p>",
  methodHTML:("<p><b>Line confidence</b> multiplies the strength of every parent → child link from "+SX.root.name+" up to the person. A link counts <b>95%</b> when a baptism, marriage, death or other record is attached to both the child and that parent; <b>60%</b> when the child has records but none attached to that parent; <b>30%</b> when there are only trees or compilations, no documents, or the person comes from the shared FamilySearch tree unchecked. Links through living people count 100%. When someone fills more than one place, the best path counts.</p><p><b>Bands:</b> Proven ≥ 80%, Probable 50–79%, Weak 20–49%, Speculative below 20%.</p><p><b>Person documentation</b> looks at three facts: baptism or birth, marriage and death. Each is worth ⅓ when a record backs it, and a third of that when only a tree does.</p><p><b>Limit:</b> a record attached to two people suggests, but does not prove, that it names them as parent and child. The scores are automatic estimates from what is attached here.</p>")}};
function t(){return pt()?T.pt:T.en}

/* ---- person helpers ---- */
function place(q){for(var k=0;k<q.ev.length;k++){var e=q.ev[k];if(e[0]==="B"||e[0]==="C"){var s=e[4]||(e[2]>=0&&D.places[e[2]]?D.places[e[2]][0]:"");if(s)return s.split(",")[0]}}return""}
function dates(q){if(q.L)return t().living(q.s);var d=null;q.ev.forEach(function(e){if((e[0]==="D"||e[0]==="U")&&e[1]&&!d)d=e[1]});
  var b=q.by?(q.bx?"c. ":"")+q.by:"?";return(q.by||d)?b+"–"+(d||"?"):""}
function col(q){return q.o>=0?REG[q.o]:UNK}
function bandName(c){return t().bands[band(c)]}
function aband(s){return s>=9?0:s>=5?1:s>=3?2:3}
function num(x){var v=Math.round(x*10)/10;return pt()?String(v).replace(".",","):String(v)}
function aLabel(a){var L=t().audLabels;return L[a.label]||a.label}
function aChip(a){return'<span class="gx-chip gx-au" style="background:'+BC[aband(a.score)]+'">'+num(a.score)+"/10 · "+esc(aLabel(a))+"</span>"}
function safeUrl(u){return/^https:\/\/[^\s"'<>]+$/.test(u||"")?u:""}
function chip(c){return'<span class="gx-chip" style="background:'+BC[band(c)]+'">'+pc(c)+" · "+esc(bandName(c))+"</span>"}
function weakText(w){if(!w)return"";var x=t(),c=P[w.c],p=P[w.p];
  return esc(c.n)+" → "+(p.s==="F"?x.mother:x.father).toLowerCase()+" "+esc(p.n)+" ("+pc(w.v)+"): "+esc(x.K[w.k])}

/* ---- generation range shared by Map, Generations and Tree ---- */
var RG={a:1,b:MAXG};
try{var rs=JSON.parse(localStorage.getItem("gx-range")||"null");if(rs&&rs.a>=1&&rs.b>=rs.a){RG.a=Math.min(rs.a,MAXG);RG.b=Math.min(rs.b,MAXG)}}catch(e){}
var GENS={};Object.keys(SL).forEach(function(i){GENS[i]=SL[i].map(function(x){return x.g})});
function inRange(i){var g=GENS[i];if(!g)return RG.a===1;for(var k=0;k<g.length;k++)if(g[k]>=RG.a&&g[k]<=RG.b)return true;return false}
window.gxOk=function(id){var q=byId[id];return q?inRange(q.i):true};
function full(){return RG.a===1&&RG.b===MAXG}

/* ---- UI state ---- */
var st={g:Math.min(4,MAXG),view:"grid"};
try{var sv=localStorage.getItem("gx-view");if(sv==="table")st.view="table"}catch(e){}
root.innerHTML='<div class="section-head"><h2 id="gxH"></h2><p id="gxIntro"></p></div>'+
 '<div class="gx-bar"><div class="gx-gens" id="gxGens" role="toolbar"></div><div class="gx-seg" role="radiogroup" id="gxView"><button type="button" role="radio" data-v="grid"></button><button type="button" role="radio" data-v="table"></button></div></div>'+
 '<p class="gx-sum" id="gxSum" aria-live="polite"></p><div id="gxBody"></div>'+
 '<div class="gx-legend" id="gxLegend"></div><p class="gx-note" id="gxNote"></p>'+
 '<details class="gx-method"><summary id="gxMethodS"></summary><div id="gxMethod"></div></details>';
function $(id){return document.getElementById(id)}

function genStats(g){var sl=G[g]||[],seen={},found=0,cs=[],ps=[],as=[],side=[0,0],tot=Math.pow(2,g-1);
  sl.forEach(function(x){if(x.i<0)return;found++;if(g>1)side[x.a<3*Math.pow(2,g-2)?0:1]++;if(!seen[x.i]){seen[x.i]=1;var I=INFO[P[x.i].id];cs.push(I.c);if(I.ps!=null)ps.push(I.ps);if(I.au)as.push(I.au.score)}});
  function avg(a){return a.length?a.reduce(function(s,v){return s+v},0)/a.length:null}
  return{found:found,tot:tot,c:avg(cs),p:avg(ps),a:avg(as),side:side}}

function renderGens(){var x=t(),h="";
  if(st.g<RG.a||st.g>RG.b)st.g=Math.min(Math.max(st.g,RG.a),RG.b);
  for(var g=RG.a;g<=RG.b;g++){var s=genStats(g),cov=Math.min(1,s.found/s.tot);
    h+='<button type="button" class="gx-g" data-g="'+g+'" aria-pressed="'+(g===st.g)+'" title="'+esc(x.gen+" "+g+": "+x.found(s.found,s.tot)+(s.c!=null?" · "+pc(s.c):""))+'">'+x.genS+g+
      '<small>'+s.found+"/"+s.tot+'</small><i><b style="width:'+(cov*100).toFixed(1)+'%;background:'+(s.c!=null?BC[band(s.c)]:UNK)+'"></b></i></button>'}
  $("gxGens").innerHTML=h;$("gxGens").setAttribute("aria-label",x.gensAria);
  var sel=$("gxGens").querySelector('[aria-pressed="true"]');if(sel&&sel.scrollIntoView&&$("gxGens").scrollWidth>$("gxGens").clientWidth){$("gxGens").scrollLeft=sel.offsetLeft-$("gxGens").clientWidth/2}}

function cardHTML(x,g){var X=t();
  if(x.i<0){var c=P[x.child],w=x.side?X.mother:X.father;
    return'<div class="gx-card gx-empty"><span class="gx-a">#'+x.a+'</span><span class="gx-n">'+esc(w)+" "+X.of+" "+esc(c.n)+'</span><span class="gx-m">'+esc(x.side?X.unknownF:X.unknown)+"</span></div>"}
  var q=P[x.i],I=INFO[q.id],pl=place(q),dt=dates(q);
  return'<button type="button" class="gx-card" data-id="'+esc(q.id)+'" style="--rc:'+col(q)+'"><span class="gx-a">#'+x.a+(I.n>1?'<span class="gx-x" title="'+esc(X.slots(I.n))+'">×'+I.n+"</span>":"")+'</span><span class="gx-n">'+esc(q.n)+'</span><span class="gx-m">'+esc(dt)+(pl?" · "+esc(pl):"")+'</span>'+
    '<span class="gx-s"><i class="gx-dot" style="background:'+BC[band(I.c)]+'"></i>'+pc(I.c)+" "+X.line+(I.ps!=null?' <span class="gx-sep">·</span> '+pc(I.ps)+" "+X.doc:"")+
    (I.au?' <span class="gx-sep">·</span> <b class="gx-aus" style="color:'+BC[aband(I.au.score)]+'">'+num(I.au.score)+"/10</b> "+X.audS:"")+"</span></button>"}

function rowHTML(x){var X=t();
  if(x.i<0){var c=P[x.child];return'<tr class="gx-erow"><td>'+x.a+'</td><td colspan="'+(HASAU?7:6)+'">'+esc((x.side?X.mother:X.father)+" "+X.of+" "+c.n+": "+(x.side?X.unknownF:X.unknown))+"</td></tr>"}
  var q=P[x.i],I=INFO[q.id];
  return'<tr class="gx-row" data-id="'+esc(q.id)+'" tabindex="0"><td>'+x.a+(I.n>1?' <span class="gx-x">×'+I.n+"</span>":"")+'</td><td class="gx-tn"><i class="gx-dot" style="background:'+col(q)+'"></i>'+esc(q.n)+"</td><td>"+esc(dates(q))+"</td><td>"+esc(place(q))+"</td><td>"+chip(I.c)+"</td><td>"+(I.ps!=null?pc(I.ps):"—")+"</td>"+(HASAU?"<td>"+(I.au?aChip(I.au):"—")+"</td>":"")+'<td class="gx-wk">'+(I.w&&I.w.v<1?weakText(I.w):"—")+"</td></tr>"}

function renderBody(){var X=t(),g=st.g,sl=(G[g]||[]).slice().sort(function(a,b){return a.a-b.a}),s=genStats(g),h="";
  $("gxSum").innerHTML="<strong>"+X.gen+" "+g+"</strong> · "+X.found(s.found,s.tot)+" ("+pc(s.found/s.tot)+")"+
    (s.c!=null?" · "+X.avg+" <strong>"+pc(s.c)+"</strong> ("+esc(bandName(s.c))+")":"")+(s.p!=null?" · "+X.avgP+" "+pc(s.p):"")+(s.a!=null?" · "+X.avgA+" "+num(s.a)+"/10":"");
  if(st.view==="table"){
    h='<div class="gx-tw"><table class="gx-tbl"><thead><tr><th>'+X.thN+"</th><th>"+X.thName+"</th><th>"+X.thDates+"</th><th>"+X.thPlace+"</th><th>"+X.thLine+"</th><th>"+X.thPers+"</th>"+(HASAU?"<th>"+X.thAud+"</th>":"")+"<th>"+X.thWeak+"</th></tr></thead><tbody>"+sl.map(rowHTML).join("")+"</tbody></table></div>"}
  else if(g===1){h='<div class="gx-grid gx-one">'+sl.map(function(x){return cardHTML(x,g)}).join("")+"</div>"}
  else{var cut=3*Math.pow(2,g-2),L=sl.filter(function(x){return x.a<cut}),R=sl.filter(function(x){return x.a>=cut});
    h='<div class="gx-halves"><div class="gx-half"><h3><span>'+X.pat+"</span><span>"+s.side[0]+"/"+s.tot/2+'</span></h3><div class="gx-grid">'+L.map(function(x){return cardHTML(x,g)}).join("")+
      '</div></div><div class="gx-half"><h3><span>'+X.mat+"</span><span>"+s.side[1]+"/"+s.tot/2+'</span></h3><div class="gx-grid">'+R.map(function(x){return cardHTML(x,g)}).join("")+"</div></div></div>"}
  $("gxBody").innerHTML=h}

function legendHTML(){var X=t();return X.bands.map(function(b,k){return'<span><i class="gx-dot" style="background:'+BC[k]+'"></i>'+esc(b)+" "+["≥ 80%","50–79%","20–49%","< 20%"][k]+"</span>"}).join("")}

function renderAll(){var X=t();
  $("gxH").textContent=X.h;$("gxIntro").textContent=X.intro;$("gxNote").textContent=X.note;$("gxMethodS").textContent=X.method;$("gxMethod").innerHTML=X.methodHTML+(HASAU?X.audNote:"");
  $("gxLegend").innerHTML=legendHTML();
  var v=$("gxView");v.setAttribute("aria-label",X.viewAria);v.querySelectorAll("button").forEach(function(b){b.textContent=b.dataset.v==="grid"?X.grid:X.table;b.setAttribute("aria-checked",String(b.dataset.v===st.view))});
  var nav=$("gxNav");if(nav)nav.textContent=X.nav;
  root.setAttribute("aria-label",X.h);sideNav();
  renderGens();renderBody();renderColorToggle()}

function sideNav(){var a=document.querySelector('a[data-s="explorer"]');if(!a)return;var s=document.getElementById("gxSide");
  if(!s){s=document.createElement("a");s.id="gxSide";s.href="#geracoes";a.parentNode.insertBefore(s,a.nextSibling)}
  var txt=t().nav;if(s.textContent!==txt)s.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18M7 3.5v3M17 3.5v3M4.5 10.5v3M9.5 10.5v3M14.5 10.5v3M19.5 10.5v3" fill="none" stroke="currentColor" stroke-width="1.5"></path></svg><span>'+esc(txt)+"</span>"}
setInterval(sideNav,1500);
var spyQ=false;function spy(){spyQ=false;var r=root.getBoundingClientRect(),mid=window.innerHeight*.4,on=r.top<mid&&r.bottom>mid;
  [document.getElementById("gxNav"),document.getElementById("gxSide")].forEach(function(el){if(!el)return;if(on){el.setAttribute("aria-current","true");var box=el.parentNode;box&&box.querySelectorAll("a[aria-current]").forEach(function(o){if(o!==el)o.removeAttribute("aria-current")})}else el.removeAttribute("aria-current")})}
window.addEventListener("scroll",function(){if(!spyQ){spyQ=true;requestAnimationFrame(function(){spy();setTimeout(spy,120)})}},{passive:true});
/* ---- selection that keeps pulsing everywhere ---- */
var sel=null,blink=document.createElement("style");blink.id="gx-blink";document.head.appendChild(blink);
function setSel(id){if(!byId[id]||id===sel)return;sel=id;var q=byId[id],e='"'+id.replace(/"/g,"")+'"';
  blink.textContent='.gx-card[data-id='+e+'],tr.gx-row[data-id='+e+'],.pbox[data-id='+e+'],.xn[data-i="'+q.i+'"]{animation:gxPulse 1.3s ease-in-out infinite;position:relative;z-index:2}'+
   'path.w[data-id='+e+'],.xn[data-i="'+q.i+'"] .xc-bg{animation:gxPulseS 1.3s ease-in-out infinite}'+
   '@media (prefers-reduced-motion:reduce){.gx-card[data-id='+e+'],tr.gx-row[data-id='+e+'],.pbox[data-id='+e+'],.xn[data-i="'+q.i+'"]{animation:none;box-shadow:0 0 0 3px #e0a526}path.w[data-id='+e+'],.xn[data-i="'+q.i+'"] .xc-bg{animation:none;stroke:#e0a526;stroke-width:3}}'}
document.addEventListener("click",function(ev){var el=ev.target.closest&&ev.target.closest("[data-id]");
  if(el&&byId[el.getAttribute("data-id")]){lastId=el.getAttribute("data-id");setSel(lastId)}
  var xn=ev.target.closest&&ev.target.closest(".xn[data-i]");if(xn&&P[+xn.getAttribute("data-i")])setSel(P[+xn.getAttribute("data-i")].id)},true);
window.addEventListener("hashchange",function(){var m=/^#p\/(.+)$/.exec(location.hash);if(m)setSel(decodeURIComponent(m[1]))});
var lastXp=null;setInterval(function(){var x=window.__xp;if(x&&x.S&&x.S.sel!=null&&x.S.sel!==lastXp){var first=lastXp===null;lastXp=x.S.sel;if(!first&&P[lastXp])setSel(P[lastXp].id)}},400);

/* ---- profile drawer: open it, and add scores + "show in tree" ---- */
var lastId=null;
function openProfile(id){lastId=id;var list=document.getElementById("doclist");if(!list)return;
  var b=document.createElement("button");b.type="button";b.className="chip";b.setAttribute("data-id",id);b.hidden=true;list.appendChild(b);b.click();b.remove();decorate()}
function showInTree(id){var q=byId[id],x=window.__xp;if(!q)return;var dr=document.getElementById("drawer"),dc=document.getElementById("dClose");if(dc&&dr&&dr.classList.contains("open"))dc.click();
  setSel(id);setTimeout(function(){
  if(x&&x.select){try{x.select(q.i,{center:true,minPx:140});if(x.S&&x.S.sel!==q.i&&x.setRoot){x.setRoot(D.root||0);x.select(q.i,{center:true,minPx:140})}}catch(e){}}
  setTimeout(function(){var ex=document.getElementById("explorer");if(ex)window.scrollTo({top:Math.max(0,ex.getBoundingClientRect().top+window.scrollY-(document.querySelector(".topbar")||{offsetHeight:0}).offsetHeight),behavior:RM?"auto":"smooth"})},60)},120)}
function decorate(){var body=document.getElementById("dBody");if(!body||body.querySelector(".gx-sc"))return;
  var id=null,a=body.querySelector('a[href*="/tree/person/details/"]');if(a){var m=/details\/([^/?#]+)/.exec(a.getAttribute("href"));if(m)id=m[1]}else if(/^LOCAL-/.test(body.dataset.pid||""))id=body.dataset.pid;
  if(!id||!byId[id])id=lastId;var I=INFO[id];if(!I||!body.textContent.trim())return;var X=t(),q=byId[id];setSel(id);
  var d=document.createElement("div");d.className="gx-sc";
  d.innerHTML="<h3>"+X.rel+'</h3><p class="gx-cbar"><span>'+X.lineConf+"</span>"+chip(I.c)+"</p>"+
    (I.ps!=null?'<p class="gx-cbar"><span>'+X.persConf+"</span><strong>"+pc(I.ps)+"</strong></p>":"")+
    (I.w&&I.w.v<1?'<p class="gx-cbar"><span>'+X.weak+": "+weakText(I.w)+"</span></p>":"")+
    (I.n>1?'<p class="gx-cbar"><span>'+esc(X.slots(I.n))+"</span></p>":"")+auditHTML(I.au)+
    '<p class="gx-note">'+esc(X.note)+' <a href="#geracoes" data-gx-method="1">'+esc(X.method)+'</a></p><p><button type="button" class="btn" data-gx-tree="'+esc(q.id)+'">'+esc(X.showTree)+"</button></p>";
  var h3=body.querySelector("h3");body.insertBefore(d,h3&&h3.parentNode===body?h3:null)}
function auditHTML(a){if(!a)return"";var X=t(),h='<div class="gx-aud"><h4>'+esc(X.aud)+"</h4>"+
    '<p class="gx-cbar">'+aChip(a)+"</p>"+'<p class="gx-cbar"><span>'+esc(X.audParts(num(a.document),num(a.consistency),num(a.link)))+"</span></p>"+
    (a.line!=null?'<p class="gx-cbar"><span>'+esc(X.audLine)+"</span>"+chip(a.line)+"</p>":"")+
    (a.partial?'<p class="gx-note">'+esc(X.audPartial)+"</p>":"");
  if(a.problems&&a.problems.length)h+="<h5>"+esc(X.audProblems)+'</h5><ul class="gx-aul">'+a.problems.map(function(p){return'<li class="gx-'+(p.severity==="error"?"err":"warn")+'">'+esc(p.message)+"</li>"}).join("")+"</ul>";
  if(a.leads&&a.leads.length)h+="<h5>"+esc(X.audLeads)+'</h5><ul class="gx-aul">'+a.leads.map(function(l){var u=safeUrl(l.url);return"<li>"+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(l.title)+"</a>":esc(l.title))+"</li>"}).join("")+"</ul>";
  return h+(AU&&AU.created?'<p class="gx-note">'+esc(X.audWhen(String(AU.created).slice(0,10)))+"</p>":"")+"</div>"}
(function(){var body=document.getElementById("dBody");if(body)new MutationObserver(function(){decorate()}).observe(body,{childList:true})})();
document.addEventListener("click",function(ev){var b=ev.target.closest&&ev.target.closest("[data-gx-tree]");if(b){ev.preventDefault();showInTree(b.getAttribute("data-gx-tree"));return}
  var m=ev.target.closest&&ev.target.closest("[data-gx-method]");if(m){var dc=document.getElementById("dClose");if(dc)dc.click();var det=root.querySelector(".gx-method");if(det)det.open=true}});

/* ---- colour fan chart and pedigree by confidence ---- */
var colorMode="place";try{if(localStorage.getItem("gx-color")==="conf")colorMode="conf"}catch(e){}
var cstyle=document.createElement("style");cstyle.id="gx-color";document.head.appendChild(cstyle);
var confCSS=Object.keys(INFO).map(function(id){var c=BC[band(INFO[id].c)],e='"'+id+'"';return'path.w[data-id='+e+']{fill:'+c+'!important;fill-opacity:1!important}.pbox[data-id='+e+'],.xn[data-i="'+byId[id].i+'"]{--rc:'+c+'!important}'}).join("");
function applyColor(){cstyle.textContent=colorMode==="conf"?confCSS:"";var ex=document.getElementById("explorer");if(ex)ex.classList.toggle("gx-conf",colorMode==="conf")}
function renderColorToggle(){var leg=document.getElementById("xpLegend");if(!leg)return;var X=t(),w=document.getElementById("gxColor");
  if(!w||w.parentNode!==leg){w=document.createElement("div");w.id="gxColor";w.className="xp-regs gx-xc";w.setAttribute("role","group");leg.insertBefore(w,leg.firstChild);
    w.addEventListener("click",function(ev){var b=ev.target.closest("button[data-c]");if(!b)return;colorMode=b.dataset.c;try{localStorage.setItem("gx-color",colorMode)}catch(e){}renderColorToggle()})}
  w.setAttribute("aria-label",X.colorBy);
  w.innerHTML='<span class="xp-rh">'+esc(X.colorBy)+'</span><button type="button" data-c="place" aria-pressed="'+(colorMode==="place")+'">'+esc(X.colorPlace)+'</button><button type="button" data-c="conf" aria-pressed="'+(colorMode==="conf")+'">'+esc(X.colorConf)+'</button>'+
    '<span class="gx-xbands">'+X.bands.map(function(b,k){return'<span><i style="background:'+BC[k]+'"></i>'+esc(b)+"</span>"}).join("")+"</span>";
  applyColor()}
setInterval(function(){var leg=document.getElementById("xpLegend");if(leg&&!document.getElementById("gxColor"))renderColorToggle()},1500);

/* ---- events in the section ---- */
root.addEventListener("click",function(ev){var g=ev.target.closest(".gx-g");if(g){st.g=+g.dataset.g;renderGens();renderBody();return}
  var v=ev.target.closest("#gxView button");if(v){st.view=v.dataset.v;try{localStorage.setItem("gx-view",st.view)}catch(e){}renderAll();return}
  var c=ev.target.closest(".gx-card[data-id],tr.gx-row[data-id]");if(c){var id=c.getAttribute("data-id");setSel(id);openProfile(id)}});
root.addEventListener("keydown",function(ev){if(ev.key!=="Enter"&&ev.key!==" ")return;var r=ev.target.closest&&ev.target.closest("tr.gx-row[data-id]");if(r){ev.preventDefault();setSel(r.dataset.id);openProfile(r.dataset.id)}});
/* ---- range control in the top bar ---- */
var RT={pt:{btn:"Ger.",title:"Gerações exibidas",from:"de",to:"até",all:"Todas",hint:"Vale para a árvore, as gerações e o mapa."},
        en:{btn:"Gen.",title:"Generations shown",from:"from",to:"to",all:"All",hint:"Applies to the tree, the generations and the map."}};
function rt(){return pt()?RT.pt:RT.en}
function renderRange(){var bar=document.querySelector(".topbar-r");if(!bar)return;var w=document.getElementById("gxRange");
  if(!w){w=document.createElement("div");w.id="gxRange";w.className="gx-range ui";var s=document.getElementById("xsearch");bar.insertBefore(w,s||bar.firstChild);
    w.addEventListener("click",function(ev){if(ev.target.closest("#gxRBtn")){var p=document.getElementById("gxRPop");p.hidden=!p.hidden;document.getElementById("gxRBtn").setAttribute("aria-expanded",String(!p.hidden));return}
      if(ev.target.closest("#gxRAll"))setRange(1,MAXG)});
    w.addEventListener("change",function(ev){var a=+document.getElementById("gxRa").value,b=+document.getElementById("gxRb").value;if(ev.target.id==="gxRa"&&a>b)b=a;if(ev.target.id==="gxRb"&&b<a)a=b;setRange(a,b)});
    document.addEventListener("click",function(ev){var p=document.getElementById("gxRPop");if(p&&!p.hidden&&!ev.target.closest("#gxRange")){p.hidden=true;document.getElementById("gxRBtn").setAttribute("aria-expanded","false")}});
    document.addEventListener("keydown",function(ev){var p=document.getElementById("gxRPop");if(ev.key==="Escape"&&p&&!p.hidden){p.hidden=true;document.getElementById("gxRBtn").focus()}})}
  var X=rt(),opts=function(v){var h="";for(var g=1;g<=MAXG;g++)h+='<option value="'+g+'"'+(g===v?" selected":"")+">"+g+"</option>";return h},open=!!(document.getElementById("gxRPop")&&!document.getElementById("gxRPop").hidden);
  w.innerHTML='<button type="button" id="gxRBtn" class="'+(full()?"":"on")+'" aria-haspopup="true" aria-expanded="'+open+'" aria-controls="gxRPop" title="'+esc(X.title)+'">'+esc(X.btn)+" "+RG.a+"–"+RG.b+'</button>'+
    '<div class="gx-rpop" id="gxRPop" role="group" aria-label="'+esc(X.title)+'"'+(open?"":" hidden")+'><strong>'+esc(X.title)+'</strong><div class="gx-rrow"><label>'+esc(X.from)+' <select id="gxRa">'+opts(RG.a)+'</select></label><label>'+esc(X.to)+' <select id="gxRb">'+opts(RG.b)+'</select></label><button type="button" id="gxRAll" class="btn">'+esc(X.all)+'</button></div><p>'+esc(X.hint)+"</p></div>"}
function setRange(a,b){a=Math.max(1,Math.min(a,MAXG));b=Math.max(a,Math.min(b,MAXG));if(a===RG.a&&b===RG.b){renderRange();return}
  RG.a=a;RG.b=b;try{localStorage.setItem("gx-range",JSON.stringify(RG))}catch(e){}
  renderRange();renderGens();renderBody();refreshMap();applyTree(true)}
function refreshMap(){var y=document.getElementById("yrA");if(y)y.dispatchEvent(new Event("input",{bubbles:true}))}

/* ---- tree: hide people and lines outside the range ---- */
var treeQ=false;
function nodeGen(el){var m=/\bxg(\d+)\b/.exec(el.getAttribute("class")||"");if(!m)return null;var x=window.__xp,r=x&&x.S&&P[x.S.root]?P[x.S.root].g:1;return +m[1]+r-1}
function pathEnds(d){var n=d.match(/[MLHV]|-?\d*\.?\d+(?:e-?\d+)?/g)||[],x=0,y=0,c="",s=null,i=0;
  while(i<n.length){var tk=n[i];if(/[MLHV]/.test(tk)){c=tk;i++;continue}
    if(c==="M"||c==="L"){x=+n[i];y=+n[i+1];i+=2;if(!s)s=[x,y]}else if(c==="H"){x=+tk;i++}else if(c==="V"){y=+tk;i++}else i++}
  return[s||[x,y],[x,y]]}
function applyTree(zoom){var svg=document.querySelector("#explorer svg .xn");if(!svg)return;var root=svg.ownerSVGElement,nodes=root.querySelectorAll("g.xn"),pos=[],all=full();
  nodes.forEach(function(el){var g=nodeGen(el),out=!all&&g!=null&&(g<RG.a||g>RG.b);el.classList.toggle("gx-out",out);
    var m=/translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/.exec(el.getAttribute("transform")||"");if(m)pos.push([+m[1],+m[2],out])});
  root.querySelectorAll("path.xe").forEach(function(p){if(all){p.classList.remove("gx-out");return}var e=pathEnds(p.getAttribute("d")||""),hide=false;
    for(var k=0;k<2&&!hide;k++){var best=null,bd=1e18;for(var j=0;j<pos.length;j++){var dx=pos[j][0]-e[k][0],dy=pos[j][1]-e[k][1],dd=dx*dx+dy*dy;if(dd<bd){bd=dd;best=pos[j]}}if(best&&best[2])hide=true}
    p.classList.toggle("gx-out",hide)});
  if(zoom){var x=window.__xp,r=x&&x.S&&P[x.S.root]?P[x.S.root].g:1,sel=document.getElementById("xsGen");
    if(RG.a>r&&sel){var v=RG.a-r+1;if(!sel.querySelector('option[value="'+v+'"]')){var o=document.createElement("option");o.value=v;o.textContent=v;sel.appendChild(o)}sel.value=String(v);sel.dispatchEvent(new Event("change",{bubbles:true}))}
    else if(x&&x.fit){try{x.fit(true)}catch(e){}}}}
(function(){var ex=document.getElementById("explorer");if(!ex)return;
  new MutationObserver(function(ms){if(treeQ)return;for(var k=0;k<ms.length;k++){if(ms[k].type==="childList"){treeQ=true;requestAnimationFrame(function(){treeQ=false;applyTree(false)});return}}}).observe(ex,{childList:true,subtree:true})})();
var lastRoot=null;setInterval(function(){var x=window.__xp;if(x&&x.S&&x.S.root!==lastRoot){lastRoot=x.S.root;applyTree(false)}if(!document.getElementById("gxRange"))renderRange()},700);

new MutationObserver(function(){renderAll();renderRange()}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
renderAll();renderRange();
if(!full()){refreshMap();setTimeout(function(){applyTree(false)},300)}
})();
