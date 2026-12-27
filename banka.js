// Ekonomi: her sey sunucuda dogrulanir, banka.json dosyasina yazilir
import fs from "node:fs";
const DOSYA=new URL("./banka.json",import.meta.url);
let D={h:{},ilan:[],sayac:1,etkinlik:0,log:[],urun:{Domates:10,Elma:12,Muz:25,Karpuz:40},
 mulk:[["Bahçeli ev",5000,"3 oda, bahçe"],["Daire",3000,"2 oda"],["Villa",15000,"havuzlu"],["Köşe dükkân",8000,"işlek cadde"],["Depo",4000,"geniş"]].map(([ad,fiyat,oz],i)=>({id:i,ad,fiyat,oz,sahip:null,kira:0,kiraci:null,bitis:0}))};
try{const o=JSON.parse(fs.readFileSync(DOSYA,"utf8"));
 if(o.h)D=o;else for(const[id,x]of Object.entries(o))D.h[id]={env:{},dukkan:null,arac:[],g:{},...x};
}catch(e){if(e.code!=="ENOENT")console.error("banka.json okunamadi",e)}
const kaydet=()=>{try{const g=new URL("./banka.json.tmp",import.meta.url);fs.writeFileSync(g,JSON.stringify(D));fs.renameSync(g,DOSYA)}catch(e){console.error("banka kaydedilemedi",e)}};
const ARAC={Bisiklet:300,Motosiklet:1500,Kamyonet:4000,Otomobil:6000,"Spor araba":20000},RENK=["beyaz","siyah","kırmızı","mavi","sarı","yeşil"];
const GOREV=[["sat","Kolay: tezgâhta 10 ürün sat",10,100,"gun"],["ticaret","Orta: oyuncudan alışveriş yap",1,150,"gun"],["teslim","Zor: 2 sipariş teslim et",2,300,"gun"],["sat","Haftalık: 100 ürün sat",100,1500,"hafta"]];
const yaz=s=>String(s??"").replace(/[\u0000-\u001f<>]/g,"").trim().slice(0,20);
const sayi=(v,ust=100000)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<1||n>ust)throw"Geçersiz sayı.";return n};
const var_=(o,k)=>{if(!Object.hasOwn(o,k))throw"Bulunamadı: "+k;return o[k]};
const urunAdi=s=>var_(Object.fromEntries(Object.keys(D.urun).map(u=>[u.toLocaleLowerCase("tr"),u])),yaz(s).toLocaleLowerCase("tr"));
const not=(h,s)=>{h.gecmis.unshift({z:Date.now(),s});h.gecmis.length=Math.min(h.gecmis.length,15);D.log.unshift(`#${h.no} ${h.ad}: ${s}`);D.log.length=Math.min(D.log.length,40)};
const ode=(h,n,s)=>{if(h.bakiye<n)throw`Bankada ${n} ₺ yok.`;h.bakiye-=n;not(h,`${s} -${n} ₺`)};
const al=(h,n,s)=>{h.bakiye+=n;not(h,`${s} +${n} ₺`)};
const bul=no=>Object.values(D.h).find(x=>x.no===no);
const fest=()=>D.etkinlik>Date.now();
function donem(h){const g=new Date().toISOString().slice(0,10),w=String(Math.floor((Date.now()/864e5+3)/7));
 for(const[k,v]of[["gun",g],["hafta",w]])if(h.g[k]?.v!==v)h.g[k]={v,say:{},alindi:{}};}
const say=(h,t,n=1)=>{for(const k of["gun","hafta"])h.g[k].say[t]=(h.g[k].say[t]||0)+n};
const aracBul=(h,id)=>{const a=h.arac.find(x=>x.id===id);if(!a)throw"Araç senin değil.";return a};
const mulkBul=(h,id)=>{const m=D.mulk[id];if(!m||m.sahip!==h.no)throw"Mülk senin değil.";return m};
const ilanda=(tur,ref)=>D.ilan.some(i=>i.tur===tur&&i.ref===ref);
function satisYap(h,adet){let top=0,satilan=0;for(const u in h.raf){const n=Math.min(h.raf[u],adet-satilan);if(n>0&&D.urun[u]){h.raf[u]-=n;satilan+=n;top+=Math.round(n*D.urun[u]*(fest()?1.8:1.3))}}
 if(!satilan)throw"Raf boş. Depodan rafa ürün taşı.";al(h,top,`${satilan} ürün sattın`);say(h,"sat",satilan)}
const SOGUK=["Muz","Karpuz"];
const dolu=o=>Object.values(o).reduce((a,b)=>a+b,0),kap=h=>200*h.depo;
function hazirla(h){h.raf??={};h.depo??=1;h.soguk??=0;h.skt??={};h.yetkili??=[];
 for(const u of new Set([...Object.keys(h.env),...Object.keys(h.raf)])){const n=(h.env[u]||0)+(h.raf[u]||0);
  if(!n)delete h.skt[u];else if(!h.skt[u])h.skt[u]=Date.now()+864e5*(h.soguk&&SOGUK.includes(u)?7:3);
  else if(h.skt[u]<Date.now()){delete h.env[u];delete h.raf[u];delete h.skt[u];not(h,`${n} ${u} bozuldu`)}}}
const yer=(h,n)=>{if(dolu(h.env)+n>kap(h))throw"Depoda yer yok."};
// kendi deposu ya da yetki veren patronun deposu
const patron=(h,no)=>{if(!no||no===h.no)return h;const s=bul(no);if(!s||!s.yetkili?.includes(h.no))throw"Yetkin yok.";hazirla(s);return s};
const IS={
 rafa(h,m){const s=patron(h,m.sahip);if(!s.dukkan)throw"Önce dükkân aç.";const u=urunAdi(m.x1),n=sayi(m.x2,500);if((s.env[u]||0)<n)throw"Depoda o kadar yok.";if(dolu(s.raf)+n>30*s.dukkan.raf)throw`Raf kapasitesi ${30*s.dukkan.raf}.`;s.env[u]-=n;s.raf[u]=(s.raf[u]||0)+n},
 depoBuyut(h){if(h.depo>=5)throw"En büyük depo.";ode(h,h.depo*1000,"Depo büyüttün");h.depo++},
 sogutucu(h){if(h.soguk)throw"Soğutucun var.";ode(h,1500,"Soğutucu aldın");h.soguk=1;for(const u of SOGUK)if(h.skt[u])h.skt[u]+=4*864e5},
 yetkiVer(h,m){const k=bul(yaz(m.x1));if(!k||k===h)throw"Hesap no bulunamadı.";const i=h.yetkili.indexOf(k.no);if(i<0)h.yetkili.push(k.no);else h.yetkili.splice(i,1)},
 yatir(h,m,c){const n=sayi(m.x1);const g=h.g.gun;if((g.yatan||0)+n>1000)throw"Günlük yatırma sınırı 1000 ₺.";g.yatan=(g.yatan||0)+n;al(h,n,"Yatırdın");c.cep(-n)},
 cek(h,m,c){const n=sayi(m.x1);ode(h,n,"Çektin");c.cep(n)},
 gonder(h,m,c){const k=yaz(m.x1).toLocaleLowerCase("tr"),n=sayi(m.x2),l=Object.values(D.h).filter(x=>x!==h&&(x.no===k||x.ad.toLocaleLowerCase("tr")===k));
  if(l.length!==1)throw l.length?"Aynı addan birden fazla var, hesap no yaz.":"Oyuncu bulunamadı.";ode(h,n,`${l[0].ad} kişisine`);al(l[0],n,`${h.ad} gönderdi`)},
 toptan(h,m){const u=urunAdi(m.x1),n=sayi(m.x2,500);yer(h,n);ode(h,n*D.urun[u],`${n} ${u} aldın`);h.env[u]=(h.env[u]||0)+n},
 ilanUrun(h,m){const u=urunAdi(m.x1),n=sayi(m.x2,500),f=sayi(m.x3);if((h.env[u]||0)<n)throw"Stok yetersiz.";if(D.ilan.filter(i=>i.satici===h.no).length>=8)throw"En çok 8 ilan.";h.env[u]-=n;D.ilan.push({id:D.sayac++,tur:"urun",ref:u,adet:n,fiyat:f,satici:h.no})},
 ilanVarlik(h,m){const tur=m.tur==="mulk"?"mulk":"arac";if(tur==="mulk")mulkBul(h,m.id);else aracBul(h,m.id);if(ilanda(tur,m.id))throw"Zaten ilanda.";D.ilan.push({id:D.sayac++,tur,ref:m.id,adet:1,fiyat:sayi(m.x1,10000000),satici:h.no})},
 satinal(h,m){const i=D.ilan.find(x=>x.id===m.id);if(!i)throw"İlan artık yok.";const s=bul(i.satici);if(s===h)throw"Kendi ilanın.";
  const n=i.tur==="urun"?sayi(m.x1,i.adet):1,t=n*i.fiyat;if(i.tur==="urun")yer(h,n);ode(h,t,"Pazardan aldın");al(s,t,`${h.ad} ilanını aldı`);
  if(i.tur==="urun")h.env[i.ref]=(h.env[i.ref]||0)+n;else if(i.tur==="mulk")Object.assign(D.mulk[i.ref],{sahip:h.no,kira:0});else{const a=aracBul(s,i.ref);s.arac.splice(s.arac.indexOf(a),1);h.arac.push(a)}
  i.adet-=n;if(!i.adet)D.ilan.splice(D.ilan.indexOf(i),1);say(h,"ticaret")},
 iptal(h,m){const k=D.ilan.findIndex(x=>x.id===m.id&&x.satici===h.no);if(k<0)throw"İlan yok.";const i=D.ilan.splice(k,1)[0];if(i.tur==="urun")h.env[i.ref]=(h.env[i.ref]||0)+i.adet},
 dukkanAc(h,m){if(h.dukkan)throw"Dükkânın var.";const ad=yaz(m.x1);if(!ad)throw"İsim yaz.";ode(h,500,"Dükkân açtın");h.dukkan={ad,raf:1,calisan:0,son:0}},
 dukkanAd(h,m){if(!h.dukkan||!yaz(m.x1))throw"İsim yaz.";h.dukkan.ad=yaz(m.x1)},
 raf(h){const d=h.dukkan;if(!d||d.raf>=5)throw"Geliştirilemez.";ode(h,d.raf*750,"Raf büyüttün");d.raf++},
 calisan(h){const d=h.dukkan;if(!d||d.calisan)throw"Alınamaz.";ode(h,2000,"Çalışan aldın");d.calisan=1},
 calis(h){const d=h.dukkan;if(!d)throw"Önce dükkân aç.";const dk=(Date.now()-d.son)/6e4;if(dk<1)throw"Müşteri için 1 dakika bekle.";satisYap(h,d.raf*5*(d.calisan?Math.min(10,Math.floor(dk)):1));d.son=Date.now()},
 mulkAl(h,m){const k=D.mulk[m.id];if(!k||k.sahip)throw"Satılık değil.";ode(h,k.fiyat,`Tapu: ${k.ad}`);k.sahip=h.no},
 kiraKoy(h,m){mulkBul(h,m.id).kira=sayi(m.x1)},
 kirala(h,m){const k=D.mulk[m.id];if(!k?.kira||k.sahip===h.no||k.bitis>Date.now())throw"Kiralık değil.";ode(h,k.kira,`Kira: ${k.ad}`);al(bul(k.sahip),k.kira,`${k.ad} kirası`);k.kiraci=h.no;k.bitis=Date.now()+864e5},
 aracAl(h,m){const f=var_(ARAC,m.tip);if(h.arac.length>=6)throw"En çok 6 araç.";ode(h,f,m.tip);h.arac.push({id:D.sayac++,tip:m.tip,renk:"beyaz"})},
 boya(h,m){const a=aracBul(h,m.id),r=yaz(m.x1).toLocaleLowerCase("tr");if(!RENK.includes(r))throw"Renkler: "+RENK.join(", ");ode(h,100,"Boya");a.renk=r},
 teslim(h){const u=Object.keys(h.env).find(u=>h.env[u]>=5&&D.urun[u]);if(!u)throw"Sipariş için bir üründen en az 5 tane lazım.";h.env[u]-=5;al(h,D.urun[u]*7,`5 ${u} teslim ettin`);say(h,"teslim")},
 odul(h,m){const g=GOREV[m.id];if(!g)throw"Görev yok.";const d=h.g[g[4]];if(d.alindi[m.id]||(d.say[g[0]]||0)<g[2])throw"Henüz alınamaz.";d.alindi[m.id]=1;al(h,g[3]*(fest()?2:1),"Görev ödülü")},
};
const YONETICI={
 etkinlik(m,c){D.etkinlik=Date.now()+sayi(m.x1,1440)*6e4;c.duyur(`🎪 Festival başladı (${m.x1} dk): satışlar daha kârlı, görev ödülü 2 kat!`)},
 duyuru(m,c){const s=String(m.x1??"").replace(/[<>]/g,"").slice(0,120);if(s)c.duyur(s)},
 fiyat(m){const u=yaz(m.x1);if(!u||u==="__proto__")throw"Ürün adı yaz.";D.urun[u]=sayi(m.x2)},
 bakiye(m){const h=bul(yaz(m.x1));if(!h)throw"Hesap yok.";h.bakiye=sayi(m.x2,10000000);not(h,"Yönetici bakiyeni ayarladı")},
 mulkEkle(m){const ad=yaz(m.x1);if(!ad)throw"Ad yaz.";D.mulk.push({id:D.mulk.length,ad,fiyat:sayi(m.x2,10000000),oz:"yeni",sahip:null,kira:0,kiraci:null,bitis:0})},
};
// ekran: [yazi, [[dugme, komut, [sorular]]]]
function ekran(h,s,admin){const r=[],b=(y,a,q,ek={})=>[y,{a,...ek},q||[]],ad=no=>bul(no)?.ad||"?";
 const depo=Object.entries(h.env).filter(e=>e[1]).map(([u,n])=>`${n} ${u}`).join(", ")||"boş";
 if(s==="pazar"){r.push([`Depon: ${depo}. Toptan: ${Object.entries(D.urun).map(([u,f])=>`${u} ${f}₺`).join(", ")}`,[b("Toptan al","toptan",["Ürün?","Kaç tane?"]),b("Ürün sat","ilanUrun",["Ürün?","Kaç tane?","Tanesi kaç ₺?"])]]);
  for(const i of D.ilan){const ne=i.tur==="urun"?`${i.adet} ${i.ref}`:i.tur==="mulk"?D.mulk[i.ref].ad:(bul(i.satici).arac.find(a=>a.id===i.ref)||{}).tip;const d=bul(i.satici).dukkan;
   r.push([`${ne} · ${i.fiyat}₺ · ${d?d.ad+" / ":""}${ad(i.satici)}`,[i.satici===h.no?b("İlanı kaldır","iptal",0,{id:i.id}):b("Satın al","satinal",i.tur==="urun"?["Kaç tane?"]:0,{id:i.id})]])}}
 else if(s==="dukkan"){const d=h.dukkan;r.push(d?[`🏪 ${d.ad} · raf ${d.raf} · ${d.calisan?"çalışan var":"çalışan yok"} · Depo: ${depo}`,[b("Tezgâhta çalış","calis"),b("Raf büyüt "+d.raf*750+"₺","raf"),b("Çalışan al 2000₺","calisan"),b("Adını değiştir","dukkanAd",["Yeni ad?"])]]:["Henüz dükkânın yok.",[b("Dükkân aç 500₺","dukkanAc",["Dükkân adı?"])]]);
  for(const x of Object.values(D.h))if(x.dukkan&&x!==h)r.push([`🏪 ${x.dukkan.ad} (${x.ad})`,[]])}
 else if(s==="depo"){for(const k of[h,...Object.values(D.h).filter(x=>x.yetkili?.includes(h.no))]){hazirla(k);const benim=k===h;
   r.push([`📦 ${benim?"Depom":k.ad+" deposu"} ${dolu(k.env)}/${kap(k)} · Raf ${dolu(k.raf)}/${k.dukkan?30*k.dukkan.raf:0}${k.soguk?" · ❄️":""}`,[b("Rafa taşı","rafa",["Ürün?","Kaç tane?"],{sahip:k.no}),...(benim?[b("Depoya gir","gir"),b("Depo büyüt "+k.depo*1000+"₺","depoBuyut"),b("Soğutucu 1500₺","sogutucu"),b("Çalışan yetkisi ver/al","yetkiVer",["Çalışanın hesap no?"])]:[])]]);
   for(const u of Object.keys(k.skt))r.push([`${u}: depoda ${k.env[u]||0}, rafta ${k.raf[u]||0} · ${Math.ceil((k.skt[u]-Date.now())/36e5)} saat taze`,[]])}}
 else if(s==="mulk")for(const m of D.mulk){const benim=m.sahip===h.no,dolu=m.bitis>Date.now();
  r.push([`🏠 ${m.ad} (${m.oz}) · ${m.sahip?"Tapu: "+ad(m.sahip):m.fiyat+"₺"}${dolu?" · Kiracı: "+ad(m.kiraci):m.kira?" · Kira "+m.kira+"₺/gün":""}`,benim?[b("Kira belirle","kiraKoy",["Günlük kira?"],{id:m.id}),b("Satışa koy","ilanVarlik",["Fiyat?"],{tur:"mulk",id:m.id})]:!m.sahip?[b("Satın al","mulkAl",0,{id:m.id})]:m.kira&&!dolu?[b("Kirala","kirala",0,{id:m.id})]:[]])}
 else if(s==="arac"){r.push(["Galeri",Object.entries(ARAC).map(([t,f])=>b(`${t} ${f}₺`,"aracAl",0,{tip:t}))]);
  for(const a of h.arac)r.push([`🚗 ${a.tip} · ${a.renk} · ruhsat ${a.id}`,[b("Boya 100₺","boya",["Renk? "+RENK.join(", ")],{id:a.id}),b("Sat","ilanVarlik",["Fiyat?"],{tur:"arac",id:a.id})]])}
 else if(s==="gorev"){r.push([fest()?"🎪 Festival açık: ödüller 2 kat!":"Sipariş: depodaki bir üründen 5 tane teslim et.",[b("Sipariş teslim et","teslim")]]);
  GOREV.forEach((g,i)=>{const d=h.g[g[4]];r.push([`${g[1]} · ${Math.min(g[2],d.say[g[0]]||0)}/${g[2]} · ${g[3]}₺`,d.alindi[i]?[]:[b("Ödülü al","odul",0,{id:i})]])})}
 else if(s==="admin"&&admin){r.push(["Yapımcı paneli",[b("Festival başlat","etkinlik",["Kaç dakika?"]),b("Duyuru","duyuru",["Mesaj?"]),b("Ürün / fiyat","fiyat",["Ürün adı?","Fiyat?"]),b("Bakiye ayarla","bakiye",["Hesap no?","Yeni bakiye?"]),b("Mülk ekle","mulkEkle",["Ad?","Fiyat?"])]]);
  const l=Object.values(D.h);r.push([`Ekonomi: ${l.length} hesap, toplam ${l.reduce((t,x)=>t+x.bakiye,0)}₺, ${D.ilan.length} ilan`,[]]);
  for(const x of l)r.push([`#${x.no} ${x.ad}: ${x.bakiye}₺`,[]]);for(const y of D.log)r.push([y,[]])}
 else{r.push(["",[b("Yatır","yatir",["Kaç ₺?"]),b("Çek","cek",["Kaç ₺?"]),b("Para gönder","gonder",["Kime? (ad ya da hesap no)","Kaç ₺?"])]]);for(const g of h.gecmis)r.push([g.s,[]])}
 return r}
export function banka(p,m,oyuncular,yolla,admin){
 try{let h=D.h[p.id];
  if(h&&h.ks!==p.ks)throw"Bu hesap başka bir cihaza ait.";
  h??=D.h[p.id]={ks:p.ks,no:String(Object.keys(D.h).length+1001),ad:p.ad,bakiye:0,gecmis:[],env:{},dukkan:null,arac:[],g:{}};
  h.ad=p.ad;hazirla(h);donem(h);Object.values(D.h).forEach(donem);
  const c={cep:n=>yolla(p.ws,{t:"pistipara",miktar:n}),duyur:s=>oyuncular.forEach(o=>yolla(o.ws,{t:"sohbet",ad:"📢",s}))};
  if(Object.hasOwn(IS,m.a))IS[m.a](h,m,c);else if(admin&&Object.hasOwn(YONETICI,m.a))YONETICI[m.a](m,c);
 }catch(e){yolla(p.ws,{t:"pistiret",neden:typeof e==="string"?e:"İşlem yapılamadı."});if(typeof e!=="string")console.error(e)}
 const h=D.h[p.id];if(!h||h.ks!==p.ks)return;kaydet();
 yolla(p.ws,{t:"banka",s:m.s,no:h.no,bakiye:h.bakiye,admin,depo:{env:h.env,raf:h.raf,soguk:h.soguk},v:ekran(h,m.s,admin)});
}
