# Vuorovahti

Siivooja ilmoittaa aamulla sairastuneensa, ja työnjohtajan pitää löytää hänen kohteilleen sijaiset: oikea pätevyys ja avain, aikaa ehtiä paikalle, eikä viikkotunteja ylitetä.

Vuorovahti on selaimessa toimiva päivänäkymä. Poissaolevaksi merkityn vuorot siirtyvät avoimiksi kiireellisin ensin, ja jokaiselle ehdotetaan perusteltu sijainen, jonka voi hyväksyä yhdellä klikkauksella. Jos kukaan ei sovi, vuoron voi siirtää myöhemmäksi asiakkaan aikaikkunan sisällä, jakaa kahdelle tai merkitä asiakkaalle ilmoitettavaksi. Poissaolon voi myös perua, ja vuoroja voi siirtää vetämällä. Muutokset tarkistetaan samoilla säännöillä, kirjataan lokiin ja voidaan kumota.

Tein sen Vitellä, Reactilla ja TypeScriptillä ilman backendiä. Logiikka on puhtaina funktioina erillään käyttöliittymästä, ja testit kattavat säännöt, pisteytyksen ja koko poikkeustyönkulun. Kirjautuminen ja oikeat matka-ajat puuttuvat.

Demo: https://harunhusey556-hub.github.io/vuorovahti/

Koodi: https://github.com/harunhusey556-hub/vuorovahti
