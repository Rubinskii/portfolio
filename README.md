# ERDE Portfolio

Deze portfolio gebruikt HTML, CSS en JavaScript voor de website en Sanity Studio voor het beheer. Work toont ook de fotoprojecten en biedt een keuze uit 3, 5 of 10 projecten per rij. Het oude adres `photography.html` verwijst door naar Work. De site ondersteunt fotogalerijen, video’s en een detailraster. Installatie en import zijn eenmalig. Daarna voeg je werk en media toe en pas je composities aan via Studio.

## Een bestaande Sanity-dataset gebruiken

Gebruik Node.js 22.12 of hoger. Voer `npm ci` uit en maak in een nieuwe checkout een lokale `.env` op basis van `.env.example`. Vul `SANITY_STUDIO_PROJECT_ID`, `SANITY_STUDIO_DATASET` en `SANITY_READ_TOKEN` in voor je bestaande dataset. Start de site en Studio met `npm run build` en `npm start`. Sanity levert de portfolioafbeeldingen en video’s.

## Een lege Sanity-dataset vullen

1. **Maak je Sanity-project aan.** Meld je aan, kies **Create project** en maak een lege dataset `production`. Noteer het **Project ID**. Kies een **private dataset** als verborgen maar gepubliceerde projectgegevens buiten bereik van de openbare API moeten blijven. Een private dataset vereist Growth of Enterprise. Je kunt op Free met een openbare dataset werken en vertrouwelijke projectteksten als concept houden of terugtrekken met **Unpublish**. De website haalt verborgen projecten in beide gevallen uit de publieke weergave. [Sanity Manage](https://www.sanity.io/manage) · [Datasetinstellingen](https://www.sanity.io/docs/content-lake/datasets)
2. **Sta je Studio-adres toe.** Voeg in je project onder **Settings → API → CORS Origins** de origin `http://localhost:8000` toe met **Allow credentials**. Gebruik exact dat adres in je browser. Voeg later ook je eigen HTTPS-domein toe als je de site daar host. [CORS in Sanity](https://www.sanity.io/docs/content-lake/cors)
3. **Maak twee API-tokens.** Maak onder **Settings → API → Tokens** een **Viewer**-token voor de site en een tijdelijke **Editor**-token voor de import. Studio zelf gebruikt je Sanity-login. Bewaar de tokens lokaal in `.env` of in de geheime omgevingsvariabelen van je host. [Sanity API-tokens](https://www.sanity.io/docs/content-lake/http-auth)
4. **Vul lokaal de instellingen in.** Installeer de geteste Node.js 22 LTS-lijn, minimaal 22.12. Open de terminal in deze projectmap en voer uit. [Node.js downloaden](https://nodejs.org/en/download/)

   ```sh
   npm ci
   cp .env.example .env
   ```

   Open `.env` en vul `SANITY_STUDIO_PROJECT_ID`, `SANITY_READ_TOKEN` en `SANITY_IMPORT_TOKEN` in. Gebruik nooit het prefix `SANITY_STUDIO_` voor tokens. Dat prefix is voor publieke Studio-instellingen.

5. **Importeer je portfolio en start de beheeromgeving.** Voer deze commando’s uit.

   ```sh
   npm run migrate:dry-run
   npm run migrate
   npm run build
   npm start
   ```

   Open [Sanity Studio](http://localhost:8000/studio/) en meld je aan. [De website](http://localhost:8000/) draait op hetzelfde adres. Controleer enkele projecten en verwijder daarna de Editor-token uit `.env` en uit Sanity Manage. De Viewer-token blijft nodig voor de website en conceptpreview.

Gebruik voor de eerste import je lokale projectmap met `assets/portfolio`. De import heeft de oorspronkelijke WebP’s en MP4’s nodig. De controle vindt 23 werken, 14 detailpagina’s en 209 unieke mediabestanden. Op de detailpagina’s blijven 128 items zichtbaar en staan 41 extra items in verborgen rijen. Een geslaagde import is eenmalig. Daarna bewerk je de inhoud in Studio.

## Werken in Studio

| Wat wil je wijzigen? | Waar doe je dat? |
| --- | --- |
| Een project aanmaken | **Inhoud → Projecten → Nieuw project**. Vul titel en categorie in en bouw de pagina op onder **Visueel**. |
| Beelden of video’s toevoegen | Kies meerdere bestanden tegelijk of sleep ze naar de compositie. Klik op een thumbnail om het bestand te vervangen of uit het project te verwijderen. |
| Een compositie aanpassen | Sleep een beeld rechtstreeks in het projectvoorbeeld en gebruik de hoekgreep om het groter of kleiner te maken. Met **Verslepen** zet je de handgrepen aan of uit. In de editor kun je ook rijen verslepen, beelden naast elkaar zetten en hun positie verfijnen. Open **Witruimte en zichtbaarheid** om de ruimte rond een rij te wijzigen. |
| De volgorde in Work aanpassen | Open **Homepage, Work en contact → Work** en versleep de projectkaarten. Publiceer het document **Homepage en contact** als de volgorde klopt. |
| Een concept bekijken | Kies **Project**, **Home** of **Work** in de preview naast de editor. Wissel daar tussen **Desktop** en **Mobiel**. |
| Bestaande instellingen aanpassen | Open **Gegevens** voor onder meer de beelduitsnede, de URL, het jaar, de zichtbaarheid en de contactgegevens. |

Voor video gebruikt de site dezelfde stille autoplay en lusweergave. Upload webklare MP4’s, bij voorkeur H.264 met een posterbeeld. Sanity levert afbeeldingen in verschillende breedtes vanaf zijn CDN met automatische formaatkeuze. Beelden onderaan laden wanneer ze in de buurt van het scherm komen. Datasetbestanden zijn via hun directe CDN-link bereikbaar, ook bij een private dataset. [Sanity beeld- en bestandsopslag](https://www.sanity.io/docs/content-lake/assets)

## Online zetten

GitHub Actions publiceert de [portfolio](https://rubendejonghe.be/) vanuit `main`. De workflow **Publish portfolio** gebruikt het domein uit de GitHub Pages-instellingen als openbaar websiteadres en haalt in de build alleen gepubliceerde inhoud op. De zichtbare projecten en rijen gaan naar GitHub Pages. Beelden en video’s laden via Sanity. Een wijziging in Studio verschijnt zodra de volgende publicatie slaagt. Via **Actions → Publish portfolio → Run workflow** kun je direct een build starten. Een geplande build controleert om het halfuur. GitHub kan de planning na 60 dagen zonder repository-activiteit pauzeren.

De workflow leest de project-ID en dataset uit het afgeschermde Actions-environment `sanity-pages-build`. Alleen de buildstap ontvangt daar de Viewer-token als secret. `npm run build:pages` maakt lokaal dezelfde export in `.generated/pages`.

Beheer de portfolio online in [Sanity Studio](https://erde-portfoliobeheer.sanity.studio/). De tab **Visueel** rendert het concept met dezelfde templates, CSS en JavaScript als op de publieke site. Studio haalt concepten op via je ingelogde Sanity-sessie en geeft de preview uitsluitend de weergavegegevens door. Het voorbeeld draait in een geïsoleerd iframe met toegang tot de Sanity-media. Een lokale preview met klikbare velden blijft beschikbaar via **Live voorbeeld** als je Studio lokaal draait met `npm start`.

Gebruik concepten voor vertrouwelijke projectinformatie. Een verborgen project of rij verdwijnt van de site na de volgende publicatie. Datasetbestanden blijven via hun CDN-adres bereikbaar. Gebruik afgeschermde opslag voor vertrouwelijke media. [Sanity beeld- en bestandsopslag](https://www.sanity.io/docs/content-lake/assets)

Voor de lokale catalogus met beelden heb je `assets/portfolio` nodig. Open in die projectmap `index.html` direct of draai `npm start` zonder `.env`.
