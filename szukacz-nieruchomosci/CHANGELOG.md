# Historia zmian

Dwa numery wersji: aplikacja (`APP.ver` w `index.html`, widoczny w nagłówku) i wtyczka (`version` w `wtyczka/manifest.json`, widoczny w okienku i w skanerze). Podbijaj przy każdej zmianie funkcjonalnej.

## Aplikacja 1.15 · 2026-12-12: portale usunięte z listy pomijanych zostają usunięte i Claude je przegląda
- Puste pole „Portale, które pomijasz” zapisuje się jako pusta lista. Wcześniej strona traktowała je jak brak ustawienia: po odświeżeniu wracało 12 domyślnych portali, a polecenie dla Claude i prompt brały listę domyślną już przed odświeżeniem.
- Portal z listy domyślnej, który usuniesz z pola (np. otodom.pl), trafia do polecenia jako „Portale do przejrzenia: …” z prośbą o przejrzenie wyszukiwarki portalu z filtrami z profilu, od najnowszych. W „Jak pracować” krok 1 dopuszcza ogłoszenia z tych portali w wynikach Google. Wcześniej Claude i tak brał z Google tylko strony biur, lokalne portale i strony prywatne, więc usunięcie portalu z listy niczego nie zmieniało. CLAUDE.md ma na to podagenta d.
- Przycisk „Przywróć domyślną listę” pod polem. Opis pola mówi, co robi usunięcie portalu i puste pole.
- Przy domyślnej liście prompt jest znak w znak taki sam jak w 1.14 (porównane w przeglądarce).
- Sprawdzone w przeglądarce: puste pole po odświeżeniu zostaje puste, usunięcie samego otodom.pl (bez `-site:otodom.pl`, z linią „Portale do przejrzenia: otodom.pl”), przycisk przywracania, dwa profile (portal usunięty w jednym trafia do przejrzenia). Testy: `node szukacz-nieruchomosci/test/znalezione.js`, `node szukacz-nieruchomosci/test/ocena.js`. Niesprawdzone: jak Claude poradzi sobie z wyszukiwarką Otodom i OLX przy prawdziwym szukaniu.

## Aplikacja 1.14 · baza ogłoszeń 1.6 · 2026-12-12: Facebook w szukaniu z Claude, bez przycisku wtyczki, zmiany z przeglądów w historii ogłoszenia
- Polecenie z przycisku „Szukaj nowych ogłoszeń z Claude” ma na końcu sekcję „FACEBOOK: NOWE GRUPY I MARKETPLACE”: zapytania do wyszukiwarki grup (te same co w skanerze wtyczki), słowa z listy „Grupy na Facebooku do pominięcia” i adresy Marketplace (wyszukiwanie dla typu i miasta oraz kategoria nieruchomości). Claude w Chrome przegląda grupy z profilu, szuka nowych, czyta te, które da się czytać bez dołączania, i przegląda Marketplace. Nowe grupy podaje na końcu do dopisania w profilu. Przy kilku profilach ta sekcja idzie raz, a słowa do pominięcia się sumują.
- Sekcja trafia tylko do polecenia dla Claude Code. Prompt z przycisku „1. Kopiuj prompt” jest bez zmian i nadal nie przegląda Facebooka, bo ten wymaga logowania.
- Usunięty przycisk „Kopiuj profil do wtyczki Chrome (Facebook)” i wskazówki, które kazały używać wtyczki (notatka przy źródłach, pole słów do pominięcia, „Codzienna rutyna” przy „Otwórz wszystkie”, opis zakładki Facebook). Przyciski mają teraz numery 1 i 2. Pliki wtyczki zostają w `wtyczka/`, profil do niej jest w zakładce „JSON”, a okno „Wklej listę linków” nadal przyjmuje oferty z wtyczki.
- Zmiany z przeglądu zostają w samym ogłoszeniu. Wcześniej ceny i statusy trafiały do historii, rezerwacje i zniknięcia do notatek, ale zestawienie „co zmienił przegląd” było tylko na liście ostatniego przeglądu u góry strony (baza trzyma 20 ostatnich). Teraz `przeglad koniec` dopisuje do każdego ogłoszenia ze zmianami wpis `historiaPrzegladow` (data i lista zmian), `pokaz N` go wypisuje, a karta pokazuje „Zmiany z przeglądów” w „Historii i szczegółach”, z liczbą w nagłówku tej części. Przeglądy sprzed tej wersji strona odczytuje z listy ostatnich przeglądów, bez dublowania. Przegląd bez zmian i nowe ogłoszenie dodane w trakcie przeglądu nie dostają wpisu.
- Sprawdzone także: `node baza-ogloszen/test/test.js` (112, dwa nowe dla historii przeglądów) i karta na próbnej bazie z dawnym i nowym przeglądem w przeglądarce.
- Sprawdzone: składnia skryptu, polecenie dla jednego i dla dwóch profili w przeglądarce (sekcja Facebooka raz, słowa z obu profili), `node szukacz-nieruchomosci/test/znalezione.js` (38, nowe: link z Marketplace rozpoznany po numerze mimo innego adresu), `node baza-ogloszen/test/test.js`, `node szukacz-nieruchomosci/test/ocena.js`. Niesprawdzone: sam przegląd Facebooka przez Claude w Chrome; zadziała dopiero przy prawdziwym szukaniu, z Twoim logowaniem.

## Aplikacja 1.13 · 2026-12-12: lista zmian z przeglądu zwinięta
- W zakładce Oferty ramka „Ostatnie sprawdzenie” pokazuje tylko datę, liczbę zmian i przycisk „Pokaż zmiany”. Listę zmian i uwagi z przeglądu rozwijasz sam, a „Zwiń” chowa je z powrotem. Rozwinięta od razu lista zajmowała dużo miejsca nad kartami ogłoszeń.
- Po odświeżeniu strony lista znowu jest zwinięta. Ramka „Zniknęły z Otodom, do decyzji” zostaje na wierzchu, bo czeka na Twoją decyzję.
- Sprawdzone: składnia skryptu (`node --check`), próbna baza z przeglądem w przeglądarce (zwinięta, rozwinięta, znowu zwinięta).

## Aplikacja 1.12 · lista znalezionych 1.5 · 2026-12-11: szukanie kilkoma profilami naraz
- Nad przyciskiem „Szukaj nowych ogłoszeń z Claude” stoi lista zapisanych profili. Profil z formularza jest zaznaczony zawsze, pozostałe dokładasz polem wyboru. Claude dostaje jedno polecenie: kryteria wspólne raz, potem dla każdego profilu tylko to, czym się różni (np. rynek, widełki ceny, rok budowy, stan, miejscowości), i jedną listę źródeł oraz adresów startowych. Każde źródło przechodzi raz i ocenia ogłoszenia według wszystkich profili. Ogłoszenie trafia do wyników, jeśli spełnia kryteria jednego albo drugiego profilu; kryteriów z różnych profili nie łączy.
- Wyszukiwania łączę z profili o tym samym typie, transakcji i miejscu: miejscowości, rodzaje źródeł, grupy i biura sumuję, słowa wymagane i portale do pominięcia biorę te, które mają wszystkie profile, filtr wieku ogłoszeń najdłuższy (albo żaden, gdy któryś profil go nie ma). Profile różnego typu albo z różnych miast dostają osobne adresy startowe, do 14 na grupę.
- Zaznaczenie zapisuje się w przeglądarce i zostaje po przełączeniu profilu u góry. Profil z formularza idzie w wersji z formularza (z pytaniem o zapis niezapisanych zmian), pozostałe w wersji zapisanej. Przycisk pokazuje liczbę profili, a linia pod nim wymienia, z którymi profilami szukasz.
- `znalezione.js start --profil "A" --profil "B"`: ostatnie szukanie każdym profilem i `DNI_OD_OSTATNIEGO` od najdawniejszego z nich. `dodaj … --profil "A" --profil "B"`: ogłoszenie z polem `profile` (numery profili albo nazwy) dostaje tylko profile, do których pasuje, a bez pola wszystkie. Ten sam dom od dwóch podagentów z różnymi profilami dostaje oba. Wpis szukania trzyma listę profili i liczniki na profil, raport podaje przy każdym nowym ogłoszeniu, do których profili pasuje. Dawne `start "nazwa"` i jedno `--profil` działają jak dotąd.
- Po odświeżeniu strony lista „Zapisane profile” wybiera profil, który jest w formularzu (wcześniej stała na pustej pozycji, a strona pisała „Profil bez nazwy”). Uszkodzona lista profili w pamięci przeglądarki nie wywraca już strony.
- Prompt dla jednego profilu, JSON dla wtyczki, podsumowanie i licznik filtrów są takie same jak w 1.11 (porównane znak w znak na czterech profilach: dom, mieszkanie na wynajem, działka, pusty). Przycisk „2. Kopiuj prompt” i zakładka „Prompt” nadal pokazują jeden profil, ten z formularza.
- Sprawdzone: `node szukacz-nieruchomosci/test/znalezione.js` (34 sprawdzenia, nowy test), `node baza-ogloszen/test/test.js` (110), `node szukacz-nieruchomosci/test/ocena.js`, strona w przeglądarce na trzech profilach testowych (dom z rynku wtórnego, dom z rynku pierwotnego, mieszkanie), także w szerokości telefonu. Niesprawdzone: czy aplikacja Claude przyjmie dłuższy adres `claude://`. Dwa pełne profile domu dają ok. 10 tys. znaków polecenia (ok. 15 tys. w adresie), jeden ok. 8 tys.

## Aplikacja 1.11 · baza ogłoszeń 1.5 · 2026-12-09: status „Do przemyślenia” i linki u góry karty
- Nowy status bazy „Do przemyślenia” (kod `przemyslenie`, kolor malinowy): dom nie odpada, ale stoi, dopóki czegoś nie rozważysz. Liczy się do „Aktywnych” i przegląd zmian go sprawdza, bo zmiana ceny może przesądzić sprawę. Słowa „do namysłu”, „do zastanowienia”, „przemyśleć” też go ustawiają. Na liście statusów stoi za „Zainteresowany”, przed nieaktywnymi.
- Linki do ogłoszenia (Otodom, OLX i inne) stoją na karcie zaraz przy miejscowości i ulicy, a nie pod notatkami. Przy długich notatkach trzeba było przewijać, żeby otworzyć ogłoszenie.
- Sprawdzone: `node baza-ogloszen/test/test.js` (110 sprawdzeń, cztery nowe dla statusu), karta na próbnej bazie w przeglądarce, także w szerokości telefonu.

## Lista znalezionych 1.4 · 2026-12-02: mieszkania z rynku pierwotnego bez sklejania
- Przy pierwszym szukaniu profilem „Miesz r. pierwotny” `dodaj` skleił lokale z różnych inwestycji (Osiedle Witaj, Junique, Grunwald Park) w jeden wpis Z96 i zapisał to jako zmiany cen. Powód: w nowych inwestycjach wiele lokali ma tę samą miejscowość, piętro, liczbę pokoi i metraż różny o ułamek metra, a `porownaj()` dopuszcza 2 m² różnicy.
- Teraz przy mieszkaniu bez wspólnego linku albo numeru ogłoszenia lista znalezionych uznaje lokal za znany tylko przy identycznym metrażu. Bliskie trafienia idą do nowych z dopiskiem „może to samo co …”. `porownaj()` w bazie ogłoszeń bez zmian.
- Dane: zapis z 2.12 cofnięty z kopii i powtórzony; zły stan leży w kopiach. Lokale z jednego adresu strony inwestycji dostały w linku parametr `?lokal=…`, a podagenci powinni wpisywać piętro w `rodzaj`.
- Sprawdzone: próba na kopii danych (`ZNALEZIONE_DANE`), `node szukacz-nieruchomosci/test/ocena.js`, `node baza-ogloszen/test/test.js`.

## Baza ogłoszeń 1.4 · lista znalezionych 1.3 · 2026-11-28: numer oferty w parametrze adresu
- `normUrl()` w `baza.js` zostawiała parametry adresu tylko na Facebooku. Strony biur, które trzymają numer oferty w parametrze (EMHOME: `details.php?id=…`), dawały wszystkie ten sam klucz, więc każda nowa oferta z takiej strony była brana za znaną i wpadała do jednego wpisu jako „zmiana ceny”. Przy szukaniu mieszkań 28.11 pięć ofert EMHOME poszło do pominiętych, a Z59 (Plewiska, Tęczowa) dostał w historii ceny dwóch innych mieszkań.
- Teraz poza Facebookiem parametry zostają (posortowane), oprócz śledzących i technicznych (`utm_*`, `fbclid`, `gclid`, `ref`, `sort`, `page` i podobne, lista `SMIECI_URL`). Adresy z rozpoznanym numerem ogłoszenia (Otodom, OLX, Gratka, Morizon, nieruchomosci-online) nadal tracą wszystkie parametry. Ta sama funkcja liczy klucz w bazie ogłoszeń i na liście znalezionych.
- `znalezione.js` eksportuje `zapisz()` (z kopią przed zapisem), żeby poprawki danych szły tą samą drogą.
- Dane: Z59 bez obcych cen (zostaje 599 000 zł z 18.11), pięć pominiętych ofert EMHOME dopisanych jako Z169–Z173. W bazie ogłoszeń nie było sklejonych wpisów.
- Sprawdzone: `node baza-ogloszen/test/test.js` (106 sprawdzeń, w tym dwa nowe dla `details.php?id=`), `node szukacz-nieruchomosci/test/ocena.js`.

## Aplikacja 1.10 · lista znalezionych 1.2 · 2026-11-23: bez abyhom.pl
- abyhom.pl jest pomijany zawsze, niezależnie od profilu: w zapytaniach Google (`-site:abyhom.pl` ponad 12 domen z profilu) i w prompcie szukania. Serwis przekleja ogłoszenia z OLX, także stare i nieaktualne, i tylko łapie kliknięcia.
- `znalezione.js usun <Z12 …>` albo `usun --domena <domena>`: usuwa ogłoszenia z listy (przy domenie zdejmuje jej linki, a ogłoszenie bez innych linków znika). Kopia przed zapisem jak zawsze.
- `znalezione.js dodaj` nie zapisuje ogłoszeń z serwisów z listy `ZABLOKOWANE` (dziś abyhom.pl) i podaje, ile pominął.
- Z listy znalezionych usunięte 49 ogłoszeń z abyhom.pl.

## Aplikacja 1.9 · 2026-11-18: status Nieaktualne i ogłoszenia do decyzji
- Nowy status bazy „Nieaktualne” (ogłoszenie zniknęło: sprzedane albo zdjęte), z własnym kolorem. Razem z „Niezainteresowany” nie liczy się do „Aktywnych”, a przegląd zmian go nie sprawdza.
- Ogłoszenie, które zniknęło w przeglądzie, trafia do pomarańczowej ramki „Zniknęły z Otodom, do decyzji” na górze zakładki Oferty: link do sprawdzenia i dwa przyciski, „Nieaktualne” (zmienia status) i „Nadal jest” (zamyka punkt). Przegląd zapisuje zniknięcie jako punkt „Do sprawdzenia” i sam statusu nie zmienia.
- `baza.js`: status Nieaktualne albo Niezainteresowany zamyka notatkę o zniknięciu; `przeglad koniec` wypisuje osobno ogłoszenia do decyzji; gdy nieaktualny dom wraca w nowym ogłoszeniu, dodawanie to mówi.

## Aplikacja 1.8 · 2026-11-18: wszystko na jednej stronie
- Zakładka „Oferty” pokazuje teraz bazę ogłoszeń (`baza-ogloszen/`): statusy bazy, notatki w ramkach, historię cen, priorytet, przegląd zmian i przyciski otwierające rozmowę z Claude. Dawny katalog w pamięci przeglądarki, z formularzem, gwiazdkami i własnymi statusami, znika, bo dublował bazę.
- Oferty, które zostały w przeglądarce, zakładka proponuje przenieść do bazy: zapisuje je do pliku w Pobranych i otwiera rozmowę z poleceniem importu (`baza.js import` mapuje stare statusy na statusy bazy). Potem można je usunąć z przeglądarki.
- Pole „Wklej oferty z wtyczki” zostaje: linki idą prosto do rozmowy „Dodaj do bazy ogłoszeń”, oferty z wtyczki przez plik i import.
- Nowa zakładka „Znalezione”: lista z `znalezione.js` (numer Z, data znalezienia, profil, link), z szukaniem po numerze i filtrem profilu. Przy ogłoszeniu „Dodaj do bazy” albo numer w bazie, jeśli link już tam jest. Osobna strona `znalezione.html` z wersji 1.7 została usunięta.
- `baza-ogloszen/index.html` przekierowuje do `szukacz-nieruchomosci/index.html#oferty`. Zakładkę można otworzyć z adresu: `#oferty`, `#znalezione`.
- Kopia .json obejmuje już tylko profile (baza i lista znalezionych mają własne kopie w plikach).
- Poprawka: licznik wypełnionych pól w sekcjach liczy tylko sekcje formularza profilu.
- Sprawdzone w przeglądarce na prawdziwych danych (20 ogłoszeń w bazie, 59 znalezionych), także na szerokości telefonu. Niesprawdzone: otwarcie z dysku (`file://`) w Twoim Chrome i to, czy w jego pamięci zostały oferty z dawnej zakładki.

## Aplikacja 1.7 · lista znalezionych 1.1 · 2026-11-18
- Strona `znalezione.html`: wszystkie znalezione ogłoszenia z numerem (Z1, Z2…), datą znalezienia, profilem, którym je znaleziono, i linkami. Pole szukania przyjmuje numer („Z10” albo „10”), miejscowość lub fragment linku; lista profili zawęża widok. Odnośnik pod przyciskiem „Szukaj nowych ogłoszeń z Claude”.
- `znalezione.js` po każdym zapisie odświeża `dane/znalezione-widok.js` (strona otwierana z dysku nie czyta JSON-a). Polecenie `widok` odświeża plik ręcznie.

## Aplikacja 1.6 · lista znalezionych 1.0 · 2026-11-18
- Przycisk „Szukaj nowych ogłoszeń z Claude”: otwiera rozmowę w zakładce Code z kryteriami z formularza. Claude szuka podagentami (Google bez portali, biura, zaznaczone źródła) i sam przegląda grupy na Facebooku w Chrome. Nic nie trzeba kopiować.
- `znalezione.js`: lista wszystkich znalezionych ogłoszeń w `dane/znalezione.json`. Każde szukanie pokazuje tylko nowe, a znane rozpoznaje po linku, numerze ogłoszenia i parametrach (miejscowość, metraż, działka, ulica), więc łapie też dom wystawiony ponownie pod nowym linkiem. Zapisuje zmiany cen i zaznacza domy, które są już w bazie ogłoszeń.
- Pod przyciskiem stan profilu: zapisany, bez nazwy albo ze zmianami niezapisanymi. Przy niezapisanych zmianach przycisk proponuje zapis.
- Niesprawdzone: jak długi adres `claude://` przyjmuje aplikacja. Prompt z prostym profilem daje ok. 6 tys. znaków, pełny profil może dać 2–3 razy więcej.

## Aplikacja 1.5 · 2026-11-17
- „Wiek ogłoszenia” to teraz dowolna liczba dni (wcześniej tylko 24 h, tydzień, miesiąc). Wartość trafia do filtra czasu Google (`tbs=qdr:dN`) i do promptu dla asystenta, który ma pomijać starsze ogłoszenia.
- Przycisk „Od ostatniego przeglądu: N dni” pod polem: wpisuje liczbę dni od ostatniego kliknięcia „Otwórz wszystkie” (zapis w `localStorage`, tylko w tej przeglądarce). Dzięki temu kolejny przegląd nie wraca do ogłoszeń już widzianych.
- Stare profile z wartościami d / w / m przeliczają się przy wczytaniu na 1 / 7 / 30 dni.
- Niesprawdzone: jak dokładnie Google traktuje `qdr:dN` dla N innych niż 1, 7 i 30; filtr jest przybliżony, bo nie każdy wynik ma datę.

## Wtyczka 1.4.1 · 2026-11-15 (po teście na żywych grupach)
Sprawdzone na grupach „Poznań + 25 km | TYLKO DOMY”, „Nieruchomości Poznań i okolica” i w zbiorczym feedzie grup.
- Potwierdzone: posty na Facebooku nie mają już `role="article"`, mają je komentarze („Komentarz <imię> 2 godz. temu”) i puste zaślepki ładowania. Stara wersja oceniała więc wyłącznie komentarze.
- Data posta: Facebook trzyma ją w ukrytym opisie odnośnika („3 godz. temu”, „dzień temu”). Wtyczka czyta ten opis i rozumie zapis słowny („dzień temu”, „tydzień temu”, „godzinę temu”) oraz pełny z dniem tygodnia. Wcześniej posty dostawały „bez daty”, a skaner nie wiedział, kiedy przestać przewijać.
- Link do posta: Facebook podstawia adres dopiero po najechaniu myszką. Wtyczka symuluje najechanie na datę i zapisuje prawdziwy link do posta zamiast linku do grupy.
- Tekst posta: usuwany ukryty ciąg „Facebook Facebook…”, pole „Skomentuj jako…”, „Wyślij wiadomość”, „Wyświetl mniej”. Pasek „Lubię to / Komentarz” ma same ikony, więc granicą treści jest pole komentarza.
- Metraż: liczby przy tarasie, balkonie, garażu, piwnicy, ogrodzie i pojedynczych pokojach są pomijane; wygrywa metraż podany wprost, inaczej największy. Na żywym poście „40 m2 tarasu” brało górę nad „110,90 m2” domu.
- Pasek „sortuj aktualności” i zaślepki ładowania nie są już brane za posty. Rozwijanie „Wyświetl więcej” pomija przyciski menu.
- Post w okienku: link z paska adresu.
- Makieta `test/fb-makieta.html?w=E` odwzorowuje układ z żywych grup.

## Aplikacja 1.4 · wtyczka 1.4 · 2026-11-15
- Facebook: wtyczka czyta posty, a nie komentarze. Komentarze mają na Facebooku to samo oznaczenie co dawniej posty (`role="article"`), więc stara wersja oceniała komentarze („Chętnie kupię”, „Do wynajęcia też?”) i odrzucała je jako „nie wygląda na ogłoszenie” albo „szukam”, a samych postów nie widziała. Teraz posty rozpoznaje po feedzie i treści posta, a tekst komentarzy wycina przed oceną.
- Post otwarty w okienku nad feedem: „Skanuj tę stronę” ocenia to okienko, nie feed pod spodem. Okienko wtyczki pokazuje, co przeczytała (feed, otwarty post, strona posta, Marketplace).
- Facebook Marketplace: „Skanuj tę stronę” ocenia karty ogłoszeń na liście wyników.
- Kryteria „musi być spełnione” i „może się zmienić”: przełącznik przy każdej sekcji profilu, zapisywany z profilem. Elastyczne kryterium lekko przekroczone (cena do 15%, metraż i działka do 20%, pokoje i piętro o jeden, rok o 10 lat) daje kategorię „prawie pasuje”, jeśli odchylenia są najwyżej dwa. Prompt dla asystenta ma osobno kryteria twarde, elastyczne i mile widziane oraz prośbę o 3–5 ogłoszeń prawie pasujących.
- Ocena wykrywa sprzeczności wprost z ogłoszenia: inny stan niż akceptowany, bliźniak przy „wolnostojący”, „bez garażu”, „brak windy”, aneks przy oddzielnej kuchni, biuro przy „tylko bezpośrednio”, służebność, hipoteka lub lokator. Brak wzmianki tylko obniża ocenę, nie odrzuca.
- Poprawki odczytu: działka w hektarach i arach, „800 m2 działki” przed metrażem domu, „liczba pokoi: 5”, pokoje z liczby sypialni, łazienki; „nieumeblowane” nie liczy się już jako „umeblowane”. Nowe punkty za instalacje, ekspozycję okien i rzut.
- Pola ukryte dla wybranego typu (np. piętro przy domu) nie trafiają do oceny ani promptu. Wcześniej piętro z profilu mieszkania odrzucało domy parterowe.
- Grupy do pominięcia: lista słów w nazwie grupy (domyślnie oddam, za darmo, gratis, praca i podobne) zapisuje się z profilem. Skaner nie proponuje i nie przegląda takich grup, a grupy odrzucone krzyżykiem albo usunięte z listy zapamiętuje i nie przywraca. Po przebiegu pokazuje grupy, których nie dało się przeczytać, z przyciskiem do usunięcia.
- Skaner: ten sam post z kilku grup pokazuje raz („też w: …”), filtr „prawie”, przycisk „Przelicz według profilu” (ocenia zapisane wyniki na nowo bez otwierania Facebooka), skaner widzi zmianę profilu bez przeładowania.
- Wyszukiwania: grupy mieszkańców miasta i miejscowości z profilu, Facebook Marketplace, przetargi AMW i KOWR. Zapytanie o grupy „sprzedam <miasto>” zastąpione zapytaniem o typ nieruchomości, bo przynosiło głównie grupy „kupię, sprzedam, oddam”.
- Automatyczne skanowanie na Facebooku nie wywołuje już samo siebie w kółko (reagowało na własne plakietki).
- Testy w `test/`: `ocena.js` (node), `fb-makieta.html` (układy strony Facebooka), `skaner-makieta.html` (skaner na atrapie Chrome).

## Wtyczka 1.3 · 2026-11-08
- Skaner grup domyślnie przegląda posty z ostatnich 2 dni (wcześniej 7). Puste pole też oznacza 2 dni.

## Aplikacja 1.3 · wtyczka 1.2 · 2026-11-03
- Widok „Oferty”: katalog ogłoszeń z numerem `OF-RRRRMMDD-NNN`, nazwą rekordu `TYP-Miejscowosc-cenaK-metrazM2`, oceną 1–5, notatkami i statusami: nowe, do umówienia, przygotować raport, czekam na spotkanie, po wizycie, do decyzji, odpada.
- Zasilanie katalogu z wtyczki („+ do katalogu” przy wynikach, „Kopiuj oferty do aplikacji” w skanerze) i ręcznie (formularz, lista linków).
- Kopia zapasowa .json z profilem, zapisanymi profilami i ofertami; wczytywanie z pliku dopisuje, nie kasuje.
- Numer wersji w nagłówku aplikacji, w profilu JSON, w kopii i w stopce promptu; w wtyczce w okienku i w skanerze.

## Aplikacja 1.2 · wtyczka 1.1 · 2026-10-30
- Prompt dla asystenta AI: kryteria twarde i mile widziane, zakaz portali z listy, adresy startowe, kroki pracy, format odpowiedzi.
- Panel „Co skopiować i gdzie wkleić” z trzema przyciskami i opisami.
- Ostrzejsza ocena we wtyczce: odrzuca posty bez cech ogłoszenia, inny typ niż w profilu, ogłoszenia „szukam”, wynajem przy kupnie. Cena czytana w formatach „1,5 mln”, „650 tys”, „599.000 PLN”, „650k”.
- Skaner grup: znajdowanie grup dla miasta, przegląd postów z X dni w kolejności chronologicznej, zaznacz/odznacz wszystkie, eksport CSV.
- Przeniesienie do `audyt-nieruchomosci/szukacz-nieruchomosci`.

## Aplikacja 1.0 · wtyczka 1.0 · 2026-10-30
- Formularz filtrów w 11 sekcjach, własne kryteria, generator linków do grup FB, biur, Google z wykluczeniem portali i nietypowych źródeł.
- Wtyczka: ocena ogłoszeń na otwartej stronie według profilu.
