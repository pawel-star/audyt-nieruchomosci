'use strict';
// Test listy znalezionych: node szukacz-nieruchomosci/test/znalezione.js
// Pracuje na katalogach tymczasowych (ZNALEZIONE_DANE, BAZA_DANE), prawdziwych danych nie dotyka. Bez sieci.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const SKRYPT = path.join(__dirname, '..', 'znalezione.js');
const DANE = fs.mkdtempSync(path.join(os.tmpdir(), 'znalezione-test-'));
const BAZA = fs.mkdtempSync(path.join(os.tmpdir(), 'znalezione-baza-'));
process.env.ZNALEZIONE_DANE = DANE; process.env.BAZA_DANE = BAZA;
const Z = require(SKRYPT);
let ok = 0, zle = 0;
function sprawdz(warunek, opis, extra) {
  if (warunek) { ok++; } else { zle++; console.log('✗ ' + opis + (extra ? '\n' + extra : '')); }
}
function cli(args) {
  try {
    const out = execFileSync('node', [SKRYPT, ...args], { env: Object.assign({}, process.env, { ZNALEZIONE_DANE: DANE, BAZA_DANE: BAZA }), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { kod: 0, out };
  } catch (e) { return { kod: e.status, out: (e.stdout || '') + (e.stderr || '') }; }
}
const lista = () => JSON.parse(fs.readFileSync(path.join(DANE, 'znalezione.json'), 'utf8'));
const plik = (nazwa, dane) => { const p = path.join(DANE, nazwa); fs.writeFileSync(p, JSON.stringify(dane)); return p; };
const A = 'idealne dla mnie i Agaty', B = 'idealne dla mnie i Agaty - r. pierwotny';

/* --- przypisanie profili z odpowiedzi podagenta --- */
const nz = new Set();
const po = (pole, wszystkie) => Z.profileOgloszenia({ profile: pole }, wszystkie || [A, B], nz);
sprawdz(JSON.stringify(po([1])) === JSON.stringify([A]), 'numer 1 → pierwszy profil');
sprawdz(JSON.stringify(po([2, 1])) === JSON.stringify([B, A]), 'numery 2 i 1 → oba profile');
sprawdz(JSON.stringify(po('1, 2')) === JSON.stringify([A, B]), 'numery w tekście „1, 2”');
sprawdz(JSON.stringify(po(['Profil 2'])) === JSON.stringify([B]), '„Profil 2” → drugi profil');
sprawdz(JSON.stringify(po(['IDEALNE dla mnie i Agaty - r. pierwotny'])) === JSON.stringify([B]), 'nazwa bez względu na wielkość liter');
sprawdz(JSON.stringify(po(['„' + A + '”'])) === JSON.stringify([A]), 'nazwa w cudzysłowie');
sprawdz(JSON.stringify(Z.profileOgloszenia({}, [A, B], nz)) === JSON.stringify([A, B]), 'bez pola profile → wszystkie szukane profile');
sprawdz(JSON.stringify(po([])) === JSON.stringify([A, B]), 'pusta lista → wszystkie szukane profile');
sprawdz(nz.size === 0, 'poprawne odwołania nie trafiają do nierozpoznanych', [...nz].join(', '));
sprawdz(JSON.stringify(po([7])) === JSON.stringify([A, B]) && nz.has('7'), 'numer spoza listy → wszystkie profile i ostrzeżenie');
sprawdz(JSON.stringify(Z.profileOgloszenia({ profil: 2 }, [A, B], new Set())) === JSON.stringify([B]), 'pole profil (liczba pojedyncza) też działa');
sprawdz(JSON.stringify(po(['Mój profil'], [])) === JSON.stringify(['Mój profil']), 'bez --profil nazwa z odpowiedzi zostaje');

/* --- dodaj kilkoma profilami naraz --- */
const wyniki = [
  { url: 'https://biuro-a.pl/oferta/1', miejscowosc: 'Luboń', cena: '890 000 zł', metraz: '120', dzialka: '700', rok: 2008, profile: [1], ocena: 80 },
  { url: 'https://biuro-a.pl/oferta/2', miejscowosc: 'Komorniki', cena: '760 000', metraz: '110', dzialka: '600', rok: 2025, profile: [1, 2], ocena: 90 },
  { url: 'https://deweloper-b.pl/dom-3', miejscowosc: 'Dopiewo', cena: '720 000', metraz: '100', dzialka: '520', rok: 2026, profile: ['2'], ocena: 75 },
  { url: 'https://biuro-c.pl/x/4', miejscowosc: 'Mosina', cena: '650 000', metraz: '95', dzialka: '800', ocena: 40 },
  // ten sam dom od drugiego podagenta, przypisany do drugiego profilu
  { url: 'https://www.biuro-a.pl/oferta/1/', miejscowosc: 'Luboń', cena: '890 000', metraz: '120', profile: [2] },
];
let r = cli(['dodaj', plik('wyniki-1.json', wyniki), '--profil', A, '--profil', B, '--zrodla', 'google, biura']);
sprawdz(r.kod === 0, 'dodaj z dwoma profilami kończy się bez błędu', r.out);
let z = lista();
const o = url => z.ogloszenia.find(x => x.linki.some(l => l.url === url));
sprawdz(z.ogloszenia.length === 4, 'cztery ogłoszenia (duplikat od drugiego podagenta liczony raz)', JSON.stringify(z.ogloszenia.map(x => x.nr)));
sprawdz(JSON.stringify(o('https://biuro-a.pl/oferta/1').profile) === JSON.stringify([A, B]), 'duplikat dopisuje drugi profil do pierwszego wpisu', JSON.stringify(o('https://biuro-a.pl/oferta/1').profile));
sprawdz(JSON.stringify(o('https://biuro-a.pl/oferta/2').profile) === JSON.stringify([A, B]), 'ogłoszenie pasujące do obu profili ma oba');
sprawdz(JSON.stringify(o('https://deweloper-b.pl/dom-3').profile) === JSON.stringify([B]), 'ogłoszenie tylko z drugiego profilu ma tylko jego');
sprawdz(JSON.stringify(o('https://biuro-c.pl/x/4').profile) === JSON.stringify([A, B]), 'ogłoszenie bez pola profile dostaje oba profile');
const sz = z.szukania[z.szukania.length - 1];
sprawdz(JSON.stringify(sz.profile) === JSON.stringify([A, B]) && sz.profil === A + ', ' + B, 'wpis szukania zapisuje oba profile', JSON.stringify(sz));
sprawdz(sz.naProfil && sz.naProfil[A].nowych === 3 && sz.naProfil[B].nowych === 4 && sz.naProfil[A].wszystkich === 3 && sz.naProfil[B].wszystkich === 4, 'liczniki nowych na profil', JSON.stringify(sz.naProfil));
sprawdz(/według profili: „idealne dla mnie i Agaty” 3 · „idealne dla mnie i Agaty - r. pierwotny” 4/.test(r.out), 'raport podaje nowe według profili', r.out);
sprawdz(/Z3 · Dopiewo.*pasuje do: „idealne dla mnie i Agaty - r\. pierwotny”/.test(r.out), 'raport podaje przy ogłoszeniu, do których profili pasuje', r.out);

/* --- start kilkoma profilami: dni od najdawniejszego szukania --- */
r = cli(['start', '--profil', A, '--profil', B]);
sprawdz(/DNI_OD_OSTATNIEGO=1 \(od najdawniejszego/.test(r.out), 'start z dwoma profilami po świeżym szukaniu', r.out);
r = cli(['start', '--profil', A, '--profil', 'Mieszkanie Luboń']);
sprawdz(/Profilem „Mieszkanie Luboń” jeszcze nie szukano/.test(r.out) && /DNI_OD_OSTATNIEGO=brak/.test(r.out), 'profil bez szukań daje brak', r.out);
// starsze szukanie pierwszym profilem w pojedynkę: liczy się najdawniejsze z ostatnich szukań obu profili
z = lista();
const dniTemu = n => new Date(Date.now() - n * 86400000 + 3600000).toISOString();
z.szukania = [{ data: dniTemu(9), profil: A, wszystkich: 5, nowych: 2 }, { data: dniTemu(4), profil: A + ', ' + B, profile: [A, B], naProfil: { [A]: { wszystkich: 3, nowych: 1 }, [B]: { wszystkich: 4, nowych: 2 } }, wszystkich: 6, nowych: 3 }, { data: dniTemu(2), profil: A, wszystkich: 2, nowych: 0 }];
Z.zapisz(z);
r = cli(['start', '--profil', A, '--profil', B]);
sprawdz(/profilem „idealne dla mnie i Agaty”: .*\(2 dni temu\), nowych 0 z 2/.test(r.out), 'pierwszy profil: ostatnie szukanie sprzed 2 dni', r.out);
sprawdz(/r\. pierwotny”: .*\(4 dni temu\), nowych 2 z 4/.test(r.out), 'drugi profil: wspólne szukanie sprzed 4 dni z licznikami tego profilu', r.out);
sprawdz(/DNI_OD_OSTATNIEGO=4 /.test(r.out), 'DNI_OD_OSTATNIEGO z najdawniejszego (4)', r.out);
// dawna forma: jedna nazwa bez --profil, także bez cudzysłowu
r = cli(['start', A]);
sprawdz(/Ostatnie szukanie profilem „idealne dla mnie i Agaty”: .*\(2 dni temu\)/.test(r.out) && /DNI_OD_OSTATNIEGO=2$/m.test(r.out), 'start z jedną nazwą jak dawniej', r.out);
r = cli(['start', ...A.split(' ')]);
sprawdz(/DNI_OD_OSTATNIEGO=2$/m.test(r.out), 'start z nazwą bez cudzysłowu jak dawniej', r.out);

/* --- znane ogłoszenie z kolejnego szukania dostaje nowy profil --- */
r = cli(['dodaj', plik('wyniki-2.json', [{ url: 'https://deweloper-b.pl/dom-3', miejscowosc: 'Dopiewo', cena: '699 000', metraz: '100', profile: [1] }]), '--profil', A, '--profil', B]);
z = lista();
sprawdz(JSON.stringify(o('https://deweloper-b.pl/dom-3').profile) === JSON.stringify([B, A]), 'znane ogłoszenie dostaje dopisany profil', JSON.stringify(o('https://deweloper-b.pl/dom-3').profile));
sprawdz(/ZMIANY CEN: 1/.test(r.out) && o('https://deweloper-b.pl/dom-3').cena === 699000, 'zmiana ceny przy znanym ogłoszeniu', r.out);
sprawdz(!/pasuje do/.test(cli(['dodaj', plik('wyniki-3.json', [{ url: 'https://biuro-d.pl/5', miejscowosc: 'Puszczykowo', cena: '800000' }]), '--profil', A]).out), 'przy jednym profilu raport bez „pasuje do”');
z = lista();
sprawdz(JSON.stringify(o('https://biuro-d.pl/5').profile) === JSON.stringify([A]) && z.szukania[z.szukania.length - 1].profil === A, 'jeden profil zapisuje się jak dawniej');

/* --- mieszkania z rynku pierwotnego: lokale z jednej inwestycji nie sklejają się (od 1.4) --- */
const lokal = (url, metraz, cena) => ({ url, typ: 'mieszkanie', rodzaj: '3. piętro', miejscowosc: 'Poznań', ulica: 'Grunwaldzka', cena, metraz, pokoje: 3 });
cli(['dodaj', plik('lokale-1.json', [lokal('https://inwestycja-a.pl/lokal-12', '52,3', '690 000')]), '--profil', A]);
r = cli(['dodaj', plik('lokale-2.json', [lokal('https://inwestycja-b.pl/m-7', '52,9', '695 000'), lokal('https://portal-c.pl/oferta/77', '52,3', '690 000')]), '--profil', A]);
z = lista();
sprawdz(o('https://inwestycja-b.pl/m-7') && o('https://inwestycja-b.pl/m-7') !== o('https://inwestycja-a.pl/lokal-12'), 'lokal z metrażem różnym o 0,6 m² zapisany osobno', r.out);
sprawdz(/NOWE: 1/.test(r.out) && /może to samo co/.test(r.out) && !/ZMIANY CEN/.test(r.out), 'bliski lokal w nowych z dopiskiem „może to samo co”, bez zmian cen', r.out);
sprawdz(o('https://portal-c.pl/oferta/77') === o('https://inwestycja-a.pl/lokal-12'), 'lokal z identycznym metrażem rozpoznany jako znany');

/* --- Marketplace: to samo ogłoszenie z innymi parametrami w linku jest znane (od szukacza 1.14 Claude przegląda Marketplace) --- */
r = cli(['dodaj', plik('mp-1.json', [{ url: 'https://www.facebook.com/marketplace/item/1234567890/?ref=search&referral_code=null', zrodlo: 'facebook marketplace', typ: 'dom', miejscowosc: 'Komorniki', cena: '750 000', metraz: '110' }]), '--profil', A]);
r = cli(['dodaj', plik('mp-2.json', [{ url: 'https://m.facebook.com/marketplace/item/1234567890/', zrodlo: 'facebook marketplace', typ: 'dom', miejscowosc: 'Komorniki', cena: '750 000', metraz: '110' }]), '--profil', A]);
sprawdz(/NOWE: 0/.test(r.out) && /ZNANE, POMINIĘTE: 1/.test(r.out), 'ogłoszenie z Marketplace rozpoznane po numerze mimo innego adresu', r.out);

/* --- strona czyta te same dane --- */
const widok = fs.readFileSync(path.join(DANE, 'znalezione-widok.js'), 'utf8');
sprawdz(/^\/\*.*\*\/\nwindow\.ZNALEZIONE=/.test(widok) && widok.includes('"profile":["' + B + '","' + A + '"]'), 'znalezione-widok.js ma profile ogłoszeń');

fs.rmSync(DANE, { recursive: true, force: true }); fs.rmSync(BAZA, { recursive: true, force: true });
console.log((zle ? '✗ ' : '✓ ') + ok + ' sprawdzeń poprawnych' + (zle ? ', ' + zle + ' błędnych' : ''));
process.exitCode = zle ? 1 : 0;
