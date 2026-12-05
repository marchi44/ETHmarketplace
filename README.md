# Išmanioji sutartis v0.1
## 1. Sprendžiama problema ir modelio išplėtimai

Išmanioji sutartis `Marketplace` sprendžia pasitikėjimo problemą elektroninėje prekyboje tarp nepažįstamų asmenų (pirkėjo ir pardavėjo), veikdama kaip sąlyginio lėšų deponavimo (*escrow*) tarpininkas. Pirkėjo sumokėti `wei` laikomi sutarties balanse ir išmokami pardavėjui bei kurjeriui tik tada, kai įvykdomos visos užsakymo ir pristatymo sąlygos.

### Kuo šis modelis išplėstas palyginti su baziniu scenarijumi:
1. **Kelių prekių krepšelis ir keli užsakymai:** pirkėjas viename užsakyme gali įsigyti kelias skirtingas to paties pardavėjo prekes, nurodydamas kiekvienos prekės ID ir norimą kiekį (`prekiuKiekis[]`), taip pat kurti kelis nepriklausomus užsakymus.
2. **Sandėlio likučio valdymas:** sukūrus užsakymą prekių likučiai automatiškai sumažinami, o atšaukus užsakymą arba pasibaigus terminui — grąžinami atgal.
3. **Pristatymo mokesčio padalinimas dviem gavėjams:** užbaigus užsakymą, `wei` padalinami — prekių suma (`sumaWei`) priskiriama pardavėjui, o pristatymo mokestis (`pristatymoKainaWei`) — kurjeriui.
4. **Trijų lygių terminų kontrolė (`block.timestamp`):**
   - jei pardavėjas nepatvirtina užsakymo per **1 parą** (`PATVIRTINIMO_LAIKAS = 1 days`) arba kurjeris nepristato siuntos per **7 paras** (`PRISTATYMO_LAIKAS = 7 days`), pirkėjas gali atšaukti užsakymą ir susigrąžinti visą sumokėtą sumą (`susigrazintiDelTermino`);
   - jei kurjeriui pažymėjus pristatymą pirkėjas per **3 paras** (`GAVIMO_LAIKAS = 3 days`) nepatvirtina gavimo, pardavėjas arba kurjeris gali užbaigti užsakymą ir atlaisvinti lėšas (`uzbaigtiDelTermino`).
5. **Saugus lėšų išmokėjimas (*Pull-payment*):** visi dalyviai sukauptas lėšas atsiima atskira `atsiimtiLesas()` funkcija pagal *Checks-Effects-Interactions* principą.

## 2. Dalyviai ir jų teisės

Sutartyje dalyvauja trys skirtingas teises turintys aktoriai, identifikuojami pagal jų Ethereum adresus (`msg.sender`):

| Dalyvis | Pagrindinės funkcijos | Teisės ir atsakomybė |
| :--- | :--- | :--- |
| **Pardavėjas** | `paskelbtiPreke`<br>`deaktyvuotiPreke`<br>`patvirtintiUzsakyma`<br>`uzbaigtiDelTermino`<br>`atsiimtiLesas` | Skelbia prekes su vieneto kaina, pristatymo mokesčiu ir likučiu; gali deaktyvuoti savo prekes; per 1 parą patvirtina apmokėtą užsakymą ir paskiria kurjerį; pasibaigus 3 parų gavimo terminui gali užbaigti užsakymą; atsiima uždirbtą prekių sumą. |
| **Pirkėjas** | `sukurtiUzsakyma`<br>`atsauktiUzsakyma`<br>`susigrazintiDelTermino`<br>`patvirtintiGavima`<br>`atsiimtiLesas` | Suformuoja krepšelį iš to paties pardavėjo prekių ir perveda tikslią `wei` sumą; gali atšaukti dar nepatvirtintą užsakymą arba susigrąžinti lėšas praleidus patvirtinimo (1 paros) ar pristatymo (7 parų) terminus; patvirtina prekės gavimą. |
| **Kurjeris** | `pazymetiPristatyta`<br>`uzbaigtiDelTermino`<br>`atsiimtiLesas` | Pardavėjo paskirtas trečiosios šalies adresas (negali būti nei pirkėjas, nei pardavėjas), kuris per 7 paras pristato siuntinį ir pažymi pristatymą; pasibaigus 3 parų gavimo terminui gali užbaigti užsakymą; atsiima pristatymo mokestį. |

---

## 3. Užsakymo būsenos ir taisyklės

Kiekvienas užsakymas pereina per griežtai apibrėžtas būsenas (`enum Statusas`):
- **`Sumoketa` (0):** pradinė būsena sukūrus užsakymą ir užrakinus pirkėjo `wei` sutartyje.
- **`Patvirtinta` (1):** pardavėjas patvirtino užsakymą per 1 parą ir paskyrė kurjerį (pradedamas skaičiuoti 7 parų pristatymo terminas).
- **`Pristatyta` (2):** paskirtasis kurjeris pažymėjo, kad siuntinys pristatytas pirkėjui (pradedamas skaičiuoti 3 parų gavimo patvirtinimo terminas).
- **`Ivykdyta` (3):** pirkėjas patvirtino gavimą arba pasibaigus 3 parų gavimo terminui užsakymą užbaigė pardavėjas/kurjeris; prekių suma priskirta pardavėjui, pristatymo mokestis — kurjeriui.
- **`Atsaukta` (4):** pirkėjas atšaukė nepatvirtintą užsakymą arba susigrąžino lėšas pasibaigus 1 paros patvirtinimo ar 7 parų pristatymo terminui; prekių likučiai ir pinigai grąžinti.

---

## 4. Sekų diagrama

```mermaid
sequenceDiagram
    actor Pardavejas as Pardavėjas
    actor Pirkejas as Pirkėjas
    participant SC as Marketplace (Sutartis)
    actor Kurjeris as Kurjeris

    Pardavejas->>SC: paskelbtiPreke(pavadinimas, kaina, pristatymas, likutis)
    Pirkejas->>SC: sukurtiUzsakyma(prekiuKiekis[]) + msg.value (wei)
    Note over SC: Būsena: Sumoketa (likutis sumažintas)

    alt Atšaukimas arba praleistas terminas (1 para / 7 paros)
        Pirkejas->>SC: atsauktiUzsakyma(id) / susigrazintiDelTermino(id)
        Note over SC: Būsena: Atsaukta (lėšos ir likutis grąžinti)
        Pirkejas->>SC: atsiimtiLesas()
    else Sėkmingas pristatymas
        Pardavejas->>SC: patvirtintiUzsakyma(id, kurjeris)
        Note over SC: Būsena: Patvirtinta
        Kurjeris->>SC: pazymetiPristatyta(id)
        Note over SC: Būsena: Pristatyta (3 parų terminas)
        alt Pirkėjas patvirtina laiku
            Pirkejas->>SC: patvirtintiGavima(id)
        else Praėjo 3 paros be patvirtinimo
            Pardavejas->>SC: uzbaigtiDelTermino(id) (arba Kurjeris)
        end
        Note over SC: Būsena: Ivykdyta (lėšos padalintos)
        Pardavejas->>SC: atsiimtiLesas()
        Kurjeris->>SC: atsiimtiLesas()
    end
```

### Diagramos veiksmų eigos paaiškinimas:
1. Pardavėjas paskelbia prekes kataloge, o pirkėjas sukuria užsakymą pateikdamas `prekiuKiekis[]` krepšelį ir tikslią `wei` sumą.
2. Jei pardavėjas dar nepatvirtino užsakymo arba praleido 1 paros patvirtinimo terminą (arba kurjeris praleido 7 parų pristatymo terminą), pirkėjas atšaukia užsakymą ir atsiima sumokėtus pinigus.
3. Sėkmingu atveju pardavėjas patvirtina užsakymą bei priskiria kurjerį, o kurjeris pažymi siuntos įteikimą.
4. Pirkėjui patvirtinus gavimą — arba praėjus 3 parų gavimo patvirtinimo terminui, kai užsakymą užbaigia pardavėjas arba kurjeris — sutartis paskirsto lėšas pardavėjui ir kurjeriui, kurie jas atsiima funkcija `atsiimtiLesas()`.

---

## 5. Sutarties garantijos ir modelio ribos

- **Ką užtikrina sutartis:**
  - Prieigos kontrolę: kiekvieną funkciją gali iškviesti tik atitinkamą vaidmenį konkrečiame užsakyme turintis adresas.
  - Būsenų ir terminų nuoseklumą: negalima pažymėti nepristatyto užsakymo kaip įvykdyto ar atšaukti jau patvirtinto užsakymo (nebent pasibaigė 7 parų pristatymo terminas).
  - Lėšų ir sandėlio vientisumą: pirkėjas negali įsigyti daugiau vienetų, nei yra sandėlyje; užrakinti `wei` negali būti išmokėti du kartus ir nelieka įšaldyti, jei pirkėjas po pristatymo pamiršta patvirtinti gavimą.
- **Modelio ribos:**
  - Išmanioji sutartis pati negali patikrinti fizinio siuntinio kokybės ar realaus perdavimo momento už blokų grandinės ribų, todėl remiasi dalyvių patvirtinimais.
  - Kadangi modelyje nenaudojamas trečiosios šalies arbitras, jei kurjeris pažymi siuntą kaip pristatytą (`pazymetiPristatyta`), o pirkėjas per 3 paras nesusisiekia ir nesiima veiksmų, suėjus terminui užsakymas laikomas įvykdytu ir lėšos išmokamos pardavėjui bei kurjeriui.
  - Viename užsakyme galima pirkti tik vieno pardavėjo prekes; perkant iš skirtingų pardavėjų reikia kurti atskirus užsakymus.

---

## 6. Projekto struktūra ir paleidimas (`v0.1`)

### Pagrindiniai failai:
- `contracts/Marketplace.sol` — pagrindinė išmanioji sutartis.
- `ignition/modules/Marketplace.ts` — Hardhat Ignition diegimo modulis su pradinėmis prekėmis.
- `test/Marketplace.test.ts` — automatiniai sutarties veikimo ir saugumo testai.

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