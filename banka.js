// Banka: bakiyeler sunucuda tutulur ve banka.json dosyasina yazilir
import fs from "node:fs";
const DOSYA=new URL("./banka.json",import.meta.url);
let H={};try{H=JSON.parse(fs.readFileSync(DOSYA,"utf8"))}catch(e){if(e.code!=="ENOENT")throw e}
const kaydet=()=>{const g=new URL("./banka.json.tmp",import.meta.url);fs.writeFileSync(g,JSON.stringify(H));fs.renameSync(g,DOSYA)};
const GUNLUK=1000; // bir gunde cepten bankaya en cok
export function banka(p,m,oyuncular,yolla){
  const hata=s=>yolla(p.ws,{t:"pistiret",neden:s});
  let h=H[p.id];
  if(h&&h.ks!==p.ks)return hata("Bu hesap başka bir cihaza ait.");
  if(!h){h=H[p.id]={ks:p.ks,no:String(Object.keys(H).length+1001),ad:p.ad,bakiye:0,gun:"",yatan:0,gecmis:[]};kaydet()}
  h.ad=p.ad;
  const not=(x,s)=>{x.gecmis.unshift({z:Date.now(),s});x.gecmis.length=Math.min(x.gecmis.length,20)};
  const goster=(o,x)=>yolla(o.ws,{t:"banka",no:x.no,bakiye:x.bakiye,gecmis:x.gecmis});
  const n=Number(m.miktar);
  if(m.a){
    if(!Number.isSafeInteger(n)||n<1||n>100000)return hata("Geçersiz miktar.");
    if(m.a==="yatir"){
      const bugun=new Date().toISOString().slice(0,10);if(h.gun!==bugun){h.gun=bugun;h.yatan=0}
      if(h.yatan+n>GUNLUK)return hata(`Günlük yatırma sınırı ${GUNLUK} ₺. Bugün kalan: ${GUNLUK-h.yatan} ₺`);
      h.yatan+=n;h.bakiye+=n;not(h,`Yatırdın +${n} ₺`);yolla(p.ws,{t:"pistipara",miktar:-n});
    }else if(m.a==="cek"){
      if(n>h.bakiye)return hata("Bankada yeterli paran yok.");
      h.bakiye-=n;not(h,`Çektin -${n} ₺`);yolla(p.ws,{t:"pistipara",miktar:n});
    }else if(m.a==="gonder"){
      const k=String(m.kime??"").trim().toLocaleLowerCase("tr");
      const bulunan=Object.values(H).filter(x=>x!==h&&(x.no===k||x.ad.toLocaleLowerCase("tr")===k));
      if(!bulunan.length)return hata("Oyuncu bulunamadı. Karşı taraf bankayı bir kez açmış olmalı.");
      if(bulunan.length>1)return hata("Bu adda birden fazla kişi var, hesap numarasıyla gönder.");
      if(n>h.bakiye)return hata("Bankada yeterli paran yok.");
      const a=bulunan[0];h.bakiye-=n;a.bakiye+=n;
      not(h,`${a.ad} (#${a.no}) kişisine -${n} ₺`);not(a,`${h.ad} (#${h.no}) gönderdi +${n} ₺`);
      for(const o of oyuncular.values())if(H[o.id]===a){goster(o,a);yolla(o.ws,{t:"sohbet",ad:"🏦 Banka",s:`${h.ad} sana ${n} ₺ gönderdi.`})}
    }else return;
    kaydet();
  }
  goster(p,h);
}
