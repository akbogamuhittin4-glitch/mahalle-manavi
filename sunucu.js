import http from "node:http";
import crypto from "node:crypto";
import { WebSocketServer } from "ws";
import fs from "node:fs";
import api from "./api.mjs";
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
const herkese=o=>oyuncular.forEach(p=>yolla(p.ws,o));
// ---- ONLINE PISTI: tek masa, 4 koltuk, bos koltuklari bot oynar. Desteyi sunucu tutar. ----
const BOTLAR=["Kemal","Rıfat","Cemil","Nuri"];
let masa=null;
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
      bonus:masa.bonus,puan:masa.puan,deste:masa.deste?masa.deste.length:0,m:masa.m});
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
  m.yer.push(c);m.bekle=true;m.m=`${ad} ${c[0]}${c[1]} attı.`;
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
      if(!eski&&oyuncular.size>=MAX){yolla(ws,{t:"ret",neden:`Sunucu dolu (${MAX}/${MAX}).`});return ws.close(4001)}
      anahtar.set(id,sha(m.key));
      eski?.ws.close(4002);
      ben={id,no:crypto.randomBytes(4).toString("hex"),ad:d.ad||temiz(m.ad,16)||"Oyuncu",x:0,z:0,ic:"",zaman:0,sohbet:0,ws};
      oyuncular.set(id,ben);
      return yolla(ws,{t:"tamam",no:ben.no});
    }
    if(!ben||oyuncular.get(ben.id)!==ben)return;
    if(m.t==="konum"){
      const x=+m.x,z=+m.z,ic=temiz(m.ic,24);
      if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>160||Math.abs(z)>160)return;
      const dt=Math.min(2,(simdi-ben.zaman)/1000), yol=Math.hypot(x-ben.x,z-ben.z);
      // ilk konum, mekana giris-cikis ve admin disinda hiz siniri
      if(ben.zaman&&!admin&&ic===ben.ic&&yol>25*dt+3)return yolla(ws,{t:"geri",x:ben.x,z:ben.z});
      Object.assign(ben,{x,z,ic,zaman:simdi});
    } else if(m.t==="sohbet"){
      const s=temiz(m.s,120);
      if(s&&simdi-ben.sohbet>1000){ben.sohbet=simdi;herkese({t:"sohbet",ad:ben.ad,s})}
    } else if(m.t==="olay"){
      const s=temiz(m.s,60);
      if(s&&simdi-(ben.olay||0)>2000){ben.olay=simdi;herkese({t:"sohbet",ad:ben.ad,s})}
    } else if(m.t==="pisti"){
      if(m.a==="katil")pistiKatil(ben);else if(m.a==="basla")pistiBaslat(ben);else if(m.a==="ayril")pistiAyril(ben.no);
      else if(m.a==="at"&&masa)kartAt(masa.koltuk.findIndex(k=>k.no===ben.no),m.i|0);
    } else if(m.t==="admin"){
      admin=adminMi(m.token);
    } else if(m.t==="at"&&admin){
      for(const p of oyuncular.values())if(p.no===m.no){yolla(p.ws,{t:"ret",neden:"Yönetici seni sunucudan çıkardı."});p.ws.close(4003)}
    } else if(m.t==="bilgi"&&admin){
      yolla(ws,{t:"bilgi",sure:Math.round((simdi-basla)/1000),bellek:Math.round(process.memoryUsage().rss/1048576),online:oyuncular.size,max:MAX});
    }
  });
  ws.on("close",()=>{if(ben)pistiAyril(ben.no);if(ben&&oyuncular.get(ben.id)===ben)oyuncular.delete(ben.id)});
});
setInterval(()=>herkese({t:"dunya",o:[...oyuncular.values()].map(p=>({no:p.no,ad:p.ad,x:p.x,z:p.z,ic:p.ic}))}),100);
setInterval(()=>wss.clients.forEach(ws=>{if(!ws.canli)return ws.terminate();ws.canli=false;ws.ping()}),15000);
srv.listen(PORT,()=>console.log("port",PORT));
