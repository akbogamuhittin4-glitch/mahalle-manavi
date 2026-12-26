import http from "node:http";
import crypto from "node:crypto";
import { WebSocketServer } from "ws";
const MAX=5, PORT=process.env.PORT||8080, SIFRE=process.env.ADMIN_PASSWORD||"", OYUN=(process.env.OYUN_URL||"").replace(/\/$/,"");
const oyuncular=new Map(), anahtar=new Map(), basla=Date.now();
const sha=s=>crypto.createHash("sha256").update(String(s)).digest("hex");
const temiz=(s,n)=>String(s??"").replace(/[\u0000-\u001f<>]/g,"").trim().slice(0,n);
const adminMi=t=>{const[son,im]=String(t||"").split(".");if(SIFRE.length<12||!(+son>Date.now())||!im)return false;
  return sha(im)===sha(crypto.createHmac("sha256",SIFRE).update("admin."+son).digest("hex"))};
const durum=async id=>{if(!OYUN)return{};try{const r=await fetch(OYUN+"/api",{method:"POST",body:JSON.stringify({op:"durum",id}),signal:AbortSignal.timeout(4000)});return await r.json()}catch{return{}}};
const yolla=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
const herkese=o=>oyuncular.forEach(p=>yolla(p.ws,o));
const srv=http.createServer((q,r)=>{r.end(`Sunucu calisiyor. Oyuncu: ${oyuncular.size}/${MAX}`)});
const wss=new WebSocketServer({server:srv,maxPayload:2048,verifyClient:i=>!OYUN||i.origin===OYUN});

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
    } else if(m.t==="admin"){
      admin=adminMi(m.token);
    } else if(m.t==="at"&&admin){
      for(const p of oyuncular.values())if(p.no===m.no){yolla(p.ws,{t:"ret",neden:"Yönetici seni sunucudan çıkardı."});p.ws.close(4003)}
    } else if(m.t==="bilgi"&&admin){
      yolla(ws,{t:"bilgi",sure:Math.round((simdi-basla)/1000),bellek:Math.round(process.memoryUsage().rss/1048576),online:oyuncular.size,max:MAX});
    }
  });
  ws.on("close",()=>{if(ben&&oyuncular.get(ben.id)===ben)oyuncular.delete(ben.id)});
});
setInterval(()=>herkese({t:"dunya",o:[...oyuncular.values()].map(p=>({no:p.no,ad:p.ad,x:p.x,z:p.z,ic:p.ic}))}),100);
setInterval(()=>wss.clients.forEach(ws=>{if(!ws.canli)return ws.terminate();ws.canli=false;ws.ping()}),15000);
srv.listen(PORT,()=>console.log("port",PORT));
