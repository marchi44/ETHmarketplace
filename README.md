# Išmanioji sutartis v0.2
## Sutarties demo
### Prisijungimas
Naujai apsilankius puslapyje, naudotojas mato tokį vaizdą: <br>
![login page](image.png)
Paspaudus `Connect` mygtuką, iššoka MetaMask plėtinio pop-up: <br>
![metamask](image-1.png)

---
### Pagrindinis puslapis
Kai naudotojas prisijungia, jis gali pasiekti pagrindinį puslapį, iš kurio vykdo visas užduotis: <br>
![main-page](image-2.png)
* Paspaudus `Post listing` mygtuką, gaunamas šis pop-up langas, kuriame pardavėjas gali įrašyti prekės informaciją: <br>
![post-listing](image-3.png)
* Paspaudus `Buy` mygtuką, pirkėjas gali matyti visas (išskyrus savo pačio) prekes, kurias galima įsigyti: <br>
![buy-page](image-4.png)
* Paspaudus `My Listings` mygtuką, pardavėjas gali matyti savo įkeltas prekes. Taip pat iš šio lango gali deaktyvuoti prekę: <br>
![my-listings](image-5.png)
* Paspaudus 'My orders' mygtuką, pirkėjas gali matyti savo jau užsakytas prekes bei jas valdyti. Užsakymo valdymo funkcijų mygtukai yra išjungti bei pilkšvi, jei tuo metu funkcija neprieinama: <br>
![my-orders](image-6.png)
*Paspaudus `My Deliveries` mygtyką, kurjeris gali matyti jam priskirtus užsakymus bei pažymėti juos kaip įvykdytus: <br>
![alt text](image-8.png)
* Paspaudus `Confirm Orders` mygtuką, pardavėjas gali priskirti prekes kurjeriui pagal adresą bei patvirtinti užsakymą: <br>
![alt text](image-7.png)


## Sprendžiama problema ir modelio išplėtimai

Išmanioji sutartis `Marketplace` sprendžia pasitikėjimo problemą elektroninėje prekyboje tarp nepažįstamų asmenų (pirkėjo ir pardavėjo). Pirkėjo sumokėti `wei` laikomi sutarties balanse ir išmokami pardavėjui bei kurjeriui tik tada, kai įvykdomos visos užsakymo ir pristatymo sąlygos.

### Kuo šis modelis išplėstas palyginti su baziniu scenarijumi:
1. **Kelių prekių krepšelis ir keli užsakymai:** pirkėjas viename užsakyme gali įsigyti kelias skirtingas to paties pardavėjo prekes, nurodydamas kiekvienos prekės ID ir norimą kiekį (`prekiuKiekis[]`), taip pat kurti kelis nepriklausomus užsakymus.
2. **Sandėlio likučio valdymas:** sukūrus užsakymą prekių likučiai automatiškai sumažinami, o atšaukus užsakymą arba pasibaigus terminui — grąžinami atgal.
3. **Pristatymo mokesčio padalinimas dviem gavėjams:** užbaigus užsakymą, `wei` padalinami — prekių suma (`sumaWei`) priskiriama pardavėjui, o pristatymo mokestis (`pristatymoKainaWei`) — kurjeriui.
4. **Trijų lygių terminų kontrolė (`block.timestamp`):**
   - jei pardavėjas nepatvirtina užsakymo per **1 parą** (`PATVIRTINIMO_LAIKAS = 1 days`) arba kurjeris nepristato siuntos per **7 paras** (`PRISTATYMO_LAIKAS = 7 days`), pirkėjas gali atšaukti užsakymą ir susigrąžinti visą sumokėtą sumą (`susigrazintiDelTermino`);
   - jei kurjeriui pažymėjus pristatymą pirkėjas per **3 paras** (`GAVIMO_LAIKAS = 3 days`) nepatvirtina gavimo, pardavėjas arba kurjeris gali užbaigti užsakymą ir atlaisvinti lėšas (`uzbaigtiDelTermino`).
5. **Saugus lėšų išmokėjimas (*Pull-payment*):** visi dalyviai sukauptas lėšas atsiima atskira `atsiimtiLesas()` funkcija.

## Dalyviai ir jų teisės

Sutartyje dalyvauja trys skirtingas teises turintys aktoriai, identifikuojami pagal jų Ethereum adresus (`msg.sender`):

| Dalyvis | Pagrindinės funkcijos | Teisės ir atsakomybė |
| :--- | :--- | :--- |
| **Pardavėjas** | `paskelbtiPreke`<br>`deaktyvuotiPreke`<br>`patvirtintiUzsakyma`<br>`uzbaigtiDelTermino`<br>`atsiimtiLesas` | Skelbia prekes su vieneto kaina, pristatymo mokesčiu ir likučiu; gali deaktyvuoti savo prekes; per 1 parą patvirtina apmokėtą užsakymą ir paskiria kurjerį; pasibaigus 3 parų gavimo terminui gali užbaigti užsakymą; atsiima uždirbtą prekių sumą. |
| **Pirkėjas** | `sukurtiUzsakyma`<br>`atsauktiUzsakyma`<br>`susigrazintiDelTermino`<br>`patvirtintiGavima`<br>`atsiimtiLesas` | Suformuoja krepšelį iš to paties pardavėjo prekių ir perveda tikslią `wei` sumą; gali atšaukti dar nepatvirtintą užsakymą arba susigrąžinti lėšas praleidus patvirtinimo (1 paros) ar pristatymo (7 parų) terminus; patvirtina prekės gavimą. |
| **Kurjeris** | `pazymetiPristatyta`<br>`uzbaigtiDelTermino`<br>`atsiimtiLesas` | Pardavėjo paskirtas trečiosios šalies adresas (negali būti nei pirkėjas, nei pardavėjas), kuris per 7 paras pristato siuntinį ir pažymi pristatymą; pasibaigus 3 parų gavimo terminui gali užbaigti užsakymą; atsiima pristatymo mokestį. |

---

## Užsakymo būsenos ir taisyklės

Kiekvienas užsakymas pereina per griežtai apibrėžtas būsenas (`enum Statusas`):
- **`Sumoketa` (0):** pradinė būsena sukūrus užsakymą ir užrakinus pirkėjo `wei` sutartyje.
- **`Patvirtinta` (1):** pardavėjas patvirtino užsakymą per 1 parą ir paskyrė kurjerį (pradedamas skaičiuoti 7 parų pristatymo terminas).
- **`Pristatyta` (2):** paskirtasis kurjeris pažymėjo, kad siuntinys pristatytas pirkėjui (pradedamas skaičiuoti 3 parų gavimo patvirtinimo terminas).
- **`Ivykdyta` (3):** pirkėjas patvirtino gavimą arba pasibaigus 3 parų gavimo terminui užsakymą užbaigė pardavėjas/kurjeris; prekių suma priskirta pardavėjui, pristatymo mokestis — kurjeriui.
- **`Atsaukta` (4):** pirkėjas atšaukė nepatvirtintą užsakymą arba susigrąžino lėšas pasibaigus 1 paros patvirtinimo ar 7 parų pristatymo terminui; prekių likučiai ir pinigai grąžinti.

---

## Sekų diagrama

```mermaid
%%{init: {'sequence': {'mirrorActors': false}}}%%
sequenceDiagram
    autonumber
    actor Pardavejas as Pardavėjas
    actor Pirkejas as Pirkėjas
    participant SC as Marketplace
    actor Kurjeris as Kurjeris

    Pardavejas->>SC: paskelbtiPreke()
    Pirkejas->>SC: sukurtiUzsakyma() + ETH
    Note over SC: Būsena: Sumoketa

    Pardavejas->>SC: patvirtintiUzsakyma()
    Note over SC: Būsena: Patvirtinta

    Kurjeris->>SC: pazymetiPristatyta()
    Note over SC: Būsena: Pristatyta

    Pirkejas->>SC: patvirtintiGavima()
    Note over SC: Būsena: Ivykdyta

    Pardavejas->>SC: atsiimtiLesas()
    Kurjeris->>SC: atsiimtiLesas()

    Note over Pardavejas,Kurjeris: Alternatyvūs scenarijai (atšaukimas ir terminai)
    Pirkejas-->>SC: atsauktiUzsakyma() / susigrazintiDelTermino()
    Pirkejas-->>SC: atsiimtiLesas()
    Pardavejas-->>SC: uzbaigtiDelTermino() (po 3 d.)
```

### Diagramos veiksmų eigos paaiškinimas:
1. Pardavėjas paskelbia prekes kataloge, o pirkėjas sukuria užsakymą pateikdamas `prekiuKiekis[]` krepšelį ir tikslią `wei` sumą.
2. Jei pardavėjas dar nepatvirtino užsakymo arba praleido 1 paros patvirtinimo terminą (arba kurjeris praleido 7 parų pristatymo terminą), pirkėjas atšaukia užsakymą ir atsiima sumokėtus pinigus.
3. Sėkmingu atveju pardavėjas patvirtina užsakymą bei priskiria kurjerį, o kurjeris pažymi siuntos įteikimą.
4. Pirkėjui patvirtinus gavimą - arba praėjus 3 parų gavimo patvirtinimo terminui, kai užsakymą užbaigia pardavėjas arba kurjeris — sutartis paskirsto lėšas pardavėjui ir kurjeriui, kurie jas atsiima funkcija `atsiimtiLesas()`.

---

## Sutarties garantijos ir modelio ribos

- **Ką užtikrina sutartis:**
  - Prieigos kontrolę: kiekvieną funkciją gali iškviesti tik atitinkamą vaidmenį konkrečiame užsakyme turintis adresas.
  - Būsenų ir terminų nuoseklumą: negalima pažymėti nepristatyto užsakymo kaip įvykdyto ar atšaukti jau patvirtinto užsakymo (nebent pasibaigė 7 parų pristatymo terminas).
  - Lėšų ir sandėlio vientisumą: pirkėjas negali įsigyti daugiau vienetų, nei yra sandėlyje; užrakinti `wei` negali būti išmokėti du kartus ir nelieka įšaldyti, jei pirkėjas po pristatymo pamiršta patvirtinti gavimą.
- **Modelio ribos:**
  - Išmanioji sutartis pati negali patikrinti fizinio siuntinio kokybės ar realaus perdavimo momento už blokų grandinės ribų, todėl remiasi dalyvių patvirtinimais.
  - Kadangi modelyje nenaudojamas trečiosios šalies arbitras, jei kurjeris pažymi siuntą kaip pristatytą (`pazymetiPristatyta`), o pirkėjas per 3 paras nesusisiekia ir nesiima veiksmų, suėjus terminui užsakymas laikomas įvykdytu ir lėšos išmokamos pardavėjui bei kurjeriui.
  - Viename užsakyme galima pirkti tik vieno pardavėjo prekes; perkant iš skirtingų pardavėjų reikia kurti atskirus užsakymus.

---
## Projekto karkasas
### Naudotos technologijos
* Node.js + pnpm (Projekto vykdymo aplinka ir paketų valdymas)
* Solidity (Išmaniosios sutarties kompiliavimas)
* Hardhat (Vietinio Ethereum mazgo paleidimas, kompiliavimas ir testavimas)
* Ethers.js (Sutarties sąsaja su pingine)
* Vite + TypeScript (Interneto sąsajos kūrimas ir paleidimas)
* Chai + Mocha (Automatiniai sutarties testai)

### Kaip interneto sąsaja gauna sutarties adresą ir ABI
1. Sutarties adresas (Contract Adress): <br>
Importuojamas tiesiogiai iš Hardhat Ignition sugeneruoto diegimo žurnalo
```
import deployedAddresses from "../../ignition/deployments/chain-31337/deployed_addresses.json";

const CONTRACT_ADDRESS = deployedAddresses["MarketplaceModule#Marketplace"];
```
2. Sutarties ABI (Application Binary Interface): <br>
Importuojamas iš Hardhat sukompiliuoto artefakto JSON failo
```
import contractArtifact from "../../artifacts/contracts/marketplace.sol/Marketplace.json";
```
---
## Testai
Automatiniai testai buvo sukurti patikrinti kaip veikia šie aspektai:
• sėkminga pagrindinio proceso eiga;
• skirtingų dalyvių teisės ir svetimos paskyros bandymai atlikti neleistinus veiksmus;
• netinkami duomeny, veiksmų tvarka ir pakartotiniai veiksmai;
• atšaukimas ar kitas modeliui būdingas nesėkmės scenarijus;
• lėšų ar išteklių apskaita, jei ji naudojama.
Automatinių testų rezultatai:
```
    1. Sėkminga pagrindinio proceso eiga
      ✔ Turėtų sėkmingai įvykdyti visą pirkimo-pristatymo-atsiskaitymo ciklą (405ms)
    2. Dalyvių teisės ir neleistini svetimų paskyrų veiksmai
      ✔ Neturėtų leisti svetimai paskyrai deaktyvuoti kito pardavėjo prekės
      ✔ Neturėtų leisti pardavėjui pirkti iš savęs
      ✔ Neturėtų leisti svetimam asmeniui ar pirkėjui patvirtinti užsakymo
      ✔ Neturėtų leisti kurjeriu priskirti nulio adreso, pirkėjo ar paties pardavėjo
      ✔ Neturėtų leisti niekam išskyrus priskirtą kurjerį pažymėti pristatymo
      ✔ Neturėtų leisti pardavėjui ar kurjeriui patvirtinti prekės gavimo vietoj pirkėjo
      ✔ Neturėtų leisti pašaliniam asmeniui užbaigti užsakymo dėl termino
    3. Netinkami duomenys, veiksmų tvarka ir pakartotiniai veiksmai
      ✔ Turėtų atmesti prekės paskelbimą su netinkamais duomenimis
      ✔ Turėtų drausti pakartotinai deaktyvuoti jau neaktyvią prekę ir neleisti jos pirkti
      ✔ Turėtų tikrinti krepšelio validumą, kiekį, pardavėjo sutapimą ir mokamą ETH sumą
      ✔ Turėtų užtikrinti griežtą būsenų tvarką ir neleisti pakartotinių veiksmų
    4. Atšaukimo ir terminų praleidimo scenarijai
      ✔ Pirkėjas gali atšaukti nepatvirtintą užsakymą, o patvirtinto – nebe
      ✔ Pirkėjas gali susigrąžinti lėšas, jei pardavėjas nepatvirtina užsakymo per 1 dieną
      ✔ Pirkėjas gali susigrąžinti lėšas, jei kurjeris nepristato prekės per 7 dienas
      ✔ Pardavėjas arba kurjeris gali užbaigti užsakymą, jei pirkėjas nepatvirtina gavimo per 3 dienas
    5. Lėšų ir išteklių apskaita
      ✔ Turėtų tiksliai sumažinti prekių likučius sukūrus užsakymą ir juos grąžinti atšaukus
      ✔ Turėtų teisingai paskirstyti lėšas (didžiausias pristatymo mokestis, vidiniai likučiai ir realūs ETH balansai)
      ✔ Turėtų grąžinti visą sumokėtą sumą (prekes + pristatymą) į pirkėjo likutį atšaukus užsakymą

```

## Projekto struktūra ir paleidimas (`v0.1`)

### Pagrindiniai failai:
- `contracts/Marketplace.sol` - pagrindinė išmanioji sutartis.
- `ignition/modules/Marketplace.ts` - Hardhat Ignition diegimo modulis su pradinėmis prekėmis.
- `test/Marketplace.test.ts` - automatiniai sutarties veikimo ir saugumo testai.
- `frontend/src/main.ts` - failas, kuris sujungia html su back-endu, bei vykdo funkcijas.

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