// Test funkcjonalny: każdy widok i zakładka w kilku stanach (pusty, screening, pełny, karta dopisku,
// opcjonalnie zapisany audyt z prawdziwymi danymi).
// Użycie: node test/funk.js [ścieżka/do/index.html]
// Zapisany audyt (plik JSON z przycisku „Zapisz”) podaj w zmiennej AUDYT_JSON; trzymaj go poza repozytorium.
const {fresh}=require('./harness.js');
const fs=require('fs'), path=require('path');
const NEW=process.argv[2]||path.join(__dirname,'..','index.html');
const plik=process.env.AUDYT_JSON||'';
const J=plik&&fs.existsSync(plik)?fs.readFileSync(plik,'utf8'):null;
let n=0, err=0;
function sprawdz(nazwa,t,code,minLen){
  try{
    t.run(code); n++;
    const v=t.els.view?t.els.view.innerHTML.length:0;
    if(minLen&&v<minLen){err++;console.log('BŁĄD (pusty widok, '+v+' zn.):',nazwa);}
  }catch(e){err++;console.log('BŁĄD:',nazwa,'→',e.message.split('\n')[0]);}
}
console.log('plik: '+NEW);
for(const stan of ['pusty','screening','pelny','mieszkanie screening','mieszkanie pelny','wyniki z Code','zapisany audyt','dopisek']){
  const t=fresh(NEW,stan==='wyniki z Code'?{globals:{AUDYT_WYNIKI:{ts:'2026-11-27T10:00:00Z',zakres:'screening',klucz:{adres:'Testowa 1, Owińska'},
    podsumowanie:'Test podsumowania.',tekst:'### Czy obowiązuje plan miejscowy?  `p_mpzp`\n- [x] tak — jest\n> notatka: test z Code\n\n### Dane z ogłoszenia  `ogl`\n- cena: 950000\n'}}}:{});
  if(stan==='wyniki z Code'){
    /* plik wyników dla innej nieruchomości nie wchodzi sam; po dopasowaniu adresu wchodzi raz */
    t.run("S.tryb='screening';S.meta.adres='Inna 5';");
    sprawdz('viewStart z obcym plikiem wyników',t,'viewStart()',200);
    if(t.run('S.a.p_mpzp!==undefined')||t.els.view.innerHTML.indexOf('dla innej nieruchomości')<0){err++;console.log('BŁĄD: obcy plik wyników wszedł do audytu albo nie ma karty');}
    else console.log('\n[wyniki z Code] obcy plik: nie wchodzi, karta z przyciskiem jest');
    t.run("S.meta.adres='Testowa 1, Owińska';przyjmijWyniki(false);");
    sprawdz('viewStart po wczytaniu wyników',t,'viewStart()',200);
    const okA=t.run("S.a.p_mpzp==='tak'&&S.n.p_mpzp==='test z Code'&&S.ogl.cena==='950000'&&S.wyn&&S.wyn.ts==='2026-11-27T10:00:00Z'&&S.wyn.n===1");
    if(!okA||t.els.view.innerHTML.indexOf('Wczytałem wyniki z Claude Code')<0){err++;console.log('BŁĄD: wyniki z Code nie weszły poprawnie');}
    else console.log('  pasujący plik: odpowiedź, notatka, dane z ogłoszenia i S.wyn są; karta „Wczytałem wyniki” jest');
    if(t.run('noweWyniki()!==null')){err++;console.log('BŁĄD: ten sam plik wyników wchodziłby drugi raz');}
    else console.log('  ten sam plik drugi raz nie wchodzi');
    const zl=t.run("JSON.parse(JSON.stringify(zlecenie('screening')))");
    if(!zl.pytania.length||zl.typ!=='dom'||zl.tryb!=='screening'||zl.odpowiedzi.p_mpzp!=='tak'){err++;console.log('BŁĄD: zlecenie() niepełne');}
    else console.log('  zlecenie(screening): '+zl.pytania.length+' zadań, typ '+zl.typ+', odpowiedzi '+Object.keys(zl.odpowiedzi).length);
    continue;
  }
  if(stan==='dopisek'){
    t.run("S.tryb='pelny';S.meta.adres='Testowa 1';S.imp={ts:'2026-11-04T10:00:00Z',tekst:'Do dokończenia:\\n- Zadanie 7 (księga)\\n\\nPytania na koniec: czy mam dokończyć?'};");
    sprawdz('viewStart z dopiskiem',t,'viewStart()',200);
    const v=t.els.view.innerHTML;
    if(v.indexOf('Co wtyczka dopisała poza blokami')<0||v.indexOf('Zadanie 7 (księga)')<0){err++;console.log('BŁĄD: karta dopisku nie wyrenderowała się');}
    else console.log('\n[dopisek] karta dopisku na Starcie: jest');
    sprawdz('usunDopisek',t,'usunDopisek()');
    if(t.run('S.imp!==undefined')||t.els.view.innerHTML.indexOf('Co wtyczka dopisała')>=0){err++;console.log('BŁĄD: usunDopisek nie usunął karty');}
    else console.log('  usunDopisek: karta znika, S.imp pusty');
    continue;
  }
  if(stan==='mieszkanie screening')t.run("S.meta.typ='mieszkanie';S.tryb='screening';S.meta.adres='Blokowa 2/14, Poznań';S.meta.cena='600000';S.meta.powDom='55';S.a.l_prawo='sp_bez';S.a.l_pietro='bez_windy';");
  if(stan==='mieszkanie pelny')t.run("S.meta.typ='mieszkanie';S.tryb='pelny';S.meta.adres='Blokowa 2/14, Poznań';S.meta.cena='600000';S.meta.powDom='55';S.a.l_prawo='wlasnosc';S.a.l_remonty='plan';S.n.l_remonty='elewacja 2027';S.a.p_mpzp='tak';");
  if(stan==='screening')t.run("S.tryb='screening';S.meta.adres='Testowa 1, Owińska';S.meta.cena='900000';S.meta.powDom='120';");
  if(stan==='pelny')t.run("S.tryb='pelny';S.meta.adres='Testowa 1, Owińska';S.meta.cena='900000';S.meta.powDom='120';S.a.p_mpzp='nie';S.a.d_szer='waska';S.n.d_szer='test';mark('d_szer','import');");
  if(stan==='zapisany audyt'){ if(!J){console.log('\n[zapisany audyt] pomijam: ustaw AUDYT_JSON=ścieżka do zapisanego audytu');continue;} t.store['audyt_v1']=J; t.run('load()'); }
  const ids=t.run('M.map(m=>m.id)');
  const tabs=t.run('tabItems().map(i=>i.id)');
  console.log(`\n[${stan}] tryb=${JSON.stringify(t.run('S.tryb'))}, zakładki: ${tabs.join(', ')}`);
  if(stan.startsWith('mieszkanie')){
    const zle=tabs.filter(x=>x==='m1'||x==='m6'), ma10=tabs.indexOf('m10')>=0;
    const fl=t.run("flagsAll().map(f=>f.cid)");
    if(zle.length||!ma10){err++;console.log('BŁĄD: zakładki mieszkania: '+tabs.join(', '));}
    if(fl.indexOf('p_mpzp')>=0){err++;console.log('BŁĄD: flaga pytania tylko dla domu świeci przy mieszkaniu');}
    if(stan==='mieszkanie screening'&&(fl.indexOf('l_prawo')<0||fl.indexOf('l_pietro')<0)){err++;console.log('BŁĄD: flagi sekcji Blok nie świecą: '+fl.join(','));}
    const z=t.run("JSON.parse(JSON.stringify(zadaniaScreeningu().map(c=>c.id)))");
    if(stan==='mieszkanie screening'&&(z.indexOf('l_prawo')<0||z.indexOf('p_mpzp')>=0||z.indexOf('d_typ')>=0)){err++;console.log('BŁĄD: zadania screeningu mieszkania: '+z.join(','));}
    const fc=t.run("fieldChecks().map(c=>c.id)");
    if(fc.indexOf('g_woda')>=0||fc.indexOf('l_czesci_wspolne')<0){err++;console.log('BŁĄD: lista terenowa mieszkania: '+fc.join(','));}
    console.log('  mieszkanie: zakładki bez Gruntu i Drogi, z sekcją Blok; flagi '+fl.join(', ')+'; zadania screeningu '+z.length);
  }
  sprawdz('viewStart',t,'viewStart()',200);
  ids.forEach(id=>sprawdz('viewModule '+id,t,`viewModule(M.find(m=>m.id==='${id}'))`,200));
  sprawdz('viewReport',t,'viewReport()',200);
  sprawdz('viewReportScreening',t,'viewReportScreening()',100);
  sprawdz('viewNeg',t,'viewNeg()');
  sprawdz('viewWizyta',t,'viewWizyta()');
  sprawdz('paintBar',t,'paintBar()');
  tabs.forEach(id=>sprawdz('render zakładka '+id,t,`TAB='${id}';render()`,100));
  sprawdz('promptAll',t,'promptAll(false)');
  sprawdz('promptScreening',t,'promptScreening()');
  sprawdz('notionMd',t,'notionMd(false)');
  sprawdz('flagsAll',t,'flagsAll()');
  if(stan==='zapisany audyt'){
    const przed=JSON.parse(J), po=t.run('JSON.parse(JSON.stringify({a:S.a,n:S.n}))');
    const zm=Object.keys(przed.a||{}).filter(k=>przed.a[k]!==po.a[k]).concat(Object.keys(po.a).filter(k=>!(k in (przed.a||{}))));
    if(zm.length){err++;console.log('BŁĄD: otwarcie pliku zmieniło odpowiedzi: '+zm.join(', '));}
    else console.log('  otwarcie pliku nie zmienia odpowiedzi ('+Object.keys(po.a).length+' odpowiedzi, '+Object.keys(po.n).length+' notatek)');
  }
}
/* od 4.2: tabela transakcji z rejestru cen przychodzi w pliku wyników jako rcn i siedzi w S.rcn */
{
  const rcn={ts:'2026-11-28T14:00:00Z',zrodlo:'Rejestr Cen Nieruchomości (WFS GUGiK)',kryteria:'rynek wtórny, do 400 m',promien:400,
    oferta:{cena:619000,pow:57,m2:10860},stawka:9500,stat12:{n:3,med:9200},porown:{n:3,med:9500,q1:9000,q3:10000,max:10507},
    polrocza:[{nazwa:'2026, I poł.',n:2,med:9300,nBlisko:2,medBlisko:9300},{nazwa:'2026, II poł.',n:0,med:null,nBlisko:0,medBlisko:null}],
    transakcje:[{nr:1,data:'2026-10-16',adres:'Testowe 2C',pow:54.25,cena:570000,cenaTr:575000,m2:10507,odl:80,mies:1,mapa:'https://example.org/m',
      ogl:[{url:'https://example.org/o',portal:'Otodom',cenaOfert:599000,pokoje:3,opis:'zadbane <b>',pewnosc:'wysoka'}]},
      {nr:2,data:'2026-01-16',adres:'Testowe 2C',pow:57.03,cena:565000,m2:9907,odl:80,mies:10,ogl:[]},
      {nr:3,data:'2025-10-31',adres:'Testowe 2E',pow:57.65,cena:550000,m2:9540,odl:145,mies:13,ogl:[]}]};
  const t=fresh(NEW,{globals:{AUDYT_WYNIKI:{ts:'2026-11-28T14:00:00Z',zakres:'m9',klucz:{adres:'Testowe 2C'},podsumowanie:'',
    tekst:'### Dane z ogłoszenia  `ogl`\n- rynek_m2: 9500\n',rcn}}});
  t.run("S.meta.typ='mieszkanie';S.tryb='pelny';S.meta.adres='Testowe 2C';S.meta.cena='619000';S.meta.powDom='57';przyjmijWyniki(false);");
  console.log('\n[ceny z rejestru]');
  if(t.run('!(S.rcn&&S.rcn.transakcje.length===3&&S.meta.rynekM2==="9500")')){err++;console.log('BŁĄD: rcn albo stawka nie weszły');}
  sprawdz('sekcja Cena z tabelą',t,"viewModule(M.find(m=>m.id==='m9'))",500);
  const h=t.els.view.innerHTML;
  if(h.indexOf('example.org/o')<0||h.indexOf('zadbane <b>')>=0){err++;console.log('BŁĄD: karta bez linku do ogłoszenia albo bez escapowania');}
  else console.log('  karta: link do dawnego ogłoszenia jest, opis escapowany');
  sprawdz('raport pełny z tabelą',t,"RAP_WIDOK='';viewReport()",500);
  if(t.els.view.innerHTML.indexOf('Ceny transakcyjne z rejestru')<0||t.els.view.innerHTML.indexOf('Dla porównania')<0){err++;console.log('BŁĄD: raport albo pismo bez cen z rejestru');}
  else console.log('  raport i pismo mają ceny z rejestru');
  sprawdz('raport screeningu z tabelą',t,"S.tryb='screening';viewReport()",500);
  sprawdz('sekcja Cena bez danych',t,"S.rcn={};S.tryb='pelny';viewModule(M.find(m=>m.id==='m9'))",200);
  sprawdz('stary audyt bez S.rcn',t,"delete S.rcn;migruj();viewReport()",200);
}
console.log(`\n${n} wywołań, ${err} błędów`);
process.exit(err?1:0);
