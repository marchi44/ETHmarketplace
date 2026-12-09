import { ethers } from "ethers";

import deployedAddresses from "../../ignition/deployments/chain-31337/deployed_addresses.json";

const CONTRACT_ADDRESS = deployedAddresses["MarketplaceModule#Marketplace"];

// 1. Pasakome TypeScript, kad naršyklėje egzistuoja window.ethereum
declare global {
  interface Window {
    ethereum?: any;
  }
}

const HARDHAT_CHAIN_ID = 31337n;

// Kintamieji prisijungimui saugoti
let provider: ethers.BrowserProvider | null = null;
let signer: ethers.Signer | null = null;
let currentAccount: string | null = null;

function showDashboard(show: boolean) {
  const loginView = document.getElementById("login-view");
  const dashboardView = document.getElementById("dashboard-view");

  if (loginView && dashboardView) {
    loginView.style.display = show ? "none" : "block";
    dashboardView.style.display = show ? "block" : "none";
  }
}

// 2. Funkcija, kuri apdoroja prisijungusį vartotoją ir tikrina tinklą
async function handleAccountConnected(account: string) {
  currentAccount = account;
  provider = new ethers.BrowserProvider(window.ethereum);
  signer = await provider.getSigner();

  // Patikriname tinklo Chain ID
  const network = await provider.getNetwork();
  if (network.chainId !== HARDHAT_CHAIN_ID) {
    alert(`Netinkamas tinklas! Pasirinkite Hardhat Localhost (Chain ID: ${HARDHAT_CHAIN_ID})`);
    showDashboard(false);
    return;
  }

  console.log("Sėkmingai prisijungta:", currentAccount);
  // Čia vėliau įrašysi HTML atnaujinimą ir sutarties duomenų nuskaitymą
  const addressEl = document.getElementById("user-address");
  const networkEl = document.getElementById("network-id");
  if (addressEl) addressEl.textContent = currentAccount;
  if (networkEl) networkEl.textContent = network.chainId.toString();

  // 2. Perjungiame vaizdą į funkcijų langą
  showDashboard(true);
}

// 3. Prisijungimas paspaudus mygtuką
async function connectWallet() {
  if (!window.ethereum) {
    alert("Prašome įsidiegti MetaMask!");
    return;
  }
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    await handleAccountConnected(accounts[0]);
  } catch (err: any) {
    console.error("Prisijungimas atšauktas arba įvyko klaida:", err);
  }
}

// 4. Automatinis patikrinimas užsikrovus puslapiui
async function checkIfAlreadyConnected() {
  if (!window.ethereum) return;
  const accounts = await window.ethereum.request({ method: "eth_accounts" });
  if (accounts.length > 0) {
    await handleAccountConnected(accounts[0]);
  }
}

// 5. Reagavimas į paskyros ar tinklo pakeitimą MetaMask piniginėje
if (window.ethereum) {
  window.ethereum.on("accountsChanged", (accounts: string[]) => {
    if (accounts.length > 0) {
      handleAccountConnected(accounts[0]);
    } else {
      currentAccount = null;
      showDashboard(false);
      console.log("Atsijungta nuo MetaMask");
    }
  });

  window.ethereum.on("chainChanged", () => {
    window.location.reload();
  });
}

// 6. Pririšame funkciją prie mygtuko (įsitikink, kad index.html yra <button id="btn-connect">)
document.getElementById("btn-connect")?.addEventListener("click", connectWallet);

// 7. Funkcija, kuri vykdo transakciją ir atnaujina statusą
import contractArtifact from "../../artifacts/contracts/marketplace.sol/Marketplace.json"; // Pritaikyk pagal savo JSON failo pavadinimą

async function executeTransaction(
  actionFn: (contract: ethers.Contract) => Promise<ethers.ContractTransactionResponse>
) {
  if (!signer) {
    alert("Pirmiausia prisijunkite per MetaMask!");
    return;
  }

  const statusEl = document.getElementById("tx-status");
  const errorEl = document.getElementById("action-error");

  // Išvalome senus pranešimus prieš naują veiksmą
  if (errorEl) errorEl.textContent = "";
  if (statusEl) statusEl.textContent = "Patvirtinkite transakciją MetaMask piniginėje...";

  try {
    // 1. Sukuriame sutarties objektą su signer (nes keisime būseną)
    const contract = new ethers.Contract(CONTRACT_ADDRESS, contractArtifact.abi, signer);

    // 2. Iškviečiame konkrečią sutarties funkciją (atsidaro MetaMask langas)
    const tx = await actionFn(contract);

    // 3. Laukiame, kol transakcija bus patvirtinta bloke
    if (statusEl) statusEl.textContent = "Transakcija išsiųsta. Laukiama patvirtinimo bloke...";
    await tx.wait();

    // 4. Sėkmės žinutė ir duomenų atnaujinimas
    if (statusEl) statusEl.textContent = "Veiksmas sėkmingai atliktas!";
    
    // Čia vėliau iškviesime funkciją, kuri atnaujina prekių ir užsakymų sąrašą ekrane:
    // await loadContractData();

  } catch (err: any) {
    // Išvalome laukimo pranešimą
    if (statusEl) statusEl.textContent = "";

    // Atpažįstame, ar vartotojas pats atšaukė MetaMask lange, ar sutartis atmetė veiksmą
    if (err.code === 4001 || err.code === "ACTION_REJECTED") {
      if (errorEl) errorEl.textContent = "Transakcija atšaukta MetaMask piniginėje.";
    } else {
      const reason = err.reason || err.shortMessage || "Sutartis atmetė veiksmą.";
      if (errorEl) errorEl.textContent = `Klaida: ${reason}`;
    }
    console.error("Transakcijos klaida:", err);
  }
}

// naujos prekes sukurtimas
const listingModal = document.getElementById("post-listing-dialog") as HTMLDialogElement;
const openModalBtn = document.getElementById("btn-create-listing");
const closeModalBtn = document.getElementById("btn-cancel-listing");
const listingForm = document.getElementById("listing-form") as HTMLFormElement;

openModalBtn?.addEventListener("click", () => {
  listingModal.showModal();
});

closeModalBtn?.addEventListener("click", () => {
  listingModal.close();
});

listingForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = (document.getElementById("item-name") as HTMLInputElement).value;
  const priceEth = (document.getElementById("item-price") as HTMLInputElement).value;
  const deliveryEth = (document.getElementById("delivery-price") as HTMLInputElement).value;
  const count = (document.getElementById("inventory-count") as HTMLInputElement).value;

  const priceWei = ethers.parseEther(priceEth);
  const deliveryWei = ethers.parseEther(deliveryEth);

  // Uždarome langą prieš siunčiant transakciją (kad matytum transakcijos statusą pagrindiniame lange)
  listingModal.close();

  await executeTransaction((contract) =>
    contract.paskelbtiPreke(name, priceWei, deliveryWei, BigInt(count))
  );

  listingForm.reset();
});

// Paleidžiame tikrinimą užsikrovus puslapiui
checkIfAlreadyConnected();