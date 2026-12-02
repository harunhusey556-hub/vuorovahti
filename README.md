# Vuorovahti

Kotova Oy:n Software Developer Trainee -ennakkotehtävä 1: pieni työnjohdon näkymä kuvitteelliselle siivousyritykselle.

Demo: https://harunhusey556-hub.github.io/vuorovahti/

Lähdekoodi: https://github.com/harunhusey556-hub/vuorovahti

## Mitä se tekee

Lähtötilanne on tuttu aamu: siivooja ilmoittaa klo 6.40 sairastuneensa, ja työnjohtajan pitää keksiä, kuka hoitaa hänen kohteensa. Sijaisella pitää olla oikea pätevyys ja avain, hänen pitää ehtiä paikalle edellisestä kohteesta, eivätkä viikkotunnit saisi ylittyä. Demon kello lähtee klo 6.40:stä, joten tilanne on sama vuorokaudenajasta riippumatta. Kelloa voi siirtää sivupalkin alareunasta.

Näkymässä on päivän vuorot aikajanalla työntekijöittäin. Kun jonkun merkitsee poissaolevaksi, hänen vuoronsa siirtyvät avoimiksi kiireellisyysjärjestyksessä, ja jokaiselle ehdotetaan sijaista perusteluineen. Poissaolon voi merkitä koko päiväksi, kellonajasta alkaen tai aikavälille, ja muulle poissaololle voi kirjoittaa lisätiedon. Jos poissaolo kattaa vain osan vuorosta, avautuu vain se osa. Jos kukaan ei sovi suoraan, vuoron voi siirtää myöhemmäksi asiakkaan aikaikkunan sisällä, jakaa kahdelle tai merkitä asiakkaalle ilmoitettavaksi, jolloin syntyy valmis viestipohja. Poissaolon voi perua, jolloin vielä avoimet vuorot palaavat tekijälleen. Vuoroja voi myös luoda, siirtää toiselle tekijälle, ajalle tai päivälle ja merkitä valmiiksi. Aikajanalla vuoron voi vetää toiselle tekijälle tai ajalle (kosketusnäytöllä pitkä painallus), ja veto näyttää jo ennen pudotusta, sopiiko siirto. Työntekijän nimestä näkee hänen pätevyytensä, avaimensa ja tuntinsa. Jokainen muutos menee lokiin ja on kumottavissa, myös Ctrl+Z:lla.

Nopein tapa kokeilla: valitse sivun yläreunasta "Merkitse Mikko sairaaksi" ja vahvista. Koulun (viikonloppuna kuntosalin) vuorolle löytyy sijainen yhdellä klikkauksella, hammasklinikan vuoro onnistuu siirtämällä, ja terveysasemalle ei löydy ketään. Arkipäivänä Jussi Harjanteen sairastuminen näyttää jaon kahdelle.

## Käynnistys

Node.js 20.19+ tai 22.12+.

```bash
npm install
npm run dev      # http://localhost:5173
npm test
npm run lint
npm run build    # staattinen sivusto kansioon dist/
```

## Toteutus

Vite, React ja TypeScript strict-tilassa, ilman UI-kirjastoja ja backendiä. Tila tallentuu selaimen localStorageen.

Logiikka on puhtaina funktioina kansiossa `src/domain/`. Kaikki säännöt ovat `validation.ts`:ssä, ja samaa `validateShift`-funktiota käytetään sekä käsin tehdyissä muutoksissa että sijaisehdotuksissa, joten ehdotus ei voi rikkoa sääntöä, jota käsin ei saisi rikkoa. Estäviä sääntöjä ovat päällekkäisyys, pätevyys, avain, aikaikkuna, siirtymäaika ja poissaolo; viikkotuntien ylitys on varoitus, jonka voi kuitata. Tilamuutokset kulkevat `applyCommand`-funktion kautta (`commands.ts`), joka hoitaa myös lokin ja kumoamisen. Aika ja tekijä annetaan sille parametrina, joten sitä on helppo testata.

Sijaisten pisteytys (`substitutes.ts`) on tarkoituksella yksinkertainen: lähtöpisteet 70, plussaa jäljellä olevista sopimustunneista ja samasta kotialueesta, miinusta matka-ajasta ja ylityöstä.

Testejä on 67: yksikkötestit säännöille, pisteytykselle, varavaihtoehdoille, osittaiselle poissaololle ja sen perumiselle, kumoamiselle, tallennukselle, vetämiselle ja vuorolohkojen tekstien sovittamiselle sekä kymmenen Testing Library -testiä, jotka käyvät sairastumisen, jaon ja perumisen läpi käyttöliittymän kautta, avaavat työntekijän ikkunan nimestä ja varmistavat, että Tab pysyy dialogin sisällä ja demon kelloa voi siirtää. Lisäksi axe-core tarkistaa näkymien saavutettavuuden rakenteen. Testit varmistavat myös, että esimerkkidata on ristiriidaton ja demopolku toimii viikon jokaisena päivänä.

## Rajaukset

Ei kirjautumista eikä usean käyttäjän tukea. Matka-ajat tulevat karkeasta alueiden välisestä taulukosta, vuoroja ei voi raahata aikajanalla, kapeissa lohkoissa kohteen nimi näkyy lyhennettynä (koko nimi vihjeessä ja dialogissa), ja pisteytyksen painot ovat arvauksia eivätkä perustu oikeaan dataan. Seuraavaksi tekisin oikean backendin, siivoojille mobiilisovelluksen sairastumisilmoituksia ja sijaisuuspyyntöjä varten sekä kartta-API:n todellisia matka-aikoja varten.

Kaikki nimet, kohteet ja osoitteet ovat keksittyjä.
