# Išmanioji sutartis v0.3
## Tobulinimo srities su DI paaiškinimas
Mano v0.2 versija išsiskyrė šiais trūkumais:
* main.ts faile surašytos visos funkcijos, taigi kodas yra sunkiai skaitomas.
* klaidos rodomos skirtingai (transakcijų klaidos yra rodomos tekstu per pačią sąsają, tačiau kitos klaidos pranešamos per pop-up alert).
* nėra mygtukų blokavimo loading state, taigi kol apdorojama transakcija naudotojas gali išsiųsti dar vieną pasidubliuojančią.
<br>
Atsižvelgiant į šiuos trūkumus, pasirinkau patobulinti projektą **kodo struktūros** ir **klaidų apdorojimo** srityse.

## src aplanko strukrūra
prompt
```
Paskirstyk mano main.ts failą į kelis atskirus failus, kuriuose būtų surašyti susiję procesai
```

Gemini Hydrogen (High) pasiūlyta nauja failų struktūra:
```
src/
├── config.ts     # Sutarties adresas, ABI, būsenų pavadinimai ir tinklo ID
├── wallet.ts     # MetaMask prisijungimas, provider/signer būsena ir transakcijų vykdymas
├── balance.ts    # Lėšų atsiėmimo balanso atnaujinimas ir pradelstų užsakymų baneris
├── seller.ts     # Prekės paskelbimas, pardavėjo prekių sąrašas ir užsakymų tvirtinimas
├── buyer.ts      # Prekių pirkimas ir pirkėjo užsakymų valdymas
├── courier.ts    # Kurjerio pristatymų sąrašas ir pristatymo patvirtinimas
└── main.ts       # Pagrindinis įėjimo taškas, sujungiantis visus modulius
```

## Klaidų rodymo suvienodinimas
Prompt
```
Naudok naują src folderio struktūrą, suvienodink, kad klaidos būtų rodomos vienodai (pačioje interneto sąsajoje)
```
Pokyčiai:
* Pridėtas ui.ts failas, kuriame centralizuoti ir suvienodinti klaidų rodymai
* Visi alert(...) pakeisti vidiniais pranešimais: Netinkamo tinklo (Chain ID), neįdiegto MetaMask, klaidingo kurjerio adreso ar netinkamo prekės kiekio klaidos rodomos vienodu raudonu bloku tiesiai sąsajoje.

* Klaidos prisijungimo ekrane (#login-view): Jei vartotojas dar neprisijungęs arba pasirinko netinkamą tinklą (kai #dashboard-view paslėptas), showError(...) automatiškai parodo klaidos pranešimą pačiame #login-view lange.

* Klaidos modaliniuose languose (<dialog>): Validacijos klaidos (pvz., seller.ts tikrinant kurjerio adresą ar buyer.ts tikrinant perkamą kiekį) atvaizduojamos per showModalError(dialog, ...) tiesiai atidaryto modalinio lango viršuje, o atidarius ar uždarius langą – išvalomos (clearModalError).

* Vienodas duomenų nuskaitymo klaidų formatavimas: balance.ts, seller.ts, buyer.ts ir courier.ts naudoja formatErrorMessage(...) bei setListStatus(..., true), todėl bet kokia RPC ar sutarties skaitymo klaida suformatuojama vienodai (be žalių techninių execution reverted: priešdėlių).

* Apsauga nuo dvigubo paspaudimo jungiantis: Jungiant MetaMask (connectWallet), mygtukas #btn-connect laikinai išjungiamas (disabled = true), kol laukiama patvirtinimo.

## Mygtukų blokavimas loading state
Gemini Hydrogen (High) pasiūlymas:
```
Kas įgyvendinta visuose src/ moduliuose:

    Globalus transakcijų blokavimas (src/wallet.ts + src/ui.ts):

      *  Įvesta isTransactionPending būsena, kuri nepraleidžia antros executeTransaction(...) užklausos, kol ankstesnė dar nepatvirtinta MetaMask piniginėje ir bloke.

      *  Funkcija lockDashboardActions() transakcijos metu užblokuoja visus veiksmų ir valdymo mygtukus (Post listing, Buy Item, My Listings, My Orders, My Deliveries, Confirm Orders, Withdraw Funds, Finalize Order #... ir formų pateikimo mygtukus), įrašo jų pradinę disabled būseną (pvz., kad #btn-withdraw su 0 ETH liktų neaktyvus), o finally bloke tiksliai ją atstato.

      *  Aktyviam paspaustam mygtukui transakcijos metu pakeičiamas tekstas į "Processing..." ir priskiriamas atributas aria-busy="true".

    Sąrašų užkrovimo blokavimas (withButtonLoading – seller.ts, buyer.ts, courier.ts):

      *  Paspaudus Buy Item, My Listings, My Orders, My Deliveries ar Confirm Orders, mygtukas iškart išjungiamas (disabled = true) ir pakeičia tekstą į "Loading...", kol nuskaitomi duomenys iš sutarties – taip išvengiama dubliuojančių RPC užklausų ir kortelių dubliavimo sąraše greitai dukart paspaudus mygtuką.

    Akimirksniu blokuojami kortelių ir formų mygtukai:

     *   Pardavėjas (seller.ts): pateikus naujos prekės formą arba paspaudus Deactivate Listing / Confirm & Assign, mygtukas užblokuojamas dar prieš uždarant modalinį langą.

     *   Pirkėjas (buyer.ts): paspaudus Buy, Confirm Receipt, Cancel Order ar Refund (Deadline Expired), visi tos užsakymo kortelės veiksmai iškart išjungiami.

     *   Kurjeris (courier.ts): paspaudus Confirm Delivery, mygtukas iškart užblokuojamas.

     *   Prisijungimas (wallet.ts): spaudžiant Connect MetaMask Wallet, mygtukas laikinai išjungiamas ("Connecting..."), kol laukiama MetaMask patvirtinimo.

Kadangi src/style.css jau turi taisyklę button:disabled, visi užblokuoti mygtukai automatiškai nusidažo pilkai ir rodo not-allowed žymeklį be jokių papildomų pakeitimų index.html ar style.css failuose
.
```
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