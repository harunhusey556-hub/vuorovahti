# Vuorovahti – siivousyrityksen työnjohdon minidemo

Kotova Oy:n Software Developer Trainee -ennakkotehtävä 1.

**Demolinkki:** _[lisätään ennen palautusta – demoa ei ole vielä julkaistu]_

## Ongelma

Työnjohtajan aamu: *"Siivooja ilmoitti sairastuneensa klo 6.40 – kuka hoitaa hänen kohteensa tänään?"*

Tässä tilanteessa työnjohtajan pitää selvittää puhelimella samaan aikaan monta asiaa. Kenellä on oikea pätevyys ja avain? Kuka on vapaana ja ehtii paikalle edellisestä kohteesta? Kenen viikkotunnit eivät ylity? Mikä kohde on kiireellisin? Jos ketään ei löydy, asiakkaalle pitää ilmoittaa. Vuorovahti näyttää päivän tilanteen yhdellä silmäyksellä. Kun joku merkitään poissaolevaksi, se listaa avoimeksi jääneet vuorot kiireellisyysjärjestyksessä ja ehdottaa jokaiselle perustellun sijaisen.

## Kokeile (3 askeleen demopolku)

1. **Merkitse Mikko sairaaksi:** valitse Mikko Moppisen riviltä *Merkitse poissa* → *Sairas* → *Koko päivä* → *Merkitse poissa ja avaa vuorot*. Mikon kolme vuoroa siirtyvät *Avoimet vuorot – kiireellisin ensin* -paneeliin.
2. **Hyväksy sijainen yhdellä klikkauksella:** koulun liikuntasalin (tai viikonloppuna kuntosalin) vuorolle näkyy paras ehdotus pisteineen ja perusteluineen: pätevyys, avain, vapaana, tunteja jäljellä, matka-aika ja ylityöt. Paina *Hyväksy*. Vuoro siirtyy sijaisen riville, ja muutos kirjautuu tapahtumalokiin.
3. **Hoida vuorot, joihin kukaan ei sovi:** hammasklinikan vuoro onnistuu siirtämällä se myöhemmäksi asiakkaan aikaikkunan sisällä (*Siirrä ja hyväksy*). Terveysaseman aamuvuoroon ei löydy ketään, joten valitse *Merkitse asiakkaalle ilmoitettavaksi*. Näkyviin tulee valmis viestipohja, jota ei lähetetä mihinkään. Lopuksi kokeile *Kumoa*-painiketta.

Lisäksi voit kokeilla:

- **Jako kahdelle:** merkitse arkipäivänä *Jussi Harjanne* sairaaksi. As Oy Kuusenkerkän aamuvuorolle ei löydy suoraa sijaista, mutta sen voi jakaa Kaisalle ja Pertille peräkkäin (*Jaa*) tai siirtää myöhemmäksi.
- Klikkaa mitä tahansa vuoroa ja siirrä se toiselle tekijälle tai toiseen aikaan. Validointi kertoo heti, mikä estää siirron (⛔) ja mikä vain varoittaa (⚠).
- *+ Uusi vuoro* luo vuoron samoilla tarkistuksilla.
- Yhteenvetopalkin laatat korostavat avoimet vuorot, riskissä olevat aikaikkunat tai ylityöriskit.
- *Palauta esimerkkidata* palauttaa demon alkutilaan.

Demo avautuu tähän päivään, ja muita saman viikon päiviä voi selata välilehdiltä. Menneet päivät näkyvät tehtyinä, eikä niille voi merkitä poissaoloja. Esimerkkidata on rakennettu niin, että demopolku toimii viikon jokaisena päivänä (tämä on myös testattu).

## Käynnistys

Vaatii Node.js 20.19+ tai 22.12+ (kehitetty versiolla 24).

```bash
npm install
npm run dev        # kehityspalvelin, http://localhost:5173
npm test           # Vitest-testit (yksikkö + käyttöliittymän työnkulku)
npm run lint       # ESLint
npm run build      # tyyppitarkistus + tuotantoversio kansioon dist/
npm run preview    # tuotantoversion esikatselu
```

`dist/` on staattinen sivusto (`base: './'`), joten sen voi julkaista millä tahansa staattisella palvelulla (esim. GitHub Pages, Netlify, Vercel).

## Mitä demossa on

| Ominaisuus | Toteutus |
| --- | --- |
| Päivänäkymä | Aikajana työntekijöittäin (klo 5–21) ja erillinen rivi avoimille vuoroille. Kapealla näytöllä aikajana muuttuu listaksi. Päivän voi vaihtaa viikon sisällä. |
| Esimerkkidata | 8 työntekijää, 12 kohdetta, 25 vuoroa arkipäivinä ja 14 viikonloppuna (kevyempi miehitys), koko viikko. Kohteella on osoite, alue, kesto, pätevyysvaatimukset, avain/kulkukortti ja asiakkaan aikaikkuna. Työntekijällä on pätevyydet, kotialue, sopimustunnit, jo kirjatut tunnit ja avaimet. |
| Normaali työnkulku | Vuoron luonti, siirto (tekijä ja/tai aika) ja merkintä valmiiksi. |
| Validointi | **Estää:** päällekkäiset vuorot, puuttuva pätevyys, puuttuva avain/kulkukortti, asiakkaan aikaikkunan ylitys, liian lyhyt siirtymäaika (alueiden välinen matka-aikataulukko) ja poissaolo. **Varoittaa:** viikkotuntien ylitys. Varoituksen kanssa voi jatkaa erillisellä vahvistuksella. |
| Poikkeus | *Merkitse poissa* (sairas/muu, koko päivä tai klo X alkaen) → avoimet vuorot kiireellisyysjärjestyksessä (viimeisin mahdollinen aloitusaika ensin) → sijaisehdotukset pisteineen ja perusteluineen sekä selitys, miksi muut eivät käy → hyväksyntä yhdellä klikkauksella tai muu sopiva tekijä. |
| Kun kukaan ei sovi | 1) siirto myöhemmäksi asiakkaan ikkunan sisällä, 2) jako kahdelle (rinnakkain tai peräkkäin), 3) merkintä "asiakkaalle ilmoitettava" ja valmis viestipohja, jossa on vaihtoehtoinen aika, jos sellainen löytyy. |
| Loki ja kumoa | Jokainen muutos kirjautuu lokiin (kuka, mitä, milloin). Kumoa toimii useita askelia taaksepäin, ja myös kumoaminen kirjautuu lokiin. |
| Yhteenvetopalkki | Avoimet vuorot, riskissä olevat aikaikkunat (avoin vuoro ilman suoraa sijaista tai vuoro, jossa on estävä ristiriita) ja viikon ylityöriskit. |
| Tallennus | Tila tallentuu localStorageen (versio ja viikko mukana). Jos demon avaa toisella viikolla, esimerkkidata luodaan uudelleen kyseiselle viikolle. |

## Tekniset valinnat ja perustelut

- **Vite + React + TypeScript (strict, `noUncheckedIndexedAccess`).** Kevyt ja nopea kehittää. Staattinen build toimii ilman backendiä.
- **Ei UI-kirjastoja, oma CSS.** Ulkoasu pysyy rauhallisena ja bundle pienenä (~83 kt gzip). Värit ovat muuttujina, ja kapeat näytöt hoidetaan media queryillä. Aikajana ja mobiililista käyttävät samaa HTML:ää, vain asettelu vaihtuu.
- **Liiketoimintalogiikka puhtaina funktioina kansiossa [`src/domain/`](src/domain/)** erillään käyttöliittymästä:
  - `validation.ts`: kaikki säännöt yhdessä paikassa. Sama `validateShift` palvelee käsin tehtyjä muutoksia, sijaisten pisteytystä, varavaihtoehtoja ja yhteenvetoa, joten ehdotus ei voi rikkoa sääntöä, jota käsin tehty muutos ei saisi rikkoa.
  - `substitutes.ts`: sijaisten pisteytys (0–100) ja perustelut sekä siirto myöhemmäksi ja jako kahdelle.
  - `urgency.ts`, `summary.ts`, `hours.ts`: kiireellisyys, yhteenveto ja viikkotunnit. Viikkotunnit lasketaan yhdellä määritelmällä: kirjatut tunnit + kaikki viikon vuorot.
  - `commands.ts`: kaikki tilamuutokset kulkevat puhtaan `applyCommand(state, command, ctx)`-funktion kautta, joka hoitaa validoinnin, lokin ja kumoa-pinon. Kellonaika ja tekijä annetaan parametrina, joten logiikka on deterministinen ja helppo testata. React-puolella on vain ohut `useSchedule`-hook.
  - `seed.ts`: kuvitteellinen ja deterministinen viikkodata.
- **Pisteytys:** vain ne, joilla ei ole estäviä virheitä, ovat ehdokkaita. Lähtöpisteet ovat 70. Pisteitä tulee jäljellä olevista sopimustunneista (enintään +15) ja samasta kotialueesta (+5). Pisteitä vähenee matka-ajasta edellisestä kohteesta tai kotoa (−0,6/min yli 10 min:n) ja ylityöstä (−25…−45). Painot ovat tarkoituksella yksinkertaiset ja ne on kuvattu koodissa.
- **Saavutettavuus:** semanttiset painikkeet ja otsikot, `aria-label`it vuoroille, näppäimistöllä suljettavat dialogit ja ilmoitukset `aria-live`-alueella. Käyttöliittymätesti käyttää samoja rooleja kuin ruudunlukija.

## Testaus

```
npm test   →  5 testitiedostoa, 41 testiä
```

- **Domain-yksikkötestit (39 kpl, Vitest):** päällekkäisyys, pätevyys, avain, aikaikkuna, viikkotunnit (varoitus eikä esto), matka-aika edelliseen ja seuraavaan vuoroon, poissaolo (koko päivä / klo X alkaen), sijaisten järjestys ja perustelut, ylityön vaikutus pisteisiin, ei sopivaa sijaista, siirto myöhemmäksi, jako kahdelle, kiireellisyysjärjestys, asiakasviesti, yhteenveto, menneiden päivien sulkeminen sekä kumoa (yksi ja useita askelia, tyhjä pino).
- **Invarianttitestit:** esimerkkidatassa ei ole yhtään estävää virhettä millään viikon päivällä. Mikon sairastuessa jokaisena päivänä löytyy sekä vuoro, jolle on suora sijainen, että vuoro, jolle ei ole. Parhaan ehdotuksen hyväksyminen ei koskaan tuota estävää virhettä.
- **Käyttöliittymän työnkulkutesti (Testing Library, jsdom):** Mikko sairaaksi → avoimet vuorot oikeassa järjestyksessä → sijaisen hyväksyntä → vuoro näkyy Ainon rivillä → loki (kuka/mitä/milloin) → asiakasviesti → localStorage → kumoa kahdesti. Toinen testi: Jussi sairaaksi → *Jaa* → osat Kaisan ja Pertin riveillä → loki → kumoa.
- Lisäksi tarkistettu käsin selaimessa: työpöytä (1440 px) ja puhelin (390 px, ei vaakavieritystä).

## Rajaukset ja keskeneräiset asiat

- Ei backendiä, kirjautumista eikä monen käyttäjän samanaikaisuutta. Tila on vain yhden selaimen localStoragessa. Lokin "kuka" on kiinteä demokäyttäjä (*Eeva Esimerkki, työnjohtaja*).
- Matka-ajat ovat karkea alueiden välinen taulukko, eivät todellisia reittejä. Aikataulun ruudukko on 15 min.
- Vuoron raahaus aikajanalla puuttuu. Siirto tehdään vuoron dialogista.
- Poissaolo "klo X alkaen" avaa koko vuoron, joka päättyy X:n jälkeen (kesken jäävää vuoroa ei jaeta automaattisesti).
- Poissaoloa ei voi poistaa erikseen; sen voi perua *Kumoa*-toiminnolla.
- Asiakasviestiä ei lähetetä, ja vaihtoehtoista aikaa haetaan vain saman viikon seuraavilta päiviltä.
- Pisteytyksen painot ovat demotasoa, eikä niitä ole viritetty oikealla datalla. Esimerkiksi asiakkaan toivomaa vakiosiivoojaa tai työntekijän toiveita ei huomioida.
- Ei tummaa teemaa eikä kieliversioita.
- Selaimissa testattu vain Chromiumilla.

## Jatkokehitysideoita

- **Oikea backend** (esim. Postgres + REST/GraphQL), käyttäjät ja roolit, auditointiloki palvelimelle ja reaaliaikainen päivitys usealle työnjohtajalle.
- **Mobiilisovellus siivoojille:** sairastumisilmoitus suoraan sovelluksesta (käynnistää tämän työnkulun automaattisesti), vuoron kuittaus valmiiksi kohteessa ja push-ilmoitus sijaisuuspyynnöstä, jonka voi hyväksyä tai hylätä.
- **Kartta-API** todellisille matka-ajoille ja reittien optimointiin.
- Asiakasviestin lähetys (sähköposti/tekstiviesti) ja asiakkaan kuittaus.
- Sijaisehdotuksiin oppiminen: kuka on aiemmin tehnyt kohdetta, asiakaspalaute ja työntekijän toiveet.
- Viikko- ja kuukausinäkymä, toistuvat vuorot sekä raportit (ylityöt, avoimeksi jääneet vuorot).

## Data

Kaikki data on kuvitteellista. Kuusilahden kaupunki, kadut, asiakasyritykset ja henkilöt on keksitty, eikä demossa ole oikeita henkilötietoja.
