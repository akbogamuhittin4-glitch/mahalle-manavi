import crypto from "node:crypto";
// Render icin bellekte depo: sunucu yeniden baslayinca ban, komut ve dunya kayitlari sifirlanir
const VERI=new Map();
const getStore=()=>({
  get:async k=>VERI.has(k)?JSON.parse(VERI.get(k)):null,
  setJSON:async(k,v)=>{VERI.set(k,JSON.stringify(v))},
  delete:async k=>{VERI.delete(k)},
  list:async({prefix})=>({blobs:[...VERI.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})
});
const sha=s=>crypto.createHash("sha256").update(String(s)).digest("hex");
const esit=(a,b)=>crypto.timingSafeEqual(Buffer.from(sha(a)),Buffer.from(sha(b)));
const imza=s=>crypto.createHmac("sha256",process.env.ADMIN_PASSWORD).update(s).digest("hex");
const cevap=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const metin=(s,n=200)=>String(s??"").slice(0,n), sayi=v=>Number.isFinite(+v)?+v:0;
const kimlik=id=>/^[a-z0-9]{8,32}$/.test(id||"");

export default async (req, context) => {
  if(req.method!=="POST") return cevap({hata:"yontem"},405);
  if(!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length<12) return cevap({hata:"ADMIN_PASSWORD ayarlanmamis (en az 12 karakter)"},500);
  let b; try{const t=await req.text(); if(t.length>5000) return cevap({hata:"buyuk"},413); b=JSON.parse(t)}catch{return cevap({hata:"json"},400)}
  const db=getStore({name:"manav",consistency:"strong"});
  const al=async(k,v)=>(await db.get(k,{type:"json"}))??v, yaz=(k,v)=>db.setJSON(k,v);
  const dunya=()=>al("dunya",{nesne:[],env:null});

  if(b.op==="durum"){
    if(!kimlik(b.id)) return cevap({hata:"kimlik"},400);
    const k=await al("c/"+b.id,{ban:0,ad:null});
    return cevap({ban:k.ban===-1||k.ban>Date.now()?k.ban:0,ad:k.ad});
  }

  if(b.op==="hb"){
    if(!kimlik(b.id)||!b.key) return cevap({hata:"kimlik"},400);
    const eski=await al("p/"+b.id,null);
    if(eski && eski.key!==sha(b.key)) return cevap({hata:"yetkisiz"},403);
    const k=await al("c/"+b.id,{ban:0,ad:null,komut:[]});
    const p={id:b.id,key:sha(b.key),ad:k.ad||metin(b.ad,24),para:sayi(b.para),x:sayi(b.x),z:sayi(b.z),gorulme:Date.now(),ack:Math.max(sayi(b.ack),eski?.ack||0)};
    await yaz("p/"+b.id,p);
    const ban=k.ban===-1||k.ban>Date.now()?k.ban:0;
    return cevap({ban,komut:k.komut.filter(c=>c.no>p.ack),...(await dunya())});
  }

  if(b.op==="giris"){
    const ip="g/"+sha(context?.ip||"?"), d=await al(ip,{n:0,t:0});
    if(Date.now()-d.t>9e5) d.n=0;
    if(d.n>=5) return cevap({hata:"Cok fazla deneme. 15 dakika bekle."},429);
    if(!esit(b.sifre,process.env.ADMIN_PASSWORD)){await yaz(ip,{n:d.n+1,t:Date.now()});return cevap({hata:"Sifre yanlis"},401)}
    await yaz(ip,{n:0,t:0});
    const son=Date.now()+72e5;
    return cevap({token:son+"."+imza("admin."+son)});
  }

  // Buradan sonrasi yalnizca admin
  const [son,im]=String(b.token||"").split(".");
  if(!(+son>Date.now()) || !im || !esit(im,imza("admin."+son))) return cevap({hata:"yetkisiz"},401);
  const kayit=(ne)=>yaz("log/"+Date.now()+"-"+crypto.randomBytes(3).toString("hex"),{t:Date.now(),ne});
  const anahtarlar=async p=>(await db.list({prefix:p})).blobs.map(x=>x.key);

  if(b.op==="liste"){
    const oyuncular=await Promise.all((await anahtarlar("p/")).map(async k=>{const p=await al(k),c=await al("c/"+p.id,{ban:0});delete p.key;return{...p,ban:c.ban}}));
    return cevap({oyuncular,...(await dunya())});
  }
  if(b.op==="loglar"){
    const ks=(await anahtarlar("log/")).sort().slice(-40).reverse();
    return cevap({loglar:await Promise.all(ks.map(k=>al(k)))});
  }
  if(b.op==="komut"){
    const tur=b.tur;
    if(!["para","duyuru","ban","sifirla","ad","sil"].includes(tur)) return cevap({hata:"tur"},400);
    const hedef=b.id==="*"&&tur==="duyuru"?(await anahtarlar("p/")).map(k=>k.slice(2)):[b.id];
    if(!hedef.every(kimlik)) return cevap({hata:"kimlik"},400);
    for(const id of hedef){
      if(tur==="sil"){await db.delete("p/"+id);continue}
      const c=await al("c/"+id,{ban:0,ad:null,komut:[]});
      if(tur==="ban") c.ban=sayi(b.saat)<0?-1:sayi(b.saat)?Date.now()+sayi(b.saat)*36e5:0;
      else if(tur==="ad") c.ad=metin(b.deger,24);
      else c.komut=[...c.komut,{no:Date.now(),tur,deger:tur==="para"?sayi(b.deger):metin(b.deger)}].slice(-20);
      await yaz("c/"+id,c);
    }
    await kayit(`${tur} -> ${b.id} ${metin(b.deger??b.saat,80)}`);
    return cevap({ok:1});
  }
  if(b.op==="dunya"){
    const d=await dunya();
    if(b.ekle){
      if(!["bina","agac","araba","bank","inek","koyun","kopek","kedi","tavuk","at"].includes(b.ekle.tur)) return cevap({hata:"tur"},400);
      d.nesne=[...d.nesne,{no:Date.now(),tur:b.ekle.tur,x:sayi(b.ekle.x),z:sayi(b.ekle.z)}].slice(-150);
    }
    if(b.sil) d.nesne=d.nesne.filter(n=>n.no!==b.sil);
    if(b.env) d.env={no:Date.now(),hava:["gunes","bulut","yagmur","firtina","kar"].includes(b.env.hava)?b.env.hava:null,dk:b.env.dk==null?null:Math.min(1439,Math.max(0,sayi(b.env.dk)))};
    await yaz("dunya",d);
    await kayit("dunya "+metin(JSON.stringify(b.ekle||b.env||{sil:b.sil}),100));
    return cevap(d);
  }
  return cevap({hata:"op"},400);
};
export const config = { path: "/api" };
