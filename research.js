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
     model <id działki>      pobiera model pokrycia terenu (NMPT, NMT) do dane/modele/; `start` i `zapisz` robią to same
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
const MODELE=path.join(DANE,'modele');
const ILE_WYNIKOW=12;             // ile poprzednich wyników trzyma plik dla strony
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
    commune:d.gmina||'',county:d.powiat||'',region:d.obreb||'',area:d.pow||undefined,wkt:d.wkt||null}:null;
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
// Ceny transakcyjne (RCN) idą przez WFS od 4.1, a powódź przez usługę Hydroportalu od 4.5, więc nie oznaczają pakietu jako przeglądarkowego.
// Od 4.4: wyszukiwarka RWDZ GUNB i rejestr PRTR nie mają potwierdzonej usługi HTTP, więc też idą przez przeglądarkę.
const PRZEGLADARKA_RE=/osuwisk|sopo|e-mapa|geoportal powiatow|street view|zdjęcia|zdjecia|google maps|gunb|prtr/i;

function zrodlaHttp(z){
  const d=z.dzialka||{};
  const lat=d.lat!=null?+d.lat:null, lon=d.lon!=null?+d.lon:null;
  const f=n=>n.toFixed(6);
  const bb=(r)=>lat!=null?`${f(lat-r)},${f(lon-r)},${f(lat+r)},${f(lon+r)}`:'<lat-r>,<lon-r>,<lat+r>,<lon+r>';
  const xy=lat!=null?`${f(lon)},${f(lat)}`:'<lon>,<lat>';
  const bbWfs=(r)=>(lat!=null?`${f(lat-r)},${f(lon-r*1.6)},${f(lat+r)},${f(lon+r*1.6)}`:'<lat-r>,<lon-r>,<lat+r>,<lon+r>')+',urn:ogc:def:crs:EPSG::4326';
  const gfi=(host,layers,fmt,r)=>`${host}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=${layers}&QUERY_LAYERS=${layers}&INFO_FORMAT=${fmt}&CRS=EPSG:4326&BBOX=${bb(r)}&WIDTH=101&HEIGHT=101&I=50&J=50&STYLES=&FORMAT=image/png`;
  const halas='DF4_8_AggRoad2017Lden:PL_a_AggRoad2017_Lden_polygon,DF4_8_AggRoad2017Lnight:PL_a_AggRoad2017_Lnight_Polygon,DF4_8_AggRail2017Lden:PL_a_AggRail2017_Lden_Polygon,DF4_8_AggRail2017Lnight:PL_a_AggRail2017_Lnight_Polygon,DF4_8_AggAir2017Lden:PL_a_Aggair2017_Lden,DF4_8_AggInd2017Lden:PL_a_AggInd2017_Lden_Polygon,DF4_8_MRoad2017Lden:PL_a_Mroad_Lden,DF4_8_MRoad2017Lnight:PL_a_Mroad_Lnight,DF4_8_MRail2017Lden:PL_a_Mrail_2017_Lden,DF4_8_Mair2017:PL_a_Mair_Maps2017_Lden';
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
6. **Powódź (Hydroportal ISOK), bez przeglądarki:** \`https://wody.isok.gov.pl/gprest/services/KZGW/MZP20_MapaOrientacyjna/MapServer/identify?geometry=${xy}&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=1&mapExtent=${lat!=null?`${f(lon-0.005)},${f(lat-0.005)},${f(lon+0.005)},${f(lat+0.005)}`:'<lon-0.005>,<lat-0.005>,<lon+0.005>,<lat+0.005>'}&imageDisplay=800,800,96&returnGeometry=false&f=json\`
   Pole \`layerId\`: 3 = rzeki 10% (raz na 10 lat), 4 = rzeki 1%, 5 = rzeki 0,2%, 0 i 1 = morze 1% i 0,2%, 2, 6 i 7 = zalanie po zniszczeniu wału albo budowli piętrzącej. \`{"results":[]}\` = punkt poza strefami. Sprawdzone 26.12.2026: łąka nad Wartą w Poznaniu i Wisła w Warszawie dają strefy, Rakownia pusty wynik. Mapy obejmują wybrane rzeki, więc napisz w notatce, że o podtopienia warto zapytać sąsiadów. Przeglądarka (https://wody.isok.gov.pl/imap_kzgw/?gpmap=gpMZP) tylko wtedy, gdy usługa nie odpowiada.
7. **Otoczenie z OpenStreetMap (Overpass):** POST na \`https://overpass-api.de/api/interpreter\` z nagłówkiem \`-A "audyt-nieruchomosci/1.0"\` (bez User-Agent odpowiada 406) i \`--data-urlencode 'data=[out:json][timeout:25];(node(around:3000,${lat!=null?f(lat):'<lat>'},${lat!=null?f(lon):'<lon>'})[landuse];way(around:3000,${lat!=null?f(lat):'<lat>'},${lat!=null?f(lon):'<lon>'})[highway~"motorway|trunk|primary"];);out center 50;'\`. Serwer bywa przeciążony (502): odczekaj i ponów raz.
8. **Adres na współrzędne (Nominatim):** \`https://nominatim.openstreetmap.org/search?q=<adres>&format=json&limit=3\` z nagłówkiem User-Agent jak wyżej.
9. **Ogłoszenie:** \`curl -sL -m 40 -A "Mozilla/5.0" "<link>"\`. Otodom oddaje stronę z danymi w JSON (\`__NEXT_DATA__\`): cena, metraż, rok, piętro, forma własności, opis. OLX odrzuca zwykłe zapytania, Facebook wymaga logowania: wtedy przeglądarka, a gdy i ona nie pomoże, napisz to w notatce.
10. **Ceny transakcyjne (Rejestr Cen Nieruchomości, WFS GUGiK), bez przeglądarki.** Zadanie o cenach transakcyjnych wykonaj tą usługą zamiast klikać w mapę geoportalu. Lokale (segmenty i mieszkania sprzedane jako lokal z udziałem w gruncie): \`https://mapy.geoportal.gov.pl/wss/service/rcn?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:lokale&COUNT=500&BBOX=${bbWfs(0.01)}\`
   Domy: to samo z \`TYPENAMES=ms:budynki\`, działki niezabudowane: \`ms:dzialki\`. W BBOX najpierw szerokość, potem długość, z dopiskiem \`urn:ogc:def:crs:EPSG::4326\`, inaczej wynik jest pusty. Odpowiedź to GML (XML), punkty w EPSG:2180. Pola: \`DOK_DATA\` (data aktu), \`TRAN_CENA_BRUTTO\`, \`TRAN_RODZAJ_TRANS\` (bierz \`wolnyRynek\`), \`TRAN_RODZAJ_RYNKU\`, \`LOK_POW_UZYT\` / \`BUD_POW_UZYT\`, \`NIER_POW_GRUNTU\`, \`NIER_PRAWO\`, \`LOK_ADRES\` / \`BUD_ADRES\`, \`LOK_FUNKCJA\`. Odległość od działki policz z punktu (środek działki z ULDK jest w tym samym układzie). Gdy wyniku jest mało, poszerz BBOX; gdy wraca równo 500 (limit COUNT), zawęź BBOX albo pobierz kolejną stronę z \`STARTINDEX=500\` (adres jest też w atrybucie \`next\` odpowiedzi). Przeglądarka (geoportal krajowy albo powiatu) tylko wtedy, gdy usługa nie odpowiada; gdy i ona zawiedzie, podaj ceny ofertowe z portali i zaznacz wprost, że to oferty, nie transakcje.
11. **BIP gminy, zarządy dróg, GDDKiA, strony wspólnot i spółdzielni:** WebFetch albo curl. Szukaj w Google tylko przez WebSearch, nie przez przeglądarkę.
12. **Zdjęcia elewacji, Street View, geoportale powiatowe:** wbudowana przeglądarka (Claude Browser), tylko odczyt. Pracuj w niej po jednej stronie naraz i zamykaj zakładki po sobie, bo inne pakiety mogą korzystać z tej samej przeglądarki.
13. **Strategiczne mapy hałasu (geoserver GIOŚ, runda 2017; odpowiadał 26.12.2026):** \`${gfi('https://iip.ekoportal.gov.pl/geoserver/ows',halas,'application/json',0.0005)}&FEATURE_COUNT=20\`
   Zwraca GeoJSON z geometrią (długi): czytaj tylko \`id\` i \`properties\` każdego obiektu, np. przez \`| python3 -c "import sys,json; [print(f['id'],f['properties']) for f in json.load(sys.stdin)['features']]"\`. Pola \`db_low\` i \`db_high\` to przedział decybeli, nazwa warstwy w \`id\` mówi o źródle (Road, Rail, Air, Ind) i wskaźniku (Lden = LDWN, cała doba; Lnight = LN, noc). Warstwy \`Agg…\` obejmują aglomeracje, \`MRoad\`, \`MRail\`, \`Mair\` główne drogi, linie kolejowe i lotniska. Pusta lista \`features\` = punkt poza pasmami mapy, co nie oznacza ciszy: poza dużymi miastami i głównymi trasami map nie ma. Sprawdzono wynik dodatni w centrum Poznania (droga, 70–74 dB LDWN). Dane są z 2017 r.; nowszą mapę akustyczną miasta szukaj na jego geoportalu.
14. **Tereny i obszary górnicze (MIDAS, PGI; odpowiadał 26.12.2026):** \`https://cbdgmapa.pgi.gov.pl/arcgis/rest/services/midas/MapServer/identify?geometry=${xy}&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=5&mapExtent=${lat!=null?`${f(lon-0.01)},${f(lat-0.01)},${f(lon+0.01)},${f(lat+0.01)}`:'<lon-0.01>,<lat-0.01>,<lon+0.01>,<lat+0.01>'}&imageDisplay=400,400,96&returnGeometry=false&f=json\`
   Warstwy: 0 złoża udokumentowane, 1 obszary górnicze, 2 tereny górnicze, 3 złoża wybilansowane, 4 archiwalne obszary górnicze, 5 archiwalne tereny górnicze. O terenie górniczym mówią warstwy 1, 2, 4 i 5; samo złoże (0, 3) nim nie jest. \`{"results":[]}\` = nic w tym punkcie. Sprawdzono wynik dodatni na złożu węgla w Bytomiu (warstwa 0).
15. **Pozwolenia na budowę i zgłoszenia (RWDZ GUNB):** https://wyszukiwarka.gunb.gov.pl/ odpowiada, ale wyniki daje dopiero po wypełnieniu wyszukiwarki, więc przez przeglądarkę. To samo wyszukiwanie co odczyt mapy: niczego nie zapisujesz. Rejestr PRTR (https://prtr.gios.gov.pl/) 26.12.2026 zwracał błąd 503; gdy nie odpowiada, napisz to w notatce i nie wybieraj kodu.`;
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
  /* ceny transakcyjne pobiera sam skrypt, gdy w zleceniu jest c_rcn i znane są współrzędne */
  let rcn=null, rcnInfo='';
  if(cs.some(c=>c.id==='c_rcn')){
    if(process.env.AUDYT_BEZ_RCN)rcnInfo='pominięte (AUDYT_BEZ_RCN)';
    else if(z.dzialka.lat==null||z.dzialka.lon==null)rcnInfo='brak współrzędnych w zleceniu, ceny zbierze podagent z pytania c_rcn';
    else{
      /* dom sprzedawany jako wyodrębniony lokal (bliźniak, szeregowiec, dom z dwoma lokalami) rejestr trzyma
         w warstwie lokali, nie budynków: w Czapurach (29.11.2026) budynki dały 0 porównywalnych, lokale 41 */
      const lokal=z.typ==='mieszkanie'||z.odpowiedzi.kw_forma==='lokal'||z.fakty.some(f=>/^Forma własności: Wyodrębniony lokal/i.test(f));
      const warstwa=lokal?'lokale':'budynki';
      try{rcn=rcnAnaliza(z,t,rcnPobierz(+z.dzialka.lat,+z.dzialka.lon,warstwa),warstwa);
        fs.writeFileSync(path.join(dir,'rcn.json'),JSON.stringify(rcn,null,1));
        rcnInfo=`${rcn.wszystkich} rekordów, ${rcn.porown.n} porównywalnych transakcji (do ${rcn.promien} m), mediana ${rcn.porown.med||'—'} zł/m²`;}
      catch(e){rcn=null;rcnInfo='nie udało się ('+e.message+'), ceny zbierze podagent z pytania c_rcn';}
    }
    if(rcn&&rcn.transakcje.length)pk.push({nazwa:'Dawne ogłoszenia sprzedanych '+(z.typ==='mieszkanie'?'mieszkań':'domów'),cs:[],rcnOgl:true,przegladarka:false});
  }
  const modelInfo=modelSam(z,t);
  const zrodla=zrodlaHttp(z);
  const plan=[];
  pk.forEach((p,i)=>{
    const nr=i+1, plik=path.join(dir,`pakiet-${nr}.md`), odp=path.join(dir,p.rcnOgl?'ogloszenia-rcn.json':`odpowiedz-${nr}.md`);
    if(p.rcnOgl){
      fs.writeFileSync(plik,pakietOgloszenRcn(z,rcn,nr,pk.length,odp));
      plan.push({nr,nazwa:p.nazwa,plik,odp,zadania:Math.min(RCN_OGL_ILE,rcn.transakcje.length),przegladarka:false,ids:[],json:true});
      return;
    }
    let md=naglowekKontekstu(z,nr,pk.length,p.nazwa);
    if(Object.keys(z.odpowiedzi).length&&p.cs.some(c=>c.odp))md+='\nNa te pytania audyt ma już odpowiedź, zweryfikuj ją i popraw, jeśli źródła mówią co innego:\n'
      +p.cs.filter(c=>c.odp).map(c=>`- ${c.id}: ${c.odp}`).join('\n')+'\n';
    md+='\n'+zasady(odp)+'\n\n'+zrodla+'\n\n## Zadania\n';
    if(p.ogl)md+=blokOgloszenia(z);
    p.cs.forEach((c,k)=>{md+=`\n### Zadanie ${k+1}${c.kryt?' (KRYTYCZNE)':''}: ${c.q}  \`${c.id}\`\n${uzyjScr(z,c)}\n`;});
    if(rcn&&p.cs.some(c=>c.id==='c_rcn'))md+=`\n## Ceny transakcyjne już pobrane (do zadania c_rcn)
Skrypt pobrał Rejestr Cen Nieruchomości sam (${rcn.url}). Nie pobieraj go jeszcze raz. Kod c_rcn wybierz z tych liczb: oferta więcej niż 5% powyżej mediany porównywalnych = powyzej, od −5% do +5% = rynek, więcej niż 5% poniżej = ponizej. W notatce podaj medianę, liczbę transakcji i 3–5 najbliższych sprzedaży z datą. Pełna tabela trafi do aplikacji osobno.

${rcnTekst(rcn)}`;
    if(p.cs.length)md+='\n'+formatOdpowiedzi(p.cs);
    else md+='\n## Format odpowiedzi\nTylko blok `ogl` opisany wyżej. Nagłówek przepisz co do znaku.\n';
    fs.writeFileSync(plik,md);
    plan.push({nr,nazwa:p.nazwa,plik,odp,zadania:p.cs.length+(p.ogl?1:0),przegladarka:p.przegladarka,ids:p.cs.map(c=>c.id)});
  });
  fs.writeFileSync(path.join(dir,'plan.json'),JSON.stringify(plan,null,1));
  console.log(`RUN: ${run}\nFOLDER: ${dir}\nNieruchomość: ${z.adres||'(bez adresu)'}${z.dzialka.id?' · działka '+z.dzialka.id:''} · ${z.typ==='mieszkanie'?'mieszkanie':'dom'} · ${z.tryb} · zakres: ${z.zakres||'?'}`);
  if(rcnInfo)console.log('Ceny transakcyjne (RCN): '+rcnInfo+(rcn?'\n  plik: '+path.join(dir,'rcn.json'):''));
  if(modelInfo)console.log('Model terenu do cieni: '+modelInfo);
  console.log(`Zadań: ${cs.length}${brak.length?' (pominięte, nieznane w tej wersji aplikacji: '+brak.join(', ')+')':''}, pakietów: ${plan.length}\n`);
  plan.forEach(p=>console.log(`PAKIET ${p.nr}: ${p.nazwa} (${p.zadania} ${odm(p.zadania,'zadanie','zadania','zadań')}${p.przegladarka?', może wymagać przeglądarki':''})\n  zlecenie:  ${p.plik}\n  odpowiedź: ${p.odp}`));
  console.log(`\nDla każdego pakietu uruchom podagenta (general-purpose) z poleceniem:\n  „Przeczytaj w całości plik <zlecenie> i wykonaj wszystkie zadania z sekcji Zadania. Odpowiedź zapisz do pliku <odpowiedź> dokładnie w formacie z sekcji Format odpowiedzi. Nie pytaj o nic, nie zatrzymuj się, niczego nie zmieniaj w serwisach.”\nPakiet z dawnymi ogłoszeniami zapisuje tablicę JSON (ogloszenia-rcn.json), nie blok markdown. Pakiety bez przeglądarki puszczaj równolegle, te z przeglądarką najwyżej dwa naraz. Potem: node research.js zapisz ${run}`);
}
/* ---------- MODEL POKRYCIA TERENU (od 4.5) ----------
   Usługa WCS GUGiK nie wysyła nagłówka CORS, więc strona nie pobierze jej sama i do 4.4 człowiek
   pobierał result.asc i wskazywał go przyciskiem. Skrypt pobiera te same wycinki curlem, pakuje je
   tak jak strona i zapisuje dane/modele/<działka>.js; otwarta strona wczytuje plik sama.
   Gdy nowszy układ wysokości zwraca same zera, bierze starszy (Kronsztadt 86). */
const plikModelu=id=>path.join(MODELE,String(id||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.js');
function curl(url,sek){
  const {execFileSync}=require('child_process');
  for(let p=0;p<2;p++){try{const o=execFileSync('curl',['-sL','--fail','-m',String(sek||90),url],{encoding:'utf8',maxBuffer:64*1024*1024});if(o)return o;}catch(e){}}
  return '';
}
function modelPobierz(t,pobierz){
  pobierz=pobierz||curl;
  const id=t.run('(S.parcel&&S.parcel.id)||""'); if(!id)throw new Error('brak identyfikatora działki');
  if(!t.run('!!(S.parcel.wkt&&S.parcel.lat!=null)')){
    const o=pobierz('https://uldk.gugik.gov.pl/?request=GetParcelById&id='+encodeURIComponent(id)+'&result=id,voivodeship,county,commune,region,parcel,geom_wkt&srid=4326',30);
    const wkt=(o.match(/(SRID=4326;)?(MULTI)?POLYGON\s*\([^|\n]*\)/i)||[])[0];
    if(wkt)t.run('S.parcel.wkt='+JSON.stringify(wkt)+';{const s=srodekDzialki();if(S.parcel.lat==null){S.parcel.lat=s.lat;S.parcel.lon=s.lon;}}');
    else if(t.run('S.parcel.lat==null'))throw new Error('ULDK nie podał położenia działki '+id);
  }
  const wez=typ=>{
    for(const uklad of ['','kron']){
      const asc=pobierz(t.run('urlModelu('+JSON.stringify(typ)+','+JSON.stringify(uklad)+')'),90); if(!asc)continue;
      t.ctx.__asc=asc;
      const ok=t.run('(()=>{const g=parseAsc(__asc),s=srodekDzialki();if(!g||pustyModel(g.v))return "";const k=doPL92(s.lat,s.lon);if(komorka(g,k.E,k.N)<0)return "";'
        +'return JSON.stringify({nc:g.nc,nr:g.nr,cs:g.cs,x0:g.x0,y0:g.y0,h:doB64(g.v),ts:new Date().toISOString()});})()');
      if(ok)return {m:JSON.parse(ok),uklad};
    }
    return null;
  };
  const p=wez('nmpt'); if(!p)throw new Error('GUGiK nie zwrócił modelu z danymi');
  const n=wez('nmt'), d=JSON.parse(t.run('JSON.stringify({lat:S.parcel.lat,lon:S.parcel.lon,wkt:S.parcel.wkt||""})'));
  mk(MODELE);
  const plik=plikModelu(id);
  fs.writeFileSync(plik,'/* zapisane przez research.js, nie edytuj ręcznie */\nwindow.AUDYT_MODEL='+JSON.stringify(Object.assign({id},d,{uklad:p.uklad,nmpt:p.m,nmt:n&&n.m}))+';\n');
  return {plik,info:'pobrany'+(p.uklad==='kron'?' w starszej wersji (nowsza nie ma tu danych)':'')+(n?', z modelem terenu':', bez modelu terenu')+'. Strona wczyta go sama.'};
}
/* wersja dla start i zapisz: nigdy nie przerywa researchu */
function modelSam(z,t){
  if(process.env.AUDYT_BEZ_RCN||z.typ==='mieszkanie')return '';
  const id=t.run('(S.parcel&&S.parcel.id)||""'); if(!id)return '';
  if(fs.existsSync(plikModelu(id)))return 'jest już na dysku';
  try{return modelPobierz(t).info;}catch(e){return 'nie udało się ('+e.message+'). Ponowienie: node research.js model "'+id+'"';}
}
function model(id){
  const t=fresh(INDEX); t.run('S.meta.typ="dom";S.parcel={id:'+JSON.stringify(id.trim())+'};');
  const r=modelPobierz(t); console.log('Model terenu: '+r.info+'\nZAPISANE: '+r.plik);
}
/* ---------- CENY TRANSAKCYJNE (od 4.2) ----------
   Skrypt sam pobiera Rejestr Cen Nieruchomości (WFS GUGiK) przy `start`, liczy mediany,
   półrocza i listę porównywalnych transakcji, i zapisuje rcn.json w katalogu przebiegu.
   Podagent pakietu z pytaniem c_rcn dostaje gotowe liczby, a osobny podagent szuka dawnych
   ogłoszeń najbliższych sprzedaży (ogloszenia-rcn.json). `zapisz` składa to w wynik.rcn,
   który strona trzyma w S.rcn i pokazuje w sekcji Cena, w raporcie i w piśmie.
   Wcześniej (do 4.1) wynik szedł tylko do kodu c_rcn i notatki, więc tabela z datami i linkami
   ginęła. AUDYT_BEZ_RCN=1 wyłącza pobieranie (test bez sieci). */
const RCN_URL='https://mapy.geoportal.gov.pl/wss/service/rcn';
const RCN_PROMIEN=0.009;          // stopnie szerokości, ok. 1 km; długość razy 1,6
const RCN_OGL_ILE=10;             // ile transakcji dostaje podagent od dawnych ogłoszeń
function rcnParsuj(xml,warstwa){
  return xml.split('<ms:'+warstwa+' ').slice(1).map(b=>{
    const g=tag=>{const m=b.match(new RegExp('<ms:'+tag+'[^>]*>(?:\\s*<gml:timePosition>)?([^<]*)'));return m?m[1].trim():'';};
    const pos=((b.match(/<gml:pos>([^<]+)/)||[])[1]||'').trim().split(/\s+/).map(Number);
    const lok=warstwa==='lokale';
    const adr=g(lok?'LOK_ADRES':'BUD_ADRES');
    const adres=adr.split(';').map(x=>x.replace(/^(MSC|UL|NR_PORZ|NR_LOK):/,'')).filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
    const cenaW=+g(lok?'LOK_CENA_BRUTTO':'BUD_CENA_BRUTTO')||0, cenaTr=+g('TRAN_CENA_BRUTTO')||0, cenaN=+g('NIER_CENA_BRUTTO')||0;
    const grunt=+g('NIER_POW_GRUNTU')||0;
    return {data:g('DOK_DATA'),dok:g('DOK_OZNACZENIE'),cena:cenaW||cenaN||cenaTr,cenaTr,pow:+g(lok?'LOK_POW_UZYT':'BUD_POW_UZYT')||0,
      grunt:grunt?Math.round(grunt*10000):0,adres,rynek:g('TRAN_RODZAJ_RYNKU'),rodz:g('TRAN_RODZAJ_TRANS'),prawo:g('NIER_PRAWO'),
      udz:g('NIER_UDZIAL'),funkcja:g(lok?'LOK_FUNKCJA':'BUD_RODZAJ'),id:g(lok?'LOK_ID_LOKALU':'BUD_ID_BUDYNKU'),
      kond:g('LOK_NR_KOND'),izby:g('LOK_LICZBA_IZB'),N:pos[0]||0,E:pos[1]||0};
  });
}
function rcnPobierz(lat,lon,warstwa){
  const {execFileSync}=require('child_process');
  const r=RCN_PROMIEN, f=n=>n.toFixed(6);
  const bb=`${f(lat-r)},${f(lon-r*1.6)},${f(lat+r)},${f(lon+r*1.6)},urn:ogc:def:crs:EPSG::4326`;
  let wszystkie=[], start=0, url='';
  for(let i=0;i<5;i++){
    url=`${RCN_URL}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:${warstwa}&COUNT=1000&STARTINDEX=${start}&BBOX=${bb}`;
    let xml='';
    for(let p=0;p<2&&!xml;p++){try{xml=execFileSync('curl',['-sL','-m','150',url],{encoding:'utf8',maxBuffer:128*1024*1024});}catch(e){xml='';}}
    if(!xml)throw new Error('usługa nie odpowiedziała');
    if(/ExceptionReport/.test(xml)&&xml.indexOf('<wfs:member>')<0)
      throw new Error('usługa zwróciła błąd: '+((xml.match(/<ows:ExceptionText>([^<]{0,160})/)||[])[1]||'?').trim());
    wszystkie=wszystkie.concat(rcnParsuj(xml,warstwa));
    if((xml.match(/<wfs:member>/g)||[]).length<1000)break;
    start+=1000;
  }
  return {rek:wszystkie,url:url.replace(/&STARTINDEX=\d+/,'')};
}
const kwantyl=(v,p)=>{if(!v.length)return null;v=[...v].sort((a,b)=>a-b);const k=(v.length-1)*p,i=Math.floor(k);return v[i]+(v[Math.ceil(k)]-v[i])*(k-i);};
const okr=x=>x==null?null:Math.round(x);
function rcnStat(lista){
  const v=lista.filter(x=>x.m2).map(x=>x.m2);
  return {n:v.length,med:okr(kwantyl(v,.5)),q1:okr(kwantyl(v,.25)),q3:okr(kwantyl(v,.75)),min:v.length?okr(Math.min(...v)):null,max:v.length?okr(Math.max(...v)):null};
}
function rcnAnaliza(z,t,pob,warstwa){
  const d=z.dzialka, lat=+d.lat, lon=+d.lon;
  const P=JSON.parse(t.run('JSON.stringify(doPL92('+lat+','+lon+'))'));
  const dzis=new Date(), mies=s=>{const x=new Date(s);return (dzis-x)/(30.44*864e5);};
  const widziane=new Set();
  const wszystkie=pob.rek.filter(x=>{const k=x.dok+'|'+x.id+'|'+x.cena;if(widziane.has(k))return false;widziane.add(k);return true;});
  const mieszk=warstwa==='lokale';
  const rynkowe=wszystkie.filter(x=>x.rodz==='wolnyRynek'&&x.cena>0&&x.data&&(!x.udz||x.udz==='1/1')
    &&(mieszk?/mieszkal/i.test(x.funkcja):/mieszkal/i.test(x.funkcja||'mieszkalny')))
    .map(x=>Object.assign(x,{m2:x.pow>0?Math.round(x.cena/x.pow):0,odl:Math.round(Math.hypot(x.E-P.E,x.N-P.N)),mies:mies(x.data)}));
  const wtorny=rynkowe.filter(x=>x.rynek!=='rynekPierwotny');
  const o=z.oferta||{}, cena=+o.cena||0, pow=+o.pow||0;
  const podobne=x=>!pow||!x.pow||(x.pow>=pow*0.7&&x.pow<=pow*1.3);
  let promien=400, porown=[];
  for(const r of [400,800,1500]){promien=r;porown=wtorny.filter(x=>x.mies<=24&&x.odl<=r&&podobne(x));if(porown.filter(x=>x.m2).length>=6)break;}
  porown.sort((a,b)=>a.odl-b.odl||b.data.localeCompare(a.data));
  const polrocza=[];
  for(let k=5;k>=0;k--){
    const od=new Date(dzis.getFullYear(),dzis.getMonth()<6?0:6,1); od.setMonth(od.getMonth()-6*k);
    const doo=new Date(od); doo.setMonth(doo.getMonth()+6);
    const w=wtorny.filter(x=>{const dd=new Date(x.data);return dd>=od&&dd<doo;});
    const s=rcnStat(w), sb=rcnStat(w.filter(x=>x.odl<=promien));
    polrocza.push({nazwa:od.getFullYear()+(od.getMonth()<6?', I poł.':', II poł.'),n:s.n,med:s.med,nBlisko:sb.n,medBlisko:sb.med});
  }
  const stat12=rcnStat(wtorny.filter(x=>x.mies<=12));
  const sp=rcnStat(porown);
  const nasza=cena&&pow?Math.round(cena/pow):0;
  const mapa=(la,lo)=>`https://mapy.geoportal.gov.pl/imapnext/imap/index.html?moduleId=modulRCN&mapview=${la},${lo},1000s`;
  const wgs=x=>{const ll=JSON.parse(t.run('JSON.stringify(zPL92('+x.E+','+x.N+'))'));return [+ll.lat.toFixed(6),+ll.lon.toFixed(6)];};
  const transakcje=porown.slice(0,60).map((x,i)=>({nr:i+1,data:x.data,adres:x.adres,pow:x.pow,cena:x.cena,cenaTr:x.cenaTr!==x.cena?x.cenaTr:0,
    m2:x.m2,odl:x.odl,mies:Math.round(x.mies*10)/10,kond:x.kond,izby:x.izby,grunt:x.grunt,rynek:x.rynek,mapa:mapa(...wgs(x)),ogl:[]}));
  return {ts:new Date().toISOString(),zrodlo:'Rejestr Cen Nieruchomości (WFS GUGiK)',warstwa,url:pob.url,mapa:mapa(lat,lon),
    wszystkich:wszystkie.length,rynkowych:wtorny.length,pierwotny:rynkowe.length-wtorny.length,
    kryteria:`rynek wtórny, wolny rynek, całość prawa, ${mieszk?'lokale mieszkalne':'budynki mieszkalne'}, ostatnie 24 miesiące, do ${promien} m${pow?`, ${Math.round(pow*0.7)}–${Math.round(pow*1.3)} m²`:''}`,
    promien,oferta:{cena,pow,m2:nasza,proc:nasza&&sp.med?Math.round((nasza-sp.med)/sp.med*1000)/10:null,
      powyzej:nasza?porown.filter(x=>x.m2&&x.m2>=nasza).length:null},
    stawka:sp.n>=3?sp.med:null,stat12,porown:sp,polrocza,transakcje};
}
function rcnTekst(rcn){
  const f=n=>n==null?'—':String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
  const o=rcn.oferta;
  let s=`Kryteria porównania: ${rcn.kryteria}.\n`;
  s+=`- Porównywalne: ${rcn.porown.n} ${odm(rcn.porown.n,'transakcja','transakcje','transakcji')}, mediana ${f(rcn.porown.med)} zł/m² (połowa między ${f(rcn.porown.q1)} a ${f(rcn.porown.q3)}, najwyżej ${f(rcn.porown.max)}).\n`;
  s+=`- Cała okolica, ostatnie 12 miesięcy: ${rcn.stat12.n} ${odm(rcn.stat12.n,'transakcja','transakcje','transakcji')}, mediana ${f(rcn.stat12.med)} zł/m².\n`;
  if(o.m2)s+=`- Oferta: ${f(o.m2)} zł/m²${o.proc!=null?`, ${o.proc>0?'+':''}${String(o.proc).replace('.',',')}% wobec mediany porównywalnych`:''}${o.powyzej!=null?`; transakcji z ceną za metr równą albo wyższą od oferty: ${o.powyzej}`:''}.\n`;
  s+='- Półrocza (mediana zł/m², cała okolica / blisko): '+rcn.polrocza.map(p=>`${p.nazwa} ${f(p.med)} (${p.n}) / ${f(p.medBlisko)} (${p.nBlisko})`).join('; ')+'.\n\n';
  s+='| nr | data aktu | adres | m² | cena | zł/m² | odległość |\n|---|---|---|---|---|---|---|\n';
  rcn.transakcje.forEach(x=>{s+=`| ${x.nr} | ${x.data} | ${x.adres} | ${x.pow||'—'} | ${f(x.cena)} | ${f(x.m2||null)} | ${x.odl} m |\n`;});
  return s;
}
function pakietOgloszenRcn(z,rcn,nr,ile,plikOdp){
  /* do szukania wybieram najbardziej podobne: blisko, podobny metraż, świeża data */
  const pw=+(z.oferta||{}).pow||0;
  const wynik=x=>x.odl/100+(pw&&x.pow?Math.abs(x.pow-pw)/5:0)+(x.mies||0)/12;
  const lista=rcn.transakcje.slice().sort((a,b)=>wynik(a)-wynik(b)).slice(0,RCN_OGL_ILE).sort((a,b)=>a.nr-b.nr);
  return naglowekKontekstu(z,nr,ile,'Dawne ogłoszenia sprzedanych '+(z.typ==='mieszkanie'?'mieszkań':'domów'))+`
## Cel
Rejestr cen podaje datę, cenę i metraż, ale nic o standardzie. Znajdź dawne (zdjęte) ogłoszenia tych samych ${z.typ==='mieszkanie'?'mieszkań':'domów'}, żeby porównać ich stan z oglądaną ofertą${(z.oferta||{}).cena?` (${z.oferta.cena} zł, ${z.oferta.pow||'?'} m²)`:''}. Ogłoszenie zwykle wisiało 1–4 miesiące przed datą aktu, a cena ofertowa była zwykle o 0–10% wyższa od transakcyjnej.

## Transakcje do odszukania
${lista.map(x=>`${x.nr}. ${x.adres}, ${x.pow||'?'} m², akt ${x.data}, ${x.cena} zł${x.kond?`, kondygnacja ${x.kond}`:''}`).join('\n')}

## Jak szukać
- WebSearch z metrażem z przecinkiem i bez („54,25 m2”, „54 m2”), nazwą osiedla albo ulicy, miejscowością i ceną zaokrągloną w górę.
- Otodom trzyma zdjęte ogłoszenia pod tym samym linkiem: opis i adres są ukryte, ale parametry (cena, metraż, piętro, rok, czynsz, daty) są w \`__NEXT_DATA__\`.
- Archiwum nieruchomosci-online.pl (listy dla miejscowości pokazują też ogłoszenia archiwalne), adresowo.pl, strony biur, Gratka, Morizon. Web.archive.org bywa niedostępne: spróbuj raz.
- Pomijaj abyhom.pl. Dopasowanie uznaj tylko, gdy metraż zgadza się do 0,5 m² i miejscowość albo osiedle się zgadza. Ogłoszenia rzadko podają numer budynku, więc pewność oceniaj po metrażu, dacie, piętrze i roku budowy.
- Na jedną transakcję wystarczą 2–3 wyszukiwania. Niczego nie zmyślaj. Tylko odczyt.

## Format odpowiedzi
Zapisz do pliku \`${plikOdp}\` (Write) samą tablicę JSON, jeden obiekt na znalezione ogłoszenie (transakcji bez ogłoszenia nie wpisuj):
\`\`\`json
[{"nr":1,"url":"https://…","portal":"Otodom","dataOgl":"2025-07-14","cenaOfert":598500,"pokoje":2,"pietro":"1/3","rok":2007,
  "opis":"2–3 zdania o stanie: remont, kuchnia osobna czy aneks, łazienka, balkon, piwnica, garaż, czynsz","pewnosc":"wysoka","dlaczego":"metraż co do setnej, rok bloku, rezerwacja 3 tygodnie przed aktem"}]
\`\`\`
Pole \`nr\` to numer transakcji z listy wyżej. \`pewnosc\`: wysoka, średnia albo niska. Pola, których nie znasz, pomiń.
`;
}

function katalogRun(run){
  const dir=path.join(ROBOCZE,run);
  if(!fs.existsSync(dir))throw new Error('Nie ma przebiegu '+run+'. Lista: node research.js lista');
  return dir;
}
function poprzednieWyniki(){
  if(!fs.existsSync(WIDOK))return [];
  try{const w={}; require('vm').runInNewContext(fs.readFileSync(WIDOK,'utf8'),{window:w});
    return [].concat(w.AUDYT_WYNIKI_INNE||[],w.AUDYT_WYNIKI||[]).filter(x=>x&&x.ts&&x.tekst);}
  catch(e){console.log('UWAGA: nie odczytałem poprzednich wyników z '+WIDOK+' ('+e.message+').');return [];}
}
function zapisz(run,uwagi){
  const dir=katalogRun(run);
  const z=JSON.parse(fs.readFileSync(path.join(dir,'zlecenie.json'),'utf8'));
  const plan=fs.existsSync(path.join(dir,'plan.json'))?JSON.parse(fs.readFileSync(path.join(dir,'plan.json'),'utf8')):[];
  const pliki=fs.readdirSync(dir).filter(f=>/^odpowiedz-\d+\.md$/.test(f)).sort((a,b)=>(+a.match(/\d+/)[0])-(+b.match(/\d+/)[0]));
  if(!pliki.length)throw new Error('Brak plików odpowiedz-N.md w '+dir);
  const brakujace=plan.filter(p=>!p.json&&!pliki.includes(path.basename(p.odp))).map(p=>p.nr);
  /* ceny transakcyjne: rcn.json ze startu plus dawne ogłoszenia od podagenta */
  let rcn=null, rcnUw='';
  const fR=path.join(dir,'rcn.json');
  if(fs.existsSync(fR)){
    rcn=JSON.parse(fs.readFileSync(fR,'utf8'));
    const fO=path.join(dir,'ogloszenia-rcn.json');
    if(fs.existsSync(fO)){
      try{const txt=fs.readFileSync(fO,'utf8'), i=txt.indexOf('['), j=txt.lastIndexOf(']');
        const lista=JSON.parse(txt.slice(i,j+1)); let n=0;
        lista.forEach(o=>{const x=rcn.transakcje.find(t=>t.nr===+o.nr); if(!x||!o.url||!/^https?:\/\//.test(o.url))return;
          x.ogl.push({url:o.url,portal:o.portal||'',dataOgl:o.dataOgl||'',cenaOfert:+o.cenaOfert||0,pokoje:o.pokoje||'',pietro:o.pietro||'',
            rok:o.rok||'',opis:String(o.opis||'').slice(0,600),pewnosc:o.pewnosc||'',dlaczego:String(o.dlaczego||'').slice(0,300)});n++;});
        rcn.oglIle=n; rcnUw=`dawne ogłoszenia: ${n} dopasowanych`;}
      catch(e){rcnUw='ogloszenia-rcn.json nieczytelny ('+e.message+'), pominięty';}
    }else rcnUw='brak pliku ogloszenia-rcn.json, tabela bez dawnych ogłoszeń';
  }
  let tekst=pliki.map(f=>fs.readFileSync(path.join(dir,f),'utf8').replace(/^﻿/,'').trim()).join('\n\n');
  /* stawka z rejestru idzie przez zwykły blok ogl, więc trafia do S.meta.rynekM2 tylko w puste pole,
     a gdy podagent podał inną, strona pokaże różnicę; blok stoi na początku, żeby to stawka skryptu była „pierwsza” */
  if(rcn&&rcn.stawka)tekst='### Dane z ogłoszenia  `ogl`\n- rynek_m2: '+rcn.stawka+'\n\n'+tekst;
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
  /* werdykt tylko przy pełnym zakresie screeningu: przy jednej sekcji liczyłby się z kilku pytań i mylił */
  if(z.tryb==='screening'&&(!z.zakres||z.zakres==='screening'))werdykt=JSON.parse(t.run('(()=>{const w=werdyktScreening();return JSON.stringify({naglowek:w.naglowek,opis:w.opis,cena:w.cena,spr:w.spr,ile:w.cs.length,krytOtw:w.krytOtw.map(c=>c.q)});})()'));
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
  if(rcn)wynik.rcn=rcn;
  fs.writeFileSync(path.join(WYNIKI,run+'.md'),tekst);
  /* poprzednie wyniki zostają w pliku, żeby nie zginęły, zanim Paweł otworzy tamten audyt;
     z jednego przebiegu trzymam tylko ostatni zapis. Zapis przez plik tymczasowy, bo strona czyta go na bieżąco. */
  const inne=poprzednieWyniki().filter(w=>w.run!==run).slice(-ILE_WYNIKOW);
  const tmp=WIDOK+'.tmp';
  fs.writeFileSync(tmp,'/* zapisane przez research.js, nie edytuj ręcznie */\nwindow.AUDYT_FOLDER='+JSON.stringify(ROOT)+';\nwindow.AUDYT_WYNIKI='+JSON.stringify(wynik)+';\nwindow.AUDYT_WYNIKI_INNE='+JSON.stringify(inne)+';\n');
  fs.renameSync(tmp,WIDOK);
  const modelInfo=modelSam(z,t);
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
  if(rcn)console.log(`\nCENY TRANSAKCYJNE: ${rcn.porown.n} porównywalnych (${rcn.kryteria}), mediana ${rcn.porown.med||'—'} zł/m²`
    +(rcn.oferta.m2?`, oferta ${rcn.oferta.m2} zł/m² (${rcn.oferta.proc>0?'+':''}${rcn.oferta.proc}%)`:'')+(rcnUw?'; '+rcnUw:''));
  if(r.komentarz)console.log('\nPodsumowanie researchu: '+r.komentarz);
  if(modelInfo)console.log('\nModel terenu do cieni: '+modelInfo);
  console.log('\nStrona audytu otwarta z dysku wczyta wynik sama w ciągu pół minuty, bez odświeżania. Gdy jest zamknięta, zrobi to przy otwarciu.');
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
  plan.forEach(p=>console.log(`  pakiet ${p.nr} ${fs.existsSync(p.odp)?'[odpowiedź jest]':'[czeka]'} ${p.nazwa}: ${p.json?'dawne ogłoszenia (JSON)':p.ids.join(', ')||'ogl'}`));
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
    else if(cmd==='model'){if(!a[0])throw new Error('Podaj identyfikator działki.');model(a[0]);}
    else if(cmd==='folder')folder();
    else{console.log('Użycie: node research.js start <zlecenie.json> | zapisz <run> [--uwagi "…"] | pokaz <run> | lista | model <id działki> | folder');process.exit(cmd?1:0);}
  }catch(e){console.error('BŁĄD: '+e.message);process.exit(1);}
}
if(require.main===module)main();
module.exports={wczytajZlecenie,kontekst,pytania,pakiety,start,zapisz,modelPobierz,plikModelu};
