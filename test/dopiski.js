// Test dopisków z dane/dopiski.js (od 4.7): dopisują, nie nadpisują, dają się cofnąć.
// Użycie: node test/dopiski.js
const path=require('path'), {fresh}=require('./harness.js');
const INDEX=path.join(__dirname,'..','index.html');
let err=0; const ok=(n,c)=>{if(!c)err++;console.log((c?'ok     ':'BŁĄD   ')+n);};
const D=[{id:'t1',ts:'2026-12-26T19:00:00Z',zrodlo:'baza',klucz:{adres:'Dom A'},wpisy:[
  {id:'kw_hipoteka',a:'nie',n:'[26.12.2026] Brak hipotek.'},{id:'b_dach',a:'zly',n:'[26.12.2026] Dopisek $& o dachu.'},{id:'nie_ma',a:'tak',n:'x'},{id:'b_kominek',a:'nie'}]}];
const nowy=adres=>{const t=fresh(INDEX,{globals:{AUDYT_DOPISKI:D}});t.run("S.tryb='pelny';S.meta.adres='"+adres+"';S.a={b_dach:'dobry'};S.n={b_dach:'moja notatka',kw_hipoteka:'z rozmowy'};S.s={b_dach:{ts:'2026-12-01',src:'reczne'}};save()");return t;};
let t=nowy('Dom A');const przed=t.run('JSON.stringify([S.a,S.n,S.s])');
ok('dopisek wchodzi raz',t.run('przyjmijDopiski()')&&!t.run('przyjmijDopiski()'));
ok('wcześniejsza odpowiedź i notatka zostają',t.run('S.a.b_dach')==='dobry'&&t.run('S.n.b_dach')==='moja notatka\n\n[26.12.2026] Dopisek $& o dachu.');
ok('odpowiedź wchodzi tam, gdzie jej nie było',t.run('S.a.kw_hipoteka')==='nie'&&t.run('S.a.b_kominek')==='nie');
ok('kopia sprzed zmiany jest w przeglądarce',JSON.parse(t.store.audyt_kopia_dopisek).stan.n.b_dach==='moja notatka');
t.run('viewStart()');ok('karta z przyciskiem cofania',/Cofnij dopisek/.test(t.els.view.innerHTML));
ok('kominek obniża cenę, bez zmyślonej kwoty',t.run("flagsAll().some(f=>f.cid==='b_kominek'&&f.r==='koszt'&&!f.cmax)"));
t.run("cofnijDopisek('t1')");ok('cofanie przywraca stan i dopisek nie wraca',t.run('JSON.stringify([S.a,S.n,S.s])')===przed&&!t.run('przyjmijDopiski()'));
t=nowy('Dom A');t.run("przyjmijDopiski();S.n.b_dach+=' i później';cofnijDopisek('t1')");ok('cofanie zostawia późniejszą zmianę',t.run('S.n.b_dach')==='moja notatka i później');
ok('inna nieruchomość bez zmian',!nowy('Dom B').run('przyjmijDopiski()'));
t=nowy('Dom A');t.ctx.localStorage.setItem=()=>{throw new Error('pełna pamięć');};
ok('brak miejsca na kopię: nic się nie zmienia',!t.run('przyjmijDopiski()')&&t.run('JSON.stringify([S.a,S.n,S.s])')===przed);
// od 4.8: ponowny research zostawia dopiski, ustalenia z datą i ręczne notatki
t=nowy('Dom A');t.run("S.n.b_okna='stary research\\n\\n[15.12.2026] ustalenie';S.a.b_okna='dobry';S.s.b_okna={ts:'2026-12-01',src:'import'};przyjmijDopiski()");
t.ctx.window.AUDYT_WYNIKI={ts:'2026-12-27T10:00:00Z',klucz:{adres:'Dom A'},tekst:'`kw_hipoteka`\n- [x] ? — Nie sprawdzone\n> Notatka: nowe o hipotece\n\n`b_dach`\n> Notatka: nowe o dachu\n\n`b_okna`\n> Notatka: nowe o oknach\n'};
ok('ponowny research wchodzi',t.run('przyjmijWyniki(false)')&&/nowe o dachu/.test(t.run('S.n.b_dach')));
ok('ręczna notatka i dopisek zostają',/moja notatka/.test(t.run('S.n.b_dach'))&&/Dopisek/.test(t.run('S.n.b_dach'))&&/Brak hipotek/.test(t.run('S.n.kw_hipoteka')));
ok('odpowiedź z dopisku nie znika',t.run('S.a.kw_hipoteka')==='nie');
ok('zostaje tylko część z datą',/nowe o oknach\n\n\[15\.12\.2026\] ustalenie$/.test(t.run('S.n.b_okna'))&&!/stary research/.test(t.run('S.n.b_okna')));
ok('jest kopia sprzed wyników',!!t.store.audyt_kopia_wyniki);
// od 4.9: cena po rozmowach, plan rozmowy, braki z wykonawcą
t=nowy('Dom A');t.run("S.meta.cena='750000';S.meta.powDom='80';S.a.c_rcn='powyzej';S.a.b_kominek='nie';S.a.b_instalacje='czesc'");
t.ctx.window.AUDYT_DOPISKI=[{id:'t2',ts:'2026-12-26T20:00:00Z',klucz:{adres:'Dom A'},wpisy:[],neg:{cenaSprz:'680000',cenaSprzOpis:'mail'},meta:{rynekM2:'8500',rynekOpis:'jedna transakcja',cena:'1'}}];
ok('dopisek wypełnia puste pola ceny',t.run('przyjmijDopiski()')&&t.run('cenaTeraz()')===680000&&t.run('S.meta.rynekOpis')==='jedna transakcja'&&t.run('S.meta.cena')==='750000');
ok('po obniżce cena przestaje być wadą',t.run("flagsAll().some(f=>f.cid==='c_rcn'&&f.lv==='green')"));
ok('plan rozmowy bez zmyślonej kwoty',/zszedł już o 70.000 zł/.test(t.run('negPlan()'))&&/nie podawaj jeszcze nowej ceny/.test(t.run('negPlan()'))&&t.run('negSuma()')===0);
ok('braki: elektryk i kominiarz, z oceną',/Elektryk[^<]*: warto/.test(t.run("planSprawdzen(allChecks().filter(c=>c.type!=='info'),flagsAll())"))&&/Kominiarz/.test(t.run("planSprawdzen(allChecks().filter(c=>c.type!=='info'),flagsAll())")));
t.run("cofnijDopisek('t2')");ok('cofnięcie zdejmuje cenę i stawkę',t.run('cenaTeraz()')===750000&&!t.run('S.meta.rynekM2')&&!t.run('S.meta.rynekOpis'));
t=nowy('Dom A');t.run("S.meta.cena='750000';S.meta.powDom='80';S.meta.rynekM2='9000';S.neg={cenaSprz:'700000'}");
ok('własna cena i stawka zostają',!t.run('przyjmijDopiski()')||(t.run('cenaTeraz()')===700000&&t.run('S.meta.rynekM2')==='9000'&&!t.run('S.meta.rynekOpis')));
t=nowy('Dom A');t.run("S.meta.cena='800000';S.meta.powDom='80';S.meta.rynekM2='8000'");
ok('różnica wobec rynku wchodzi sama',t.run('negSuma()')===96000&&/Zacznij od/.test(t.run('negPlan()')));
console.log(err?err+' błędów':'dopiski.js: OK');process.exit(err?1:0);
