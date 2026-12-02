---
name: giro-qr
description: Skapa en QR-kod som bankappen kan skanna för en svensk faktura med Bankgiro eller Plusgiro. Använd när användaren vill ha en QR-kod från ett fakturamejl, en PDF, ett foto av en pappersfaktura eller angivna betalningsuppgifter.
license: MIT
metadata:
  version: "0.2.0"
---

# Giro-QR

1. Läs fakturan från mejlet, PDF-filen eller fotot som användaren skickat. Använd den tillgängliga mejlanslutningen om användaren ber dig hitta fakturan. Sök på avsändare, ämne eller period och läs även eventuell fakturabilaga.
2. Läs mottagare, totalt att betala, valuta, förfallodatum, betalningsväg och OCR eller angivet betalningsmeddelande. Stäm av mot betalningsavin när den finns. Be om ett förtydligande om flera fakturor passar, om uppgifter motsäger varandra eller viktig information saknas eller är oläslig på fotot. Ett uttryckligt önskemål om den senaste fakturan räcker för att välja när datum och avsändare gör träffen entydig.
3. Skriv en kort rad utifrån fakturan om vad den avser. Använd gärna tjänst, fakturaperiod eller en tydligt angiven siffra, som `El · oktober 2026 · 412 kWh` eller `Terminsavgift · hösten 2026`. Utelämna raden om underlaget saknar en tydlig uppgift. Använd hela betalningsmottagarens namn i indata. Renderaren anpassar namnet till en rad på bilden.
4. Försök hitta ett litet märke för den som utfärdat fakturan. Börja med logotypen i underlaget eller en kvadratisk symbol från en verifierad officiell webbplats. Välj i andra hand en tydlig favicon eller Open Graph-bild som visar avsändarens märke. Sök med utställarens publika namn eller officiella domän. Håll fakturans innehåll och betalningsuppgifter i underlaget. Om du saknar en passande logotyp, välj fritt en emoji som passar vad fakturan gäller. 🎒 för skola eller fritids, 🎾 för idrott, ⚡ för el, 🏠 för boende och 🧾 för en vanlig faktura är exempel.
5. Kör renderaren, visa PNG-filen i chatten och ange källan samt mottagare, belopp, konto, OCR eller meddelande och förfallodatum för granskning. Använd mejllänk om anslutningen lämnar en, annars ämne och datum. Användaren kontrollerar och signerar själv i bankappen.

## När bilden visas på mobilen

Om QR-bilden visas på samma mobil som ska skanna koden, visa bilden som vanligt och erbjud att mejla den. Säg till exempel ”Vill du att jag mejlar QR-bilden till dig så att du kan öppna den på en annan skärm och skanna den med mobilen?”

Skicka PNG-bilden som bilaga när användaren har bett om det och bekräftat sin mejladress. Fråga efter adressen om den saknas. Om agenten saknar en mejlanslutning som kan skicka bilagor, föreslå att användaren sparar bilden och öppnar den på en annan enhet.

## Kör lokalt

En engångsinstallation med en systeminstallerad Node 22.18 eller nyare. Kör `npm ci --ignore-scripts --no-audit --no-fund` i skillens mapp för att installera versionerna i `package-lock.json`. Renderaren använder lokala filer. En mejlanslutning behövs för att läsa mejl.

Skapa en tillfällig JSON-fil i arbetsmappen med `title`, `recipient`, `amountMinorUnits` som ett heltal i öre, `currency` som `SEK`, `dueDate` som `YYYY-MM-DD` och ett av `bankgiro` och `plusgiro`. Lägg till `summary` för den korta fakturaraden samt `ocr`, `reference` (uttryckligt betalningsmeddelande), `invoiceDate` och `recipientOrgNumber` när de framgår. OCR och giro anges som strängar så att inledande nollor bevaras. En faktura per indatafil.

`--logo` tar en lokal PNG, JPEG eller WebP. Konvertera en användbar ICO- eller SVG-logotyp till PNG vid behov. `--emoji` tar den emoji du väljer. Renderaren slår upp den lokalt i Twemoji och använder 🧾 om symbolen saknas. Logotypen har företräde när båda anges. Renderaren lägger logotyper med en jämn vit eller nästan vit bakgrund på en liten rund platta i samma färg. Transparenta logotyper och emojis placeras direkt på kortet. Licensen för emojiillustrationerna finns i `assets/emoji/`.

```bash
node /path/to/giro-qr/scripts/render.mjs --input faktura.json --logo avsandare.png --emoji '🧾' --out faktura.png
node /path/to/giro-qr/scripts/render.mjs --demo --out exempelkort.png
```

Kortet har en neutralgrå betalningsdel och en svartvit QR-kod. Bricolage Grotesque och Commit Mono följer med i `assets/fonts/`. Renderaren läser tillbaka den färdiga bilden. Om fakturan endast anger Swish, IBAN eller en betalningslänk, förklara att skillen stöder Bankgiro och Plusgiro.

I Codex Desktop visas bilden med Markdown i formen `![Faktura-QR](/absolut/sökväg/faktura.png)`.

## Version

Läs `metadata.version` i den lokala `SKILL.md` för att se vilken version som är installerad. Jämför med [senaste publicerade versionen på GitHub](https://github.com/Malm/giro-qr/releases/latest) när användaren ber om en versionskontroll.
