import { ethers } from "ethers";
import { CONTRACT_ADDRESS, CONTRACT_ABI, HARDHAT_CHAIN_ID } from "./config";

export let provider: ethers.BrowserProvider | null = null;
export let signer: ethers.Signer | null = null;
export let currentAccount: string | null = null;

type RefreshCallback = () => Promise<void>;
let onStateRefresh: RefreshCallback | null = null;

export function setStateRefreshCallback(cb: RefreshCallback) {
  onStateRefresh = cb;
}

export function getReadContract(): ethers.Contract {
  if (!provider) {
    throw new Error("Provider is not initialized.");
  }
  return new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
}

export function showDashboard(show: boolean) {
  const loginView = document.getElementById("login-view");
  const dashboardView = document.getElementById("dashboard-view");

  if (loginView && dashboardView) {
    loginView.style.display = show ? "none" : "block";
    dashboardView.style.display = show ? "block" : "none";
  }
}

export async function handleAccountConnected(account: string) {
  currentAccount = account;
  provider = new ethers.BrowserProvider(window.ethereum);
  signer = await provider.getSigner();

  const network = await provider.getNetwork();
  if (network.chainId !== HARDHAT_CHAIN_ID) {
    alert(
      `Netinkamas tinklas! Pasirinkite Hardhat Localhost (Chain ID: ${HARDHAT_CHAIN_ID})`,
    );
    showDashboard(false);
    return;
  }

  const addressEl = document.getElementById("user-address");
  const networkEl = document.getElementById("network-id");
  if (addressEl) addressEl.textContent = currentAccount;
  if (networkEl) networkEl.textContent = network.chainId.toString();

  if (onStateRefresh) {
    await onStateRefresh();
  }

  showDashboard(true);
}

export async function connectWallet() {
  if (!window.ethereum) {
    alert("Prašome įsidiegti MetaMask!");
    return;
  }
  try {
    const accounts = await window.ethereum.request({
      method: "eth_requestAccounts",
    });
    await handleAccountConnected(accounts[0]);
  } catch (err: any) {
    console.error("Prisijungimas atšauktas arba įvyko klaida:", err);
  }
}

export async function checkIfAlreadyConnected() {
  if (!window.ethereum) return;
  const accounts = await window.ethereum.request({ method: "eth_accounts" });
  if (accounts.length > 0) {
    await handleAccountConnected(accounts[0]);
  }
}

export function initWalletListeners() {
  document
    .getElementById("btn-connect")
    ?.addEventListener("click", connectWallet);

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
}

export async function executeTransaction(
  actionFn: (
    contract: ethers.Contract,
  ) => Promise<ethers.ContractTransactionResponse>,
) {
  if (!signer) {
    alert("Pirmiausia prisijunkite per MetaMask!");
    return;
  }

  const statusEl = document.getElementById("tx-status");
  const errorEl = document.getElementById("action-error");

  if (errorEl) errorEl.textContent = "";
  if (statusEl) {
    statusEl.textContent = "Patvirtinkite transakciją MetaMask piniginėje...";
  }

  try {
    const contract = new ethers.Contract(
      CONTRACT_ADDRESS,
      CONTRACT_ABI,
      signer,
    );

    const tx = await actionFn(contract);

    if (statusEl) {
      statusEl.textContent =
        "Transaction submitted. Awaiting confirmation on the blockchain...";
    }
    await tx.wait();

    if (statusEl) statusEl.textContent = "Transaction successful!";

    if (onStateRefresh) {
      await onStateRefresh();
    }
  } catch (err: any) {
    if (statusEl) statusEl.textContent = "";

    if (err.code === 4001 || err.code === "ACTION_REJECTED") {
      if (errorEl) {
        errorEl.textContent = "Transaction cancelled in MetaMask wallet.";
      }
    } else {
      const reason =
        err.reason || err.shortMessage || "Contract rejected the transaction.";
      if (errorEl) errorEl.textContent = `Error: ${reason}`;
    }
    console.error("Transaction error:", err);
  }
}