import http from "node:http";
import crypto from "node:crypto";
import { WebSocketServer } from "ws";
import fs from "node:fs";
import { AsyncLocalStorage } from "node:async_hooks";
import api from "./api.mjs";
import { banka } from "./banka.js";
const MAX=5, PORT=process.env.PORT||8080, SIFRE=process.env.ADMIN_PASSWORD||""
const OYUN_HTML=fs.readFileSync(new URL("./index.html",import.meta.url));
const oyuncular=new Map(), anahtar=new Map(), basla=Date.now();
const sha=s=>crypto.createHash("sha256").update(String(s)).digest("hex");
const temiz=(s,n)=>String(s??"").replace(/[\u0000-\u001f<>]/g,"").trim().slice(0,n);
const adminMi=t=>{const[son,im]=String(t||"").split(".");if(SIFRE.length<12||!(+son>Date.now())||!im)return false;
  return sha(im)===sha(crypto.createHmac("sha256",SIFRE).update("admin."+son).digest("hex"))};
const apiCagir=(govde,ip)=>api(new Request("http://yerel/api",{method:"POST",body:govde}),{ip});
const durum=async id=>{try{return await(await apiCagir(JSON.stringify({op:"durum",id}))).json()}catch{return{}}};
const yolla=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
// ---- ODALAR: her odanin kendi masalari var ----
const als=new AsyncLocalStorage(),odalar=new Map(),TOPLAM=100;
const odaDurum=()=>{const k=als.getStore()||"GENEL";if(!odalar.has(k))odalar.set(k,{masa:null,oky:null,yar:null});return odalar.get(k)};
for(const k of ["masa","oky","yar"])Object.defineProperty(globalThis,k,{get:()=>odaDurum()[k],set:x=>{odaDurum()[k]=x}});
const odadakiler=()=>[...oyuncular.values()].filter(p=>p.oda===(als.getStore()||"GENEL"));
const herkese=o=>odadakiler().forEach(p=>yolla(p.ws,o));
// ---- ONLINE PISTI: tek masa, 4 koltuk, bos koltuklari bot oynar. Desteyi sunucu tutar. ----
const BOTLAR=["Kemal","Rıfat","Cemil","Nuri"];
const oyuncuNo=no=>[...oyuncular.values()].find(p=>p.no===no);
const puanKart=c=>c[0]=="A"||c[0]=="J"?1:c[0]=="2"&&c[1]=="♣"?2:c[0]=="10"&&c[1]=="♦"?3:0;
const insanlar=()=>masa?masa.koltuk.filter(k=>k.no):[];
function pistiYay(){
  if(!masa)return;
  masa.koltuk.forEach((k,j)=>{
    const p=k.no&&oyuncuNo(k.no);if(!p)return;
    const ust=masa.yer&&masa.yer[masa.yer.length-1];
    yolla(p.ws,{t:"pisti",faz:masa.faz,sen:j,ev:masa.koltuk.findIndex(x=>x.no)===j,ad:masa.koltuk.map(x=>x.ad),bot:masa.koltuk.map(x=>!x.no),
      el:masa.el?masa.el[j]:[],ust:ust||null,yer:masa.yer?masa.yer.length:0,sira:masa.sira,alinan:masa.alinan?masa.alinan.map(a=>a.length):[],
      bonus:masa.bonus,atti:masa.atti||[],puan:masa.puan,deste:masa.deste?masa.deste.length:0,m:masa.m});
  });
}
function pistiKatil(p){
  if(!masa||masa.faz==="bitti"&&!insanlar().length)masa={faz:"bekliyor",koltuk:[],m:""};
  if(masa.koltuk.some(k=>k.no===p.no))return pistiYay();
  if(masa.faz==="oyunda")return yolla(p.ws,{t:"pistiret",neden:"Masada oyun sürüyor, bitince katıl."});
  if(masa.faz==="bitti"){masa={faz:"bekliyor",koltuk:insanlar(),m:""}}
  if(masa.koltuk.length>=4)return yolla(p.ws,{t:"pistiret",neden:"Masa dolu."});
  masa.koltuk.push({no:p.no,ad:p.ad});
  masa.m="Arkadaşların katılınca masayı açan Başlat'a bassın.";
  if(masa.koltuk.length===1)herkese({t:"sohbet",ad:"🃏 Pişti",s:p.ad+" masa açtı, katıl!"});
  pistiYay();
}
function pistiBaslat(p){
  if(masa&&masa.faz!=="oyunda")masa.atti=[];
  if(!masa||masa.faz!=="bekliyor"||masa.koltuk.findIndex(x=>x.no)<0||masa.koltuk.find(x=>x.no).no!==p.no)return;
  for(let i=0;masa.koltuk.length<4;i++)masa.koltuk.push({no:null,ad:BOTLAR[i]+" (bot)"});
  const d=[];for(const r of ["A","2","3","4","5","6","7","8","9","10","J","Q","K"])for(const s of "♠♥♦♣")d.push([r,s]);
  do{for(let i=d.length-1;i>0;i--){const j=crypto.randomInt(i+1);[d[i],d[j]]=[d[j],d[i]]}}while(d[48][0]==="J");
  Object.assign(masa,{faz:"oyunda",deste:d,yer:d.splice(48,4),el:[[],[],[],[]],alinan:[[],[],[],[]],bonus:[0,0,0,0],puan:null,sira:0,son:0,bekle:false});
  dagit();
  insanlar().forEach(k=>{const o=oyuncuNo(k.no);if(o)yolla(o.ws,{t:"pistipara",miktar:-50})});
  masa.m="Oyun başladı. Sıra: "+masa.koltuk[0].ad;
  pistiYay();siraKur();
}
const dagit=()=>{for(let n=0;n<4;n++)for(let j=0;j<4;j++)masa.el[j].push(masa.deste.pop())};
function siraKur(){
  clearTimeout(masa.zaman);
  const m=masa,j=m.sira,bot=!m.koltuk[j].no;
  m.zaman=setTimeout(()=>{if(masa===m&&m.faz==="oyunda")kartAt(j,botSec(j))},bot?900:30000);
}
function botSec(j){
  const h=masa.el[j],ust=masa.yer[masa.yer.length-1];
  if(ust){const i=h.findIndex(c=>c[0]===ust[0]);if(i>=0)return i;const v=h.findIndex(c=>c[0]==="J");if(v>=0&&(masa.yer.length>2||puanKart(ust)))return v}
  let en=0,iyi=-99;h.forEach((c,i)=>{const s=-puanKart(c)*3-(c[0]==="J"?10:0)+Math.random();if(s>iyi){iyi=s;en=i}});return en;
}
function kartAt(j,i){
  const m=masa;if(!m||m.faz!=="oyunda"||m.sira!==j||m.bekle||!m.el[j][i])return;
  clearTimeout(m.zaman);
  const c=m.el[j].splice(i,1)[0],ust=m.yer[m.yer.length-1],ad=m.koltuk[j].ad;
  m.yer.push(c);(m.atti=m.atti||[])[j]=c;m.bekle=true;m.m=`${ad} ${c[0]}${c[1]} attı.`;
  const al=ust&&(c[0]===ust[0]||c[0]==="J");
  if(al){m.m=`${ad} ${c[0]}${c[1]} ile yeri aldı!`;if(m.yer.length===2&&c[0]===ust[0]){const n=c[0]==="J"?20:10;m.bonus[j]+=n;m.m=`🔥 PİŞTİ! ${ad} +${n}`}}
  pistiYay();
  m.zaman=setTimeout(()=>{
    if(masa!==m)return;
    if(al){m.alinan[j].push(...m.yer);m.yer=[];m.son=j}
    m.sira=(j+1)%4;m.bekle=false;
    if(m.el.every(h=>!h.length)){if(m.deste.length)dagit();else return pistiBitir()}
    pistiYay();siraKur();
  },al?1200:600);
}
function pistiBitir(){
  const m=masa;m.alinan[m.son].push(...m.yer);m.yer=[];m.faz="bitti";
  const cok=Math.max(...m.alinan.map(a=>a.length)),tek=m.alinan.filter(a=>a.length===cok).length===1;
  m.puan=m.alinan.map((a,j)=>a.reduce((t,c)=>t+puanKart(c),0)+m.bonus[j]+(tek&&a.length===cok?3:0));
  const en=Math.max(...m.puan),k=[0,1,2,3].filter(j=>m.puan[j]===en),pay=Math.floor(200/k.length),kim=k.map(j=>m.koltuk[j].ad).join(" ve ");
  k.forEach(j=>{const o=m.koltuk[j].no&&oyuncuNo(m.koltuk[j].no);if(o)yolla(o.ws,{t:"pistipara",miktar:pay})});
  m.m=`🎉 ${kim} kazandı!`;
  herkese({t:"sohbet",ad:"🃏 Pişti",s:`${kim} kazandı (${en} puan)`});
  pistiYay();
}
function pistiAyril(no){
  if(!masa)return;
  const j=masa.koltuk.findIndex(k=>k.no===no);if(j<0)return;
  if(masa.faz==="oyunda"){masa.koltuk[j]={no:null,ad:masa.koltuk[j].ad+" (bot)"};if(masa.sira===j&&!masa.bekle)siraKur()}
  else masa.koltuk.splice(j,1);
  if(!insanlar().length){clearTimeout(masa.zaman);masa=null;return}
  pistiYay();
}

// ---- KAHVE YARISMASI: sorulari ve puani sunucu tutar ----
const SORULAR=[["Bir takım sahada kaç kişiyle başlar?",["9","11","12"],1],["Dünya Kupası kaç yılda bir yapılır?",["2","3","4"],2],["Penaltı noktası kaleye kaç metre?",["9","11","16"],1],["2002 Dünya Kupası'nda Türkiye kaçıncı oldu?",["2","3","4"],1],["Galatasaray UEFA Kupası'nı hangi yıl aldı?",["1996","2000","2008"],1],["2022 Dünya Kupası'nı kim kazandı?",["Fransa","Brezilya","Arjantin"],2]];
const kahvedekiler=o=>odadakiler().forEach(p=>p.ic==="KAHVEHANE"&&yolla(p.ws,o));
function yarisma(){
  if(yar)return;
  yar={n:0,bas:crypto.randomInt(SORULAR.length),puan:new Map(),c:new Map()};
  const sor=()=>{
    if(yar.n===5){
      const l=[...yar.puan.values()].sort((a,b)=>b.p-a.p).map(x=>x.ad+" "+x.p).join(", ");
      kahvedekiler({t:"kahve",s:"🏆 Yarışma bitti: "+(l||"doğru cevap yok")});kahvedekiler({t:"kahvesoru"});yar=null;return;
    }
    const[q,c,d]=SORULAR[(yar.bas+yar.n)%SORULAR.length];
    yar.c.clear();kahvedekiler({t:"kahvesoru",q:(yar.n+1)+"/5 "+q,c});
    setTimeout(()=>{yar.c.forEach((x,no)=>{if(x.i===d){const e=yar.puan.get(no)||{ad:x.ad,p:0};e.p++;yar.puan.set(no,e)}});kahvedekiler({t:"kahve",s:"✅ Doğru cevap: "+c[d]});yar.n++;sor()},12000);
  };
  sor();
}

// ---- ONLINE OKEY 101: tek masa, 4 koltuk, bos koltuklari bot oynar ----
function perBul(el){const A=[],J=el.map((t,i)=>t.j?i:-1).filter(i=>i>=0),bul=(r,n)=>el.map((t,i)=>!t.j&&t.r==r&&t.n==n?i:-1).filter(i=>i>=0);
const kur=(ist,puan)=>{const g=(i,mask,js)=>{if(i==ist.length){A.push([mask,puan]);return}bul(...ist[i]).forEach(x=>g(i+1,mask|1<<x,js));const j=J.find(x=>!(mask>>x&1));if(j!=null&&js<2)g(i+1,mask|1<<j,js+1)};g(0,0,0)};
for(let n=1;n<=13;n++)[[0,1,2],[0,1,3],[0,2,3],[1,2,3],[0,1,2,3]].forEach(c=>kur(c.map(r=>[r,n]),n*c.length));
for(let r=0;r<4;r++)for(let a=1;a<=11;a++)for(let u=3;u<=5&&a+u<=14;u++)kur(Array.from({length:u},(_,i)=>[r,a+i]),u*(2*a+u-1)/2);
const E_=[...new Map(A.map(p=>[p[0],p])).values()],var_=E_.reduce((s,p)=>s|p[0],0),M=new Map();
const f=m=>{if(!m)return[0,0,0];let c=M.get(m);if(c)return c;const i=m&-m;c=f(m&~i);for(const[p,v]of E_)if(p&i&&(p&m)==p){const a=f(m&~p),ag=a[0]+v+1000*p.toString(2).split("1").length-1000;if(ag>c[0])c=[ag,a[1]+v,a[2]|p]}M.set(m,c);return c};
const[,puan,mask]=f(var_);return{puan,mask}}
const okInsan=()=>oky?oky.koltuk.filter(k=>k.no):[];
function okYay(){
  if(!oky)return;
  oky.koltuk.forEach((k,j)=>{
    const p=k.no&&oyuncuNo(k.no);if(!p)return;
    yolla(p.ws,{t:"okey",faz:oky.faz,sen:j,ev:oky.koltuk.findIndex(x=>x.no)===j,ad:oky.koltuk.map(x=>x.ad),
      el:oky.el?oky.el[j]:[],say:oky.el?oky.el.map(e=>e.length):[],acik:oky.acik,per:oky.el?perBul(oky.el[j]).puan:0,
      gos:oky.gos||null,atilan:oky.atilan||null,atti:oky.atti||[],cekti:oky.cekti,sira:oky.sira,deste:oky.D?oky.D.length:0,m:oky.m});
  });
}
function okKatil(p){
  if(!oky)oky={faz:"bekliyor",koltuk:[],m:""};
  if(oky.koltuk.some(k=>k.no===p.no))return okYay();
  if(oky.faz==="oyunda")return yolla(p.ws,{t:"pistiret",neden:"Okey masasında oyun sürüyor, bitince katıl."});
  if(oky.faz==="bitti")oky={faz:"bekliyor",koltuk:okInsan(),m:""};
  if(oky.koltuk.length>=4)return yolla(p.ws,{t:"pistiret",neden:"Masa dolu."});
  oky.koltuk.push({no:p.no,ad:p.ad});oky.m="Arkadaşların katılınca masayı açan Başlat'a bassın.";
  if(oky.koltuk.length===1)herkese({t:"sohbet",ad:"🀄 Okey",s:p.ad+" masa açtı, katıl!"});
  okYay();
}
function okBaslat(p){
  const m=oky;if(!m||m.faz!=="bekliyor"||!m.koltuk.length||m.koltuk[0].no!==p.no)return;
  for(let i=0;m.koltuk.length<4;i++)m.koltuk.push({no:null,ad:BOTLAR[i]+" (bot)"});
  const D=[];let id=0;for(let c=0;c<2;c++)for(let r=0;r<4;r++)for(let n=1;n<=13;n++)D.push({id:id++,r,n});
  const kar=a=>{for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}};kar(D);
  const gos=D.pop(),okr=gos.r,okn=gos.n%13+1;D.forEach(t=>{if(t.r===okr&&t.n===okn)t.j=1});
  D.push({id:id++,r:okr,n:okn,s:1},{id:id++,r:okr,n:okn,s:1});kar(D);
  Object.assign(m,{faz:"oyunda",D,gos,el:[0,1,2,3].map(i=>D.splice(0,i?21:22)),acik:[0,0,0,0],atti:[],atilan:null,cekti:true,sira:0,m:m.koltuk[0].ad+" başlıyor, bir taş atsın."});
  okInsan().forEach(k=>{const o=oyuncuNo(k.no);if(o)yolla(o.ws,{t:"pistipara",miktar:-50})});
  okYay();okSira();
}
function okSira(){
  const m=oky;clearTimeout(m.zaman);const bot=!m.koltuk[m.sira].no;
  m.zaman=setTimeout(()=>{if(oky===m&&m.faz==="oyunda")okOto(m.sira)},bot?1100:60000);
}
function okAc(j){
  const m=oky,el=m.el[j],p=perBul(el);if(!p.mask||!m.acik[j]&&p.puan<101)return false;
  const kalan=el.filter((t,i)=>!(p.mask>>i&1));if(!kalan.length)kalan.push(el.pop());
  m.el[j]=kalan;m.acik[j]=1;return true;
}
function okCek(j,yerden){
  const m=oky;if(!m||m.faz!=="oyunda"||m.sira!==j||m.cekti)return;
  if(yerden){if(!m.atilan)return;m.el[j].push(m.atilan);m.atilan=null}
  else{if(!m.D.length)return okBitir(null);m.el[j].push(m.D.pop())}
  m.cekti=true;m.m=`${m.koltuk[j].ad} ${yerden?"yerden":"desteden"} taş aldı.`;okYay();
}
function okAt(j,id){
  const m=oky;if(!m||m.faz!=="oyunda"||m.sira!==j||!m.cekti)return;
  const i=m.el[j].findIndex(t=>t.id===id);if(i<0)return;
  m.atilan=m.el[j].splice(i,1)[0];(m.atti=m.atti||[])[j]=m.atilan;m.atan=j;m.cekti=false;
  if(!m.el[j].length)return okBitir(j);
  m.sira=(j+1)%4;m.m=`${m.koltuk[j].ad} taş attı. Sıra: ${m.koltuk[m.sira].ad}`;okYay();okSira();
}
function okOto(j){
  const m=oky;
  if(!m.cekti){okCek(j,false);if(oky!==m||m.faz!=="oyunda")return}
  if(!m.koltuk[j].no)okAc(j);
  const el=m.el[j],p=perBul(el);let bos=el.filter((t,k)=>!(p.mask>>k&1)&&!t.j);if(!bos.length)bos=el;
  okAt(j,bos[crypto.randomInt(bos.length)].id);
}
function okBitir(j){
  const m=oky;clearTimeout(m.zaman);
  if(j==null){const c=m.el.map((e,i)=>e.reduce((s,t)=>s+t.n,0)+(m.acik[i]?0:101));j=c.indexOf(Math.min(...c))}
  m.faz="bitti";m.m=`🎉 ${m.koltuk[j].ad} kazandı!`;
  const o=m.koltuk[j].no&&oyuncuNo(m.koltuk[j].no);if(o)yolla(o.ws,{t:"pistipara",miktar:200});
  herkese({t:"sohbet",ad:"🀄 Okey",s:m.koltuk[j].ad+" kazandı!"});okYay();
}
function okAyril(no){
  if(!oky)return;const j=oky.koltuk.findIndex(k=>k.no===no);if(j<0)return;
  if(oky.faz==="oyunda"){oky.koltuk[j]={no:null,ad:oky.koltuk[j].ad+" (bot)"};if(oky.sira===j)okSira()}
  else oky.koltuk.splice(j,1);
  if(!okInsan().length){clearTimeout(oky.zaman);oky=null;return}
  okYay();
}

const srv=http.createServer(async(q,r)=>{
  const yol=q.url.split("?")[0];
  if(yol==="/"||yol==="/index.html"){r.writeHead(200,{"content-type":"text/html; charset=utf-8","cache-control":"no-cache"});return r.end(OYUN_HTML)}
  if(yol==="/sunucu.txt"){r.writeHead(200,{"content-type":"text/plain","cache-control":"no-store"});return r.end("wss://"+q.headers.host)}
  if(yol==="/api"&&q.method==="POST"){
    try{
      let govde="";for await(const p of q){govde+=p;if(govde.length>5000){r.writeHead(413);return r.end()}}
      const c=await apiCagir(govde,q.headers["cf-connecting-ip"]||q.socket.remoteAddress);
      r.writeHead(c.status,Object.fromEntries(c.headers));return r.end(await c.text());
    }catch{r.writeHead(500);return r.end()}
  }
  r.writeHead(404);r.end();
});
const wss=new WebSocketServer({server:srv,maxPayload:2048,verifyClient:i=>{try{return new URL(i.origin).host===i.req.headers.host}catch{return false}}});

wss.on("connection",ws=>{
  let ben=null,admin=false,adet=0,pencere=0,giriyor=false;
  ws.canli=true;ws.on("pong",()=>ws.canli=true);ws.on("error",()=>{});
  ws.on("message",async ham=>{
    const simdi=Date.now();
    if(simdi-pencere>1000){pencere=simdi;adet=0}
    if(++adet>20)return;
    let m;try{m=JSON.parse(ham)}catch{return}
    if(!m||typeof m!=="object")return;
    if(m.t==="giris"&&!ben&&!giriyor){
      const id=temiz(m.id,32);
      if(!/^[a-z0-9]{8,32}$/.test(id)||!m.key)return ws.close(4000);
      if(anahtar.has(id)&&anahtar.get(id)!==sha(m.key))return ws.close(4003);
      giriyor=true;
      const d=await durum(id);giriyor=false;
      if(ws.readyState!==1)return;
      if(d.ban){yolla(ws,{t:"ret",neden:"Uzaklaştırıldın."});return ws.close(4003)}
      const eski=oyuncular.get(id);
      const oda=temiz(m.oda,12).toLocaleUpperCase("tr")||"GENEL";
      const dolu=[...oyuncular.values()].filter(p=>p.oda===oda&&p.id!==id).length>=MAX;
      if(dolu||!eski&&oyuncular.size>=TOPLAM){yolla(ws,{t:"ret",neden:dolu?`${oda} odası dolu (${MAX}/${MAX}). Başka oda aç.`:"Sunucu dolu."});return ws.close(4001)}
      anahtar.set(id,sha(m.key));
      eski?.ws.close(4002);
      ben={oda,id,ks:sha(m.key),no:crypto.randomBytes(4).toString("hex"),ad:d.ad||temiz(m.ad,16)||"Oyuncu",x:0,z:0,ic:"",zaman:0,sohbet:0,ws};
      oyuncular.set(id,ben);
      return yolla(ws,{t:"tamam",no:ben.no});
    }
    if(!ben||oyuncular.get(ben.id)!==ben)return;
    als.enterWith(ben.oda);
    if(m.t==="konum"){
      const x=+m.x,z=+m.z,ic=temiz(m.ic,24);
      if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>160||Math.abs(z)>160)return;
      const dt=Math.min(2,(simdi-ben.zaman)/1000), yol=Math.hypot(x-ben.x,z-ben.z);
      // ilk konum, mekana giris-cikis ve admin disinda hiz siniri
      if(ben.zaman&&!admin&&ic===ben.ic&&yol>25*dt+3)return yolla(ws,{t:"geri",x:ben.x,z:ben.z});
      Object.assign(ben,{x,z,ic,zaman:simdi});
      const say=v=>Number.isFinite(v)&&Math.abs(v)<1000;
      ben.ar=m.ar&&say(m.ar.yon)?{yon:m.ar.yon,renk:m.ar.renk&7}:null;
      const sc=a=>Array.isArray(a)?[0,1,2].map(i=>a[i]&7):null;
      ben.sac=sc(m.sac);
      ben.ot=Math.max(0,Math.min(6,m.ot|0));
      ben.yo=typeof m.yo==="string"?temiz(m.yo,8):null;
      ben.ol=Array.isArray(m.ol)&&say(m.ol[0])&&say(m.ol[1])?[m.ol[0],m.ol[1]]:null;
    } else if(m.t==="sohbet"){
      const s=temiz(m.s,120);
      if(s&&simdi-ben.sohbet>1000){ben.sohbet=simdi;herkese({t:"sohbet",ad:ben.ad,s})}
    } else if(m.t==="olay"){
      const s=temiz(m.s,60);
      if(s&&simdi-(ben.olay||0)>2000){ben.olay=simdi;herkese({t:"sohbet",ad:ben.ad,s})}
    } else if(m.t==="kahve"){
      const s=temiz(m.s,80);if(s&&ben.ic==="KAHVEHANE"&&simdi-ben.sohbet>1000){ben.sohbet=simdi;odadakiler().forEach(p=>p.ic==="KAHVEHANE"&&(!m.yakin||Math.hypot(p.x-ben.x,p.z-ben.z)<2.5)&&yolla(p.ws,{t:"kahve",s:"☕ "+ben.ad+": "+s}))}
    } else if(m.t==="yarisma"){
      if(ben.ic==="KAHVEHANE")yarisma();
    } else if(m.t==="cevap"){
      if(yar&&ben.ic==="KAHVEHANE"&&!yar.c.has(ben.no))yar.c.set(ben.no,{ad:ben.ad,i:m.i|0});
    } else if(m.t==="pisti"){
      if(m.a==="katil")pistiKatil(ben);else if(m.a==="basla")pistiBaslat(ben);else if(m.a==="ayril")pistiAyril(ben.no);
      else if(m.a==="at"&&masa)kartAt(masa.koltuk.findIndex(k=>k.no===ben.no),m.i|0);
    } else if(m.t==="okey"){
      const j=oky?oky.koltuk.findIndex(k=>k.no===ben.no):-1;
      if(m.a==="katil")okKatil(ben);else if(m.a==="basla")okBaslat(ben);else if(m.a==="ayril")okAyril(ben.no);
      else if(j>=0&&oky.faz==="oyunda"){if(m.a==="cek")okCek(j,!!m.yer);else if(m.a==="at")okAt(j,m.id|0);else if(m.a==="ac"&&oky.sira===j){if(okAc(j)){oky.m=ben.ad+" per açtı.";if(!oky.el[j].length)okBitir(j);else okYay()}else yolla(ws,{t:"pistiret",neden:"Açmak için en az 101 per gerekli."})}}
    } else if(m.t==="banka"){
      banka(ben,m,oyuncular,yolla,admin);
    } else if(m.t==="tiras"){
      if(ben.ic!=="BERBER")return;
      if(m.a==="teklif"){const h=oyuncuNo(m.no),s=Array.isArray(m.sac)&&[m.sac[0]%6|0,m.sac[1]%5|0,m.sac[2]&7];
        if(h&&h!==ben&&h.ic==="BERBER"&&s&&simdi-(ben.teklif_||0)>5000){ben.teklif_=simdi;h.teklif={no:ben.no,sac:s,z:simdi};yolla(h.ws,{t:"tiras",ad:ben.ad,sac:s})}}
      else if(m.a==="kabul"&&ben.teklif){const t=ben.teklif,b=oyuncuNo(t.no);ben.teklif=null;
        if(b&&b.ic==="BERBER"&&simdi-t.z<30000){yolla(ben.ws,{t:"pistipara",miktar:-100});yolla(b.ws,{t:"pistipara",miktar:100});yolla(ben.ws,{t:"tiras",ok:1,sac:t.sac})}}
    } else if(m.t==="ozel"){
      const h=oyuncuNo(m.no),s=temiz(m.s,120);
      if(h&&h!==ben&&s&&simdi-ben.sohbet>1000){ben.sohbet=simdi;yolla(h.ws,{t:"ozel",ad:ben.ad,s});yolla(ws,{t:"ozel",ad:h.ad,s,giden:1})}
    } else if(m.t==="film"){
      if(ben.ic&&simdi-(ben.film||0)>5000){ben.film=simdi;herkese({t:"film",n:Math.max(0,Math.min(2,m.n|0)),ic:ben.ic,no:ben.no});herkese({t:"sohbet",ad:ben.ad,s:"🎬 sinemada film başlattı, gel!"})}
    } else if(m.t==="admin"){
      admin=adminMi(m.token);
    } else if(m.t==="at"&&admin){
      for(const p of oyuncular.values())if(p.no===m.no){yolla(p.ws,{t:"ret",neden:"Yönetici seni sunucudan çıkardı."});p.ws.close(4003)}
    } else if(m.t==="bilgi"&&admin){
      yolla(ws,{t:"bilgi",sure:Math.round((simdi-basla)/1000),bellek:Math.round(process.memoryUsage().rss/1048576),online:oyuncular.size,max:MAX});
    }
  });
  ws.on("close",()=>{if(ben){als.enterWith(ben.oda);pistiAyril(ben.no);okAyril(ben.no)}if(ben&&oyuncular.get(ben.id)===ben)oyuncular.delete(ben.id)});
});
setInterval(()=>{const g=new Map();for(const p of oyuncular.values())(g.get(p.oda)||g.set(p.oda,[]).get(p.oda)).push(p);
  for(const l of g.values()){const o=l.map(p=>({no:p.no,ad:p.ad,x:p.x,z:p.z,ic:p.ic,ar:p.ar,yo:p.yo,ol:p.ol,sac:p.sac,ot:p.ot}));l.forEach(p=>yolla(p.ws,{t:"dunya",o}))}
  for(const k of odalar.keys())if(!g.has(k))odalar.delete(k)},100);
setInterval(()=>wss.clients.forEach(ws=>{if(!ws.canli)return ws.terminate();ws.canli=false;ws.ping()}),15000);
srv.listen(PORT,()=>console.log("port",PORT));
