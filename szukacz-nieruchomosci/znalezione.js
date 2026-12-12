#!/usr/bin/env node
/*
 * Lista znalezionych ogłoszeń: wszystko, co szukanie kiedykolwiek przyniosło, także słabe i odrzucone.
 * Dzięki niej kolejne szukanie pokazuje tylko nowe ogłoszenia.
 *
 *   node znalezione.js start ["nazwa profilu"]      ile znanych, kiedy ostatnio szukano tym profilem
 *   node znalezione.js start --profil "A" --profil "B"   to samo dla kilku profili szukanych naraz;
 *        DNI_OD_OSTATNIEGO liczy od najdawniejszego z ich szukań (brak, gdy któregoś jeszcze nie szukano)
 *   node znalezione.js dodaj <plik.json> [--profil "nazwa"]… [--zrodla "google, biura, facebook"]
 *        plik: tablica ogłoszeń {url, zrodlo, tytul, typ, miejscowosc, gmina, ulica, cena, metraz,
 *        dzialka, pokoje, rok, dataOgl, ocena, uwagi, profile}; wypisuje nowe, znane i zmiany cen.
 *        profile: do których profili pasuje ogłoszenie, numery w kolejności --profil (1, 2…) albo nazwy;
 *        bez tego pola ogłoszenie dostaje wszystkie profile z --profil
 *   node znalezione.js lista [ile]                  ostatnio znalezione
 *   node znalezione.js widok                        odświeża dane/znalezione-widok.js (zakładka „Znalezione” w index.html)
 *   node znalezione.js usun <Z12 …> | --domena <domena>   usuwa ogłoszenia; przy domenie zdejmuje jej linki,
 *        a ogłoszenie bez innych linków znika
 *
 * Serwisy z ZABLOKOWANE (np. abyhom.pl: przekleja ogłoszenia z OLX, stare i nieaktualne, łapie kliknięcia)
 * nigdy nie trafiają na listę: dodaj() je pomija i wypisuje.
 *
 * Rozpoznawanie znanych: ten sam link albo numer ogłoszenia, a gdy link jest inny, te same parametry
 * (miejscowość, metraż, działka, ulica) według tych samych reguł co baza ogłoszeń. Dodatkowo sprawdza,
 * czy dom jest już w bazie ogłoszeń; bazy nie zmienia.
 * Dane: dane/znalezione.json (w .gitignore, repozytorium jest publiczne). Kopia przed każdym zapisem.
 */
const fs = require('fs');
const path = require('path');
const baza = require('../baza-ogloszen/baza.js');
const { parseKwota, parseLiczba, normUrl, idOgloszenia, zrodloZUrl, porownaj } = baza;

const WERSJA = '1.5';
const KATALOG = process.env.ZNALEZIONE_DANE || path.join(__dirname, 'dane');
const PLIK = path.join(KATALOG, 'znalezione.json');
const WIDOK = path.join(KATALOG, 'znalezione-widok.js');
const KOPIE = path.join(KATALOG, 'kopie');
const ILE_KOPII = 20;
const ZABLOKOWANE = ['abyhom.pl'];   // ta sama lista co ZAWSZE_POMIJANE w index.html
const domenaZ = u => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } };
const wDomenie = (u, d) => { const h = domenaZ(u); return h === d || h.endsWith('.' + d); };
const zablokowany = u => ZABLOKOWANE.some(d => wDomenie(u, d));
const PLIK_BAZY = process.env.BAZA_DANE ? path.join(process.env.BAZA_DANE, 'baza.json') : path.join(__dirname, '..', 'baza-ogloszen', 'dane', 'baza.json');

const dzis = () => new Date().toISOString().slice(0, 10);
const zl = n => n == null ? 'cena ?' : new Intl.NumberFormat('pl-PL').format(n).replace(/\s/g, ' ') + ' zł';
const m2 = n => String(n).replace('.', ',') + ' m²';

function pusta() { return { _app: 'szukacz-znalezione', _v: 1, nastepnyNr: 1, ogloszenia: [], szukania: [] }; }
function wczytaj() {
  if (!fs.existsSync(PLIK)) return pusta();
  let z;
  try { z = JSON.parse(fs.readFileSync(PLIK, 'utf8')); } catch (e) {
    throw new Error('Plik ' + PLIK + ' jest uszkodzony (' + e.message + '). Nic nie zapisałem. Kopie leżą w ' + KOPIE);
  }
  if (!z || !Array.isArray(z.ogloszenia)) throw new Error('Plik ' + PLIK + ' nie wygląda na listę znalezionych. Nic nie zapisałem.');
  z.szukania = z.szukania || [];
  return z;
}
function zapisz(z) {
  fs.mkdirSync(KOPIE, { recursive: true });
  if (fs.existsSync(PLIK)) {
    const zn = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(PLIK, path.join(KOPIE, 'znalezione-' + zn + '.json'));
    const stare = fs.readdirSync(KOPIE).filter(f => /^znalezione-.*\.json$/.test(f)).sort();
    stare.slice(0, Math.max(0, stare.length - ILE_KOPII)).forEach(f => fs.unlinkSync(path.join(KOPIE, f)));
  }
  const tmp = PLIK + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(z, null, 2) + '\n');
  fs.renameSync(tmp, PLIK);
  zapiszWidok(z);
}
/* plik dla zakładki „Znalezione” w index.html: strona otwierana z dysku nie może czytać JSON-a, więc dostaje skrypt */
function zapiszWidok(z) {
  fs.mkdirSync(KATALOG, { recursive: true });
  fs.writeFileSync(WIDOK, '/* Generuje znalezione.js po każdej zmianie. Nie edytuj ręcznie. */\n' +
    'window.ZNALEZIONE=' + JSON.stringify({ ogloszenia: z.ogloszenia, szukania: z.szukania }) + ';\n');
}
function wczytajBaze() {
  try { const b = JSON.parse(fs.readFileSync(PLIK_BAZY, 'utf8')); return Array.isArray(b.ogloszenia) ? b.ogloszenia : []; } catch (e) { return []; }
}

/* ogłoszenie z odpowiedzi podagenta → rekord w kształcie, który rozumie porownaj() z bazy */
function rekord(d) {
  const url = String(d.url || d.link || '').trim();
  const r = { linki: url ? [{ url, id: idOgloszenia(url), zrodlo: d.zrodlo || zrodloZUrl(url) }] : [] };
  for (const k of ['tytul', 'typ', 'rodzaj', 'miejscowosc', 'gmina', 'ulica', 'dataOgl', 'uwagi']) {
    const v = d[k] == null ? '' : String(d[k]).trim();
    if (v && !/^(brak( danych)?|n\/?d|\?|-)$/i.test(v)) r[k] = v;
  }
  r.cena = parseKwota(d.cena);
  r.metraz = parseLiczba(d.metraz);
  r.dzialka = parseLiczba(d.dzialka);
  r.pokoje = d.pokoje == null || d.pokoje === '' ? null : (parseInt(d.pokoje, 10) || null);
  r.rok = d.rok == null || d.rok === '' ? null : (parseInt(d.rok, 10) || null);
  if (d.ocena != null && d.ocena !== '' && isFinite(+d.ocena)) r.ocena = +d.ocena;
  return r;
}
const RANGA = { pewne: 3, prawdopodobne: 2, mozliwe: 1 };
function najlepsze(lista, rek) {
  let best = null;
  for (const s of lista) {
    if (!s.linki) continue;
    let w = porownaj(rek, s);
    // mieszkania z rynku pierwotnego: w jednej inwestycji wiele lokali ma prawie ten sam metraż i piętro,
    // więc bez wspólnego linku scalam tylko przy identycznym metrażu (od 1.4; wcześniej inwestycje sklejały się w jeden wpis)
    if (w && w.poziom === 'prawdopodobne' && (rek.typ === 'mieszkanie' || s.typ === 'mieszkanie') &&
        !(rek.metraz && s.metraz && Math.abs(rek.metraz - s.metraz) < 0.005)) w = Object.assign({}, w, { poziom: 'mozliwe' });
    if (w && (!best || RANGA[w.poziom] > RANGA[best.w.poziom] || (RANGA[w.poziom] === RANGA[best.w.poziom] && w.pkt > best.w.pkt))) best = { s, w };
  }
  return best;
}
function opis(r) {
  return [r.miejscowosc + (r.ulica ? ', ' + r.ulica : ''), zl(r.cena), r.metraz ? m2(r.metraz) : null, r.dzialka ? 'działka ' + m2(r.dzialka) : null, r.pokoje ? r.pokoje + ' pok.' : null]
    .filter(Boolean).join(' · ');
}

/* Do których profili pasuje ogłoszenie: pole profile (albo profil) z odpowiedzi podagenta, numery w kolejności
   --profil (1, 2…) albo nazwy. Bez pola, albo gdy nic się nie zgadza, ogłoszenie dostaje wszystkie szukane profile,
   a nierozpoznane odwołania trafiają do raportu. */
function profileOgloszenia(surowe, wszystkie, nieznane) {
  let p = surowe.profile != null ? surowe.profile : surowe.profil;
  if (p == null || p === '' || (Array.isArray(p) && !p.length)) return wszystkie.slice();
  if (!Array.isArray(p)) p = String(p).split(/[,;]/);
  const out = [];
  for (const x of p) {
    const t = String(x).trim().replace(/^profil(e)?\s*(nr\.?)?\s*/i, '').replace(/^[„"']+|[”"']+$/g, '').trim();
    if (!t) continue;
    let n = null;
    if (/^\d+$/.test(t)) n = wszystkie[+t - 1] || null;
    else n = wszystkie.find(w => w.toLowerCase() === t.toLowerCase()) || (wszystkie.length ? null : t);
    if (n) { if (!out.includes(n)) out.push(n); } else nieznane.add(String(x).trim());
  }
  return out.length ? out : wszystkie.slice();
}
const dopisz = (lista, nowe) => { const a = (lista || []).slice(); nowe.forEach(p => { if (!a.includes(p)) a.push(p); }); return a; };

function dodaj(z, wejscie, opcje) {
  const d = dzis(), domy = wczytajBaze();
  const wszystkie = opcje.profile && opcje.profile.length ? opcje.profile : (opcje.profil ? [opcje.profil] : []);
  const wynik = { nowe: [], znane: [], wBazie: [], ceny: [], mozliwe: [], pominiete: [], zablokowane: [], nieznaneProfile: new Set(), profile: wszystkie };
  const naProfil = {}; wszystkie.forEach(p => { naProfil[p] = { wszystkich: 0, nowych: 0 }; });
  const wTymSzukaniu = new Map();   // ten sam dom od dwóch podagentów liczę raz
  for (const surowe of wejscie) {
    const rek = rekord(surowe);
    if (!rek.linki.length) { wynik.pominiete.push((surowe.tytul || '?') + ': brak linku'); continue; }
    if (zablokowany(rek.linki[0].url)) { wynik.zablokowane.push(rek.linki[0].url); continue; }
    if (!rek.miejscowosc) rek.miejscowosc = '';
    const klucz = normUrl(rek.linki[0].url);
    const prof = profileOgloszenia(surowe, wszystkie, wynik.nieznaneProfile);
    if (wTymSzukaniu.has(klucz)) {   // drugi podagent mógł przypisać ten dom innemu profilowi
      const s = wTymSzukaniu.get(klucz);
      prof.forEach(p => { if (naProfil[p] && !(s.profile || []).includes(p)) naProfil[p].wszystkich++; });
      s.profile = dopisz(s.profile, prof); continue;
    }
    prof.forEach(p => { if (naProfil[p]) naProfil[p].wszystkich++; });

    const wBazie = najlepsze(domy, rek);
    const znany = najlepsze(z.ogloszenia, rek);
    if (znany && znany.w.poziom !== 'mozliwe') {
      const s = znany.s;
      s.ostatnio = d; s.ileRazy = (s.ileRazy || 1) + 1;
      if (prof.length) s.profile = dopisz(s.profile, prof);
      const nowyLink = !s.linki.some(l => normUrl(l.url) === klucz);
      if (nowyLink) s.linki.push(Object.assign({ dodano: d }, rek.linki[0]));
      if (rek.cena && s.cena && rek.cena !== s.cena) {
        wynik.ceny.push({ s, stara: s.cena, nowa: rek.cena, url: rek.linki[0].url });
        s.historiaCen = s.historiaCen || [];
        s.historiaCen.push({ data: d, cena: rek.cena, url: rek.linki[0].url });
        s.cena = rek.cena;
      } else if (rek.cena && !s.cena) s.cena = rek.cena;
      for (const k of ['ulica', 'metraz', 'dzialka', 'pokoje', 'rok', 'gmina']) if (s[k] == null && rek[k] != null) s[k] = rek[k];
      wynik.znane.push({ s, nowyLink, powod: znany.w.powody.join(', '), wBazie: wBazie && wBazie.w.poziom !== 'mozliwe' ? wBazie.s.nr : null });
      wTymSzukaniu.set(klucz, s);
      continue;
    }
    const r = Object.assign({ nr: 'Z' + (z.nastepnyNr++), pierwszy: d, ostatnio: d, ileRazy: 1, profile: prof }, rek);
    r.linki[0].dodano = d;
    r.historiaCen = r.cena ? [{ data: d, cena: r.cena, url: r.linki[0].url }] : [];
    z.ogloszenia.push(r);
    wTymSzukaniu.set(klucz, r);
    if (wBazie && wBazie.w.poziom !== 'mozliwe') { wynik.wBazie.push({ r, nr: wBazie.s.nr, status: wBazie.s.status, powod: wBazie.w.powody.join(', ') }); continue; }
    const podobne = (znany && znany.w.poziom === 'mozliwe') ? znany.s.nr + ' (' + znany.w.powody.join(', ') + ')' : (wBazie ? 'bazie #' + wBazie.s.nr + ' (' + wBazie.w.powody.join(', ') + ')' : null);
    wynik.nowe.push({ r, podobne });
  }
  // nowe liczę po zebraniu wszystkiego, bo dom od drugiego podagenta mógł dojść do kolejnego profilu
  wynik.nowe.forEach(({ r }) => (r.profile || []).forEach(p => { if (naProfil[p]) naProfil[p].nowych++; }));
  const wpis = { data: new Date().toISOString(), profil: wszystkie.join(', '), zrodla: opcje.zrodla || '', wszystkich: wejscie.length, nowych: wynik.nowe.length, znanych: wynik.znane.length + wynik.wBazie.length };
  if (wszystkie.length) { wpis.profile = wszystkie.slice(); wpis.naProfil = naProfil; }
  z.szukania.push(wpis);
  return wynik;
}
/* ostatnie szukanie danym profilem, także w szukaniu kilkoma profilami naraz */
function ostatnieSzukanie(z, profil) {
  return z.szukania.filter(s => !profil || s.profil === profil || (s.profile || []).includes(profil)).slice(-1)[0];
}

function raport(w) {
  const L = [];
  const kilka = (w.profile || []).length > 1;
  const pasuje = r => kilka ? ' · pasuje do: ' + ((r.profile || []).map(p => '„' + p + '”').join(', ') || '?') : '';
  const nowe = w.nowe.slice().sort((a, b) => (b.r.ocena || 0) - (a.r.ocena || 0));
  L.push('NOWE: ' + nowe.length);
  if (kilka) L.push('  według profili: ' + w.profile.map(p => '„' + p + '” ' + nowe.filter(x => (x.r.profile || []).includes(p)).length).join(' · '));
  nowe.forEach(({ r, podobne }) => {
    L.push('  ' + r.nr + ' · ' + opis(r) + (r.ocena != null ? ' · ocena ' + r.ocena : '') + pasuje(r));
    L.push('     ' + r.linki[0].url);
    if (r.uwagi) L.push('     ' + r.uwagi);
    if (podobne) L.push('     może to samo co ' + podobne + ', sprawdź zdjęcia');
  });
  if (w.wBazie.length) {
    L.push('JUŻ W BAZIE OGŁOSZEŃ (dom, który masz w bazie): ' + w.wBazie.length);
    w.wBazie.forEach(x => L.push('  #' + x.nr + ' (' + x.status + ') · ' + opis(x.r) + ' · ' + x.r.linki[0].url + pasuje(x.r)));
  }
  if (w.nieznaneProfile && w.nieznaneProfile.size) L.push('NIEROZPOZNANE PROFILE W ODPOWIEDZI (ogłoszenie bez innego dopasowania dostało wszystkie profile): ' + [...w.nieznaneProfile].join(', '));
  if (w.ceny.length) {
    L.push('ZMIANY CEN: ' + w.ceny.length);
    w.ceny.forEach(x => L.push('  ' + x.s.nr + ' · ' + x.s.miejscowosc + ': ' + zl(x.stara) + ' → ' + zl(x.nowa) + ' · ' + x.url));
  }
  const ponownie = w.znane.filter(x => x.nowyLink);
  L.push('ZNANE, POMINIĘTE: ' + w.znane.length + (ponownie.length ? ', w tym wystawione pod nowym linkiem: ' + ponownie.length : ''));
  ponownie.forEach(x => L.push('  ' + x.s.nr + ' · ' + opis(x.s) + ' (' + x.powod + ')' + (x.wBazie ? ', w bazie #' + x.wBazie : '')));
  if (w.pominiete.length) L.push('BEZ LINKU, NIE ZAPISANE: ' + w.pominiete.join('; '));
  if (w.zablokowane.length) L.push('Z ZABLOKOWANYCH SERWISÓW (' + ZABLOKOWANE.join(', ') + '), NIE ZAPISANE: ' + w.zablokowane.length);
  return L.join('\n');
}

const POMOC = 'Polecenia: start ["profil"] | start --profil "A" --profil "B" · dodaj <plik.json> [--profil "nazwa"]… [--zrodla "…"] · lista [ile] · widok · usun <Z12 …> | --domena <domena>';
/* usuwa ogłoszenia po numerach albo linki z danej domeny; ogłoszenie bez linków znika */
function usun(z, nry, domena) {
  const wynik = { usuniete: [], skrocone: [], brak: [] };
  if (domena) {
    const d = domena.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').toLowerCase();
    z.ogloszenia = z.ogloszenia.filter(o => {
      const zostaja = (o.linki || []).filter(l => !wDomenie(l.url, d));
      if (zostaja.length === (o.linki || []).length) return true;
      if (!zostaja.length) { wynik.usuniete.push(o); return false; }
      o.linki = zostaja;
      if (o.historiaCen) o.historiaCen = o.historiaCen.filter(h => !h.url || !wDomenie(h.url, d));
      wynik.skrocone.push(o); return true;
    });
  } else {
    const chce = new Set(nry.map(n => 'Z' + String(n).replace(/^z/i, '')));
    const sa = new Set(z.ogloszenia.map(o => o.nr));
    chce.forEach(n => { if (!sa.has(n)) wynik.brak.push(n); });
    z.ogloszenia = z.ogloszenia.filter(o => { if (chce.has(o.nr)) { wynik.usuniete.push(o); return false; } return true; });
  }
  return wynik;
}
function opcja(args, nazwa) {
  const i = args.indexOf('--' + nazwa);
  if (i < 0) return '';
  const v = args[i + 1] || ''; args.splice(i, 2); return v;
}
/* opcja, którą można podać kilka razy (--profil "A" --profil "B"); zwraca wszystkie wartości bez pustych i powtórzeń */
function opcjeWiele(args, nazwa) {
  const out = [];
  while (args.includes('--' + nazwa)) { const v = opcja(args, nazwa).trim(); if (v && !out.includes(v)) out.push(v); }
  return out;
}

function main(argv) {
  const args = argv.slice();
  const kom = args.shift();
  switch (kom) {
    case 'start': {
      const z = wczytaj(), profile = opcjeWiele(args, 'profil');
      if (!profile.length && args.join(' ').trim()) profile.push(args.join(' ').trim());
      const t = ['Lista znalezionych v' + WERSJA + ': ' + z.ogloszenia.length + ' ogłoszeń, ' + z.szukania.length + ' szukań.'];
      const dni = (profile.length ? profile : ['']).map(profil => {
        const ost = ostatnieSzukanie(z, profil);
        if (!ost) { t.push(profil ? 'Profilem „' + profil + '” jeszcze nie szukano.' : 'Jeszcze nie szukano.'); return null; }
        const d = Math.max(1, Math.ceil((Date.now() - new Date(ost.data)) / 86400000));
        const ile = ost.naProfil && ost.naProfil[profil] ? ost.naProfil[profil] : ost;
        t.push('Ostatnie szukanie' + (profil ? ' profilem „' + profil + '”' : '') + ': ' + ost.data.slice(0, 10) + ' (' + (d === 1 ? 'wczoraj lub dziś' : d + ' dni temu') + '), nowych ' + ile.nowych + ' z ' + ile.wszystkich + '.');
        return d;
      });
      // przy kilku profilach liczę od najdawniejszego szukania, żeby żaden profil nie zgubił ogłoszeń
      if (dni.some(d => d == null)) t.push('DNI_OD_OSTATNIEGO=brak' + (profile.length > 1 ? ' (któregoś z profili jeszcze nie szukano)' : ''));
      else t.push('DNI_OD_OSTATNIEGO=' + Math.max(...dni) + (profile.length > 1 ? ' (od najdawniejszego szukania tymi profilami)' : ''));
      t.push('Ogłoszeń w bazie ogłoszeń: ' + wczytajBaze().length + ' (traktuję je jako znane).');
      return { kod: 0, tekst: t.join('\n') };
    }
    case 'dodaj': {
      const profile = opcjeWiele(args, 'profil'), zrodla = opcja(args, 'zrodla');
      const plik = args[0];
      if (!plik) return { kod: 1, tekst: 'Podaj plik JSON z ogłoszeniami.\n' + POMOC };
      let wej;
      try { wej = JSON.parse(fs.readFileSync(plik, 'utf8')); } catch (e) { return { kod: 1, tekst: 'Nie odczytałem ' + plik + ': ' + e.message }; }
      if (!Array.isArray(wej)) wej = wej && Array.isArray(wej.ogloszenia) ? wej.ogloszenia : null;
      if (!wej) return { kod: 1, tekst: 'Plik musi zawierać tablicę ogłoszeń.' };
      const z = wczytaj();
      const w = dodaj(z, wej, { profile, zrodla });
      zapisz(z);
      return { kod: 0, tekst: raport(w) };
    }
    case 'lista': {
      const z = wczytaj(), ile = parseInt(args[0], 10) || 20;
      const t = z.ogloszenia.slice(-ile).reverse().map(r => r.nr + ' · ' + r.pierwszy + (r.ileRazy > 1 ? ' (widziane ' + r.ileRazy + '×)' : '') + ' · ' + opis(r) + ' · ' + r.linki[r.linki.length - 1].url);
      return { kod: 0, tekst: t.length ? t.join('\n') : 'Lista jest pusta.' };
    }
    case 'widok': zapiszWidok(wczytaj()); return { kod: 0, tekst: 'Odświeżono ' + WIDOK };
    case 'usun': {
      const domena = opcja(args, 'domena');
      if (!domena && !args.length) return { kod: 1, tekst: 'Podaj numery (Z12 Z13) albo --domena <domena>.\n' + POMOC };
      const z = wczytaj(), w = usun(z, args, domena);
      if (w.usuniete.length || w.skrocone.length) zapisz(z);
      const t = ['USUNIĘTE: ' + w.usuniete.length + (w.usuniete.length ? ' (' + w.usuniete.map(o => o.nr).join(' ') + ')' : '')];
      if (w.skrocone.length) t.push('ZOSTAŁY Z INNYMI LINKAMI: ' + w.skrocone.map(o => o.nr + ' · ' + o.linki[0].url).join('; '));
      if (w.brak.length) t.push('NIE MA NA LIŚCIE: ' + w.brak.join(' '));
      t.push('Na liście zostało ' + z.ogloszenia.length + ' ogłoszeń.');
      return { kod: 0, tekst: t.join('\n') };
    }
    default: return { kod: kom ? 1 : 0, tekst: (kom ? 'Nie znam polecenia „' + kom + '”.\n' : '') + POMOC };
  }
}

if (require.main === module) {
  try { const r = main(process.argv.slice(2)); console.log(r.tekst); process.exitCode = r.kod; }
  catch (e) { console.error('BŁĄD: ' + e.message); process.exitCode = 1; }
} else module.exports = { main, dodaj, rekord, wczytaj, zapisz, usun, profileOgloszenia, ostatnieSzukanie, ZABLOKOWANE };
