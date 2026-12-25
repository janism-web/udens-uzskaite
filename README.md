# Ūdens Uzskaite (PWA v3 — Android / iOS Material Design 3)

Aukstā ūdens skaitītāja rādījumu uzskaites lietotne ar mobilajām ierīcēm pielāgotu Material Design 3 saskarni, Latvijas datuma formātu (`DD.MM.GGGG`), ierakstu labošanu/dzēšanu (*Bottom Sheet* + *Atcelt*), interaktīvu patēriņa grafiku un fiksētu tarifu vēsturi.

## Publicēšana un atjaunināšana GitHub Pages

1. Augšupielādējiet (aizstājiet) visus šī arhīva failus sava GitHub repozitorija saknes mapē (`/`).
2. Sagaidiet ~1 minūti, kamēr GitHub Pages pabeidz publicēšanu.
3. Atveriet lietotni telefonā un **vienreiz pārlādējiet lapu** (ja iepriekš bija atvērta vecā versija un pārlūks kešoja veco manifestu, Chrome izvēlnē nospiediet **Vietnes iestatījumi (Site settings) → Notīrīt un atiestatīt**, vai vienkārši pārlādējiet divreiz).
4. Chrome izvēlnē (⋮) izvēlieties **Install app / Pievienot sākuma ekrānam**.

## Iekļautie faili

- `index.html` — lietotnes struktūra ar stingru Content Security Policy (bez `unsafe-inline`).
- `style.css` — mobilais Material Design 3 noformējums ar `safe-area-inset` un tastatūras pielāgošanu.
- `app.js` — lietotnes loģika, Latvijas datuma attēlojums, *Bottom Sheet* rediģēšana/dzēšana ar *Atcelt*, haptika un grafiks.
- `manifest.json` — PWA manifests ar atdalītām `any` un pilna fona `maskable` ikonām.
- `sw.js` — Service Worker (`v3`) ar *Network-First* stratēģiju HTML/manifestam un pilnu bezsaistes atbalstu.
- `icon-192.png`, `icon-512.png` — apaļās ikonas (`purpose: any`).
- `icon-maskable-192.png`, `icon-maskable-512.png` — pilna kvadrāta adaptīvās Android ikonas (`purpose: maskable`).
- `apple-touch-icon.png`, `favicon-32x32.png` — iOS un pārlūka cilnes ikonas.
