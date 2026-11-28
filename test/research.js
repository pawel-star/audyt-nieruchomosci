// Test research.js od zlecenia z aplikacji do wczytania wyników przez stronę.
// Użycie: node test/research.js   (pisze do katalogu tymczasowego, nie do dane/)
const fs=require('fs'), path=require('path'), os=require('os'), vm=require('vm'), cp=require('child_process');
const {fresh}=require('./harness.js');
const ROOT=path.join(__dirname,'..'), INDEX=path.join(ROOT,'index.html');
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'audyt-research-'));
let err=0; const blad=m=>{err++;console.log('BŁĄD: '+m);};
const run=(args)=>cp.execFileSync('node',[path.join(ROOT,'research.js')].concat(args),{cwd:ROOT,env:Object.assign({AUDYT_BEZ_RCN:'1'},process.env,{AUDYT_DANE:TMP}),encoding:'utf8'});

/* 1. zlecenie z aplikacji: dom, screening, z ogłoszeniem i współrzędnymi */
const t=fresh(INDEX);
t.run("S.tryb='screening';S.meta.adres='Testowa 1, Owińska';S.meta.otodom='https://www.otodom.pl/pl/oferta/test-ID1';S.meta.cena='900000';S.meta.powDom='120';"
  +"S.parcel={id:'302104_2.0010.259/26',lat:52.5115,lon:16.9915,commune:'Czerwonak',county:'powiat poznański',region:'Owińska',area:812};S.a.p_mpzp='tak';");
const z=JSON.parse(JSON.stringify(t.run("zlecenie('screening')")));
const plikZ=path.join(TMP,'zlecenie.json'); fs.writeFileSync(plikZ,'Audyt nieruchomości: zrób research. Zlecenie:\n\n'+JSON.stringify(z));
const out1=run(['start',plikZ]);
const runId=(out1.match(/^RUN: (.+)$/m)||[])[1];
if(!runId)blad('start nie podał RUN:\n'+out1);
const dir=path.join(TMP,'robocze',runId);
const plan=JSON.parse(fs.readFileSync(path.join(dir,'plan.json'),'utf8'));
console.log('start: '+plan.length+' pakietów, zadań '+z.pytania.length);
if(!plan[0].nazwa.startsWith('Ogłoszenie'))blad('pierwszy pakiet screeningu powinien być ogłoszeniem');
const md1=fs.readFileSync(plan[1].plik,'utf8');
['## Zasady','## Źródła przez HTTP','52.511500','302104_2.0010.259/26','## Format odpowiedzi','kody: ','## Zadania'].forEach(s=>{if(md1.indexOf(s)<0)blad('pakiet bez fragmentu: '+s);});
if(md1.indexOf('p_mpzp: tak')<0&&!plan.slice(1).some(p=>fs.readFileSync(p.plik,'utf8').indexOf('p_mpzp: tak')>=0))blad('pakiet nie przekazuje odpowiedzi już zapisanej');
const wszystkieIds=plan.flatMap(p=>p.ids);
if(wszystkieIds.length!==z.pytania.length||z.pytania.some(id=>wszystkieIds.indexOf(id)<0))blad('pakiety nie pokrywają wszystkich zadań');
if(plan.some(p=>p.zadania>6))blad('za duży pakiet');

/* 2. odpowiedzi podagentów: ogłoszenie, kilka bloków, nieznany nagłówek, końcówka */
fs.writeFileSync(plan[0].odp,'### Dane z ogłoszenia  `ogl`\n- cena: 950000\n- pow_dom: 118\n- pow_dzialka: 812\n- rok: 1998\n- adres: Testowa 1, Owińska\n- dzialka: 302104_2.0010.259/26\n- dopasowanie: pewne, numer działki w ogłoszeniu\n');
const ids=plan[1].ids;
let odp='';
ids.forEach((id,i)=>{
  const c=t.run("JSON.parse(JSON.stringify(allChecksRaw().find(c=>c.id==='"+id+"')))");
  odp+='### '+c.q+'  `'+id+'`\n';
  if(c.opts&&!c.obs&&i<2){const o=c.opts.find(o=>o[0]!=='?');odp+='- [x] '+o[0]+' — '+o[1]+'\n';}
  else if(c.type==='text')odp+='- odpowiedź: brak w ogłoszeniu\n';
  odp+='> notatka: test '+id+', źródło test, 2026-11-27\n\n';
});
odp+='### Pytanie, którego nie ma  `xx_nie_ma`\n- [x] tak\n> notatka: nie powinno wejść\n\n## Do dokończenia\n- zadanie 9: ISOK nie odpowiadał\n';
fs.writeFileSync(plan[1].odp,odp);

/* 3. zapisz i sprawdź plik dla strony */
const out3=run(['zapisz',runId,'--uwagi','Test uwag.']);
if(out3.indexOf('NIEROZPOZNANE NAGŁÓWKI')<0||out3.indexOf('xx_nie_ma')<0)blad('zapisz nie wypisał nieznanego nagłówka:\n'+out3);
if(out3.indexOf('WERDYKT WSTĘPNY')<0)blad('zapisz nie podał werdyktu screeningu');
if(out3.indexOf('PAKIETY BEZ PLIKU ODPOWIEDZI')<0&&plan.length>2)blad('zapisz nie wypisał brakujących pakietów');
const widok=fs.readFileSync(path.join(TMP,'wyniki-widok.js'),'utf8');
const w={}; vm.runInNewContext(widok,{window:w});
if(!w.AUDYT_WYNIKI||!w.AUDYT_FOLDER||w.AUDYT_WYNIKI.klucz.dzialka!=='302104_2.0010.259/26')blad('wyniki-widok.js bez klucza albo folderu');
if(w.AUDYT_WYNIKI.podsumowanie.indexOf('Test uwag.')<0)blad('uwagi nie weszły do podsumowania');
console.log('zapisz: '+out3.split('\n').slice(2,4).join(' | '));

/* 4. strona wczytuje plik sama, gdy pasuje */
const t2=fresh(INDEX,{globals:{AUDYT_WYNIKI:w.AUDYT_WYNIKI,AUDYT_FOLDER:w.AUDYT_FOLDER}});
t2.run("S.tryb='screening';S.parcel={id:'302104_2.0010.259/26',lat:52.5115,lon:16.9915};S.meta.adres='Testowa 1, Owińska';przyjmijWyniki(false);viewStart();");
const a=t2.run('JSON.parse(JSON.stringify({a:S.a,n:S.n,ogl:S.ogl,wyn:S.wyn,imp:S.imp}))');
if(!a.wyn||a.wyn.n<1||a.wyn.notes<ids.length)blad('strona nie wczytała odpowiedzi: '+JSON.stringify(a.wyn));
if(a.a.xx_nie_ma)blad('nieznane pytanie weszło');
if(a.ogl.cena!=='950000'||!a.n[ids[0]])blad('dane z ogłoszenia albo notatki nie weszły');
if(!a.imp||a.imp.tekst.indexOf('ISOK')<0)blad('końcówka „Do dokończenia” nie trafiła do S.imp');
if(t2.els.view.innerHTML.indexOf('Wczytałem wyniki z Claude Code')<0)blad('brak karty wyników na Starcie');
if(t2.run('folderAudytu()')!==w.AUDYT_FOLDER)blad('folderAudytu nie bierze folderu z pliku wyników');
console.log('strona: '+a.wyn.n+' odpowiedzi, '+a.wyn.notes+' notatek, ogłoszenie '+a.ogl.cena+', folder '+(t2.run('folderAudytu()')?'jest':'brak'));

/* 5. mieszkanie, pełny audyt, zakres sekcji */
const t3=fresh(INDEX);
t3.run("S.meta.typ='mieszkanie';S.tryb='pelny';S.meta.adres='Blokowa 2/14, Poznań';");
const z3=JSON.parse(JSON.stringify(t3.run("zlecenie('m10')")));
if(!z3.pytania.length||z3.typ!=='mieszkanie'||z3.pytania.some(id=>!/^l_/.test(id)))blad('zlecenie sekcji Blok: '+z3.pytania.join(','));
fs.writeFileSync(path.join(TMP,'z3.json'),JSON.stringify(z3));
const out5=run(['start',path.join(TMP,'z3.json')]);
if(out5.indexOf('mieszkanie')<0||out5.indexOf('Ogłoszenie i działka')>=0&&z3.dzialka.id)blad('start dla mieszkania:\n'+out5);
console.log('mieszkanie, sekcja Blok: '+z3.pytania.length+' zadań, pakietów '+(out5.match(/PAKIET \d+/g)||[]).length);
console.log(run(['lista']).trim().split('\n').length+' przebiegów na liście');
fs.rmSync(TMP,{recursive:true,force:true});
console.log(err?err+' błędów':'research.js: OK');
process.exit(err?1:0);
