# Instrukcja dla asystenta

Ten plik ma pozwolić wejść w projekt bez czytania historii rozmów. Przeczytaj go w całości przed pierwszą edycją.

## Czym to jest

`index.html` to kompletna aplikacja w jednym pliku: HTML, CSS i JavaScript razem, bez zależności poza Leaflet z CDN. Ma działać bez serwera, po otwarciu z dysku, i po wrzuceniu na hosting statyczny. Właściciel to Paweł Ludwiczak, konsultant sprzedaży, który używa jej przy własnym zakupie domu albo mieszkania. Obok leży `research.js`: research w rejestrach przez podagentów Claude Code, zamiast kopiowania promptów do wtyczki Chrome (opis w sekcji „Research audytu w Claude Code”).

## Zasady edycji — przeczytaj zanim cokolwiek zmienisz

**Zawsze rób kopię przed edycją.** W tym projekcie doszło raz do utraty 85% pliku, bo skrypt wyciął fragment między dwiema funkcjami, nie sprawdziwszy, co między nimi leży. Backupu nie było. Odbudowa zajęła godziny.

**Nigdy nie wycinaj po `h.index(A)` do `h.index(B)`**, jeśli nie masz pewności, że między A i B nie ma niczego więcej. Bezpieczna metoda: `assert` na dokładnym starym fragmencie i `replace`, nigdy wycinanie po zakresie.

**Po każdej zmianie sprawdź składnię:** wyciągnij blok `<script>` do pliku i uruchom `node --check`. Potem uruchom test funkcjonalny — wyeksportuj skrypt, podstaw atrapy `document`, `localStorage`, `window` i wywołaj `viewModule` dla każdej sekcji, `viewStart`, `viewReport`. Ten test wielokrotnie wyłapał realne błędy przed oddaniem pliku. Gotowe skrypty leżą w `test/`: `harness.js` (atrapy DOM i `fresh(ścieżka, {globals})`, które zwraca kontekst z `run(kod)`; w `globals` podasz np. `AUDYT_WYNIKI`), `funk.js` (wszystkie widoki w kilku stanach, także mieszkanie i wyniki z Code), `regresja.js` (import z okna „Wklej wyniki”, z kolumnami „przed” po podaniu poprzedniej wersji jako drugiego argumentu), `roundtrip.js` (eksport → import dla Notion, .txt, .csv) i `research.js` (cała droga zlecenie → pakiety → odpowiedzi → plik wyników → strona, w katalogu tymczasowym). Zapisany audyt z prawdziwymi danymi podajesz w zmiennej `AUDYT_JSON`; trzymaj go poza repozytorium, bo repozytorium jest publiczne.

**Nie skracaj treści merytorycznej.** Opisy wad, instrukcje i kwoty są wynikiem researchu i weryfikacji. Jeśli coś wygląda na zbyt rozbudowane, zapytaj, zanim usuniesz.

## Struktura pliku

Kolejność w `index.html`:

1. `<head>` — style CSS, zmienne kolorów w `:root`
2. `<body>` — nagłówek z przyciskami, pasek zakładek, okno „Wklej wyniki”, kontener `#view`, dolny pasek podsumowania
3. `<script>` — cała logika w kolejności:
   - `S` — stan aplikacji, `save()` / `load()` na `localStorage`; `S.meta.typ` (dom | mieszkanie), `S.wyn` (ostatnie wyniki z Code)
   - `APP` — nazwa i wersja (podbijaj przy każdej zmianie funkcjonalnej)
   - `knownFacts()`, `promptFor()`, `promptModule()`, `promptAll()` — generatory promptów dla wtyczki Chrome (droga zapasowa)
   - `folderAudytu()`, `zadaniaZlecenia()`, `zlecenie()`, `zlecCode()`, `codeUwaga()` — zlecenie dla Claude Code (link `claude://code/new`); `noweWyniki()`, `wynikiPasuja()`, `przyjmijWyniki()`, `wynikiCard()` — wczytanie `dane/wyniki-widok.js`; `ustawTyp()`
   - `zadaniaScreeningu()`, `promptScreening()` — prompt startowy screeningu
   - `togglePaste()`, `importGlobal()` — wspólne okno wklejania wyników
   - `wczytajOdpowiedz()`, `importScreening()` — jedno wklejenie odpowiedzi screeningu (wspólne z oknem „Wklej wyniki”)
   - `kodSpecjalny()`, `parseOgloszenie()`, `odmowaKodu()`, `ZASLEPKA_RE`, `scalZaslepki()`, `importUwagi()`, `naglowekKoncowki()`, `parseNotion()`, `applyAnswer()`, `parseTxt()`, `parseCsv()` — parsery odpowiedzi i komunikat po imporcie
   - `saveFile()`, `loadFile()`, `resetAll()`, `clearModule()` — zapis i czyszczenie
   - `rcnMa()`, `rcnCard()`, `rcnTabela()`, `rcnPolrocza()`, `rcnRaport()`, `rcnPismo()` — ceny transakcyjne z rejestru (`S.rcn`, od 4.2)
   - `PCC_OPC`, `kosztyInit()`, `kosztyLicz()`, `kosztyCard()`, `kosztyRaport()` — koszty zakupu (`S.koszty`, od 4.4): PCC liczy program, resztę wpisuje Paweł; stawek taksy notarialnej nie podpowiadaj bez weryfikacji
   - `R()`, `Y()`, `G()` — konstruktory flag; `$`, `esc`, `fmt`, `zl`, `dist` — narzędzia
   - `TYPY`, `typNier()`, `dlaTypu()`, `nazwaLokalu()`, `allChecksRaw()` — rodzaj nieruchomości (pytania i moduły z polem `typ`); `TRYBY`, `wTrybie()`, `checksTrybu()`, `modulyTrybu()` — zakres pytań w trybie (`wTrybie` zawiera już filtr rodzaju)
   - `przyjmijDopiski()` (od 4.7): `dane/dopiski.js` dopisuje do audytu bez nadpisywania; gdy chcesz uzupełnić istniejący audyt, użyj tego, a nie pliku wyników, bo wyniki zastępują notatki. Każdy dopisek ma niepowtarzalne `id`, a notatka zaczyna się od `[dd.mm.rrrr]` i podaje źródło
   - `cenaTeraz()`, `negPlan()`, `planSprawdzen()` z tablicami `KTO` i `SPECE` (od 4.9): plan rozmowy i podział braków na „sam” i „specjalista”. Nowe pytanie dopisz do `KTO`, jeśli nie sprawdza się go samemu; kwot usług nie podawaj bez źródła i daty
   - `OCENY`, `ocena(f)` (od 4.6): rodzaj flagi (`stop`, `koszt`, `spr`, `info`), waga, krok. Do ceny i do pisma idzie tylko `koszt`; przy nowej fladze dopisz wpis, inaczej żółta z kwotą liczy się jako potwierdzony koszt
   - `flagsAll(core)`, `modFlagLevel()`, `paintBar()` — logika flag i podsumowania
   - **`const M = [...]`** — moduły i pytania, największy blok; `m10` (Blok) tylko dla mieszkania, `m1` i `m6` tylko dla domu
   - `POIDEF` — definicje obiektów szukanych w OpenStreetMap
   - `LK()`, `linkChips()`, `linkList()`, `MODLINKS`, `toolbar()` — linki zewnętrzne
   - `tabItems()`, `render()`, `viewModule()`, `renderCheck()` — renderowanie
   - `viewWizyta()` (checklista oględzin), `kwCard()`, `promptKsiega()` (pełna księga), `poiCard()`
   - `viewStart()` złożony z `startDane()`, `startWybor()`, `startScreening()`, `startPelny()`, `startMapa()`, `startOferta()`, `startLista()`, `dopisekWtyczki()` (tekst wtyczki poza blokami, `S.imp`), `startWtyczka()`, `startJak()`; `drawMap()`
   - tryb i decyzja: `wybierzTryb()`, `poszerz()`, `odrzuc()`; werdykt wstępny: `werdyktScreening()`, `zdanieOCenie()`, `werdyktKarta()`
   - wyszukiwanie działki: `findAddr()`, `geocode()`, `uldk()`, `uldkPoId()`, `findId()`, `setLoc()`, `loadPOI()`
   - eksporty: `fieldChecks()`, `exportTxt()`, `exportCsv()`, `notionMd()`
   - moduł słoneczny: `sunPos()`, `sunDay()`, `sunGrid()` (astronomia), `pobierzBudynek()`, `cienBudynku()`, `rysunekCienia()` (geometria i SVG), `sunCard()` (widok w sekcji Grunt)
   - negocjacje: `negRows()`, `negState()`, `negSuma()`, `viewNeg()`
   - `rapPowloka()`, `rapHero()`, `rapKafle()`, `rapOferta()` — powłoka raportu (od 4.3): spis numerowanych sekcji w grupach, nagłówek oferty, kafle; sekcja bez treści nie dostaje numeru
   - `viewReportScreening()`, `viewReport()` — raport krótki (screening) i pełny. Raport idzie tematami: jedna sekcja na moduł (wady, punkty bez zastrzeżeń, notatki), nie wagą wad
   - `load(); render();` — start

## Model pytania

```js
{id:'b_azbest',            // unikalny kod, używany w eksportach i promptach — NIE ZMIENIAJ
 typ:'dom',                // opcjonalnie: dom | mieszkanie — pytanie (albo cały moduł) tylko dla tego rodzaju; bez pola dla obu
 src:'wlasne',             // 'raport' = zwykle w płatnym raporcie o terenie, 'wlasne' = musisz sam
 mode:'field',             // semi | man | field | info — steruje etykietą i listą terenową
 q:'Czy na dachu jest eternit?',
 why:'Krótkie uzasadnienie, dlaczego to pytanie ma znaczenie.',
 type:'select',            // select | yn | text | info
 opts:[['nie','Nie ma'],['dach','Tak, na dachu domu']],
 flag:v=>{...},            // zwraca R()/Y()/G() albo null
 task:`...`,               // opcjonalnie: polecenie dla wtyczki Chrome
 manual:`...`,             // opcjonalnie: droga urzędowa, gdy automat zawiedzie
 help:`...`,               // instrukcja „jak to sprawdzić samodzielnie”
 core:true,                // opcjonalnie: pytanie należy do szybkiego screeningu
 scr:`...`}                // opcjonalnie: zadanie dla wtyczki w screeningu, zamiast task (zwykle odczyt z ogłoszenia)
```

Flagi: `R(tytuł, opis, kosztMin, kosztMax, argumentNegocjacyjny)`. Argument trafia do pisma negocjacyjnego, więc pisz go jako zdanie gotowe do wklejenia. `G()` przyjmuje tylko tytuł i opis.

Kody odpowiedzi (`opts[i][0]`) i `id` pytań są **kontraktem** — po nich parsery rozpoznają wyniki wklejane z wtyczki, Notion i plików. Zmiana kodu psuje zgodność ze starymi eksportami.

## Przepływ danych

```
adres / mapa / nr działki  →  S.parcel
        ↓
przycisk „Zleć research w Claude Code”  →  claude://code/new?folder=…&q=<zlecenie JSON>  →  research.js start
        →  podagenci (pakiet-N.md → odpowiedz-N.md)  →  research.js zapisz  →  dane/wyniki-widok.js
        →  strona przy otwarciu: przyjmijWyniki()  →  S.a, S.n, S.ogl, S.wyn
   (droga zapasowa) prompty (kopiuj)  →  wtyczka Chrome  →  odpowiedź  →  okno „Wklej wyniki”  →  S.a, S.n
        ↓
eksport listy terenowej (.txt/.csv/Notion)  →  telefon  →  import  →  S.a, S.n
        ↓
flagsAll()  →  paintBar() i viewReport()  →  wycena + pismo negocjacyjne
```

`importGlobal()` **dopisuje**, nie nadpisuje całości: pytania nieobecne w tekście zostają nietknięte. To celowe. Tą samą drogą (`wczytajOdpowiedz()`) wchodzą wyniki z Claude Code, więc format bloków jest kontraktem także dla `research.js`.

`parseNotion()` decyduje o kodzie dopiero na końcu bloku, po przeczytaniu notatki (od 3.7). Jeśli notatka jawnie odmawia wyboru (`odmowaKodu()`: „kodu nie wybieram”, „żadnego nie wybieram”, „bez kodu”), wiersz `[x]` z tego bloku nie wchodzi, a kod z wcześniejszej wklejki jest usuwany i wypisany w komunikacie; kod kliknięty ręcznie albo bez znacznika zostaje z ostrzeżeniem. Odmowa jednego konkretnego kodu („Kodu „studnia” nie wybieram”) nie liczy się jako odmowa całości. Pola tekstowe nie przyjmują zaślepek („brak w ogłoszeniu”, „n/d”, „wartość”): `applyAnswer()` odkłada je do `acc.zaslepki`, a `scalZaslepki()` dopisuje je na początek notatki. Nie wracaj do zaznaczania kodu od razu przy wierszu `[x]`: tak w 3.6 powstawały odpowiedzi sprzeczne z notatką, które wyglądały na rozstrzygnięte.

Tekst, który wtyczka dopisuje poza blokami odpowiedzi (zadania niedokończone, pytania do Pawła, podsumowanie sesji), nie trafia do notatek (od 3.8). Blok kończy się na wierszu `kody: …`, na nagłówku końcówki (`naglowekKoncowki()`: „Do dokończenia”, „Zadania niedokończone”, „Pytania na koniec”, samo „Podsumowanie:” w osobnym wierszu) albo na nagłówku `###` bez rozpoznanego kodu. Reszta idzie do `acc.koncowka` → `S.imp` i jest widoczna w komunikacie po imporcie oraz na karcie Start (`dopisekWtyczki()`), do usunięcia przyciskiem. Nagłówek `##` z eksportu Notion (nazwa sekcji) tylko zamyka blok. Nierozpoznany nagłówek `###` musi zamykać blok: w 3.7 zostawiał poprzednie pytanie otwarte i kolejny wiersz `[x]` nadpisywał jego odpowiedź.

Screening ma skróconą drogę: `promptScreening()` → wtyczka → jedno wklejenie → `wczytajOdpowiedz()` → blok `ogl` do `S.ogl` (odczyt ogłoszenia; do `S.meta` tylko w puste pola albo gdy pole też pochodziło z ogłoszenia), odpowiedzi do `S.a`/`S.n`, blok `werdykt` do `S.scr.komentarz` → `werdyktScreening()`.

## Rodzaj nieruchomości: dom albo mieszkanie (od 4.0)

`S.meta.typ`: `dom` (domyślny, także dla audytów sprzed 4.0) albo `mieszkanie`. Wybór na karcie Start (`ustawTyp()`), zapisuje się w JSON. Pytanie albo moduł z polem `typ` należy tylko do tego rodzaju; bez pola do obu. `allChecks()`, `wTrybie()`, `modulyTrybu()`, `flagsAll()`, `fieldChecks()`, `zadaniaScreeningu()` i raport filtrują po rodzaju, a parsery importu patrzą na `allChecksRaw()`, żeby wklejka z pytaniami drugiego rodzaju nie szła do kosza. Odpowiedzi pytań ukrytych po zmianie rodzaju zostają w stanie.

- Dom: wszystko jak dotąd. Mieszkanie: bez Gruntu (`m1`) i Drogi (`m6`), bez planu dla własnej działki (`p_*` poza `p_konserw`), bez legalności budowy, dachu i azbestu (`b_pozwolenie`, `b_samowola`, `b_pokrycie`, `b_dach`, `b_azbest`), bez przyłączy działki (`u_*` poza `u_internet`), bez `s_natura` i `s_drzewa`. Za to sekcja **Blok** (`m10`, pytania `l_*`): prawo do lokalu, grunt pod budynkiem, technologia, poziomy, piętro i winda, opłaty, remonty, zaległości, pomieszczenia przynależne, części wspólne. Kwoty we flagach `l_*` są 0 (zależą od udziału i uchwał, niezweryfikowane), argumenty negocjacyjne są.
- Etykiety „domu/mieszkania” idą z `nazwaLokalu()` (dane oferty, rozbieżności, fakty w zleceniu, prompt screeningu). Pole powierzchni działki i jej porównanie z ewidencją są tylko dla domu. Karta nasłonecznienia siedzi w `m1`, więc przy mieszkaniu jej nie ma.

## Tryby

`S.tryb`: `''` (nie wybrano, widać tylko Start), `screening` albo `pelny`. Zapisuje się w JSON. `migruj()` otwiera audyt sprzed 3.0 jako pełny, jeśli ma odpowiedzi albo notatki.

- Do screeningu należy pytanie z `core:true`. `wTrybie()` filtruje pytania w widokach, bilansie, pasku i prompcie sekcji. `flagsAll()` bez argumentu idzie za trybem, `flagsAll(true)` liczy zawsze same pytania podstawowe (tak liczy werdykt wstępny, także po poszerzeniu).
- Odpowiedzi pytań ukrytych nigdy nie są kasowane. `poszerz()` zmienia tryb na `pelny` i zapisuje `S.decyzja={v:'dalej',ts}`. Przejście w drugą stronę nie istnieje, za to werdykt wstępny jest dostępny z raportu pełnego (`RAP_WIDOK='screening'`, zmienna widoku, nie stanu).
- Pole `scr` zastępuje `task` tylko w prompcie screeningu. Pisz je tak, żeby wtyczka nie wybierała kodu na podstawie milczenia ogłoszenia.
- Zakładka Oględziny i Negocjacje istnieją tylko w trybie pełnym. Pełna treść księgi siedzi w `S.kw` i trafia do `promptKsiega()`.
- **Ogłoszenie i audyt to dwa źródła, nie scalaj ich.** `S.ogl` trzyma odczyt ogłoszenia, `S.meta` twoje dane (z nich idą obliczenia). `rozbieznosci()` zestawia je obok siebie, z ewidencją dla działki, a `uwagiSpojnosci()` dokłada niepewne dopasowanie i inną działkę wskazaną przez wtyczkę. Rozjazd jest ustaleniem (pomyłka, inna oferta, zawyżone parametry), więc pokazuj go nad werdyktem i nie pozwalaj mu dać zielonego światła. W 3.1 ogłoszenie nadpisywało wpis i ta informacja ginęła.

**Kody odpowiedzi w promptach zawsze z opisem** (`opisKodow()`, format `kod = opis`). Same nazwy kodów wtyczka interpretuje po swojemu i wybiera źle. Przy tak/nie opis w aplikacji jest równy kodowi („tak = Tak”), a wtyczka uznała to za brak opisu i odmówiła wyboru; dlatego `OPIS_YN` daje w prompcie „Tak, odpowiedź twierdząca na pytanie z nagłówka”, a etykiety przycisków zostają krótkie.

## Decyzje projektowe i ich powody

**Jeden plik.** Ma działać offline, z pendrive'a, bez budowania. Nie dziel na moduły bez wyraźnej prośby.

**Kolejność sekcji w eksporcie ≠ kolejność zakładek.** Zakładki są ułożone logicznie, `FIELD_ORDER` w eksportach idzie za przebiegiem spotkania: najpierw to, co widzisz i o co pytasz, na końcu dokumenty czytane w domu.

**Lista terenowa** to `src==='wlasne'` **lub** `mode==='field'`. Nawet jeśli raport poda rodzaj gruntu, na miejscu i tak patrzysz, czy w rowie stoi woda.

**Wycena obniżki opiera się na dolnej granicy** szacunków, nie na sumie górnych. Suma najgorszych scenariuszy daje kwotę nie do obronienia w rozmowie. Do tego twardy limit 15% ceny — powyżej niego narzędzie mówi wprost, że pytanie brzmi „czy kupować", nie „ile utargować".

**Pismo negocjacyjne bierze 5 najmocniejszych argumentów,** nie wszystkie. Długa lista pretensji zamyka rozmowę.

**Ponowne kliknięcie zaznaczonej opcji ją odznacza.** Bez tego przypadkowy klik zostawał w audycie jako potwierdzona odpowiedź i zawyżał kompletność.

## Moduł słoneczny

Pozycja słońca liczona lokalnie, bez API — algorytm w `sunPos()` daje dokładność setnych części stopnia.
Sprawdzian poprawności: górowanie w przesilenie zimowe musi wynosić `90 − szerokość − 23,44`, w letnie
`90 − szerokość + 23,44`, w równonoc `90 − szerokość`. Jeśli te trzy liczby się zgadzają, algorytm działa.

Uwaga na pułapkę, która już raz wystąpiła: `Date.UTC` obcina ułamkowe godziny, więc czasy liczy się
przez dodanie milisekund do północy (`utcOf()`), nigdy przez podanie ułamka w argumencie godziny.

**Cienie z otoczenia (od 3.5) liczą się z NMPT GUGiK** (model pokrycia terenu: dachy i korony drzew, oczko 0,5 m).
Usługa WCS (`NMPT_URL`, `NMT_URL`) działa, ale nie wysyła nagłówka CORS, więc strona nie pobierze jej `fetch`-em. Od 4.5
robi to `research.js` (`modelPobierz()`, samo przy `start` i `zapisz`, osobno `node research.js model <id działki>`) i zapisuje
`dane/modele/<działka>.js`, a otwarta strona wczytuje plik sama (`sprawdzModel()` → `przyjmijModelZPliku()`). Polecenie
„Audyt nieruchomości: pobierz model terenu” pochodzi z przycisku na karcie słońca. Drogą zapasową zostaje ręczny plik
`result.asc` (`wczytajModel()` → `parseAsc()` → `przyjmijModel()`). Po „Usuń model” `S.modelBez` pilnuje, żeby nie wrócił sam. Model siedzi w `S.nmpt` i opcjonalnie `S.nmt`
(Int16 w decymetrach, base64), w pamięci w `NMPT_MEM` z pamięcią podręczną wyników w `g.cache`.
Współrzędne: `doPL92()` / `zPL92()` (Gauss-Krüger, GRS80). Sprawdzian: narożniki działki 302104_2.0010.259/26
muszą wyjść w PL-1992 z dokładnością do 0,5 m wobec geoportalu (np. N 517765,99 / E 362723,37).
Cień: `maskaCienia()` idzie od komórki w stronę słońca i sprawdza, czy coś wystaje ponad promień (próg 0,3 m).
Bez wczytanego modelu karta wraca do wersji z jednym budynkiem (`sunCardProsta()`) i wysokością z ręki, a na jej górze
stoi wyróżniona ramka pobierania (`modelBlok()`, klasa `modelcta`). Nie chowaj jej niżej: w 3.5 zwykła ramka ginęła
i karta wyglądała, jakby nowej wersji nie było.
Google Photorealistic 3D Tiles odpada: płatne, ograniczone do dużych miast, a klucz API w publicznym repozytorium to wyciek.

## Ograniczenia techniczne — nie próbuj ich obchodzić

- **Księgi wieczyste mają captcha.** Żaden automat ich nie odczyta. Prompt dla `kw_nr` zakłada, że numer i captcha wpisuje człowiek. W screeningu numer bierze się z ogłoszenia (`scr`), a pełną treść człowiek wkleja w karcie księgi.
- **Dane właścicielskie z ewidencji nie są publiczne.** Grupa rejestrowa działki drogowej wymaga telefonu do wydziału geodezji.
- **Atrybuty EGiB bywają puste** także w geoportalach powiatowych (sprawdzone na powiecie poznańskim). To norma, nie awaria — instrukcje muszą to uwzględniać.
- **Przy otwarciu z `file://`** przeglądarka blokuje zapytania sieciowe. Wyszukiwanie adresu, ULDK i skan okolicy działają dopiero po wrzuceniu na hosting. Kod ma to obsłużone komunikatami, nie „naprawiaj” tego.
- **Kafelki OpenStreetMap z `file://` są blokowane** (OSM wymaga nagłówka Referer, którego plik z dysku nie wysyła). Dlatego domyślny podkład to ortofotomapa GUGiK z działkami KIEG (`warstwyMapy()`), a OSM jest dostępny tylko na hostingu. Nie wracaj do OSM jako jedynego podkładu.
- **Wtyczka Claude w Chrome** bywa zablokowana ustawieniami konta lub organizacji. Wtedy nie pomoże żadna zmiana promptu.

## Styl tekstów w aplikacji

Polszczyzna naturalna, nie kalka z angielskiego. Strona czynna zamiast biernej, czasownik zamiast rzeczownika odczasownikowego. Bez korpo-fraz i bez myślników em w środku zdania jako pauzy. Ton partnerski, nie pouczający: „warto pamiętać”, nie „tylko pamiętaj”. Konkret zamiast metafory. Kwoty zawsze w widełkach, nigdy jednej liczby.

## Przy każdej zmianie

1. Kopia pliku przed edycją.
2. Zmiana.
3. `node --check` na wyciągniętym skrypcie.
4. Test funkcjonalny wszystkich widoków: `node test/funk.js`. Po zmianach w parserach i eksportach także `node test/regresja.js index.html <kopia poprzedniej wersji>` i `node test/roundtrip.js`. Po zmianach w `research.js`, w zleceniu albo w imporcie wyników: `node test/research.js`. Nowy przypadek z życia dopisz do `CASES` w `regresja.js`, zanim naprawisz błąd.
5. Podbicie `APP.ver` i wpis w `CHANGELOG.md`.

## Research audytu w Claude Code (`research.js`)

Od 4.0 research w rejestrach robi Claude Code z podagentami, a nie wtyczka Chrome. Przycisk „Zleć research w Claude Code” (karta Start w screeningu i pełnym audycie, karta na górze każdej sekcji) otwiera nową rozmowę w zakładce Code linkiem `claude://code/new?folder=<projekt>&q=…`. Wiadomość zaczyna się od **„Audyt nieruchomości: zrób research.”** i niesie zlecenie w JSON: rodzaj (`typ`), tryb, zakres (`screening`, `braki`, `wszystko` albo id sekcji), adres, link do ogłoszenia, działka ze współrzędnymi, dane oferty, fakty już ustalone, lista id pytań i odpowiedzi już zapisane. Paweł nie chce niczego przeklejać, więc całość robisz sam:

1. Zapisz JSON ze zlecenia do pliku w katalogu roboczym (scratchpad) i uruchom `node research.js start <plik>`. Skrypt zapisuje przebieg w `dane/robocze/<run>/`, dzieli zadania na pakiety po sekcjach (do 5 zadań, małe sekcje sklejone) i pisze `pakiet-N.md` z pełnym poleceniem: kontekst, zasady, lista usług HTTP z adresami podstawionymi pod tę nieruchomość, treść zadań z `task`/`scr` z `index.html` i format odpowiedzi z kodami. W screeningu i bez identyfikatora działki pierwszy pakiet to „Ogłoszenie i działka” (blok `ogl`). Wynik `start` podaje ścieżki i gotowe polecenie dla podagenta.
2. Dla każdego pakietu uruchom podagenta (general-purpose) z poleceniem z wyniku `start`: przeczytaj `pakiet-N.md`, wykonaj zadania, zapisz odpowiedź do `odpowiedz-N.md` w formacie z pliku. Pakiety bez przeglądarki puszczaj równolegle, te oznaczone „może wymagać przeglądarki” najwyżej dwa naraz, bo wbudowana przeglądarka jest jedna. Podagenci tylko czytają: nic nie zapisują w serwisach, nie logują się, nie wysyłają formularzy. Usługi HTTP (ULDK, KIEG, KIPPZP, GDOŚ, SOPO, Overpass, Nominatim, Otodom) odpowiadały 27.11.2026, ceny transakcyjne (RCN przez WFS GUGiK, od 4.1) 28.11.2026, mapy hałasu (geoserver GIOŚ, runda 2017) i tereny górnicze (MIDAS PGI) 26.12.2026; powódź (Hydroportal ISOK) 26.12.2026; geoportale powiatowe, Street View, wyszukiwarka pozwoleń RWDZ GUNB i rejestr PRTR wymagają przeglądarki. Gdy podagent czegoś nie skończy, wypisuje to pod „## Do dokończenia” i to trafia do `S.imp` (karta dopisku na Starcie), nie do notatek.
   Gdy zlecenie ma `c_rcn` i współrzędne, `start` sam pobiera Rejestr Cen Nieruchomości i zapisuje `rcn.json` (porównywalne transakcje, mediany, półrocza). Podagent pakietu z `c_rcn` dostaje gotowe liczby, a pakiet „Dawne ogłoszenia sprzedanych …” zapisuje tablicę JSON do `ogloszenia-rcn.json` zamiast bloków markdown. `zapisz` łączy jedno z drugim w `wynik.rcn`, strona trzyma to w `S.rcn` i pokazuje w sekcji Cena, w raportach i w piśmie (od 4.2). Bez tego tabela z datami i linkami ginęła w notatce.
3. Przy screeningu dopisz sam plik `odpowiedz-werdykt.md` z blokiem ``### Podsumowanie screeningu  `werdykt` `` i notatką (dwa, trzy zdania: co zatrzymuje zakup, cena na tle rynku, o co dopytać sprzedającego), na podstawie odpowiedzi podagentów. Ten blok trafia do `S.scr.komentarz`. Nazwa pliku musi pasować do `odpowiedz-N.md`, więc użyj kolejnego numeru po pakietach.
4. `node research.js zapisz <run> [--uwagi "czego nie udało się sprawdzić"]`: scala odpowiedzi, przepuszcza je przez parser aplikacji (`wczytajOdpowiedz()` w `test/harness.js`), wypisuje nierozpoznane nagłówki, pytania bez wyniku, flagi i werdykt wstępny, i zapisuje `dane/wyniki-widok.js` (`window.AUDYT_FOLDER`, `window.AUDYT_WYNIKI={ts, zakres, klucz:{adres, ogloszenie, dzialka}, tekst, podsumowanie}`) oraz kopię `dane/wyniki/<run>.md`. Napraw w `odpowiedz-N.md` to, co skrypt wypisał jako nierozpoznane (literówka w kodzie, własny nagłówek), i uruchom `zapisz` jeszcze raz.
5. Przekaż Pawłowi zwykłymi zdaniami: ile odpowiedzi weszło, czerwone i żółte flagi, krytyczne otwarte, czego nie udało się sprawdzić, i że niczego nie musi odświeżać ani wczytywać: `index.html` otwarty z dysku bierze wyniki sam w ciągu pół minuty (od 4.5 `sprawdzPliki()` co 20 s i po powrocie do karty, `przyjmijWyniki()` tylko gdy klucz pasuje do audytu i wynik jest nowszy niż `S.wyn.ts`). Odpowiedzi, które wynik zmienił, strona wypisuje z przyciskiem „Przywróć” (`zmianyWynikow()`). Z hostingu plik wyników się nie wczyta, tam zostaje okno „Wklej wyniki” z treścią `dane/wyniki/<run>.md`.

`dane/` jest w `.gitignore` (repozytorium jest publiczne): nie commituj, nie publikuj jako Artifact. Plik `wyniki-widok.js` trzyma ostatni przebieg i do 12 poprzednich (`AUDYT_WYNIKI_INNE`, od 4.5), żeby wynik nie zginął przed otwarciem audytu; strona pamięta w `S.wyn.ts`, który już wczytała, więc kolejny `zapisz` z nowym zleceniem wchodzi jako dopisanie, a ten sam plik drugi raz nie wejdzie. Kody odpowiedzi, id pytań i format bloków są tym samym kontraktem co przy wtyczce: `research.js` bierze je z `index.html`, niczego nie dubluje. Test całej drogi: `node test/research.js` (katalog tymczasowy, `AUDYT_DANE`). Strona testowa przed wydaniem: `.claude/launch.json` ma konfigurację `audyt` (port 8773, folder projektu); z `http://127.0.0.1:8773/` strona zna folder projektu dzięki `node research.js folder`, które zapisuje sam `window.AUDYT_FOLDER`, gdy pliku wyników jeszcze nie ma.

## Baza ogłoszeń (`baza-ogloszen/`)

Osobne narzędzie obok aplikacji: lista domów, które Paweł już widział, ze statusem i historią cen. Opis dla Pawła w `baza-ogloszen/README.md`. Od szukacza 1.8 widok bazy to zakładka „Oferty” w `szukacz-nieruchomosci/index.html` (czyta `../baza-ogloszen/dane/baza-widok.js`); `baza-ogloszen/index.html` tylko tam przekierowuje. Nie odtwarzaj osobnej strony bazy: Paweł chce mieć wszystko w jednej. Do bazy trafiają też ogłoszenia spoza szukacza, gdy Paweł poda link albo opis. Gdy Paweł wkleja link do ogłoszenia (albo kilka) bez innego polecenia, dodaj je do bazy:

1. Otodom: `node baza-ogloszen/baza.js dodaj <link>`. Skrypt sam czyta dane ze strony.
2. Inne portale: odczytaj stronę (web-fetch albo przeglądarka; OLX odrzuca zwykłe zapytania, Facebook wymaga logowania, wtedy poproś o treść posta) i podaj pola: `dodaj <link> cena=… miejscowosc=… gmina=… ulica=… metraz=… dzialka=… pokoje=… rok=… typ=dom`. Pól, których ogłoszenie nie podaje, nie zgaduj, tylko je pomiń. Przy mieszkaniu wpisz piętro w `rodzaj` (`rodzaj="blok, 2. piętro"`, `rodzaj=parter`): po piętrze baza odróżnia mieszkania z jednego bloku, a bez niego pyta zamiast scalać.
3. Przekaż wynik zwykłym zdaniem. MOŻLIWY DUPLIKAT (kod wyjścia 2) niczego nie zapisuje: porównaj zdjęcia albo opis obu ogłoszeń i zapytaj, czy to ten sam dom (`--do N`), czy inny (`--nowy`).
4. Status: `status N <status> [powód]`. Przy odrzuceniu dopytaj o powód, jeśli go nie podał, bo powód jest tym, co oszczędza mu czas przy kolejnym trafieniu.
5. Notatki mają rodzaj i strona pokazuje je na wierzchu karty, każdy rodzaj w osobnej ramce. Przypisz rodzaj sam, z sensu zdania: wahanie, obawa, „nie wiem, czy” → `waham N <tekst>`; coś do sprawdzenia, zapytania, dokument do obejrzenia → `sprawdzic N <tekst>`; ścieżka do pliku albo link do raportu → `raport N "<ścieżka|link>" [opis]` (ścieżkę w cudzysłowie, bo bywają spacje); reszta → `notatka N <tekst>`. Gdy Paweł pisze, że coś sprawdził albo wątpliwość odpadła, zamknij punkt z wynikiem: `zamknij N <nr notatki> <wynik>` (numery pokazuje `pokaz N`). Nie usuwaj notatek, które się zdezaktualizowały, tylko je zamykaj; `usun-notatke` służy do pomyłek.

6. Przegląd zmian („Baza ogłoszeń: sprawdź zmiany w ogłoszeniach”, przycisk na stronie):
   a. `node baza-ogloszen/baza.js przeglad start`: sam sprawdza linki z Otodom (cena, zniknięcie, „rezerwacja” w tytule) i wypisuje resztę.
   b. Linki z innych portali otwórz (curl, a gdy blokuje: przeglądarka) i sprawdź cenę, rezerwację, czy ogłoszenie nadal jest. Zmiana ceny: `cena N <kwota> <link>`. Rezerwacja: `notatka N Przegląd: …` z datą i portalem. Zniknięcie albo „sprzedane”: `sprawdzic N Przegląd: ogłoszenie na Otodom zniknęło (data). …` (ten początek tekstu rozpoznaje strona; przy innym portalu dopisz go w treści dalej). Statusu przy zniknięciu nie zmieniaj sam: decyduje Paweł.
   c. Dla każdego aktywnego ogłoszenia poszukaj tego samego domu w innych ogłoszeniach: Otodom, OLX, Adresowo, okolica.pl, nieruchomosci-online, Gratka, Morizon, także jako nowe ogłoszenie na tym samym portalu (sprzedający często dodają ogłoszenie od nowa zamiast je zmienić). Fraza do szukania jest w wyniku `przeglad start`. Kandydata dodaj przez `dodaj <link> pola…`: rozpoznanie duplikatu dopisze link i zapisze zmianę ceny. Przy MOŻLIWYM DUPLIKACIE porównaj zdjęcia albo opis i użyj `--do N` albo pomiń. Na jedno ogłoszenie wystarczą 2–3 wyszukiwania.
   d. `przeglad koniec [uwagi]`: zapisuje listę zmian, którą strona pokazuje na górze (od szukacza 1.13 zwiniętą pod przyciskiem „Pokaż zmiany”), a zmiany każdego ogłoszenia także w nim samym (`historiaPrzegladow`, od bazy 1.6; karta pokazuje je w „Historii i szczegółach”). Przekaż Pawłowi tę listę zwykłymi zdaniami: co potaniało, co zniknęło, co pojawiło się jako nowe ogłoszenie, co bez zmian. W uwagach wpisz, czego nie udało się sprawdzić. Przy sekcji „ZNIKNĘŁY, DO DECYZJI” zapytaj o każde ogłoszenie: status Nieaktualne (`status N nieaktualne`, zamyka notatkę sam) czy „nadal jest” (`zamknij N <nr notatki> ogłoszenie nadal jest`). Strona pokazuje te ogłoszenia w ramce z przyciskami „Nieaktualne” i „Nadal jest”, które otwierają rozmowę z takim poleceniem.

Przyciski w zakładce Oferty („+ Dodaj ogłoszenie”, „Zmień status”, „Dodaj notatkę”, „Sprawdź zmiany w ogłoszeniach”, a w zakładce Znalezione „Dodaj do bazy” z numerem `Z…`) otwierają nową rozmowę w zakładce Code linkiem `claude://code/new?folder=…&q=…` z gotowym początkiem polecenia: „Dodaj do bazy ogłoszeń: …” albo „Baza ogłoszeń, #N (miejscowość, cena): zmień status na …”. Traktuj je jak wklejony link albo polecenie zmiany statusu. Polecenie „Baza ogłoszeń: zaimportuj … z pliku „…json” w folderze Pobrane” pochodzi z przycisku przenoszenia dawnych ofert z przeglądarki albo ofert z wtyczki: znajdź plik w `~/Downloads` i uruchom `node baza-ogloszen/baza.js import <plik>`, a możliwe duplikaty pokaż Pawłowi. Folder projektu strona bierze z `window.BAZA_FOLDER`, który `baza.js` zapisuje w `dane/baza-widok.js`.

Dane leżą w `baza-ogloszen/dane/` (w `.gitignore`, repozytorium jest publiczne). Nie commituj ich, nie publikuj jako Artifact i nie wysyłaj nigdzie. Zmieniaj je tylko przez `baza.js`: skrypt robi kopię przed każdym zapisem i odświeża plik dla zakładki Oferty w szukaczu. Kody statusów (`nowe`, `analiza`, `kontakt`, `wizja`, `zainteresowany`, `przemyslenie`, `nieaktualne`, `niezainteresowany`; dwa ostatnie to `NIEAKTYWNE`: poza filtrem „Aktywne” i poza przeglądem) są kontraktem z widokiem i plikiem danych. Po zmianie w `baza.js` uruchom `node baza-ogloszen/test/test.js`.

## Szukanie ogłoszeń przez Claude (`szukacz-nieruchomosci/znalezione.js`)

Przycisk „Szukaj nowych ogłoszeń z Claude” w szukaczu otwiera rozmowę z poleceniem, które zaczyna się od „Szukacz: szukaj nowych ogłoszeń. Profil: „…””, a pod nim stoją kryteria z formularza (cały prompt szukacza, razem z gotowymi adresami Google). Kryteria z wiadomości są ważniejsze od wszystkiego, co pamiętasz z innych rozmów. Paweł nie chce niczego przeklejać, więc wszystko robisz sam.

**Kilka profili naraz (od szukacza 1.12).** Gdy Paweł zaznaczy kilka profili, wiadomość zaczyna się od „Szukacz: szukaj nowych ogłoszeń. Profile: „A”, „B””, a prompt ma kryteria wspólne, potem „PROFIL 1: „A”” i „PROFIL 2: „B”” z tym, czym profile się różnią, i jedną listę źródeł oraz adresów startowych. Robisz jedno szukanie, nie osobne na każdy profil: to jest cały sens tej opcji, bo źródła są te same, a każde przejście kosztuje. Każdy podagent przechodzi swoje źródła raz i ocenia każde ogłoszenie według wszystkich profili. Ogłoszenie pasuje, jeśli spełnia kryteria wspólne i kryteria twarde co najmniej jednego profilu; kryteriów z różnych profili nie łączysz (cena z wtórnego i rok budowy z pierwotnego to nie jest dopasowanie). Różnice w krokach niżej są oznaczone „kilka profili”.

1. `node szukacz-nieruchomosci/znalezione.js start "<profil>"`. Wynik mówi, ile ogłoszeń już znamy i ile dni minęło od ostatniego szukania tym profilem (`DNI_OD_OSTATNIEGO`). Kilka profili: `start --profil "A" --profil "B"`, nazwy dokładnie jak w nagłówku wiadomości i w tej samej kolejności; `DNI_OD_OSTATNIEGO` liczy się wtedy od najdawniejszego szukania tymi profilami, a „brak”, gdy któregoś jeszcze nie szukano.
2. Puść równolegle podagentów (zwykle 3, każdy dostaje pełne kryteria z wiadomości i swój zakres):
   a. Google z wykluczeniem portali z listy i lokalne portale (adresy startowe z kryteriów);
   b. strony biur: te z kryteriów i biura z okolicy;
   c. źródła zaznaczone w profilu: licytacje komornicze, przetargi gmin, AMW, KOWR, syndycy, spółdzielnie. Gdy profil żadnych nie zaznacza, pomiń tego podagenta.
   d. portale z linii „Portale do przejrzenia”, gdy kryteria ją mają (od szukacza 1.15: Paweł usunął je z listy portali do pominięcia, więc chce je widzieć): wyszukiwarka portalu z filtrami z kryteriów (typ, miejsce, cena, metraż), sortowanie od najnowszych, ogłoszenia otwierasz. Otodom odpowiada na zwykłe zapytania, OLX je odrzuca i wtedy potrzebna jest przeglądarka. Bez tej linii nie przeglądasz portali z listy domyślnej (Otodom, OLX, Gratka i inne), także z wyników Google.
   Podagenci pomijają abyhom.pl (przekleja stare ogłoszenia z OLX, łapie kliknięcia; skrypt i tak go odrzuca, lista `ZABLOKOWANE` w `znalezione.js` i `ZAWSZE_POMIJANE` w szukaczu). Każdy podagent otwiera ogłoszenia (nie ocenia po tytule), niczego nie zmyśla i zwraca tablicę JSON: `url, zrodlo, tytul, typ, miejscowosc, gmina, ulica, cena, metraz, dzialka, pokoje, rok, dataOgl, ocena (0–100), uwagi` (co pasuje, czego brakuje). Ma zwrócić wszystko, co spełnia kryteria twarde, i ogłoszenia „prawie pasujące”. Nie odsiewa sam znanych ogłoszeń, to robi skrypt. Ogłoszenia starsze niż `DNI_OD_OSTATNIEGO` + 2 dni może pominąć, ogłoszeń bez daty nie pomija. Kilka profili: każdy podagent dostaje cały prompt ze wszystkimi profilami, a do każdego ogłoszenia dopisuje pole `profile` z numerami profili z promptu, do których ono pasuje (np. `[1]` albo `[1, 2]`); przy „prawie pasującym” numer profilu, do którego prawie pasuje, a w `uwagi`, czego mu brakuje. Wymaganie świeżości z jednego profilu (np. „ostatnie 3 dni”) dotyczy tylko tego profilu.
3. W tym czasie sam przejrzyj Facebooka (Claude w Chrome, czyli przeglądarka Pawła z jego logowaniem). Tylko czytasz: nie komentujesz, nie dołączasz do grup, nie piszesz wiadomości, niczego nie wysyłasz. Jeśli Chrome nie jest podłączony albo Facebook prosi o logowanie, napisz to i idź dalej bez Facebooka. Zapytania i adresy są w sekcji „FACEBOOK: NOWE GRUPY I MARKETPLACE” na końcu wiadomości (od szukacza 1.14). Strona nie kieruje już do wtyczki Chrome, więc te kroki ją zastępują:
   a. Grupy z kryteriów: otwórz grupę z `?sorting_setting=CHRONOLOGICAL`, przeczytaj posty z ostatnich `DNI_OD_OSTATNIEGO` dni (najwyżej 7) i spisz oferty w tym samym formacie, z linkiem do posta.
   b. Nowe grupy: dla każdego zapytania z sekcji otwórz wyszukiwarkę grup i spisz grupy, których nie ma wśród znanych z kryteriów. Pomiń grupy ze słowami z „Pomiń grupy, które mają w nazwie” i grupy bez związku z nieruchomościami albo z okolicą. Grupy, które da się czytać bez dołączania (publiczne albo te, do których Paweł już należy), przejrzyj jak w punkcie a. Prywatnych nie ruszaj, tylko je wypisz.
   c. Marketplace: otwórz adresy z sekcji, przewiń wyniki i otwórz ogłoszenia, które z karty wyglądają na pasujące (cena, miejscowość, typ). Kategoria pokazuje okolicę ustawioną w Marketplace Pawła; jeśli to inne miasto niż w kryteriach, napisz to i oprzyj się na wyszukiwaniu. Link podawaj jako `https://www.facebook.com/marketplace/item/<numer>/` (skrypt rozpoznaje go po numerze), `zrodlo: "facebook marketplace"`.
   Na jedno szukanie najwyżej kilkanaście grup (znane i nowe razem) i kilkadziesiąt kart Marketplace. Kilka profili: każdą grupę i Marketplace przeglądasz raz i oceniasz według wszystkich profili, z polem `profile` jak u podagentów.
4. Złóż wszystko w jeden plik JSON w katalogu roboczym i uruchom `node szukacz-nieruchomosci/znalezione.js dodaj <plik> --profil "<profil>" --zrodla "google, biura, facebook, marketplace, …"`. Skrypt zapisuje każde ogłoszenie, rozpoznaje znane po linku, numerze ogłoszenia i parametrach (te same reguły co baza ogłoszeń) i sprawdza też bazę ogłoszeń, której nie zmienia. Kilka profili: `dodaj <plik> --profil "A" --profil "B" --zrodla …` w tej samej kolejności co w wiadomości, bo numery w `profile` odnoszą się do tej kolejności. Ogłoszenie bez pola `profile` dostaje wszystkie profile; nierozpoznany numer albo nazwę skrypt wypisuje.
5. Wyniki są widoczne w zakładce „Znalezione” szukacza (`szukacz-nieruchomosci/index.html#znalezione`), z numerem, datą, profilem i linkiem; skrypt odświeża `dane/znalezione-widok.js` przy każdym zapisie. Pawłowi pokaż tylko sekcję NOWE: link, miejscowość, cena, metraż, działka, co pasuje, czego brakuje. Kilka profili: przy każdym ogłoszeniu napisz, do którego profilu pasuje (raport skryptu ma to w „pasuje do”), i podaj, ile nowych przyszło na każdy profil. Przy „może to samo co …” porównaj zdjęcia albo opis, zanim podasz je jako nowe. Zmiany cen i domy już będące w bazie podaj jednym, dwoma zdaniami. Nowe grupy z Facebooka podaj osobną listą (nazwa, link, liczba członków, publiczna czy prywatna, czy coś w niej było), żeby Paweł dopisał dobre w profilu; sam ich nigdzie nie zapisuj. Na końcu: ile znanych pominąłeś i które źródła się nie otworzyły. Zapytaj, które nowe dodać do bazy ogłoszeń (tam trafiają tylko ciekawe).

Dane: `szukacz-nieruchomosci/dane/znalezione.json` (w `.gitignore`, kopie w `dane/kopie/`). Zmieniaj je tylko przez skrypt. Ogłoszenia usuwasz poleceniem `usun <Z12 …>` albo `usun --domena <domena>`. Kopie zapasowe profili nadal robi Paweł przyciskiem w szukaczu; przycisk przypomina o niezapisanych zmianach w profilu. Po zmianie w `znalezione.js` uruchom `node szukacz-nieruchomosci/test/znalezione.js` (katalogi tymczasowe, prawdziwych danych nie dotyka).

Lista portali do pominięcia (`pomijane` w stanie profilu) zapisuje się także pusta (od 1.15): pusta tablica znaczy, że profil nie pomija żadnego portalu, a brak pola to lista domyślna. Portale z listy domyślnej, których profil nie pomija, `zrodlaTekst()` wypisuje w linii „Portale do przejrzenia” i dopisuje do kroku 1 w „Jak pracować”; przy domyślnej liście prompt jest taki sam jak przed 1.15. Przy kilku profilach pomijany jest tylko portal, który pomijają wszystkie.

Prompt dla kilku profili składa `buildPromptMulti()` w `szukacz-nieruchomosci/index.html`: kryteria wspólne to te same zdania w tej samej kategorii (twarde, elastyczne, mile widziane) we wszystkich profilach, a wyszukiwania łączy `scalDoSzukania()` z profili o tym samym typie, transakcji i miejscu. Prompt jednego profilu (`buildPrompt()`) ma zostać znak w znak taki jak przed 1.12; po zmianach w tych funkcjach porównaj go ze starszą wersją strony. Sekcję o Facebooku dokleja `facebookTekst()` tylko do polecenia dla Claude Code (od 1.14), więc prompt do kopiowania jej nie ma.
