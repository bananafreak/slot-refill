# Uvolněné termíny (slot-refill)

Rozšíření pro Medevio. Když pacient zruší termín, rozšíření ho samo nabídne pacientům, kteří můžou
přijít dřív, a prvního, kdo potvrdí, na uvolněný termín přesune. Klinika rozšíření jednou nastaví
a dál nic neoznačuje ani nepotvrzuje; rozhoduje jen pacient.

Product case (produktový záměr s klikací ilustrací): https://slot-refill.vercel.app/spec

## Pro koho

- **Klinika a lékař:** zrušený termín nezůstane prázdný, ordinace neztratí čas.
- **Sestra:** nemusí zjišťovat, kdo by chtěl dřív, obvolávat a ručně přeplánovat.
- **Pacient:** dozví se o dřívějším termínu a vezme si ho jedním klikem. Když nechce, nic neztrácí.

## Proč zrovna tohle

- Každodenní problém každé ambulance s objednávkami. Efekt je vidět hned: místo prázdného termínu
  ošetřený pacient.
- V Medevio to zatím chybí. Po zrušení si náhradní termín vybírá jen pacient, který rušil; volný
  termín jde obsadit jen ručně.
- API má všechno potřebné: štítky, zprávy, hledání volných slotů a přesun termínu za kliniku jedním
  voláním API. Rozšíření z nich skládá tok a data zůstávají v Medevio, bez vlastní databáze.

## Jak to funguje

1. Klinika jednou vybere v Nastavení typy požadavků, které jde posunout dřív (vyšetření ano,
   kontrola za tři měsíce ne), založí tři štítky „Dřívější termín: …“ a vydá API klíč.
2. Pacient zruší termín, nebo si ho sám přesune. Medevio pošle webhook a rozšíření ověří, že je čas
   v kalendáři pořád volný. Zrušení klinikou ignoruje.
3. Kandidáti jsou pacienti s pozdějším termínem stejného povoleného typu ve stejném kalendáři.
   Přednost má fronta se štítkem „Dřívější termín: chce“, pak pacienti s nejpozdějším termínem.
4. Nabídku dostane vlna: 5 kandidátů, když termín začíná do 48 hodin, jinak 3. Zpráva jde do
   vlákna požadavku s osobním odkazem platným 24 hodin. Dokud je termín volný, jde po hodině další
   vlna (u blízkého termínu po polovině zbývajícího času); v živé ukázce ji pošle tlačítko hned.
5. Pacient na odkazu vidí všechny uvolněné termíny, které mu sedí, a volí „Chci tento termín“,
   „Ponechat původní termín“, nebo „Neposílat další nabídky“. Termín dostane první, kdo potvrdí.
6. Přesun ověří slot, rezervaci i požadavek a jde s kontrolou obsazenosti. Pacientův pozdější termín
   se tím uvolní a nabídne dál (řetěz).
7. Kdo potvrdí pozdě, nic neztrácí: termín mu zůstává a dostane přednost ve frontě. Kdo neodpoví,
   má týden pauzu.

Kontrola každých 15 minut pokračuje v rozběhnutých nabídkách a v řetězu. Nové zrušení začíná jen webhook, protože jen ten pozná pacienta od kliniky.

## Co je v aplikaci

- **Rozcestník** (titulní stránka): product case ve zkratce a karty na product case, živou ukázku,
  kliniku a simulaci. Bez tajného odkazu otevře jen product case a simulaci a o klinice nic neukáže.
- **Přehled kliniky** (za tajným odkazem, `/klinika`), počítáno od zapnutí rozšíření: o kolik
  dní řetěz v průměru odsunul volno, podíl a rychlost obsazení, kolik pacientů přišlo dřív a kolik
  zpráv to stálo. Pod tím jeden řádek na uvolněný termín, barevně podle stavu, s kroky po
  rozkliknutí, a hledání podle pacienta.
- **Živá ukázka** (za stejným odkazem, `/demo`): kalendář, kroky rozšíření a stránky nabídek
  pacientů na jedné obrazovce nad testovací klinikou. „Zrušit“ u termínu funguje jen u vymyšlených
  pacientů testovací kliniky; „Poslat další vlnu“ pošle další vlnu hned, bez čekání hodinu;
  „Reset“ vrátí testovací data i výběr typů do výchozího stavu.
- **Nastavení kliniky** (za stejným odkazem, `/klinika/nastaveni`): přepínač u každého typu
  požadavku s kalendářem; klinika sama vybere, které se nabízejí dřív.
- **Stránka nabídky pro pacienta**: podepsaný odkaz, bez jména a zdravotních údajů.
- **Product case** (`/spec`): problém, klikací ilustrace, řešení, okrajové případy, ukázka a
  produkce, bezpečnost, měření, cena, co dál.
- **Simulace** (`/simulace`, veřejná): 21 příběhů kolem uvolněného termínu, ve kterých běží
  skutečný kód rozšíření proti vymyšlené klinice v paměti. U každého je, co čeká zadání, co se
  stalo, shoda nebo nález a průběh. Stejný přehled v terminálu vypíše `pnpm simulate`.

## Spuštění lokálně

Potřeba: Node 24, pnpm 11, API klíč kliniky s právy Read a Write.

```bash
git clone https://github.com/bananafreak/slot-refill.git
cd slot-refill
cp .env.example .env.local   # klíč, tajemství, povolené typy, datum zapnutí
pnpm install
pnpm clinic-context          # ověří klíč, vypíše kalendáře, typy požadavků a štítky
pnpm dev                     # http://localhost:3000/vstup/<CLINIC_ACCESS_TOKEN>
pnpm verify                  # lint, typy, testy, build
```

Proměnné popisuje `.env.example`. Testovací data: `pnpm seed` ukáže plán, `pnpm seed --write` ho
založí. Jen proti `api.medevio.dev`.

## Nasazení

- Vercel, stejné proměnné jako v `.env.example`. Kontrola každých 15 minut je ve `vercel.json`.
- Vercel Blob uchová výběr typů z Nastavení. Bez něj platí `ELIGIBLE_REQUEST_TYPE_IDS`.
- V Medevio klinika zapne webhooky „Zrušení termínu požadavku“ a „Změna termínu požadavku“ na
  `<APP_URL>/api/webhook/<RUN_SECRET>`.
- Klinika otevře přehled odkazem `<APP_URL>/vstup/<CLINIC_ACCESS_TOKEN>`. Odkaz nastaví cookie na
  30 dní a přesměruje na rozcestník.

## Známá omezení

- Ověřeno jen v testovací klinice na vymyšlených pacientech bez aplikace a telefonu. Medevio jim
  nabídku uloží do vlákna, ale nedoručí; ukázka proto otevírá stránku nabídky přímo.
- Noční klid zatím není: vlna může odejít i v noci.
- Ztracený webhook znamená propadlý termín. Data rezervace nerozliší zrušení pacientem od zrušení
  klinikou, takže kontrola nové zrušení sama nezačne.
- Medevio webhook nepodepisuje. Adresu chrání jen tajný úsek cesty.
- Požadavek se štítkem zájmu, ale bez termínu, nabídku nedostane.
- Když klinika zruší termín, na který jsme pacienta přesunuli, jeho původní pozdější čas se už
  nenabídne.
- Uvolněný termín dostane jen pacient se stejným typem požadavku ve stejném kalendáři. Skupiny
  zaměnitelných typů potřebují pravidlo pro návštěvy různé délky.
- Když termín nikdo nedostane, přehled ukáže jen „bez nabídky“, ne důvod.
- Vypínač je zatím proměnná na Vercelu, kterou nastaví správce.
- Přehled i běh čtou při každém otevření celou historii z Medevio. Na testovací klinice stačí, u
  velké kliniky je potřeba změřit.
- Vzácné okrajové chyby a bezpečnostní poznámky z poslední kontroly:
  `docs/features/15-submission-polish.md`.

## Dokumentace

Pojmy: `GLOSSARY.md`. Rozhodnutí a co prohrálo: `docs/adr/`. Specifikace: `docs/spec.md`. Postup po
krocích: `docs/features/`.

## Autor

Připravil [Pavel Bukartyk](https://www.linkedin.com/in/pavel-bukartyk).
