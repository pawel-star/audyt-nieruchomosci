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
console.log(err?err+' błędów':'dopiski.js: OK');process.exit(err?1:0);
