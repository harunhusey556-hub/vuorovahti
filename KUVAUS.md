# Vuorovahti – palautuskuvaus

**Ongelma.** Siivooja ilmoittaa aamulla sairastuneensa. Työnjohtajan pitää nopeasti selvittää, kuka hoitaa hänen kohteensa: kenellä on oikea pätevyys ja avain, kuka on vapaana ja ehtii paikalle, kenen viikkotunnit eivät ylity ja mikä kohde on kiireellisin.

**Ratkaisu.** Selaimessa toimiva työnjohdon päivänäkymä. *Merkitse poissa* avaa työntekijän vuorot ja listaa ne asiakkaan aikaikkunan mukaan kiireellisin ensin. Jokaiselle vuorolle demo ehdottaa pisteytetyn sijaisen perusteluineen, ja ehdotuksen voi hyväksyä yhdellä klikkauksella. Jos kukaan ei sovi, vuoron voi siirtää myöhemmäksi ikkunan sisällä, jakaa kahdelle tai merkitä asiakkaalle ilmoitettavaksi valmiin viestipohjan kanssa. Myös vuoron luonti, siirto ja valmiiksi merkintä validoidaan: päällekkäisyys, pätevyys, avain, aikaikkuna, siirtymäaika ja viikkotunnit. Kaikki muutokset kirjautuvat lokiin, ja ne voi kumota.

**Valinnat.** Vite, React ja TypeScript (strict), ei UI-kirjastoja eikä backendiä. Tila tallentuu localStorageen. Liiketoimintalogiikka on puhtaina funktioina kansiossa `src/domain/`, ja sama validointi palvelee käsin tehtyjä muutoksia ja sijaisehdotuksia. Käyttöliittymä on suomeksi ja toimii myös puhelimessa.

**Testaus.** 39 Vitest-yksikkötestiä domain-logiikalle sekä kaksi Testing Library -testiä poikkeustyönkuluille (sairastuminen → sijainen → loki → kumoa). Testit varmistavat myös, että esimerkkidata on ristiriidaton ja demopolku toimii viikon jokaisena päivänä. Build, testit ja ESLint ovat vihreänä.

**Keskeneräistä.** Ei kirjautumista eikä monen käyttäjän tukea, matka-ajat ovat aluetaulukosta, raahaus aikajanalla puuttuu ja pisteytyksen painot ovat demotasoa. Jatkossa: oikea backend, mobiilisovellus siivoojille ja kartta-API.

Demolinkki: https://harunhusey556-hub.github.io/vuorovahti/ · Lähdekoodi ja käynnistysohje: https://github.com/harunhusey556-hub/vuorovahti (README.md)
