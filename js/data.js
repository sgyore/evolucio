// Állandó adatok: földtörténeti időszakok, nevezetes pillanatok, élőlénycsoportok.
'use strict';

const MAX_AGE = 550;   // millió év
const STEP = 5;        // ennyi millió évenként van előre letöltött adat

// ICS 2023 időskála (kezdet = idősebb határ, vég = fiatalabb határ), hivatalos ICS színekkel
const PERIODS = [
  { key: 'ediakara',      name: 'ediakara',         short: 'Ed', from: 550,    to: 538.8, color: '#FED96A' },
  { key: 'kambrium',      name: 'kambrium',         short: 'Ka', from: 538.8,  to: 485.4, color: '#7FA056' },
  { key: 'ordovicium',    name: 'ordovícium',       short: 'O',  from: 485.4,  to: 443.8, color: '#009270' },
  { key: 'szilur',        name: 'szilur',           short: 'Sz', from: 443.8,  to: 419.2, color: '#B3E1B6' },
  { key: 'devon',         name: 'devon',            short: 'D',  from: 419.2,  to: 358.9, color: '#CB8C37' },
  { key: 'karbon',        name: 'karbon',           short: 'K',  from: 358.9,  to: 298.9, color: '#67A599' },
  { key: 'perm',          name: 'perm',             short: 'P',  from: 298.9,  to: 251.9, color: '#F04028' },
  { key: 'triasz',        name: 'triász',           short: 'T',  from: 251.9,  to: 201.4, color: '#812B92' },
  { key: 'jura',          name: 'jura',             short: 'J',  from: 201.4,  to: 145,   color: '#34B2C9' },
  { key: 'kreta',         name: 'kréta',            short: 'Kr', from: 145,    to: 66,    color: '#7FC64E' },
  { key: 'paleogen',      name: 'paleogén',         short: 'Pg', from: 66,     to: 23.03, color: '#FD9A52' },
  { key: 'neogen',        name: 'neogén',           short: 'N',  from: 23.03,  to: 2.58,  color: '#FFE619' },
  { key: 'negyedidoszak', name: 'negyedidőszak',    short: 'Q',  from: 2.58,   to: 0,     color: '#F9F97F' },
];

function periodOf(age) {
  for (const p of PERIODS) if (age <= p.from && age > p.to) return p;
  return age <= 0 ? PERIODS[PERIODS.length - 1] : PERIODS[0];
}

// Nevezetes pillanatok. age: időpont (millió év); label: rövid felirat a kor mellé.
const EVENTS = [
  { age: 545, label: 'ediakarai élővilág', title: 'Az ediakarai élővilág',
    text: 'A kambrium előtt a tengerekben különös, puha testű élőlények éltek (ediakarai fauna). A kontinensek nagy része ekkor a déli féltekén, a később Gondwanává összeálló tömbökben volt.' },
  { age: 538.8, label: 'kambriumi robbanás', title: 'Kambriumi robbanás',
    text: 'A kambrium kezdetén – földtörténeti értelemben rövid idő alatt – megjelent a legtöbb ma is élő állattörzs. Elterjedtek a szilárd vázas élőlények, például a trilobiták. A déli féltekén Gondwana őskontinens terült el.' },
  { age: 470, label: 'első szárazföldi növények', title: 'Az első szárazföldi növények',
    text: 'Az ordovíciumban jelentek meg az első, mohaszerű szárazföldi növények. Spóráik kb. 470 millió évesek. A szárazföld addig szinte csupasz kőzet volt.' },
  { age: 444, label: 'ordovícium végi kihalás', title: 'Ordovícium végi kihalás',
    text: 'Gondwana a Déli-sark fölé vándorolt, és jégkorszak kezdődött. A tengerszint lesüllyedt, a tengeri fajok mintegy 85%-a kihalt – ez az öt nagy kihalás közül az első.' },
  { age: 425, label: 'Lauruszia születése', title: 'Lauruszia (az „óvörös kontinens”) kialakulása',
    text: 'A Laurentia (Észak-Amerika magja), a Baltika (Észak-Európa) és az Avalónia kis kontinens összeütközött. Így jött létre Lauruszia, és felgyűrődtek a kaledóniai hegységek (ma Skócia és Norvégia hegyei).' },
  { age: 372, label: 'késő devon kihalás', title: 'Késő devon: kihalás és az első négylábúak',
    text: 'A devon a „halak kora”. Ekkor jelentek meg az első négylábú gerincesek (pl. a Tiktaalik közeli rokonai), amelyek a szárazföldre merészkedtek. A késő devonban a zátonyépítő élőlények tömegesen kihaltak.' },
  { age: 320, label: 'a szénerdők kora', title: 'A karbon mocsárerdői',
    text: 'Hatalmas páfrány- és zsurlóerdők borították az Egyenlítő menti mocsarakat. Ezek maradványaiból lett a mai kőszén nagy része. A magas oxigénszint miatt óriási rovarok éltek (pl. 70 cm-es szárnyú szitakötők).' },
  { age: 299, label: 'Pangea összeáll', title: 'Pangea szuperkontinens (kb. 300–200 millió éve)',
    range: [300, 200],
    text: 'A karbon végére szinte minden kontinens egyetlen óriási szárazfölddé, Pangeává állt össze, amelyet a Panthalassza-óceán vett körül. Keleti oldalán a Tethys-óceán öble nyúlt be – ennek üledékeiből épül fel ma a Kárpát-medence sok hegysége is.' },
  { age: 252, label: 'perm–triász határ', title: 'A nagy kihalás (perm–triász határ)',
    text: 'A Föld történetének legsúlyosabb kihalása: a tengeri fajok mintegy 90%-a, a szárazföldieknek kb. 70%-a eltűnt. Fő oka a szibériai óriási vulkánkitörések sorozata és az ezt követő felmelegedés, savasodás volt.' },
  { age: 231, label: 'első dinoszauruszok', title: 'Az első dinoszauruszok',
    text: 'A késő triászban, a még egységes Pangeán jelentek meg az első dinoszauruszok. Ezért találni rokon fajaikat ma egymástól nagyon távoli kontinenseken is.' },
  { age: 201, label: 'triász–jura határ', title: 'Triász–jura kihalás, Pangea hasadása',
    text: 'Pangea kezdett szétszakadni. A hasadék mentén hatalmas vulkáni tevékenység indult (Közép-atlanti magmás provincia), ami újabb tömeges kihalást okozott. Ezután a dinoszauruszok uralták a szárazföldet.' },
  { age: 180, label: 'az Atlanti-óceán kinyílása', title: 'Az Atlanti-óceán kinyílása',
    text: 'Kb. 195–175 millió éve Észak-Amerika elvált Afrikától, és megszületett a Közép-Atlanti-óceán. A tengerfenék-szétterjedés azóta is tart: az Atlanti-óceán évente néhány centiméterrel szélesedik.' },
  { age: 150, label: 'az első madarak', title: 'Az első madarak',
    text: 'A késő jurából ismert Archaeopteryx a dinoszauruszok és a madarak közötti átmenet híres példája. Lelőhelye (Solnhofen, Németország) akkor trópusi lagúna volt a Tethys partján.' },
  { age: 130, label: 'a Dél-Atlanti-óceán nyílik', title: 'A Dél-Atlanti-óceán kinyílása',
    text: 'Kb. 140–110 millió éve Dél-Amerika és Afrika is elvált egymástól. Partvonaluk ma is úgy illik egymásba, mint két kirakósdarab – ez volt a kontinensvándorlás egyik első bizonyítéka (Alfred Wegener, 1912).' },
  { age: 100, label: 'virágos növények', title: 'A virágos növények elterjedése',
    text: 'A krétában terjedtek el a zárvatermő, virágos növények, és velük együtt a beporzó rovarok. A tengerszint nagyon magas volt, sekély tengerek borították a kontinensek nagy részét.' },
  { age: 66, label: 'dinoszauruszok kihalása', title: 'A dinoszauruszok kihalása (kréta–paleogén határ)',
    text: 'Egy kb. 10 km-es kisbolygó csapódott be a mai Yucatán-félszigetnél (Chicxulub-kráter). A madarak kivételével a dinoszauruszok kihaltak, a fajok mintegy háromnegyede eltűnt. Ezután kezdődött az emlősök kora.' },
  { age: 50, label: 'India Ázsiához ütközik', title: 'India Ázsiához ütközik',
    text: 'Az Afrikától elszakadt India gyorsan észak felé haladt, és kb. 50 millió éve nekiütközött Ázsiának. Az ütközés gyűrte fel a Himaláját, amely ma is emelkedik.' },
  { age: 34, label: 'az Antarktisz eljegesedik', title: 'Az Antarktisz eljegesedése',
    text: 'Az Antarktisz elszakadt Dél-Amerikától és Ausztráliától, körülötte kialakult a hideg körkörös tengeráramlás. A kontinenst jégtakaró borította be, a Föld éghajlata hűvösebbé vált.' },
  { age: 10, label: 'a Pannon-tenger', title: 'A Pannon-tenger',
    text: 'Kb. 12–5 millió éve a Kárpát-medencét a Pannon-tenger (később tó) borította. Üledékeiből származik az Alföld mélyének homokja és agyaga, valamint Magyarország szénhidrogén- és termálvízkészletének nagy része.' },
  { age: 6, label: 'az első emberelődök', title: 'Az első emberelődök',
    text: 'Kb. 7–6 millió éve Afrikában vált el egymástól az ember és a csimpánz őseinek vonala. A térképen az „Emberfélék” szűrővel az ismert homininlelőhelyek is megjelennek.' },
  { age: 2.58, label: 'a jégkorszakok kora', title: 'A jégkorszakok kora',
    text: 'A negyedidőszakban ismétlődő eljegesedések váltakoztak melegebb időkkel. Ekkor jelent meg a Homo nemzetség, majd kb. 300 ezer éve Afrikában a mai ember (Homo sapiens).' },
];

// Élőlénycsoportok (a bit sorszáma egyezik a letöltő szkriptével). prio: a pont színét a legkisebb prio adja.
const GROUPS = [
  { bit: 0,  key: 'dino',   name: 'Dinoszauruszok',       color: '#e4572e', prio: 1 },
  { bit: 1,  key: 'bird',   name: 'Madarak',              color: '#f6ae2d', prio: 3 },
  { bit: 2,  key: 'rept',   name: 'Egyéb hüllők',         color: '#9c6644', prio: 4 },
  { bit: 3,  key: 'amph',   name: 'Kétéltűek',            color: '#76c893', prio: 5 },
  { bit: 4,  key: 'mamm',   name: 'Emlősök',              color: '#d62828', prio: 2 },
  { bit: 5,  key: 'homi',   name: 'Emberfélék',           color: '#ff4fd8', prio: 0 },
  { bit: 6,  key: 'fish',   name: 'Halak',                color: '#3a86ff', prio: 6 },
  { bit: 7,  key: 'plant',  name: 'Növények',             color: '#2d9a4b', prio: 8 },
  { bit: 8,  key: 'insect', name: 'Rovarok',              color: '#9b5de5', prio: 7 },
  { bit: 9,  key: 'trilo',  name: 'Trilobiták',           color: '#b08968', prio: 9 },
  { bit: 10, key: 'moll',   name: 'Puhatestűek (csigák, kagylók, ammoniteszek)', color: '#ffd166', prio: 14 },
  { bit: 11, key: 'brach',  name: 'Pörgekarúak',          color: '#f28482', prio: 13 },
  { bit: 12, key: 'coral',  name: 'Korallok',             color: '#ff70a6', prio: 11 },
  { bit: 13, key: 'echi',   name: 'Tüskésbőrűek (tengeri sünök, liliomok)', color: '#00b4d8', prio: 12 },
  { bit: 14, key: 'grapt',  name: 'Graptoliták',          color: '#8d99ae', prio: 10 },
];
const GROUPS_BY_PRIO = GROUPS.slice().sort((a, b) => a.prio - b.prio);

function fmtNum(x) { return x.toLocaleString('hu-HU', { maximumFractionDigits: 1 }); }

function ageText(age) {
  if (age < 0.05) return 'Ma';
  if (age < 1) return Math.round(age * 1000 / 10) * 10 + ' ezer éve';
  if (age < 10) return fmtNum(Math.round(age * 10) / 10) + ' millió éve';
  return Math.round(age) + ' millió éve';
}
