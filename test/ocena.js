// Test oceny ustaleń (od 4.6): co wchodzi do ceny, co do pisma i czy każda flaga ma rodzaj.
// Użycie: node test/ocena.js
const path=require('path'), {fresh}=require('./harness.js');
const INDEX=path.join(__dirname,'..','index.html');
let err=0; const ok=(n,c)=>{if(!c)err++;console.log((c?'ok     ':'BŁĄD   ')+n);};
const s=stan=>{const t=fresh(INDEX);t.run("S.tryb='pelny';S.meta.typ='dom';S.meta.cena='500000';S.meta.powDom='100';"+stan+';migruj();');return t;};
const rap=t=>{t.run('viewReport()');return t.els.view.innerHTML;};
/* każda flaga każdego pytania ma rodzaj i wagę, a klucze tabeli istnieją */
let t=fresh(INDEX);
ok('każda nie-zielona flaga ma rodzaj i wagę',t.run(`(()=>{let z=true;M.forEach(m=>m.checks.forEach(c=>{if(c.flag)(c.opts||[]).forEach(o=>{const f=c.flag(o[0]);if(!f||f.lv==='green')return;
  const g=ocena({...f,cid:c.id,kod:o[0]});if(!RODZAJE[g.r]||!WAGI[g.waga]||(g.lv==='red')!==(g.r==='stop')&&g.r!=='spr')z=z&&g.lv!=='red';});}));return z;})()`));
ok('klucze OCENY wskazują istniejące pytania i kody',t.run(`Object.keys(OCENY).filter(k=>{const [i,v]=k.split('|');const c=allChecksRaw().find(x=>x.id===i);return !c||(v&&!c.opts.some(o=>o[0]===v));}).join(',')`)==='');
/* podejrzenia i cechy nie wchodzą do ceny ani do pisma */
t=s("S.a={b_pokrycie:'blachodach',b_pozwolenie:'czesc',b_instalacje:'czesc',n_plany:'tak',p_mpzp:'nie'}");
let h=rap(t);
ok('same podejrzenia: suma 0, brak propozycji ceny',t.run('flagsAll().reduce((a,x)=>a+x.cmin+x.cmax,0)')===0&&!/Proponowana cena/.test(h)&&t.run('negSuma()')===0);
let pismo=h.slice(h.indexOf('id="letterBox"'));pismo=pismo.slice(0,pismo.indexOf('</blockquote>'));
ok('pismo prosi o dokumenty i nie wymienia inwestycji, planu ani kwot',/pozwolenie na budowę/.test(pismo)&&/protokół z pomiarów/.test(pismo)&&!/inwestycj|planu miejscowego|szacunek|\d zł/.test(pismo));
/* potwierdzona wada wchodzi */
t=s("S.a={b_dach:'zly',b_pokrycie:'blachodach'}");h=rap(t);
ok('dach do wymiany obniża cenę o dolną granicę',t.run('negSuma()')===35000&&/465\s?000/.test(h.replace(/&nbsp;|\u00a0|\u202f/g,' ')));
/* otulina */
t=s("S.a={s_natura:'rezerwat'};S.n={s_natura:'Park Krajobrazowy Puszcza Zielonka – otulina. Działka leży w otulinie.'}");
ok('zapisany audyt z otuliną parku krajobrazowego przestaje być blokadą',t.run('S.a.s_natura')==='otulina'&&t.run("flagsAll().every(f=>f.lv!=='red')"));
t=s("S.a={s_natura:'rezerwat'};S.n={s_natura:'Otulina parku narodowego, obok park krajobrazowy.'}");
ok('otulina parku narodowego zostaje przy ostrym kodzie',t.run('S.a.s_natura')==='rezerwat');
t=s("S.a={s_natura:'rezerwat'}");ok('rezerwat bez notatki zostaje',t.run("flagsAll()[0].r")==='stop');
ok('najnowszy dopisek wygrywa',(()=>{const x=s("S.n={b_dach:'stare\\n\\n[15.12.2026] nowe'}");return x.run("notatkaNowa('b_dach')")==='[15.12.2026] nowe';})());
console.log(err?err+' błędów':'ocena.js: OK');process.exit(err?1:0);
