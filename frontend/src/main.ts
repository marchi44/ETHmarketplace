import { ethers } from "ethers";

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

// Paleidžiame tikrinimą užsikrovus puslapiui
checkIfAlreadyConnected();