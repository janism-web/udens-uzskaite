# Ūdens Uzskaite (PWA v5 — Pilna M3, UX un Drošības versija)

Aukstā ūdens skaitītāja rādījumu uzskaites lietotne ar mobilajām ierīcēm pielāgotu Material Design 3 saskarni, UX aizsardzību pret kļūdām un pastiprinātu kliento puses drošību:

## Drošības un arhitektūras uzlabojumi (`v5`)
- **Pilnīga pašpietiekamība (Zero-External-Network):** Noņemtas visas ārējās tīkla atkarības (Google Fonts aizstāti ar ierīces sistēmas `Roboto` / `system-ui` fontu).
- **Maksimāli stingra CSP politika:** `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none';`.
- **Aizsargāts JSON imports:** Faila apjoma limits (`256 KB`), ierakstu limits (`600`), reāla kalendāra datuma pārbaude, dublikātu filtrēšana, rādījumu augošās secības validācija, pirms-importa apstiprinājuma dialogs un iespēja atcelt (*Atcelt / Undo*).
- **Balto sarakstu (*Allowlist*) Service Worker (`v5`):** Kešo tikai atļautos lietotnes failus savas mapes ietvaros un izmanto vienotu *Network-First* stratēģiju visiem kodola failiem (`index.html`, `style.css`, `app.js`, `manifest.json`), novēršot versiju nesakritību.
- **Pastāvīgā krātuve (`navigator.storage.persist()`):** Palūdz operētājsistēmai aizsargāt lokālos datus pret automātisku pārlūka tīrīšanu starp ikmēneša 27. datuma lietošanas reizēm.
- **CSV formulu aizsardzība:** Ekranē potenciālos formulu simbolus (`=`, `+`, `-`, `@`), eksportējot uz Excel.

## Atjaunināšana GitHub Pages

1. Augšupielādējiet (aizstājiet) visus 12 šī arhīva failus sava GitHub repozitorija saknes mapē (`/`).
2. Sagaidiet ~1 minūti, kamēr GitHub Pages pabeidz publicēšanu, un pārlādējiet lietotni tālrunī.
