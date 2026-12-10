# Išmanioji sutartis v0.3
## Tobulinimo srities su DI paaiškinimas
Mano v0.2 versija išsiskyrė šiais trūkumais:
* main.ts faile surašytos visos funkcijos, taigi kodas yra sunkiai skaitomas.
* klaidos rodomos skirtingai (transakcijų klaidos yra rodomos tekstu per pačią sąsają, tačiau kitos klaidos pranešamos per pop-up alert).
* nėra mygtukų blokavimo loading state, taigi kol apdorojama transakcija naudotojas gali išsiųsti dar vieną pasidubliuojančią.
<br>
Atsižvelgiant į šiuos trūkumus, pasirinkau patobulinti projektą **kodo struktūros** ir **klaidų apdorojimo** srityse.

### Paleidimo instrukcijos:
1. **Priklausomybių diegimas:**
   ```bash
   pnpm install
   ```
2. **Sutarties kompiliavimas:**
   ```bash
   pnpm hardhat compile
   ```
3. **Automatinių testų paleidimas:**
   ```bash
   pnpm hardhat test
   ```
4. **Vietinio Ethereum tinklo paleidimas (1-as terminalas):**
   ```bash
   pnpm hardhat node
   ```
5. **Sutarties diegimas vietiniame tinkle (2-as terminalas):**
   ```bash
   pnpm hardhat ignition deploy ./ignition/modules/Marketplace.ts --network localhost
   ```
6. **Front-endo diegimas vietiniame tinkle (3-as terminalas):**
   ```bash
   pnpm run dev
   ```