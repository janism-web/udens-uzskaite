# Ūdens Uzskaite (PWA)

Aukstā ūdens skaitītāja rādījumu uzskaites lietotne ar Material Design 3 saskarni, patēriņa grafiku un fiksētu tarifu vēsturi.

## Publicēšana GitHub Pages

1. Izveidojiet jaunu repozitoriju GitHub (piemēram, `udens-uzskaite`).
2. Augšupielādējiet visus šī arhīva failus (`index.html`, `style.css`, `app.js`, `manifest.json`, `sw.js`, `README.md`) repozitorija saknes mapē.
3. Atveriet **Settings → Pages**.
4. Sadaļā **Build and deployment** izvēlieties **Source: Deploy from a branch**, zaru `main` un mapi `/ (root)`.
5. Nospiediet **Save** — pēc minūtes lietotne būs pieejama jūsu `https://<lietotajvards>.github.io/udens-uzskaite/` adresē.

## Iekļautie faili

- `index.html` — galvenā lapa ar stingru Content Security Policy (bez `unsafe-inline`).
- `style.css` — Material Design 3 stili (gaišā un tumšā tēma).
- `app.js` — lietotnes loģika, `localStorage` uzskaite ar fiksētu tarifu un interaktīvais grafiks.
- `manifest.json` — PWA manifesta fails.
- `sw.js` — Service Worker kešošanai un darbam bezsaistē.
- `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon-32x32.png` — lietotnes ikonas (PWA, iOS, favicon).
- `README.md` — īsa publicēšanas pamācība.
