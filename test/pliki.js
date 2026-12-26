// Test plików, które strona wczytuje sama: model terenu i wyniki kilku nieruchomości (od 4.5).
// Użycie: node test/pliki.js   (bez sieci, pisze do katalogu tymczasowego)
const fs=require('fs'), path=require('path'), os=require('os'), vm=require('vm');
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'audyt-pliki-')); process.env.AUDYT_DANE=TMP;
const {fresh}=require('./harness.js'), R=require('../research.js');
const INDEX=path.join(__dirname,'..','index.html');
let err=0; const ok=(n,c)=>{if(!c)err++;console.log((c?'ok     ':'BŁĄD   ')+n);};
const ID='302111_5.0013.53/20';
const WKT='SRID=4326;POLYGON((17.0346930570397 52.5578612623601,17.0346014522335 52.5575603318543,17.034767775572 52.5575408369056,17.0348577557299 52.5578419337838,17.0346930570397 52.5578612623601))';
const asc=(url,zero)=>{const b=url.match(/BBOX=([\d.,]+)/)[1].split(',').map(Number), cs=/RESX=0.5/.test(url)?0.5:1, nc=(b[2]-b[0])/cs, nr=(b[3]-b[1])/cs;
  let s=`ncols ${nc}\nnrows ${nr}\nxllcorner ${b[0]}\nyllcorner ${b[1]}\ncellsize ${cs}\nNODATA_value -9999\n`;
  for(let r=0;r<nr;r++){const w=[];for(let c=0;c<nc;c++)w.push(zero?0:(85+(cs<1&&r<40?6:0)+c*0.01).toFixed(2));s+=w.join(' ')+'\n';} return s;};
/* 1. sam numer działki, nowszy układ pusty: ma pójść ULDK i starsza wersja modelu */
const urle=[]; const siec=u=>{urle.push(u);return /uldk/.test(u)?'0\n'+ID+'|wielkopolskie|powiat|gmina|obręb|53/20|'+WKT:asc(u,!/KRON86/.test(u));};
const t=fresh(INDEX); t.run('S.parcel={id:'+JSON.stringify(ID)+'}');
const r=R.modelPobierz(t,siec);
ok('ULDK, potem nowszy i starszy układ',/uldk/.test(urle[0])&&urle.some(u=>/EVRF/.test(u))&&urle.some(u=>/KRON86/.test(u)));
const w={}; vm.runInNewContext(fs.readFileSync(r.plik,'utf8'),{window:w}); const m=w.AUDYT_MODEL;
ok('plik modelu ma NMPT, NMT i numer działki',m.id===ID&&m.nmpt.cs===0.5&&m.nmt.cs===1&&m.uklad==='kron');
/* 2. strona */
const s=(stan)=>{const x=fresh(INDEX);x.ctx.AUDYT_MODEL=m;x.run("S.tryb='pelny';"+stan);return x;};
let p=s('S.parcel={id:'+JSON.stringify(ID)+'}');
ok('model wchodzi i uzupełnia położenie',p.run('przyjmijModelZPliku(AUDYT_MODEL)&&!!modelGotowy()&&S.parcel.lat>52'));
p.run("viewModule(M.find(x=>x.id==='m1'))");ok('karta cieni liczy z modelu',/model GUGiK/.test(p.els.view.innerHTML)&&/wczytał się sam/.test(p.els.view.innerHTML));
p.run('usunModel()');ok('„Usuń model” zapamiętane',p.run('S.modelBez')===ID);
ok('inna działka nie bierze modelu',!s("S.parcel={id:'X',lat:52.3,lon:16.6}").run('przyjmijModelZPliku(AUDYT_MODEL)'));
p=s('S.parcel={id:'+JSON.stringify(ID)+',lat:51,lon:20}');ok('ten sam numer, inne miejsce: nie wchodzi i nic nie psuje',!p.run('przyjmijModelZPliku(AUDYT_MODEL)')&&p.run('!S.nmpt'));
/* 3. poprzednie wyniki i zmienione odpowiedzi */
const c=JSON.parse(t.run("JSON.stringify((c=>({id:c.id,q:c.q,o:c.opts.filter(o=>o[0]!=='?')}))(allChecksRaw().find(c=>c.id==='s_powodz')))"));
const wyn=(ts,adres,kod)=>({ts,run:ts,klucz:{adres},tekst:'### '+c.q+'  `s_powodz`\n- [x] '+kod+'\n> notatka: rejestr '+ts});
const G={AUDYT_WYNIKI:wyn('2026-12-26T12:00:00Z','Dom B',c.o[1][0]),AUDYT_WYNIKI_INNE:[wyn('2026-12-26T10:00:00Z','Dom A',c.o[0][0]),wyn('2026-12-26T11:00:00Z','Dom A',c.o[1][0])]};
const a=fresh(INDEX,{globals:G});a.run("S.tryb='pelny';S.meta.adres='Dom A';S.a.s_powodz='"+c.o[1][0]+"';S.n.s_powodz='moja obserwacja';S.s.s_powodz={ts:'2026-12-01',src:'reczne'};");
let n=0;while(a.run('przyjmijWyniki(false)'))n++;
ok('Dom A dostaje oba swoje wyniki, choć ostatni był Dom B',n===2&&a.run('S.wyn.ts')==='2026-12-26T11:00:00Z');
a.run('viewStart()');ok('widać, co się zmieniło',/Przywróć/.test(a.els.view.innerHTML)&&/moja obserwacja/.test(a.els.view.innerHTML));
a.run("przywrocOdp('s_powodz')");ok('przywracanie',a.run('S.n.s_powodz')==='moja obserwacja'&&a.run('S.a.s_powodz')===c.o[1][0]&&!a.run('S.wyn.zmiany.length'));
ok('drugi raz ten sam wynik nie wchodzi',!a.run('przyjmijWyniki(false)'));
const b=fresh(INDEX,{globals:G});b.run("S.tryb='pelny';S.meta.adres='Dom C'");ok('Dom C nie dostaje niczego',!b.run('przyjmijWyniki(false)')&&b.run('S.a.s_powodz===undefined'));
fs.rmSync(TMP,{recursive:true,force:true});
console.log(err?err+' błędów':'pliki.js: OK');process.exit(err?1:0);
