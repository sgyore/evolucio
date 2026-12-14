# Vándorló kontinensek – interaktív 3D földgömb (0–550 millió év)

Egy forgatható földgömb, amelyen egy csúszkával végig lehet követni, hogyan vándoroltak a kontinensek az elmúlt 550 millió évben. Minden korhoz egy kiterített világtérkép is tartozik, rajta az adott korból ismert ősmaradvány-lelőhelyekkel.

Minden adat a mappában van, ezért az alkalmazás **internet nélkül is működik**, és nem kell hozzá semmit telepíteni.

## Online változat

Az alkalmazás nyilvánosan elérhető, bárki megnyithatja: **https://sgyore.github.io/evolucio/**

A forráskód tárolója: https://github.com/sgyore/evolucio

### Fejlesztés folytatása

A munkapéldány a `D:\evolucio` mappa. Változtatás után a módosítást így lehet feltölteni (vagy kérd meg a Claude-ot, hogy tegye meg):

```powershell
git add -A
git commit -m "Rövid leírás a változtatásról"
git push
```

Feltöltés után kb. egy perc, és a változás megjelenik az online változatban is. A GitHub minden korábbi változatot megőriz, így bármikor vissza lehet állni egy régebbire.

## Indítás a saját gépen

**Kattints duplán az `index.html` fájlra.** Megnyílik a böngészőben (Chrome, Edge vagy Firefox ajánlott). Ennyi.

Ha a böngésző valamiért nem tölti be az adatokat (például egy szigorú céges beállítás miatt), indítsd el a mellékelt kis helyi szervert. Kattints jobb gombbal a `szerver.ps1` fájlra, és válaszd a **Futtatás PowerShell-lel** lehetőséget, vagy írd be ezt egy PowerShell-ablakba, a mappában állva:

```powershell
powershell -ExecutionPolicy Bypass -File .\szerver.ps1
```

Utána nyisd meg a böngészőben a **http://localhost:8080** címet. A szervert a PowerShell-ablak bezárásával (vagy Ctrl+C-vel) lehet leállítani.

## Kezelés

| Mit szeretnél? | Hogyan? |
|---|---|
| Forgatás | Húzd a gömböt egérrel vagy ujjal |
| Nagyítás | Egérgörgő, illetve két ujjal széthúzás |
| Önálló forgás be/ki | **⟳ Forgatás** gomb (jobb felül). Ha nem nyúlsz a gömbhöz, pár másodperc múlva magától újra forogni kezd |
| Időutazás | Az alsó csúszka: bal szélen 550 millió éve, jobb szélen ma |
| Ugrás egy földtörténeti időszakra | Kattints a színes korszak-sávra (kambrium, ordovícium … negyedidőszak) |
| Automatikus lejátszás | **▶** gomb. Az irány (**550 → Ma** / **Ma → 550**) és a sebesség állítható. Szóköz billentyű: indítás/megállítás |
| Nevezetes pillanatok | A csúszka fölötti kis sárga rombuszok, vagy a **★ Nevezetes pillanatok** lista. A közelükben rövid magyarázó kártya jelenik meg |
| Mai kontúrok | **Mai kontúrok** gomb: *mai országhatárok* (a lemezekkel együtt visszamozgatva, így látszik, melyik mai ország hol volt) vagy *mai partvonalak* (a mai helyükön). Magyarország pirossal ki van emelve |
| Kiterített térkép lelőhelyekkel | Kattints a gömbre (a kattintott helyre nagyít), vagy nyomd meg a **🗺 Térkép és lelőhelyek** gombot |
| A térképen | A pontcsoportokra kattintva szétbomlanak. Egy pontra kattintva látod a lelőhely nevét, korát, élőlénycsoportjait és a részletes leírásra mutató linket. A ◀ ▶ gombokkal 5 millió évet léphetsz. A **Szűrő** panelen élőlénycsoportokra szűrhetsz |
| Források | **ⓘ Névjegy** |

## Az adatok újratöltése

Az adatok már benne vannak a `data` mappában. Ha frissíteni szeretnéd őket (például mert a Paleobiology Database bővült), futtasd a letöltő szkriptet. Ehhez internet kell, és kb. fél óráig tart:

```powershell
powershell -ExecutionPolicy Bypass -File .\adatok-letoltese.ps1 -Ujra
```

Csak egy részt is újra lehet tölteni:

```powershell
powershell -ExecutionPolicy Bypass -File .\adatok-letoltese.ps1 -Csak fossils -Ujra
```

A `-Csak` lehetséges értékei: `land` (szárazföldek), `borders` (mai határok visszamozgatva), `fossils` (lelőhelyek), `lib` (programkönyvtárak). `-Ujra` nélkül a szkript csak a hiányzó fájlokat tölti le.

## Mappaszerkezet

```
index.html               az alkalmazás (ezt kell megnyitni)
css/, js/                megjelenés és programkód
lib/                     three.js, Leaflet, Leaflet.markercluster (helyi másolat)
data/land/t000–t550.js   szárazföldek 5 millió évenként (GPlates, MERDITH2021)
data/borders/            mai országhatárok, visszamozgatva ugyanazokra a korokra
data/fossils/            ősmaradvány-lelőhelyek földtörténeti időszakonként (pl. kreta.js)
adatok-letoltese.ps1     letöltő szkript
szerver.ps1              opcionális helyi webszerver
```

## Adatforrások és licencek

| Adat | Forrás | Licenc |
|---|---|---|
| Lemezmozgás, szárazföldek | **MERDITH2021** lemeztektonikai modell. Merdith, A. S. és mtsai. (2021): *Extending full-plate tectonic models into deep time: Linking the Neoproterozoic and the Phanerozoic.* Earth-Science Reviews 214, 103477, [doi:10.1016/j.earscirev.2020.103477](https://doi.org/10.1016/j.earscirev.2020.103477). A számítást a [GPlates Web Service](https://gws.gplates.org) végezte | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([Zenodo](https://zenodo.org/records/12525525)) |
| Ősmaradvány-lelőhelyek | [Paleobiology Database](https://paleobiodb.org), nyilvános API (data1.2) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Mai országhatárok | [Natural Earth](https://www.naturalearthdata.com), 1:110m | közkincs |
| Programkönyvtárak | three.js 0.147, Leaflet 1.9.4, Leaflet.markercluster 1.5.3 | MIT / BSD-2 / MIT |

**Közzététel:** mindegyik licenc engedi a nyilvános közzétételt. A CC BY 4.0 feltétele, hogy a szerzőket (Merdith és mtsai., 2021) és a modellt fel kell tüntetni. Ez a Névjegy ablakban és a térkép alján is szerepel.

## Fontos tudnivalók, korlátok

- **A modell 0–1000 millió évet fed le**, így az 550 millió éves időtáv teljesen rendelkezésre áll. Az adatok 5 millió évenként vannak meg, a köztes időpontokban a két szomszédos állapot áttűnéssel jelenik meg.
- **A szárazföldek alakja a mai partvonalak, a lemezekkel visszamozgatva.** Ez nem a korabeli tengerpart: a tengerszint a múltban gyakran sokkal magasabb volt.
- **A régi korokban a kontinensek földrajzi hosszúsága bizonytalan.** A MERDITH2021 paleomágneses vonatkoztatási rendszert használ, amely a szélességet jól, a hosszúságot (különösen a Pangea előtt) csak becsülni tudja.
- **Lelőhelyek:** a térképen azok a lelőhelyek látszanak, amelyek kora (a PBDB-ben megadott korintervallum közepe) a térkép időpontjától legfeljebb ±2,5 millió évre esik. A korabeli helyüket a letöltő szkript ugyanazzal a MERDITH2021 modellel számolja, mint a kontinensekét, így a pontok a korabeli szárazföldeken a helyükön vannak. (A PBDB saját paleokoordinátái egy másik modellből származnak, ezért azokat nem használjuk.) A 2026. decemberi letöltésben 213 579 lelőhely szerepelt. Ebből kb. 7 900 (4%) kimaradt, mert a modell szerint a helyük az adott korban még nem létezett (például fiatalabb óceáni kéregre vagy később odakerült kőzettestre esik). A szűrőben 15 élőlénycsoport szerepel. Azok a lelőhelyek, amelyekből csak más csoportok (például egysejtűek, szivacsok) ismertek, nem jelennek meg.
- **Régészeti lelőhelyek:** szabadon használható, megbízható, világméretű régészeti adatbázist nem találtam, amely egyszerűen beépíthető lenne. Helyette az **„Emberfélék”** szűrő a PBDB homininlelőhelyeit mutatja (az utolsó néhány millió évből).
- **Wikipédia:** a PBDB nem tárol Wikipédia-hivatkozást. Ahol a lelőhelynek van ismert rétegtani egysége (formációja), ott a felugró ablak egy angol Wikipédia-keresést kínál a formáció nevére.
