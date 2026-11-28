#!/usr/bin/env node
/* research.js: research audytu w Claude Code zamiast wtyczki Chrome.
   Aplikacja (index.html, przycisk „Zleć research w Claude Code”) otwiera rozmowę w zakładce Code
   ze zleceniem w JSON. Ten skrypt:
     start <zlecenie.json>   zapisuje zlecenie, dzieli zadania na pakiety dla podagentów i pisze
                             dane/robocze/<run>/pakiet-N.md z pełnym poleceniem i formatem odpowiedzi
     zapisz <run> [--uwagi "…"]
                             scala dane/robocze/<run>/odpowiedz-*.md, sprawdza je parserem aplikacji,
                             liczy flagi i zapisuje dane/wyniki-widok.js (strona wczytuje go sama)
     pokaz <run>             stan pakietów i odpowiedzi
     lista                   wszystkie przebiegi
   Treść zadań, kody odpowiedzi i parser pochodzą z index.html (przez test/harness.js), więc format
   odpowiedzi jest ten sam, co przy wtyczce, i stare wklejki nadal działają.
   Dane leżą w dane/ (w .gitignore, repozytorium jest publiczne). */
'use strict';
const fs=require('fs'), path=require('path');
const {fresh}=require('./test/harness.js');
const ROOT=__dirname;
const INDEX=path.join(ROOT,'index.html');
const DANE=process.env.AUDYT_DANE||path.join(ROOT,'dane');   // AUDYT_DANE: inny katalog, używa go test
const ROBOCZE=path.join(DANE,'robocze'), WYNIKI=path.join(DANE,'wyniki');
const WIDOK=path.join(DANE,'wyniki-widok.js');
const SPRAWDZONE='27.11.2026';   // dzień, w którym usługi HTTP z listy niżej odpowiadały
const MAX_W_PAKIECIE=5;

const mk=d=>{if(!fs.existsSync(d))fs.mkdirSync(d,{recursive:true});};
const slug=s=>String(s||'').toLowerCase().replace(/[ąàáâ]/g,'a').replace(/[ćç]/g,'c').replace(/[ęèéê]/g,'e').replace(/ł/g,'l')
  .replace(/ń/g,'n').replace(/[óòô]/g,'o').replace(/ś/g,'s').replace(/[żź]/g,'z').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'nieruchomosc';
const strip=s=>String(s||'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&middot;/g,'·').replace(/[ \t]+\n/g,'\n').trim();
const czas=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes());};
const odm=(n,a,b,c)=>n===1?a:((n%10>=2&&n%10<=4&&(n%100<12||n%100>14))?b:c);

function wczytajZlecenie(arg){
  let txt=arg;
  if(fs.existsSync(arg))txt=fs.readFileSync(arg,'utf8');
  const i=txt.indexOf('{'), j=txt.lastIndexOf('}');
  if(i<0||j<0)throw new Error('Zlecenie nie zawiera JSON. Podaj plik ze zleceniem z aplikacji albo sam JSON.');
  const z=JSON.parse(txt.slice(i,j+1));
  if(!Array.isArray(z.pytania)||!z.pytania.length)throw new Error('Zlecenie nie ma listy pytań (pole pytania).');
  z.typ=z.typ==='mieszkanie'?'mieszkanie':'dom';
  z.tryb=z.tryb==='screening'?'screening':'pelny';
  z.dzialka=z.dzialka||{}; z.oferta=z.oferta||{}; z.odpowiedzi=z.odpowiedzi||{}; z.fakty=z.fakty||[];
  return z;
}
/* Aplikacja w node ze stanem ze zlecenia: te same funkcje liczą zadania, kody i flagi. */
function kontekst(z){
  const t=fresh(INDEX);
  const d=z.dzialka||{}, o=z.oferta||{};
  const parcel=(d.id||d.lat!=null)?{id:d.id||'',lat:d.lat!=null?d.lat:undefined,lon:d.lon!=null?d.lon:undefined,
    commune:d.gmina||'',county:d.powiat||'',region:d.obreb||'',area:d.pow||undefined}:null;
  t.run('S.meta.typ='+JSON.stringify(z.typ)+';S.tryb='+JSON.stringify(z.tryb)+';'
    +'Object.assign(S.meta,'+JSON.stringify({adres:z.adres||'',otodom:z.ogloszenie||'',dzialka:d.id||'',cena:o.cena||'',powDom:o.pow||'',
      powDzialka:o.powDzialka||'',rok:o.rok||'',rynekM2:o.rynekM2||''})+');'
    +'S.parcel='+JSON.stringify(parcel)+';Object.assign(S.a,'+JSON.stringify(z.odpowiedzi||{})+');'
    +'Object.keys(S.a).forEach(k=>mark(k,"prompt"));save();');
  return t;
}
function pytania(t,z){
  const ids=JSON.stringify(z.pytania);
  const lista=JSON.parse(t.run(`JSON.stringify(allChecksRaw().filter(c=>${ids}.indexOf(c.id)>=0).map(c=>({id:c.id,q:c.q,task:c.task||'',scr:c.scr||'',
    obs:!!c.obs,type:c.type,mid:c.mid,mname:(M.find(m=>m.id===c.mid)||{}).name||c.mid,kryt:isCrit(c),
    kody:c.opts?opisKodow(c.opts.filter(o=>o[0]!=='?')):'',odp:(S.a[c.id]&&S.a[c.id]!=='?')?S.a[c.id]:''})))`));
  const po={}; lista.forEach(c=>po[c.id]=c);
  return z.pytania.map(id=>po[id]).filter(Boolean);
}
const uzyjScr=(z,c)=>(z.tryb==='screening'&&c.scr)?c.scr:(c.task||c.scr);
const PRZEGLADARKA_RE=/isok|powodz|powódź|osuwisk|sopo|rejestr cen|ceny transakcyjn|rcn|e-mapa|geoportal powiatow|street view|zdjęcia|zdjecia|google maps/i;

function zrodlaHttp(z){
  const d=z.dzialka||{};
  const lat=d.lat!=null?+d.lat:null, lon=d.lon!=null?+d.lon:null;
  const f=n=>n.toFixed(6);
  const bb=(r)=>lat!=null?`${f(lat-r)},${f(lon-r)},${f(lat+r)},${f(lon+r)}`:'<lat-r>,<lon-r>,<lat+r>,<lon+r>';
  const xy=lat!=null?`${f(lon)},${f(lat)}`:'<lon>,<lat>';
  const gfi=(host,layers,fmt,r)=>`${host}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=${layers}&QUERY_LAYERS=${layers}&INFO_FORMAT=${fmt}&CRS=EPSG:4326&BBOX=${bb(r)}&WIDTH=101&HEIGHT=101&I=50&J=50&STYLES=&FORMAT=image/png`;
  const gdos='GDOS:ParkiNarodowe,GDOS:Rezerwaty,GDOS:ParkiKrajobrazowe,GDOS:ObszaryChronionegoKrajobrazu,GDOS:ObszarySpecjalnejOchrony,GDOS:SpecjalneObszaryOchrony,GDOS:UzytkiEkologiczne,GDOS:ZespolyPrzyrodniczoKrajobrazowe';
  return `## Źródła przez HTTP (odpowiadały ${SPRAWDZONE}; adresy podstawione pod tę nieruchomość)
Wywołuj je przez curl w Bash (\`curl -sL -m 40 "<adres>"\`). Odpowiedź czytaj jako tekst. Gdy usługa nie odpowiada, spróbuj raz jeszcze, potem zanotuj i idź dalej.
${lat==null?'Współrzędnych nie ma w zleceniu: najpierw ustal je z adresu (Nominatim) albo z identyfikatora działki (ULDK, pole geom_wkt), a potem podstaw w adresach niżej.\n':''}
1. **Działka (ULDK, GUGiK).** Po identyfikatorze: \`https://uldk.gugik.gov.pl/?request=GetParcelById&id=${encodeURIComponent(d.id||'<ID>')}&result=id,teryt,commune,county,voivodeship,region,parcel,geom_wkt\`
   Po współrzędnych: \`https://uldk.gugik.gov.pl/?request=GetParcelByXY&xy=${xy},4326&result=id,teryt,commune,county,voivodeship,region,parcel,geom_wkt\`
   Pierwszy wiersz 0 = sukces, dalej pola rozdzielone \`|\`. Geometria w EPSG:2180, środek działki policz z wierzchołków.
2. **Ewidencja gruntów (KIEG), użytek i grupa rejestrowa:** \`${gfi('https://integracja.gugik.gov.pl/cgi-bin/KrajowaIntegracjaEwidencjiGruntow','dzialki,budynki','text/html',0.0005)}\`
   Zwraca tabelę HTML. Pola „Oznaczenie użytku” i „Grupa rejestrowa” bywają puste także w powiatach, które mają dane: to norma, nie awaria. Wtedy napisz, że ewidencja przez usługę nie podaje użytku.
3. **Plan miejscowy (KIPPZP):** \`${gfi('https://mapy.geoportal.gov.pl/wss/ext/KrajowaIntegracjaMiejscowychPlanowZagospodarowaniaPrzestrzennego','plany,raster,wektor-str,wektor-lzb,wektor-pow,wektor-lin,wektor-pkt,granice','text/html',0.0005)}\`
   Odpowiedź „brak serwisu dla wskazanego obszaru” znaczy, że gmina nie podpięła planów do integracji, a nie że planu nie ma. Wtedy: BIP gminy (uchwały MPZP, curl albo WebFetch), geoportal gminy lub powiatu (zwykle <powiat>.e-mapa.net, przez przeglądarkę).
4. **Formy ochrony przyrody (GDOŚ):** \`${gfi('https://sdi.gdos.gov.pl/wms',gdos,'text/plain',0.001)}\`
   Pusta lista wyników = punkt poza formami ochrony. Otuliny też wychodzą (np. „Park Krajobrazowy … - otulina”), rozróżnij je w notatce. Przy większym promieniu (0,01°) zobaczysz sąsiedztwo.
5. **Osuwiska (SOPO, PGI):** \`https://cbdgmapa.pgi.gov.pl/arcgis/rest/services/geozagrozenia/sopo_obszary/MapServer/identify?geometry=${xy}&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=5&mapExtent=${lat!=null?`${f(lon-0.01)},${f(lat-0.01)},${f(lon+0.01)},${f(lat+0.01)}`:'<lon-0.01>,<lat-0.01>,<lon+0.01>,<lat+0.01>'}&imageDisplay=400,400,96&returnGeometry=false&f=json\`
   \`{"results":[]}\` = w tym punkcie nie ma osuwiska ani terenu zagrożonego. Sprawdź też tolerance=50 dla otoczenia. Pustą odpowiedź sprawdzono na terenie bez osuwisk; wynik dodatni nie był testowany, więc gdy coś wyjdzie, przepisz pola do notatki w całości.
6. **Powódź (ISOK):** usługi HTTP nie udało się potwierdzić. Użyj przeglądarki: https://wody.isok.gov.pl/imap_isok/?gpmap=gpMZP (mapy zagrożenia powodziowego 10%, 1%, 0,2%). Tylko odczyt.
7. **Otoczenie z OpenStreetMap (Overpass):** POST na \`https://overpass-api.de/api/interpreter\` z nagłówkiem \`-A "audyt-nieruchomosci/1.0"\` (bez User-Agent odpowiada 406) i \`--data-urlencode 'data=[out:json][timeout:25];(node(around:3000,${lat!=null?f(lat):'<lat>'},${lat!=null?f(lon):'<lon>'})[landuse];way(around:3000,${lat!=null?f(lat):'<lat>'},${lat!=null?f(lon):'<lon>'})[highway~"motorway|trunk|primary"];);out center 50;'\`. Serwer bywa przeciążony (502): odczekaj i ponów raz.
8. **Adres na współrzędne (Nominatim):** \`https://nominatim.openstreetmap.org/search?q=<adres>&format=json&limit=3\` z nagłówkiem User-Agent jak wyżej.
9. **Ogłoszenie:** \`curl -sL -m 40 -A "Mozilla/5.0" "<link>"\`. Otodom oddaje stronę z danymi w JSON (\`__NEXT_DATA__\`): cena, metraż, rok, piętro, forma własności, opis. OLX odrzuca zwykłe zapytania, Facebook wymaga logowania: wtedy przeglądarka, a gdy i ona nie pomoże, napisz to w notatce.
10. **Ceny transakcyjne (Rejestr Cen Nieruchomości):** tylko przez przeglądarkę, w geoportalu (mapy.geoportal.gov.pl, warstwa Rejestr Cen Nieruchomości) albo w geoportalu powiatu. Gdy nie da się ich odczytać, podaj ceny ofertowe z portali i zaznacz wprost, że to oferty, nie transakcje.
11. **BIP gminy, zarządy dróg, GDDKiA, strony wspólnot i spółdzielni:** WebFetch albo curl. Szukaj w Google tylko przez WebSearch, nie przez przeglądarkę.
12. **Zdjęcia elewacji, Street View, geoportale powiatowe, hydroportal:** wbudowana przeglądarka (Claude Browser), tylko odczyt. Pracuj w niej po jednej stronie naraz i zamykaj zakładki po sobie, bo inne pakiety mogą korzystać z tej samej przeglądarki.`;
}
function zasady(plikOdp){
  return `## Zasady
- Pracujesz w Claude Code jako podagent: masz Bash (curl), WebFetch, WebSearch i wbudowaną przeglądarkę. Najpierw HTTP z listy niżej, przeglądarka dopiero tam, gdzie usługa nie ma HTTP. Wszystko to wyłącznie odczyt: niczego nie zapisujesz w serwisach, nie logujesz się, nie wysyłasz formularzy. Banner z cookies albo regulaminem, który zasłania mapę, możesz zamknąć.
- Wykonaj wszystkie zadania jednym ciągiem, bez pytań po drodze. Jeśli coś nie działa po dwóch próbach, zanotuj i przejdź dalej.
- Nie zgaduj i nie uzupełniaj z wiedzy ogólnej. Kod odpowiedzi wybieraj tylko wtedy, gdy źródło to potwierdza; kod wybieraj po opisie za znakiem =, nie po nazwie kodu. Gdy danych nie ma albo pole jest puste, napisz to w notatce i nie wstawiaj wiersza z [x].
- W notatce podaj: co ustaliłeś, z jakiego źródła (adres usługi albo strony) i z jaką datą publikacji danych, jeśli serwis ją podaje.
- Wszystkie zadania dotyczą tej samej nieruchomości z kontekstu. Jeśli po drodze ustalisz, że ogłoszenie dotyczy innej działki niż w kontekście, napisz to w każdym bloku, którego to dotyczy.
- Odpowiadaj po polsku. Odpowiedź zapisz do pliku \`${plikOdp}\` (narzędzie Write), dokładnie w formacie z sekcji „Format odpowiedzi”, nic poza blokami. Zadania, których nie udało się skończyć, wypisz na końcu pliku pod nagłówkiem „## Do dokończenia”. To samo zwróć jako wynik.`;
}
function naglowekKontekstu(z,nr,ile,nazwa){
  const d=z.dzialka||{};
  let t=`# Pakiet ${nr} z ${ile}: ${nazwa}\n\nAudyt nieruchomości (${z.tryb==='screening'?'szybki screening':'pełny audyt'}), ${z.typ==='mieszkanie'?'mieszkanie w bloku':'dom z działką'}.\n\n## Kontekst\n`;
  t+=`- Adres: ${z.adres||'(nie podany, ustal z ogłoszenia)'}\n`;
  t+=`- Ogłoszenie: ${z.ogloszenie||'(brak linku)'}\n`;
  t+=`- Działka: ${d.id||'(identyfikator nieustalony)'}${d.lat!=null?`, współrzędne ${(+d.lat).toFixed(6)}, ${(+d.lon).toFixed(6)} (WGS84)`:''}${d.gmina?`, gmina ${d.gmina}`:''}${d.powiat?`, ${d.powiat}`:''}${d.obreb?`, obręb ${d.obreb}`:''}\n`;
  if(z.fakty.length)t+='\nCo już ustalone w audycie:\n'+z.fakty.map(x=>'- '+x).join('\n')+'\n';
  return t;
}
function formatOdpowiedzi(cs){
  let t=`## Format odpowiedzi\nDla każdego zadania dokładnie taki blok (nagłówek przepisz co do znaku, razem z kodem w apostrofach, bo po nim aplikacja rozpoznaje pytanie):\n\n`;
  cs.forEach(c=>{
    t+=`### ${c.q}  \`${c.id}\`\n`;
    if(c.obs)t+=`> notatka: ustalenie, źródło, data\n   bez wiersza [x]: ten punkt rozstrzyga człowiek na miejscu, ty zbierasz materiał\n`;
    else if(c.type==='text')t+=`- odpowiedź: wartość\n> notatka: ustalenie, źródło\n`;
    else t+=`- [x] KOD — OPIS\n> notatka: ustalenie, źródło, data\n   kody: ${c.kody}\n`;
    t+='\n';
  });
  t+=`Gdzie KOD to jedna z wartości wypisanych pod pytaniem. Jeśli czegoś nie ustalisz, pomiń wiersz z [x] i zostaw samą notatkę z wyjaśnieniem, czego zabrakło.\n`;
  return t;
}
function blokOgloszenia(z){
  const d=z.dzialka||{};
  const mieszk=z.typ==='mieszkanie';
  return `### Zadanie 0: ogłoszenie i działka
${z.ogloszenie?`Pobierz ogłoszenie ${z.ogloszenie} i przeczytaj cały opis, parametry i podpisy zdjęć. Wypisz cenę, powierzchnię użytkową ${mieszk?'mieszkania':'domu'}, ${mieszk?'piętro, opłaty miesięczne':'powierzchnię działki'}, rok budowy, adres albo lokalizację, a jeśli są podane, także numer działki i numer księgi wieczystej. Zapamiętaj opis, bo kolejne zadania się do niego odwołują.`
  :'Linku do ogłoszenia nie ma. Pomiń odczyt ogłoszenia i pracuj na danych z kontekstu.'}
${d.id?`Identyfikator działki jest znany: ${d.id}. Potwierdź go w ULDK i wszystkie zadania wykonuj dla tej działki.`
  :`Ustal identyfikator działki: z adresu przez Nominatim na współrzędne, potem ULDK po współrzędnych. Ogłoszenia często podają tylko ulicę albo miejscowość: wtedy porównaj zdjęcia z ogłoszenia z ortofotomapą (przeglądarka, geoportal) i w bloku z danymi napisz, jak pewne jest dopasowanie.`}

Format tego bloku (pomiń wiersz, którego wartości nie ustaliłeś):

### Dane z ogłoszenia  \`ogl\`
- cena: kwota w złotych, same cyfry
- pow_dom: powierzchnia użytkowa ${mieszk?'mieszkania':'domu'} w m²
${mieszk?'':'- pow_dzialka: powierzchnia działki w m²\n'}- rok: rok budowy
- adres: adres albo lokalizacja z ogłoszenia
- dzialka: identyfikator działki
- dopasowanie: jak pewne jest dopasowanie działki do ogłoszenia (pewne, prawdopodobne, niepewne) i dlaczego

`;
}
function pakiety(z,cs){
  const out=[];
  const grupy=[]; let ost=null;
  cs.forEach(c=>{ if(!ost||ost.mid!==c.mid||ost.cs.length>=MAX_W_PAKIECIE){ost={mid:c.mid,mname:c.mname,cs:[]};grupy.push(ost);} ost.cs.push(c); });
  /* małe sekcje sklejam, żeby nie puszczać podagenta do jednego pytania */
  const scalone=[];
  grupy.forEach(g=>{const p=scalone[scalone.length-1];
    if(p&&p.cs.length+g.cs.length<=MAX_W_PAKIECIE){p.cs=p.cs.concat(g.cs);p.nazwy.push(g.mname);}
    else scalone.push({cs:g.cs.slice(),nazwy:[g.mname]});});
  scalone.forEach(p=>out.push({nazwa:p.nazwy.filter((x,i,a)=>a.indexOf(x)===i).join(' + '),cs:p.cs,
    przegladarka:p.cs.some(c=>PRZEGLADARKA_RE.test(uzyjScr(z,c)))}));
  return out;
}
function start(arg){
  const z=wczytajZlecenie(arg);
  const t=kontekst(z);
  const cs=pytania(t,z);
  if(!cs.length)throw new Error('Żadne pytanie ze zlecenia nie istnieje w aplikacji. Zlecenie z innej wersji?');
  const brak=z.pytania.filter(id=>!cs.some(c=>c.id===id));
  const run=czas()+'-'+slug(z.adres||z.dzialka.id||z.ogloszenie);
  const dir=path.join(ROBOCZE,run); mk(dir);
  fs.writeFileSync(path.join(dir,'zlecenie.json'),JSON.stringify(z,null,1));
  const pk=pakiety(z,cs);
  const zOgl=z.tryb==='screening'||!z.dzialka.id;
  if(zOgl)pk.unshift({nazwa:'Ogłoszenie i działka',cs:[],ogl:true,przegladarka:!z.dzialka.id});
  const zrodla=zrodlaHttp(z);
  const plan=[];
  pk.forEach((p,i)=>{
    const nr=i+1, plik=path.join(dir,`pakiet-${nr}.md`), odp=path.join(dir,`odpowiedz-${nr}.md`);
    let md=naglowekKontekstu(z,nr,pk.length,p.nazwa);
    if(Object.keys(z.odpowiedzi).length&&p.cs.some(c=>c.odp))md+='\nNa te pytania audyt ma już odpowiedź, zweryfikuj ją i popraw, jeśli źródła mówią co innego:\n'
      +p.cs.filter(c=>c.odp).map(c=>`- ${c.id}: ${c.odp}`).join('\n')+'\n';
    md+='\n'+zasady(odp)+'\n\n'+zrodla+'\n\n## Zadania\n';
    if(p.ogl)md+=blokOgloszenia(z);
    p.cs.forEach((c,k)=>{md+=`\n### Zadanie ${k+1}${c.kryt?' (KRYTYCZNE)':''}: ${c.q}  \`${c.id}\`\n${uzyjScr(z,c)}\n`;});
    if(p.cs.length)md+='\n'+formatOdpowiedzi(p.cs);
    else md+='\n## Format odpowiedzi\nTylko blok `ogl` opisany wyżej. Nagłówek przepisz co do znaku.\n';
    fs.writeFileSync(plik,md);
    plan.push({nr,nazwa:p.nazwa,plik,odp,zadania:p.cs.length+(p.ogl?1:0),przegladarka:p.przegladarka,ids:p.cs.map(c=>c.id)});
  });
  fs.writeFileSync(path.join(dir,'plan.json'),JSON.stringify(plan,null,1));
  console.log(`RUN: ${run}\nFOLDER: ${dir}\nNieruchomość: ${z.adres||'(bez adresu)'}${z.dzialka.id?' · działka '+z.dzialka.id:''} · ${z.typ==='mieszkanie'?'mieszkanie':'dom'} · ${z.tryb} · zakres: ${z.zakres||'?'}`);
  console.log(`Zadań: ${cs.length}${brak.length?' (pominięte, nieznane w tej wersji aplikacji: '+brak.join(', ')+')':''}, pakietów: ${plan.length}\n`);
  plan.forEach(p=>console.log(`PAKIET ${p.nr}: ${p.nazwa} (${p.zadania} ${odm(p.zadania,'zadanie','zadania','zadań')}${p.przegladarka?', może wymagać przeglądarki':''})\n  zlecenie:  ${p.plik}\n  odpowiedź: ${p.odp}`));
  console.log(`\nDla każdego pakietu uruchom podagenta (general-purpose) z poleceniem:\n  „Przeczytaj w całości plik <zlecenie> i wykonaj wszystkie zadania z sekcji Zadania. Odpowiedź zapisz do pliku <odpowiedź> dokładnie w formacie z sekcji Format odpowiedzi. Nie pytaj o nic, nie zatrzymuj się, niczego nie zmieniaj w serwisach.”\nPakiety bez przeglądarki puszczaj równolegle, te z przeglądarką najwyżej dwa naraz. Potem: node research.js zapisz ${run}`);
}
function katalogRun(run){
  const dir=path.join(ROBOCZE,run);
  if(!fs.existsSync(dir))throw new Error('Nie ma przebiegu '+run+'. Lista: node research.js lista');
  return dir;
}
function zapisz(run,uwagi){
  const dir=katalogRun(run);
  const z=JSON.parse(fs.readFileSync(path.join(dir,'zlecenie.json'),'utf8'));
  const plan=fs.existsSync(path.join(dir,'plan.json'))?JSON.parse(fs.readFileSync(path.join(dir,'plan.json'),'utf8')):[];
  const pliki=fs.readdirSync(dir).filter(f=>/^odpowiedz-\d+\.md$/.test(f)).sort((a,b)=>(+a.match(/\d+/)[0])-(+b.match(/\d+/)[0]));
  if(!pliki.length)throw new Error('Brak plików odpowiedz-N.md w '+dir);
  const brakujace=plan.filter(p=>!pliki.includes(path.basename(p.odp))).map(p=>p.nr);
  const tekst=pliki.map(f=>fs.readFileSync(path.join(dir,f),'utf8').replace(/^﻿/,'').trim()).join('\n\n');
  const t=kontekst(z);
  const przed=JSON.parse(t.run('JSON.stringify({a:S.a,n:S.n})'));
  const r=JSON.parse(t.run('(()=>{const r=wczytajOdpowiedz('+JSON.stringify(tekst)+');const A=r.A,og=r.og;'
    +'return JSON.stringify({n:A.n,notes:A.notes,skipped:A.skipped,uwagi:importUwagi(A,true),pola:og.pola,dzialka:og.dzialka||"",dopasowanie:og.dopasowanie||"",'
    +'komentarz:og.komentarz||"",ogl:og.ogl,uwagiOgl:og.uwagi,koncowka:(S.imp&&S.imp.tekst)||""});})()'));
  /* nagłówki ###, których parser nie rozpoznał: literówka w kodzie albo własny nagłówek podagenta */
  const nieznane=tekst.split(/\r?\n/).filter(l=>/^\s*#{3,6}\s/.test(l)&&!/do dokończenia/i.test(l))
    .filter(l=>!t.run('!!(znajdzKod('+JSON.stringify(l)+')||kodSpecjalny('+JSON.stringify(l)+'))'));
  const po=JSON.parse(t.run('JSON.stringify({a:S.a,n:S.n})'));
  const zmienione=z.pytania.filter(id=>po.a[id]!==przed.a[id]||po.n[id]!==przed.n[id]);
  const bezOdp=z.pytania.filter(id=>!(id in po.a)&&!(id in po.n));
  const flagi=JSON.parse(t.run('JSON.stringify(flagsAll().filter(f=>f.lv!=="green").map(f=>({lv:f.lv,t:f.t,m:f.mname,cid:f.cid,cmin:f.cmin,cmax:f.cmax})))'));
  const red=flagi.filter(f=>f.lv==='red'), yel=flagi.filter(f=>f.lv==='yellow');
  let werdykt=null;
  if(z.tryb==='screening')werdykt=JSON.parse(t.run('(()=>{const w=werdyktScreening();return JSON.stringify({naglowek:w.naglowek,opis:w.opis,cena:w.cena,spr:w.spr,ile:w.cs.length,krytOtw:w.krytOtw.map(c=>c.q)});})()'));
  const pods=[`${r.n} ${odm(r.n,'odpowiedź','odpowiedzi','odpowiedzi')} i ${r.notes} ${odm(r.notes,'notatka','notatki','notatek')} z ${z.pytania.length} ${odm(z.pytania.length,'zadania','zadań','zadań')}`
    +(bezOdp.length?`, bez wyniku: ${bezOdp.length}`:'')+'.',
    red.length?`Czerwone: ${red.map(f=>f.t).join('; ')}.`:'Bez czerwonych flag w tym zakresie.',
    yel.length?`Żółte: ${yel.map(f=>f.t).join('; ')}.`:'',
    werdykt?`Werdykt wstępny: ${werdykt.naglowek}.`:'',
    brakujace.length?`Pakiety bez odpowiedzi: ${brakujace.join(', ')}.`:'',
    uwagi||''].filter(Boolean).join(' ');
  mk(WYNIKI);
  const wynik={ts:new Date().toISOString(),run,zakres:z.zakres||'',typ:z.typ,tryb:z.tryb,
    klucz:{adres:z.adres||'',ogloszenie:z.ogloszenie||'',dzialka:z.dzialka.id||''},tekst,podsumowanie:pods};
  fs.writeFileSync(path.join(WYNIKI,run+'.md'),tekst);
  fs.writeFileSync(WIDOK,'/* zapisane przez research.js, nie edytuj ręcznie */\nwindow.AUDYT_FOLDER='+JSON.stringify(ROOT)+';\nwindow.AUDYT_WYNIKI='+JSON.stringify(wynik)+';\n');
  console.log(`ZAPISANE: ${WIDOK}\nKopia: ${path.join(WYNIKI,run+'.md')}\n`);
  console.log(`Wczytano ${r.n} ${odm(r.n,'odpowiedź','odpowiedzi','odpowiedzi')}, ${r.notes} ${odm(r.notes,'notatkę','notatki','notatek')}${r.skipped?', pominięto '+r.skipped+' nierozpoznanych wartości':''}. Zmienione pytania: ${zmienione.length} z ${z.pytania.length}.`);
  if(r.pola.length)console.log('Z ogłoszenia: '+r.pola.join(', ')+(r.dzialka?'; działka '+r.dzialka:'')+(r.dopasowanie?'; dopasowanie: '+r.dopasowanie:''));
  if(r.uwagiOgl&&r.uwagiOgl.length)console.log('UWAGA: '+r.uwagiOgl.join(' | '));
  const uw=strip(r.uwagi); if(uw)console.log('Uwagi importu: '+uw);
  if(nieznane.length)console.log('NIEROZPOZNANE NAGŁÓWKI (nie weszły do audytu):\n  '+nieznane.join('\n  '));
  if(bezOdp.length)console.log('BEZ WYNIKU: '+bezOdp.join(', '));
  if(brakujace.length)console.log('PAKIETY BEZ PLIKU ODPOWIEDZI: '+brakujace.join(', '));
  if(r.koncowka)console.log('Poza blokami (do dokończenia, pytania): '+r.koncowka.replace(/\s+/g,' ').slice(0,600));
  console.log('\nFLAGI: '+red.length+' czerwonych, '+yel.length+' żółtych');
  red.forEach(f=>console.log('  ● '+f.t+' ['+f.m+', '+f.cid+']'));
  yel.forEach(f=>console.log('  ▲ '+f.t+' ['+f.m+', '+f.cid+']'+(f.cmin||f.cmax?' '+f.cmin+'–'+f.cmax+' zł':'')));
  if(werdykt){console.log(`\nWERDYKT WSTĘPNY: ${werdykt.naglowek}. ${werdykt.opis}\nCena: ${werdykt.cena}\nSprawdzone ${werdykt.spr} z ${werdykt.ile} punktów screeningu.`);
    if(werdykt.krytOtw.length)console.log('Krytyczne otwarte: '+werdykt.krytOtw.join(' · '));}
  if(r.komentarz)console.log('\nPodsumowanie researchu: '+r.komentarz);
  console.log('\nStrona audytu wczyta ten plik sama przy następnym otwarciu z dysku (odśwież index.html).');
}
/* Sam folder projektu dla strony otwartej z lokalnego serwera (http://127.0.0.1), zanim powstanie
   pierwszy plik wyników. Z file:// strona zna folder ze ścieżki, z http nie. Istniejącego pliku nie ruszam. */
function folder(){
  mk(DANE);
  if(fs.existsSync(WIDOK)){console.log('Plik jest, nie ruszam: '+WIDOK);return;}
  fs.writeFileSync(WIDOK,'/* zapisane przez research.js, nie edytuj ręcznie */\nwindow.AUDYT_FOLDER='+JSON.stringify(ROOT)+';\n');
  console.log('ZAPISANE: '+WIDOK+' (sam folder projektu, bez wyników)');
}
function pokaz(run){
  const dir=katalogRun(run);
  const z=JSON.parse(fs.readFileSync(path.join(dir,'zlecenie.json'),'utf8'));
  const plan=JSON.parse(fs.readFileSync(path.join(dir,'plan.json'),'utf8'));
  console.log(`${run}: ${z.adres||'(bez adresu)'} · ${z.typ} · ${z.tryb} · zakres ${z.zakres||'?'} · ${z.pytania.length} zadań`);
  plan.forEach(p=>console.log(`  pakiet ${p.nr} ${fs.existsSync(p.odp)?'[odpowiedź jest]':'[czeka]'} ${p.nazwa}: ${p.ids.join(', ')||'ogl'}`));
}
function lista(){
  if(!fs.existsSync(ROBOCZE)){console.log('Brak przebiegów.');return;}
  fs.readdirSync(ROBOCZE).sort().forEach(run=>{
    const f=path.join(ROBOCZE,run,'zlecenie.json'); if(!fs.existsSync(f))return;
    const z=JSON.parse(fs.readFileSync(f,'utf8'));
    const odp=fs.readdirSync(path.join(ROBOCZE,run)).filter(x=>/^odpowiedz-/.test(x)).length;
    console.log(`${run}  ${z.adres||z.dzialka.id||'?'}  ${z.typ}/${z.tryb}/${z.zakres||'?'}  zadań ${z.pytania.length}, odpowiedzi ${odp}${fs.existsSync(path.join(WYNIKI,run+'.md'))?', zapisane':''}`);
  });
}
function main(){
  const [cmd,...a]=process.argv.slice(2);
  try{
    if(cmd==='start'){if(!a[0])throw new Error('Podaj plik ze zleceniem.');start(a[0]);}
    else if(cmd==='zapisz'){if(!a[0])throw new Error('Podaj nazwę przebiegu (RUN).');const i=a.indexOf('--uwagi');zapisz(a[0],i>=0?a[i+1]:'');}
    else if(cmd==='pokaz'){if(!a[0])throw new Error('Podaj nazwę przebiegu.');pokaz(a[0]);}
    else if(cmd==='lista')lista();
    else if(cmd==='folder')folder();
    else{console.log('Użycie: node research.js start <zlecenie.json> | zapisz <run> [--uwagi "…"] | pokaz <run> | lista | folder');process.exit(cmd?1:0);}
  }catch(e){console.error('BŁĄD: '+e.message);process.exit(1);}
}
if(require.main===module)main();
module.exports={wczytajZlecenie,kontekst,pytania,pakiety,start,zapisz};
