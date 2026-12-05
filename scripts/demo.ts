import { network } from "hardhat";

async function main() {
  // Prisijungiame prie jau veikiančio vietinio tinklo (--network localhost)
  const { ethers } = await network.create();
  const [pardavejas, pirkejas, kurjeris] = await ethers.getSigners();

  const sutartiesAdresas = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const marketplace = await ethers.getContractAt("Marketplace", sutartiesAdresas);

  // 1. Pardavėjas paskelbia naują prekę (ID bus 3, nes 1 ir 2 sukūrė diegimo modulis)
  const kaina = ethers.parseEther("0.2");
  const pristatymas = ethers.parseEther("0.02");
  const tx1 = await marketplace.connect(pardavejas).paskelbtiPreke("Monitorius", kaina, pristatymas, 3);
  await tx1.wait();
  console.log("1. Nauja prekė paskelbta!");

  // 2. Pirkėjas užsako prekę (ID: 3, kiekis: 1) ir sumoka
  const krepselis = [{ prekesId: 3, kiekis: 1 }];
  const bendraSuma = kaina + pristatymas;
  const tx2 = await marketplace.connect(pirkejas).sukurtiUzsakyma(krepselis, { value: bendraSuma });
  await tx2.wait();
  console.log("2. Užsakymas sukurtas ir apmokėtas!");

  // 3. Pardavėjas patvirtina užsakymą ir priskiria kurjerį
  const tx3 = await marketplace.connect(pardavejas).patvirtintiUzsakyma(1, kurjeris.address);
  await tx3.wait();
  console.log("3. Užsakymas patvirtintas, kurjeris paskirtas!");

  // 4. Kurjeris pažymi pristatymą
  const tx4 = await marketplace.connect(kurjeris).pazymetiPristatyta(1);
  await tx4.wait();
  console.log("4. Prekė pažymėta kaip pristatyta!");

  // 5. Pirkėjas patvirtina gavimą
  const tx5 = await marketplace.connect(pirkejas).patvirtintiGavima(1);
  await tx5.wait();
  console.log("5. Gavimas patvirtintas! Užsakymo būsena dabar Ivykdyta (3).");

  // Patikriname sukauptus likučius atsiėmimui
  const pardavejoLikutis = await marketplace.likuciaiAtsiemimui(pardavejas.address);
  const kurjerioLikutis = await marketplace.likuciaiAtsiemimui(kurjeris.address);
  console.log("Pardavėjas gali atsiimti (ETH):", ethers.formatEther(pardavejoLikutis));
  console.log("Kurjeris gali atsiimti (ETH):", ethers.formatEther(kurjerioLikutis));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});