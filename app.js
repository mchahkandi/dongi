const KEY="dang-manager-v1";
const cats={food:"غذا",transport:"حمل‌ونقل",home:"خانه",shopping:"خرید",fun:"تفریح",travel:"سفر",other:"سایر"};
const catIc={food:"utensils",transport:"car",home:"home",shopping:"bag",fun:"play",travel:"plane",other:"box"};
const ic=n=>`<svg class="ic"><use href="#i-${n}"/></svg>`;
const uid=()=>Math.random().toString(36).slice(2,9);
const fa=n=>Number(n||0).toLocaleString("fa-IR");
const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
// تاریخ شمسی: ذخیره‌سازی همچنان میلادی (YYYY-MM-DD) است و فقط نمایش و ورودی شمسی می‌شود
const JM=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
const jfmt=new Intl.DateTimeFormat("en-u-ca-persian-nu-latn",{year:"numeric",month:"numeric",day:"numeric",timeZone:"UTC"});
const fn=n=>Number(n).toLocaleString("fa-IR",{useGrouping:false});
function toJ(iso){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||""))return null;
 const p={};jfmt.formatToParts(new Date(iso+"T00:00:00Z")).forEach(x=>p[x.type]=x.value);
 return [+p.year,+p.month,+p.day];
}
const pd=iso=>{const j=toJ(iso);return j?`${fn(j[2])} ${JM[j[1]-1]} ${fn(j[0])}`:""};
function fromJ(y,m,d){
 let t=Date.UTC(y+621,2,21)+((m-1)*30.5+d-1)*864e5;
 for(let i=0;i<10;i++){
  const iso=new Date(t).toISOString().slice(0,10),j=toJ(iso),diff=(y*372+m*31+d)-(j[0]*372+j[1]*31+j[2]);
  if(!diff)return iso;
  t+=Math.sign(diff)*864e5;
 }
 return null;
}
function dateField(iso){
 const [jy,jm,jd]=toJ(iso)||toJ(today()),cy=toJ(today())[0];
 const opt=(v,t,sel)=>`<option value="${v}" ${v===sel?"selected":""}>${t}</option>`;
 let ys="";for(let y=Math.min(cy-6,jy);y<=Math.max(cy+1,jy);y++)ys+=opt(y,fn(y),jy);
 return `<div class="date3"><select name="jd">${Array.from({length:31},(_,i)=>opt(i+1,fn(i+1),jd)).join("")}</select><select name="jm">${JM.map((n,i)=>opt(i+1,n,jm)).join("")}</select><select name="jy">${ys}</select></div>`;
}
function readDate(f){return fromJ(+f.get("jy"),+f.get("jm"),+f.get("jd"))}
// شماره کارت اعضا (فقط در حافظه‌ی همین دستگاه ذخیره می‌شود)
const normDigits=s=>String(s||"").replace(/[\u06F0-\u06F9]/g,d=>d.charCodeAt(0)-1776).replace(/[\u0660-\u0669]/g,d=>d.charCodeAt(0)-1632).replace(/\D/g,"");
const cardFmt=s=>normDigits(s).slice(0,16).replace(/(\d{4})(?=\d)/g,"$1 ");
const cardShow=s=>cardFmt(s).replace(/\d/g,d=>String.fromCharCode(1776+ +d));
const used=(g,id)=>g.expenses.some(e=>e.payer===id||(e.participants||[]).includes(id))||g.settlements.some(s=>s.from===id||s.to===id);
const cardBtn=(g,id)=>g.members.find(m=>m.id===id)?.card?`<button class="icon-act" aria-label="کپی شماره کارت" onclick="copyCard('${id}')">${ic("copy")}</button>`:"";
window.copyCard=async id=>{const m=group().members.find(x=>x.id===id);if(!m?.card)return;try{await navigator.clipboard.writeText(m.card);toast("شماره کارت "+m.name+" کپی شد")}catch{toast("کپی نشد")}};
let state=JSON.parse(localStorage.getItem(KEY)||"null")||{
 groups:[{id:"g1",name:"سفر شمال",members:[{id:"m1",name:"من"},{id:"m2",name:"علی"},{id:"m3",name:"سارا"}],expenses:[],settlements:[]}],active:"g1"
};
let currentPage="dashboard";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
function save(){localStorage.setItem(KEY,JSON.stringify(state));render()}
function group(){return state.groups.find(g=>g.id===state.active)||state.groups[0]}
function toast(t){const x=$("#toast");x.textContent=t;x.classList.add("show");setTimeout(()=>x.classList.remove("show"),1800)}
function openModal(title,html){$("#modalTitle").textContent=title;$("#modalBody").innerHTML=html;$("#modal").classList.remove("hidden")}
function closeModal(){$("#modal").classList.add("hidden")}
$("#closeModal").onclick=closeModal; $(".modal-backdrop").onclick=closeModal;
function setPage(p){currentPage=p;$$(".page").forEach(x=>x.classList.toggle("active",x.id===p));$$(".nav-item").forEach(x=>x.classList.toggle("active",x.dataset.page===p));render()}
$$(".nav-item").forEach(x=>x.onclick=()=>setPage(x.dataset.page));$$("[data-page]").forEach(x=>x.onclick=()=>setPage(x.dataset.page));

// بدهی مستقیم بین اعضا: کاملاً خودکار از روی همه‌ی هزینه‌ها و تسویه‌ها محاسبه می‌شود
function pairDebts(g){
 const ids=g.members.map(m=>m.id),n={}; // n[a][b] > 0 یعنی a به b بدهکار است
 ids.forEach(a=>{n[a]={};ids.forEach(b=>n[a][b]=0)});
 g.expenses.forEach(e=>{
   if(!n[e.payer])return;
   Object.entries(calcShares(e)).forEach(([id,v])=>{
     if(id===e.payer||!n[id])return;
     n[id][e.payer]+=v;n[e.payer][id]-=v;
   });
 });
 g.settlements.forEach(s=>{
   if(s.from===s.to||!n[s.from]||!n[s.to])return;
   const v=Number(s.amount)||0;
   n[s.from][s.to]-=v;n[s.to][s.from]+=v;
 });
 const out=[];
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
   const v=Math.round(n[ids[i]][ids[j]]);
   if(v>0)out.push({from:ids[i],to:ids[j],amount:v});
   else if(v<0)out.push({from:ids[j],to:ids[i],amount:-v});
 }
 return out;
}
function debtTotals(g,list){
 const t={};g.members.forEach(m=>t[m.id]={owe:0,get:0});
 list.forEach(d=>{t[d.from].owe+=d.amount;t[d.to].get+=d.amount});
 return t;
}
function balances(g){ // خالص هر نفر: مثبت = طلبکار، منفی = بدهکار
 const b={};g.members.forEach(m=>b[m.id]=0);
 pairDebts(g).forEach(d=>{b[d.from]-=d.amount;b[d.to]+=d.amount});
 return b;
}
function calcShares(e){
 const ids=e.participants||[]; const out={};ids.forEach(id=>out[id]=0);
 const amount=Number(e.amount)||0;
 if(!ids.length)return out;
 if(e.split==="equal"){const v=amount/ids.length;ids.forEach(id=>out[id]=v)}
 else if(e.split==="percent"){ids.forEach(id=>out[id]=amount*(Number(e.values?.[id]||0)/100))}
 else if(e.split==="amount"){ids.forEach(id=>out[id]=Number(e.values?.[id]||0))}
 else {const total=ids.reduce((s,id)=>s+Number(e.values?.[id]||0),0);ids.forEach(id=>out[id]=total?amount*Number(e.values?.[id]||0)/total:amount/ids.length)}
 return out;
}
function money(x){return fa(Math.round(x))}
function meOf(g){return g.members.find(m=>m.name==="من")||g.members[0]}
function memberName(g,id){return g.members.find(m=>m.id===id)?.name||"—"}
function render(){
 if(!state.groups.length){state.groups=[{id:uid(),name:"گروه جدید",members:[{id:uid(),name:"من"}],expenses:[],settlements:[]}];state.active=state.groups[0].id}
 const g=group();$("#groupSelect").innerHTML=state.groups.map(x=>`<option value="${x.id}" ${x.id===g.id?"selected":""}>${esc(x.name)}</option>`).join("");
 const total=g.expenses.reduce((s,e)=>s+Number(e.amount),0), b=balances(g);
 $("#totalSpend").textContent=money(total);$("#memberCount").textContent=fa(g.members.length)+" نفر";
 const me=meOf(g); const mv=b[me.id]||0;
 $("#myCredit").textContent=money(Math.max(mv,0));$("#myDebt").textContent=money(Math.max(-mv,0));
 $("#balances").innerHTML=g.members.map(m=>`<div class="item"><div class="av">${esc([...m.name][0]||"?")}</div><div class="item-main"><div class="item-title">${esc(m.name)}</div><div class="item-meta">${b[m.id]>=0?"طلبکار":"بدهکار"}</div></div><div class="amount ${b[m.id]>=0?"green":"red"}">${b[m.id]>=0?"+":"−"} ${money(Math.abs(b[m.id]))}</div></div>`).join("");
 const recent=[...g.expenses].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);
 $("#recentExpenses").innerHTML=recent.length?recent.map(expenseHTML).join(""):`<div class="empty">هنوز هزینه‌ای ثبت نشده.</div>`;
 $("#expenseList").innerHTML=g.expenses.length?[...g.expenses].sort((a,b)=>b.date.localeCompare(a.date)).map(expenseHTML).join(""):`<div class="empty">برای شروع، یک هزینه ثبت کن.</div>`;
 $("#settlementList").innerHTML=g.settlements.length?[...g.settlements].sort((a,b)=>b.date.localeCompare(a.date)).map(settlementHTML).join(""):`<div class="empty">تسویه‌ای ثبت نشده.</div>`;
 renderReports(g);renderGroups();renderDebts(g);
}
function expenseHTML(e){
 const g=group(),payer=g.members.find(m=>m.id===e.payer)?.name||"—";
 return `<div class="item"><div class="chip">${ic(catIc[e.category]||"box")}</div><div class="item-main"><div class="item-title">${esc(e.description||"هزینه بدون توضیح")}</div><div class="item-meta">${cats[e.category]||cats.other} · ${esc(payer)} · ${pd(e.date)} · ${fa((e.participants||[]).length)} شریک</div></div><div class="item-side"><div class="amount">${money(e.amount)}</div><div class="acts"><button class="icon-act" aria-label="ویرایش" onclick="editExpense('${e.id}')">${ic("edit")}</button><button class="icon-act danger" aria-label="حذف" onclick="deleteExpense('${e.id}')">${ic("trash")}</button></div></div></div>`;
}
function settlementHTML(s){
 const g=group(),a=g.members.find(m=>m.id===s.from)?.name||"—",b=g.members.find(m=>m.id===s.to)?.name||"—";
 return `<div class="item"><div class="chip">${ic("swap")}</div><div class="item-main"><div class="item-title">${esc(a)} ← ${esc(b)}</div><div class="item-meta">${pd(s.date)}${s.note?" · "+esc(s.note):""}</div></div><div class="item-side"><div class="amount">${money(s.amount)}</div><div class="acts"><button class="icon-act" aria-label="ویرایش" onclick="editSettlement('${s.id}')">${ic("edit")}</button><button class="icon-act danger" aria-label="لغو" onclick="deleteSettlement('${s.id}')">${ic("x")}</button></div></div></div>`;
}
function debtSentence(g,d){
 const me=meOf(g),amt=`<b>${money(d.amount)} تومان</b>`,a=esc(memberName(g,d.from)),b=esc(memberName(g,d.to));
 if(d.from===me.id)return `من ← باید ${amt} به ${b} بدهم.`;
 if(d.to===me.id)return `${a} ← باید ${amt} به من بدهد.`;
 return `${a} ← باید ${amt} به ${b} بدهد.`;
}
function renderDebts(g){
 const me=meOf(g),list=pairDebts(g),tot=debtTotals(g,list);
 const rank=d=>d.from===me.id?0:d.to===me.id?1:2;
 list.sort((x,y)=>rank(x)-rank(y)||y.amount-x.amount);
 const cell=(v,c)=>v?`<span class="amount ${c}">${money(v)}</span>`:`<span class="muted">—</span>`;
 $("#debtTotals").innerHTML=`<div class="tot-row tot-head"><span>عضو</span><span>مجموع بدهی</span><span>مجموع طلب</span></div>`+g.members.map(m=>`<div class="tot-row"><span class="tot-name">${esc(m.name)}</span>${cell(tot[m.id].owe,"red")}${cell(tot[m.id].get,"green")}</div>`).join("");
 $("#debtCount").textContent=list.length?fa(list.length)+" مورد":"";
 $("#debtList").innerHTML=list.length?list.map(d=>`<div class="item debt ${d.from===me.id?"debt-mine":d.to===me.id?"debt-owed":""}"><div class="item-main"><div class="item-title">${debtSentence(g,d)}</div></div>${cardBtn(g,d.to)}<button class="primary settle-btn" onclick="settleDebt('${d.from}','${d.to}')">تسویه</button></div>`).join(""):`<div class="empty">${ic("check")}همه‌چیز تسویه است</div>`;
}
function renderReports(g){
 const total=g.expenses.reduce((s,e)=>s+Number(e.amount),0);$("#expenseCount").textContent=fa(g.expenses.length);$("#avgExpense").textContent=money(g.expenses.length?total/g.expenses.length:0);
 const by={};g.expenses.forEach(e=>by[e.category]=(by[e.category]||0)+Number(e.amount));const vals=Object.entries(by).sort((a,b)=>b[1]-a[1]);
 $("#categoryLegend").innerHTML=vals.map(([k,v])=>{const p=total?v/total*100:0;return `<div class="cat-row"><div class="chip sm">${ic(catIc[k]||"box")}</div><div class="cat-main"><div class="bar-head"><span>${cats[k]||cats.other}</span><b>${money(v)}</b></div><div class="bar-track"><div class="bar-fill" style="width:${p}%"></div></div></div><span class="pct">${fa(Math.round(p))}٪</span></div>`}).join("")||`<div class="empty">داده‌ای برای گزارش نیست.</div>`;
 const months={};g.expenses.forEach(e=>{const j=toJ(e.date);if(!j)return;const k=j[0]*100+j[1];months[k]=(months[k]||0)+Number(e.amount)});const ms=Object.entries(months).sort((a,b)=>a[0]-b[0]).slice(-6),max=Math.max(...ms.map(x=>x[1]),1);
 $("#monthlyBars").innerHTML=ms.map(([m,v])=>`<div class="bar"><div class="bar-head"><span>${JM[m%100-1]} ${fn(Math.floor(m/100))}</span><b>${money(v)}</b></div><div class="bar-track"><div class="bar-fill" style="width:${v/max*100}%"></div></div></div>`).join("")||`<div class="empty">هنوز هزینه ماهانه‌ای وجود ندارد.</div>`;
}
function renderGroups(){
 $("#groupList").innerHTML=state.groups.map(g=>`<div class="item"><div class="item-main"><div class="item-title">${esc(g.name)}</div><div class="item-meta">${fa(g.members.length)} عضو · ${fa(g.expenses.length)} هزینه</div></div><div><button class="text-btn" onclick="editGroup('${g.id}')">ویرایش</button><button class="text-btn" onclick="switchGroup('${g.id}')">انتخاب</button></div></div>`).join("");
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}
$("#groupSelect").onchange=e=>{state.active=e.target.value;save()};
function groupForm(g=null){
 const isEdit=!!g,mem=g?.members||[{name:"من"}];
 const row=m=>`<div class="mem-row" data-id="${m.id||""}"><div class="mem-top"><input class="mn" required placeholder="نام عضو" value="${esc(m.name||"")}"><button type="button" class="icon-act danger" aria-label="حذف عضو">${ic("trash")}</button></div><input class="mc" dir="ltr" inputmode="numeric" autocomplete="off" placeholder="شماره کارت (اختیاری)" value="${cardFmt(m.card)}"></div>`;
 openModal(isEdit?"ویرایش گروه":"ساخت گروه",`<form class="form" id="groupForm"><div class="field"><label>نام گروه</label><input name="name" required value="${esc(g?.name||"")}"></div><div class="field"><label>اعضا و شماره کارت</label><div class="mem-rows" id="memRows">${mem.map(row).join("")}</div><button type="button" class="text-btn" id="addMem">+ افزودن عضو</button></div><div class="form-actions"><button class="primary">ذخیره</button>${isEdit?`<button type="button" class="danger" onclick="deleteGroup('${g.id}')">حذف گروه</button>`:""}</div></form>`);
 const rows=$("#memRows");
 rows.oninput=ev=>{if(ev.target.classList.contains("mc"))ev.target.value=cardFmt(ev.target.value)};
 rows.onclick=ev=>{const b=ev.target.closest(".icon-act");if(!b)return;const r=b.closest(".mem-row"),id=r.dataset.id;if(id&&g&&used(g,id))return toast("این عضو در هزینه‌ها یا تسویه‌ها هست و حذف نمی‌شود");r.remove()};
 $("#addMem").onclick=()=>{rows.insertAdjacentHTML("beforeend",row({}));rows.lastElementChild.querySelector(".mn").focus()};
 $("#groupForm").onsubmit=e=>{e.preventDefault();
  const f=new FormData(e.target),ms=[...rows.children].map(r=>({id:r.dataset.id||uid(),name:r.querySelector(".mn").value.trim(),card:normDigits(r.querySelector(".mc").value)})).filter(m=>m.name);
  if(ms.some(m=>m.card&&m.card.length!==16))return toast("شماره کارت باید ۱۶ رقم باشد");
  if(!ms.length)ms.push({id:uid(),name:"من",card:""});
  if(isEdit){g.name=f.get("name");g.members=ms}else{const ng={id:uid(),name:f.get("name"),members:ms,expenses:[],settlements:[]};state.groups.push(ng);state.active=ng.id}
  closeModal();save();toast("گروه ذخیره شد")};
}
$("#newGroupBtn").onclick=$("#addGroupBtn").onclick=()=>groupForm();
window.editGroup=id=>groupForm(state.groups.find(g=>g.id===id));
window.switchGroup=id=>{state.active=id;save();setPage("dashboard")};
window.deleteGroup=id=>{if(state.groups.length===1)return toast("حداقل یک گروه لازم است");state.groups=state.groups.filter(g=>g.id!==id);state.active=state.groups[0].id;closeModal();save()};
function expenseForm(e=null){
 const g=group(),isEdit=!!e; const participants=e?.participants||g.members.map(m=>m.id);
 openModal(isEdit?"ویرایش هزینه":"ثبت هزینه",`<form class="form" id="expenseForm"><div class="field"><label>مبلغ (تومان)</label><input name="amount" type="number" min="0" required value="${e?.amount||""}"></div><div class="field"><label>توضیح</label><input name="description" required value="${esc(e?.description||"")}"></div><div class="field"><label>تاریخ</label>${dateField(e?.date)}</div><div class="field"><label>دسته‌بندی</label><select name="category">${Object.entries(cats).map(([k,v])=>`<option value="${k}" ${(e?.category||"other")===k?"selected":""}>${v}</option>`).join("")}</select></div><div class="field"><label>پرداخت‌کننده</label><select name="payer">${g.members.map(m=>`<option value="${m.id}" ${e?.payer===m.id?"selected":""}>${esc(m.name)}</option>`).join("")}</select></div><div class="field"><label>افراد شریک</label><div class="members">${g.members.map(m=>`<label class="check"><input type="checkbox" name="p" value="${m.id}" ${participants.includes(m.id)?"checked":""}> ${esc(m.name)}</label>`).join("")}</div></div><div class="field"><label>روش تقسیم</label><div class="split-tabs">${["equal","percent","amount","shares"].map(k=>`<button type="button" class="${(e?.split||"equal")===k?"active":""}" data-split="${k}">${{equal:"مساوی",percent:"درصدی",amount:"مبلغی",shares:"سهمی"}[k]}</button>`).join("")}</div><input type="hidden" name="split" value="${e?.split||"equal"}"><div id="splitValues"></div></div><div class="form-actions"><button class="primary">ذخیره</button></div></form>`);
 const form=$("#expenseForm");function update(){const type=form.split.value,ids=$$('input[name="p"]:checked').map(x=>x.value);$("#splitValues").innerHTML=type==="equal"?"":ids.map(id=>{const m=g.members.find(x=>x.id===id);return `<div class="member-row"><span>${esc(m.name)}</span><input name="v_${id}" type="number" min="0" step="any" value="${e?.values?.[id]??(type==="shares"?1:"")}"></div>`}).join("")}
 $$(".split-tabs button").forEach(b=>b.onclick=()=>{$$(".split-tabs button").forEach(x=>x.classList.remove("active"));b.classList.add("active");form.split.value=b.dataset.split;update()});$$('input[name="p"]').forEach(x=>x.onchange=update);update();
 form.onsubmit=ev=>{ev.preventDefault();const ids=$$('input[name="p"]:checked').map(x=>x.value);if(!ids.length)return toast("حداقل یک شریک انتخاب کن");const fd=new FormData(form),values={};ids.forEach(id=>values[id]=Number(fd.get("v_"+id)||0));const obj={id:e?.id||uid(),amount:Number(fd.get("amount")),description:fd.get("description"),date:readDate(fd),category:fd.get("category"),payer:fd.get("payer"),participants:ids,split:fd.get("split"),values};if(!obj.date)return toast("تاریخ معتبر نیست");if(e)Object.assign(e,obj);else g.expenses.push(obj);closeModal();save();toast("هزینه ذخیره شد")};
}
$("#addExpenseBtn").onclick=()=>expenseForm();
window.editExpense=id=>expenseForm(group().expenses.find(e=>e.id===id));
window.deleteExpense=id=>{if(confirm("این هزینه حذف شود؟")){group().expenses=group().expenses.filter(e=>e.id!==id);save();toast("هزینه حذف شد")}};
function settlementForm(s=null,preset=null){
 const g=group(),isEdit=!!s,fixed=!isEdit&&!!preset,v=s||preset||{};
 const opts=sel=>g.members.map(m=>`<option value="${m.id}" ${sel===m.id?"selected":""}>${esc(m.name)}</option>`).join("");
 const to=g.members.find(m=>m.id===v.to),cardBox=fixed&&to?.card?`<div class="cardbox"><div><span class="muted">شماره کارت ${esc(to.name)}</span><bdi class="cardnum" dir="ltr">${cardShow(to.card)}</bdi></div><button type="button" class="icon-act" aria-label="کپی شماره کارت" onclick="copyCard('${to.id}')">${ic("copy")}</button></div>`:"";
 const who=fixed
  ?`<div class="settle-banner"><b>${esc(memberName(g,v.from))} ← ${esc(memberName(g,v.to))}</b><span>بدهی فعلی: ${money(v.amount)} تومان</span></div><input type="hidden" name="from" value="${v.from}"><input type="hidden" name="to" value="${v.to}">${cardBox}`
  :`<div class="field"><label>پرداخت‌کننده</label><select name="from">${opts(v.from)}</select></div><div class="field"><label>دریافت‌کننده</label><select name="to">${opts(v.to)}</select></div>`;
 openModal(isEdit?"ویرایش تسویه":fixed?"تسویه بدهی":"ثبت تسویه",`<form class="form" id="settleForm">${who}<div class="field"><label>مبلغ (تومان)</label><input name="amount" type="number" min="1" ${fixed?`max="${v.amount}"`:""} required value="${v.amount||""}">${fixed?`<small class="hint">برای تسویه‌ی بخشی از بدهی، مبلغ کمتری وارد کن.</small>`:""}</div><div class="field"><label>تاریخ</label>${dateField(s?.date)}</div><div class="field"><label>یادداشت</label><input name="note" value="${esc(s?.note||"")}"></div><button class="primary">ذخیره تسویه</button></form>`);
 $("#settleForm").onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.target);if(f.get("from")===f.get("to"))return toast("مبدأ و مقصد متفاوت باشند");const o={id:s?.id||uid(),from:f.get("from"),to:f.get("to"),amount:Number(f.get("amount")),date:readDate(f),note:f.get("note")};if(!o.date)return toast("تاریخ معتبر نیست");if(s)Object.assign(s,o);else g.settlements.push(o);closeModal();save();toast("تسویه ثبت شد")};
}
window.settleDebt=(from,to)=>{
 const d=pairDebts(group()).find(x=>x.from===from&&x.to===to);
 if(!d)return toast("این بدهی دیگر وجود ندارد");
 settlementForm(null,d);
};
$("#addSettlementBtn").onclick=()=>settlementForm();
window.editSettlement=id=>settlementForm(group().settlements.find(s=>s.id===id));
window.deleteSettlement=id=>{if(confirm("تسویه لغو شود؟")){group().settlements=group().settlements.filter(s=>s.id!==id);save();toast("تسویه لغو شد")}};
$("#shareBtn").onclick=async()=>{const g=group(),b=balances(g),lines=g.members.map(m=>`${m.name}: ${b[m.id]>=0?"طلبکار":"بدهکار"} ${money(Math.abs(b[m.id]))} تومان`);const text=`خلاصه گروه «${g.name}»\nکل خرج: ${money(g.expenses.reduce((s,e)=>s+Number(e.amount),0))} تومان\n`+lines.join("\n");try{if(navigator.share)await navigator.share({title:"خلاصه دنگ",text});else{await navigator.clipboard.writeText(text);toast("خلاصه کپی شد")}}catch{}};
if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
render();
