import { expect } from "chai";
import { network } from "hardhat";

describe("Marketplace", function () {
  async function deployFixture() {
    const { ethers, networkHelpers } = await network.create();
    const [pardavejas, pirkejas, kurjeris, svetimas] = await ethers.getSigners();

    const Marketplace = await ethers.getContractFactory("Marketplace");
    const marketplace = await Marketplace.deploy();

    const kaina1 = ethers.parseEther("0.1");
    const pristatymas1 = ethers.parseEther("0.01");
    await marketplace.connect(pardavejas).paskelbtiPreke("Klaviatura", kaina1, pristatymas1, 5);

    const kaina2 = ethers.parseEther("0.05");
    const pristatymas2 = ethers.parseEther("0.005");
    await marketplace.connect(pardavejas).paskelbtiPreke("Pele", kaina2, pristatymas2, 10);

    return { marketplace, pardavejas, pirkejas, kurjeris, svetimas, kaina1, pristatymas1, kaina2, ethers, networkHelpers };
  }

  it("Sekminga eiga: krepselio pirkimas, likucio mazinimas ir lesu padalinimas", async function () {
    const { marketplace, pardavejas, pirkejas, kurjeris, kaina1, pristatymas1, kaina2, ethers, networkHelpers } = await deployFixture();

    const krepselis = [
      { prekesId: 1, kiekis: 2 },
      { prekesId: 2, kiekis: 1 }
    ];
    const prekiuSuma = kaina1 * 2n + kaina2;
    const bendraSuma = prekiuSuma + pristatymas1;

    await expect(marketplace.connect(pirkejas).sukurtiUzsakyma(krepselis, { value: bendraSuma }))
      .to.emit(marketplace, "UzsakymasSukurtas");

    const preke1 = await marketplace.prekes(1);
    expect(preke1.likutis).to.equal(3n);

    await marketplace.connect(pardavejas).patvirtintiUzsakyma(1, kurjeris.address);
    await marketplace.connect(kurjeris).pazymetiPristatyta(1);
    await marketplace.connect(pirkejas).patvirtintiGavima(1);

    expect(await marketplace.likuciaiAtsiemimui(pardavejas.address)).to.equal(prekiuSuma);
    expect(await marketplace.likuciaiAtsiemimui(kurjeris.address)).to.equal(pristatymas1);

    await expect(marketplace.connect(pardavejas).atsiimtiLesas())
      .to.changeEtherBalances(ethers, [marketplace, pardavejas], [-prekiuSuma, prekiuSuma]);
  });

  it("Atmeta neleistina veiksma: svetimas adresas negali pazymeti pristatymo", async function () {
    const { marketplace, pardavejas, pirkejas, kurjeris, svetimas, kaina1, pristatymas1 } = await deployFixture();

    await marketplace.connect(pirkejas).sukurtiUzsakyma(
      [{ prekesId: 1, kiekis: 1 }],
      { value: kaina1 + pristatymas1 }
    );
    await marketplace.connect(pardavejas).patvirtintiUzsakyma(1, kurjeris.address);

    await expect(
      marketplace.connect(svetimas).pazymetiPristatyta(1)
    ).to.be.revertedWith("Tik paskirtas kurjeris gali pazymeti");
  });

  it("Uzbaigia uzsakyma ir padalina lesas, jei pirkejas per 3 dienas nepatvirtina gavimo", async function () {
    const { marketplace, pardavejas, pirkejas, kurjeris, kaina1, pristatymas1, networkHelpers } = await deployFixture();

    await marketplace.connect(pirkejas).sukurtiUzsakyma(
      [{ prekesId: 1, kiekis: 1 }],
      { value: kaina1 + pristatymas1 }
    );
    await marketplace.connect(pardavejas).patvirtintiUzsakyma(1, kurjeris.address);
    await marketplace.connect(kurjeris).pazymetiPristatyta(1);

    // Prieš terminą užbaigti neleidžia
    await expect(
      marketplace.connect(pardavejas).uzbaigtiDelTermino(1)
    ).to.be.revertedWith("Gavimo patvirtinimo laikas dar nepasibaige");

    // Pasukame laiką 3 dienas + 1 sekundę į priekį
    await networkHelpers.time.increase(3 * 24 * 60 * 60 + 1);

    await expect(marketplace.connect(kurjeris).uzbaigtiDelTermino(1))
      .to.emit(marketplace, "UzsakymasIvykdytas")
      .withArgs(1);

    expect(await marketplace.likuciaiAtsiemimui(pardavejas.address)).to.equal(kaina1);
    expect(await marketplace.likuciaiAtsiemimui(kurjeris.address)).to.equal(pristatymas1);
  });
});