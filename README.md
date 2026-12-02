# Giro-QR

Får du en faktura på mejl eller med posten som saknar en avi eller QR-kod som bankappen kan skanna? Ge fakturan till din agent som mejl, PDF eller foto. Giro-QR tar fram en QR-bild som du skannar med bankappens fakturaskanner för att fylla i betaluppgifterna.

Skillen stöder fakturor i SEK med Bankgiro eller Plusgiro. Kontrollera uppgifterna mot fakturan innan du godkänner betalningen i bankappen.

## Installera i Codex

Du behöver Node.js 22.18 eller nyare.

```bash
git clone https://github.com/Malm/giro-qr.git "$HOME/.agents/skills/giro-qr"
cd "$HOME/.agents/skills/giro-qr"
npm ci --ignore-scripts
```

Bifoga fakturan och skriv till exempel ”Använd $giro-qr och gör en QR-kod till den här fakturan.” För fakturor i inkorgen använder agenten en ansluten mejltjänst.

## Uppdatera

Jämför `metadata.version` i din lokala `SKILL.md` med [senaste versionen på GitHub](https://github.com/Malm/giro-qr/releases/latest). Hämta hela den nya versionen och kör `npm ci --ignore-scripts` i skillens mapp.

Koden har [MIT-licens](LICENSE). Licenser för typsnitt och emojis finns i [assets](assets).
