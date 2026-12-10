import { expect } from "chai";
import hre from "hardhat";

describe("Marketplace", function () {
  // Bazinė aplinka, kurią testai gali greitai atkurti per networkHelpers.loadFixture
  async function deployMarketplaceFixture() {
    const connection = await hre.network.connect();
    const { ethers, networkHelpers } = connection;

    const [owner, seller, buyer, courier, outsider, seller2] = await ethers.getSigners();

    const Marketplace = await ethers.getContractFactory("Marketplace");
    const marketplace = await Marketplace.deploy();

    const itemPrice = ethers.parseEther("1.0");
    const deliveryPrice = ethers.parseEther("0.1");
    const initialStock = 10n;

    return {
      ethers,
      networkHelpers,
      marketplace,
      owner,
      seller,
      buyer,
      courier,
      outsider,
      seller2,
      itemPrice,
      deliveryPrice,
      initialStock,
    };
  }

  // Pagalbinė aplinka su jau paskelbta viena preke
  async function deployWithListingFixture() {
    const connection = await hre.network.connect();
    const base = await connection.networkHelpers.loadFixture(deployMarketplaceFixture);
    const { marketplace, seller, itemPrice, deliveryPrice, initialStock } = base;

    await marketplace
      .connect(seller)
      .paskelbtiPreke("Nešiojamas kompiuteris", itemPrice, deliveryPrice, initialStock);

    return base;
  }

  // =========================================================================
  // 1. SĖKMINGA PAGRINDINIO PROCESO EIGA
  // =========================================================================
  describe("1. Sėkminga pagrindinio proceso eiga", function () {
    it("Turėtų sėkmingai įvykdyti visą pirkimo-pristatymo-atsiskaitymo ciklą", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, buyer, courier, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      // 1. Pirkėjas sukuria užsakymą (2 vnt.)
      const qty = 2n;
      const expectedItemsSum = itemPrice * qty;
      const totalPaid = expectedItemsSum + deliveryPrice;

      await expect(
        marketplace
          .connect(buyer)
          .sukurtiUzsakyma([{ prekesId: 1n, kiekis: qty }], { value: totalPaid })
      )
        .to.emit(marketplace, "UzsakymasSukurtas")
        .withArgs(1n, buyer.address, seller.address, totalPaid);

      let order = await marketplace.uzsakymai(1n);
      expect(order.statusas).to.equal(0n); // Statusas.Sumoketa

      // 2. Pardavėjas patvirtina užsakymą ir priskiria kurjerį
      await expect(
        marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address)
      ).to.emit(marketplace, "UzsakymasPatvirtintas");

      order = await marketplace.uzsakymai(1n);
      expect(order.statusas).to.equal(1n); // Statusas.Patvirtinta
      expect(order.kurjeris).to.equal(courier.address);

      // 3. Kurjeris pažymi užsakymą kaip pristatytą
      await expect(marketplace.connect(courier).pazymetiPristatyta(1n)).to.emit(
        marketplace,
        "UzsakymasPristatytas"
      );

      order = await marketplace.uzsakymai(1n);
      expect(order.statusas).to.equal(2n); // Statusas.Pristatyta

      // 4. Pirkėjas patvirtina prekės gavimą
      await expect(marketplace.connect(buyer).patvirtintiGavima(1n))
        .to.emit(marketplace, "UzsakymasIvykdytas")
        .withArgs(1n);

      order = await marketplace.uzsakymai(1n);
      expect(order.statusas).to.equal(3n); // Statusas.Ivykdyta

      // 5. Pardavėjas ir kurjeris atsiima savo lėšas
      await expect(marketplace.connect(seller).atsiimtiLesas())
        .to.emit(marketplace, "LesosAtsiimtos")
        .withArgs(seller.address, expectedItemsSum);

      await expect(marketplace.connect(courier).atsiimtiLesas())
        .to.emit(marketplace, "LesosAtsiimtos")
        .withArgs(courier.address, deliveryPrice);
    });
  });

  // =========================================================================
  // 2. SKIRTINGŲ DALYVIŲ TEISĖS IR SVETIMOS PASKYROS BANDYMAI
  // =========================================================================
  describe("2. Dalyvių teisės ir neleistini svetimų paskyrų veiksmai", function () {
    it("Neturėtų leisti svetimai paskyrai deaktyvuoti kito pardavėjo prekės", async function () {
      const connection = await hre.network.connect();
      const { marketplace, outsider } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await expect(
        marketplace.connect(outsider).deaktyvuotiPreke(1n)
      ).to.be.revertedWith("Tik pardavejas gali deaktyvuoti");
    });

    it("Neturėtų leisti pardavėjui pirkti iš savęs", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await expect(
        marketplace
          .connect(seller)
          .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
            value: itemPrice + deliveryPrice,
          })
      ).to.be.revertedWith("Pardavejas negali pirkti is saves");
    });

    it("Neturėtų leisti svetimam asmeniui ar pirkėjui patvirtinti užsakymo", async function () {
      const connection = await hre.network.connect();
      const { marketplace, buyer, courier, outsider, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });

      await expect(
        marketplace.connect(buyer).patvirtintiUzsakyma(1n, courier.address)
      ).to.be.revertedWith("Tik pardavejas gali patvirtinti");

      await expect(
        marketplace.connect(outsider).patvirtintiUzsakyma(1n, courier.address)
      ).to.be.revertedWith("Tik pardavejas gali patvirtinti");
    });

    it("Neturėtų leisti kurjeriu priskirti nulio adreso, pirkėjo ar paties pardavėjo", async function () {
      const connection = await hre.network.connect();
      const { ethers, marketplace, seller, buyer, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });

      await expect(
        marketplace.connect(seller).patvirtintiUzsakyma(1n, ethers.ZeroAddress)
      ).to.be.revertedWith("Netinkamas kurjerio adresas");

      await expect(
        marketplace.connect(seller).patvirtintiUzsakyma(1n, buyer.address)
      ).to.be.revertedWith("Netinkamas kurjerio adresas");

      await expect(
        marketplace.connect(seller).patvirtintiUzsakyma(1n, seller.address)
      ).to.be.revertedWith("Netinkamas kurjerio adresas");
    });

    it("Neturėtų leisti niekam išskyrus priskirtą kurjerį pažymėti pristatymo", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, buyer, courier, outsider, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });
      await marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address);

      await expect(
        marketplace.connect(outsider).pazymetiPristatyta(1n)
      ).to.be.revertedWith("Tik paskirtas kurjeris gali pazymeti");

      await expect(
        marketplace.connect(seller).pazymetiPristatyta(1n)
      ).to.be.revertedWith("Tik paskirtas kurjeris gali pazymeti");
    });

    it("Neturėtų leisti pardavėjui ar kurjeriui patvirtinti prekės gavimo vietoj pirkėjo", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, buyer, courier, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });
      await marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address);
      await marketplace.connect(courier).pazymetiPristatyta(1n);

      await expect(
        marketplace.connect(seller).patvirtintiGavima(1n)
      ).to.be.revertedWith("Tik pirkejas gali patvirtinti gavima");

      await expect(
        marketplace.connect(courier).patvirtintiGavima(1n)
      ).to.be.revertedWith("Tik pirkejas gali patvirtinti gavima");
    });

    it("Neturėtų leisti pašaliniam asmeniui užbaigti užsakymo dėl termino", async function () {
      const connection = await hre.network.connect();
      const { networkHelpers, marketplace, seller, buyer, courier, outsider, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });
      await marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address);
      await marketplace.connect(courier).pazymetiPristatyta(1n);

      await networkHelpers.time.increase(3 * 24 * 60 * 60 + 1);

      await expect(
        marketplace.connect(outsider).uzbaigtiDelTermino(1n)
      ).to.be.revertedWith("Tik pardavejas arba kurjeris gali uzbaigti");
    });
  });

  // =========================================================================
  // 3. NETINKAMI DUOMENYS, VEIKSMŲ TVARKA IR PAKARTOTINIAI VEIKSMAI
  // =========================================================================
  describe("3. Netinkami duomenys, veiksmų tvarka ir pakartotiniai veiksmai", function () {
    it("Turėtų atmesti prekės paskelbimą su netinkamais duomenimis", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployMarketplaceFixture);

      await expect(
        marketplace.connect(seller).paskelbtiPreke("", itemPrice, deliveryPrice, 5n)
      ).to.be.revertedWith("Pavadinimas negali buti tuscias");

      await expect(
        marketplace.connect(seller).paskelbtiPreke("Prekė", 0n, deliveryPrice, 5n)
      ).to.be.revertedWith("Kaina turi buti didesne uz 0");

      await expect(
        marketplace.connect(seller).paskelbtiPreke("Prekė", itemPrice, 0n, 5n)
      ).to.be.revertedWith("Pristatymo kaina turi buti didesne uz 0");

      await expect(
        marketplace.connect(seller).paskelbtiPreke("Prekė", itemPrice, deliveryPrice, 0n)
      ).to.be.revertedWith("Likutis turi buti didesnis uz 0");
    });

    it("Turėtų drausti pakartotinai deaktyvuoti jau neaktyvią prekę ir neleisti jos pirkti", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, buyer, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace.connect(seller).deaktyvuotiPreke(1n);

      await expect(
        marketplace.connect(seller).deaktyvuotiPreke(1n)
      ).to.be.revertedWith("Preke jau neaktyvi");

      await expect(
        marketplace
          .connect(buyer)
          .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
            value: itemPrice + deliveryPrice,
          })
      ).to.be.revertedWith("Preke neprieinama");
    });

    it("Turėtų tikrinti krepšelio validumą, kiekį, pardavėjo sutapimą ir mokamą ETH sumą", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller2, buyer, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      // Tuščias krepšelis
      await expect(
        marketplace.connect(buyer).sukurtiUzsakyma([], { value: 0n })
      ).to.be.revertedWith("Krepselis tuscias");

      // Neegzistuojanti prekė
      await expect(
        marketplace
          .connect(buyer)
          .sukurtiUzsakyma([{ prekesId: 999n, kiekis: 1n }], { value: 100n })
      ).to.be.revertedWith("Preke neegzistuoja");

      // Kiekis == 0
      await expect(
        marketplace
          .connect(buyer)
          .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 0n }], { value: 0n })
      ).to.be.revertedWith("Kiekis turi buti didesnis uz 0");

      // Viršijamas likutis (likutis yra 10)
      await expect(
        marketplace
          .connect(buyer)
          .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 11n }], {
            value: itemPrice * 11n + deliveryPrice,
          })
      ).to.be.revertedWith("Nepakanka prekes likucio");

      // Neteisinga ETH suma
      await expect(
        marketplace
          .connect(buyer)
          .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
            value: itemPrice, // pamirštas pristatymas
          })
      ).to.be.revertedWith("Neteisinga sumoketa suma wei");

      // Skirtingų pardavėjų prekės viename užsakyme
      await marketplace
        .connect(seller2)
        .paskelbtiPreke("Kita prekė", itemPrice, deliveryPrice, 5n);

      await expect(
        marketplace.connect(buyer).sukurtiUzsakyma(
          [
            { prekesId: 1n, kiekis: 1n },
            { prekesId: 2n, kiekis: 1n },
          ],
          { value: itemPrice * 2n + deliveryPrice }
        )
      ).to.be.revertedWith("Visos prekes turi buti to paties pardavejo");
    });

    it("Turėtų užtikrinti griežtą būsenų tvarką ir neleisti pakartotinių veiksmų", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, buyer, courier, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });

      // Negalima pažymėti pristatyta prieš patvirtinimą
      await expect(
        marketplace.connect(courier).pazymetiPristatyta(1n)
      ).to.be.revertedWith("Tik paskirtas kurjeris gali pazymeti");

      // Negalima patvirtinti gavimo prieš pristatymą
      await expect(
        marketplace.connect(buyer).patvirtintiGavima(1n)
      ).to.be.revertedWith("Preke dar nepristatyta");

      // Patvirtiname užsakymą
      await marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address);

      // Negalima patvirtinti pakartotinai
      await expect(
        marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address)
      ).to.be.revertedWith("Netinkama uzsakymo busena");

      // Pristatome ir patvirtiname gavimą
      await marketplace.connect(courier).pazymetiPristatyta(1n);
      await marketplace.connect(buyer).patvirtintiGavima(1n);

      // Negalima pakartotinai patvirtinti gavimo
      await expect(
        marketplace.connect(buyer).patvirtintiGavima(1n)
      ).to.be.revertedWith("Preke dar nepristatyta");

      // Negalima pakartotinai atsiimti lėšų, kai likutis jau 0
      await marketplace.connect(seller).atsiimtiLesas();
      await expect(
        marketplace.connect(seller).atsiimtiLesas()
      ).to.be.revertedWith("Nera lesu atsiemimui");
    });
  });

  // =========================================================================
  // 4. ATŠAUKIMO IR TERMINŲ PRALEIDIMO (NESĖKMĖS) SCENARIJAI
  // =========================================================================
  describe("4. Atšaukimo ir terminų praleidimo scenarijai", function () {
    it("Pirkėjas gali atšaukti nepatvirtintą užsakymą, o patvirtinto – nebe", async function () {
      const connection = await hre.network.connect();
      const { marketplace, seller, buyer, courier, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      const totalPaid = itemPrice * 3n + deliveryPrice;
      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 3n }], { value: totalPaid });

      // Pirkėjas atšaukia kol būsena Sumoketa
      await expect(marketplace.connect(buyer).atsauktiUzsakyma(1n))
        .to.emit(marketplace, "UzsakymasAtsauktas")
        .withArgs(1n);

      const order = await marketplace.uzsakymai(1n);
      expect(order.statusas).to.equal(4n); // Statusas.Atsaukta

      // Sukuriame antrą užsakymą ir pardavėjas jį patvirtina
      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });
      await marketplace.connect(seller).patvirtintiUzsakyma(2n, courier.address);

      // Dabar pirkėjas nebegali tiesiogiai atšaukti
      await expect(
        marketplace.connect(buyer).atsauktiUzsakyma(2n)
      ).to.be.revertedWith("Patvirtinto uzsakymo atsaukti negalima");
    });

    it("Pirkėjas gali susigrąžinti lėšas, jei pardavėjas nepatvirtina užsakymo per 1 dieną", async function () {
      const connection = await hre.network.connect();
      const { networkHelpers, marketplace, seller, buyer, courier, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 2n }], {
          value: itemPrice * 2n + deliveryPrice,
        });

      // Kol terminas nepasibaigė – susigrąžinti negalima
      await expect(
        marketplace.connect(buyer).susigrazintiDelTermino(1n)
      ).to.be.revertedWith("Terminas dar nepasibaige");

      // Pasukame laiką > 1 diena
      await networkHelpers.time.increase(24 * 60 * 60 + 1);

      // Pardavėjas pavėlavo patvirtinti
      await expect(
        marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address)
      ).to.be.revertedWith("Patvirtinimo laikas baigesi");

      // Pirkėjas susigrąžina lėšas
      await expect(marketplace.connect(buyer).susigrazintiDelTermino(1n))
        .to.emit(marketplace, "UzsakymasAtsauktas")
        .withArgs(1n);
    });

    it("Pirkėjas gali susigrąžinti lėšas, jei kurjeris nepristato prekės per 7 dienas", async function () {
      const connection = await hre.network.connect();
      const { networkHelpers, marketplace, seller, buyer, courier, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });
      await marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address);

      // Pasukame laiką > 7 dienos
      await networkHelpers.time.increase(7 * 24 * 60 * 60 + 1);

      await expect(marketplace.connect(buyer).susigrazintiDelTermino(1n))
        .to.emit(marketplace, "UzsakymasAtsauktas")
        .withArgs(1n);
    });

    it("Pardavėjas arba kurjeris gali užbaigti užsakymą, jei pirkėjas nepatvirtina gavimo per 3 dienas", async function () {
      const connection = await hre.network.connect();
      const { networkHelpers, marketplace, seller, buyer, courier, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 1n }], {
          value: itemPrice + deliveryPrice,
        });
      await marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address);
      await marketplace.connect(courier).pazymetiPristatyta(1n);

      // Kol nepraėjo 3 dienos – užbaigti negalima
      await expect(
        marketplace.connect(seller).uzbaigtiDelTermino(1n)
      ).to.be.revertedWith("Gavimo patvirtinimo laikas dar nepasibaige");

      // Pasukame laiką > 3 dienos
      await networkHelpers.time.increase(3 * 24 * 60 * 60 + 1);

      await expect(marketplace.connect(courier).uzbaigtiDelTermino(1n))
        .to.emit(marketplace, "UzsakymasIvykdytas")
        .withArgs(1n);
    });
  });

  // =========================================================================
  // 5. LĖŠŲ IR IŠTEKLIŲ (PREKIŲ LIKUČIŲ) APSKAITA
  // =========================================================================
  describe("5. Lėšų ir išteklių apskaita", function () {
    it("Turėtų tiksliai sumažinti prekių likučius sukūrus užsakymą ir juos grąžinti atšaukus", async function () {
      const connection = await hre.network.connect();
      const { marketplace, buyer, itemPrice, deliveryPrice, initialStock } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      const buyQty = 4n;
      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: buyQty }], {
          value: itemPrice * buyQty + deliveryPrice,
        });

      let preke = await marketplace.prekes(1n);
      expect(preke.likutis).to.equal(initialStock - buyQty); // 10 - 4 = 6

      // Atšaukus užsakymą likutis turi atsistatyti į 10
      await marketplace.connect(buyer).atsauktiUzsakyma(1n);
      preke = await marketplace.prekes(1n);
      expect(preke.likutis).to.equal(initialStock);
    });

    it("Turėtų teisingai paskirstyti lėšas (didžiausias pristatymo mokestis, vidiniai likučiai ir realūs ETH balansai)", async function () {
      const connection = await hre.network.connect();
      const { ethers, marketplace, seller, buyer, courier } =
        await connection.networkHelpers.loadFixture(deployMarketplaceFixture);

      const price1 = ethers.parseEther("0.5");
      const delivery1 = ethers.parseEther("0.05");
      const price2 = ethers.parseEther("1.2");
      const delivery2 = ethers.parseEther("0.25"); // Didesnis pristatymo mokestis

      await marketplace.connect(seller).paskelbtiPreke("Pelė", price1, delivery1, 10n);
      await marketplace.connect(seller).paskelbtiPreke("Monitorius", price2, delivery2, 5n);

      // Perkame 2 peles ir 1 monitorių -> pristatymas turi būti max(0.05, 0.25) = 0.25 ETH
      const expectedGoodsSum = price1 * 2n + price2 * 1n; // 1.0 + 1.2 = 2.2 ETH
      const expectedDelivery = delivery2; // 0.25 ETH
      const totalPaid = expectedGoodsSum + expectedDelivery; // 2.45 ETH

      await marketplace.connect(buyer).sukurtiUzsakyma(
        [
          { prekesId: 1n, kiekis: 2n },
          { prekesId: 2n, kiekis: 1n },
        ],
        { value: totalPaid }
      );

      // Patikriname, ar sutartis laiko 2.45 ETH
      expect(await ethers.provider.getBalance(await marketplace.getAddress())).to.equal(
        totalPaid
      );

      // Užbaigiame procesą
      await marketplace.connect(seller).patvirtintiUzsakyma(1n, courier.address);
      await marketplace.connect(courier).pazymetiPristatyta(1n);
      await marketplace.connect(buyer).patvirtintiGavima(1n);

      // Patikriname sutarties vidinę apskaitą (likuciaiAtsiemimui)
      expect(await marketplace.likuciaiAtsiemimui(seller.address)).to.equal(expectedGoodsSum);
      expect(await marketplace.likuciaiAtsiemimui(courier.address)).to.equal(expectedDelivery);
      expect(await marketplace.likuciaiAtsiemimui(buyer.address)).to.equal(0n);

      // Patikriname realius ETH piniginių balansų pokyčius atsiėmus lėšas
      await expect(
        marketplace.connect(seller).atsiimtiLesas()
      ).to.changeEtherBalances(ethers, [marketplace, seller], [-expectedGoodsSum, expectedGoodsSum]);

      await expect(
        marketplace.connect(courier).atsiimtiLesas()
      ).to.changeEtherBalances(ethers, [marketplace, courier], [-expectedDelivery, expectedDelivery]);

      // Po abiejų atsiėmimų sutarties balansas turi būti 0 ETH, o vidiniai likučiai nunulinti
      expect(await ethers.provider.getBalance(await marketplace.getAddress())).to.equal(0n);
      expect(await marketplace.likuciaiAtsiemimui(seller.address)).to.equal(0n);
      expect(await marketplace.likuciaiAtsiemimui(courier.address)).to.equal(0n);
    });

    it("Turėtų grąžinti visą sumokėtą sumą (prekes + pristatymą) į pirkėjo likutį atšaukus užsakymą", async function () {
      const connection = await hre.network.connect();
      const { ethers, marketplace, buyer, itemPrice, deliveryPrice } =
        await connection.networkHelpers.loadFixture(deployWithListingFixture);

      const totalPaid = itemPrice * 2n + deliveryPrice;
      await marketplace
        .connect(buyer)
        .sukurtiUzsakyma([{ prekesId: 1n, kiekis: 2n }], { value: totalPaid });

      await marketplace.connect(buyer).atsauktiUzsakyma(1n);

      expect(await marketplace.likuciaiAtsiemimui(buyer.address)).to.equal(totalPaid);

      await expect(
        marketplace.connect(buyer).atsiimtiLesas()
      ).to.changeEtherBalances(ethers, [marketplace, buyer], [-totalPaid, totalPaid]);
    });
  });
});