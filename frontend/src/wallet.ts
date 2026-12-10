import { ethers } from "ethers";
import { CONTRACT_ADDRESS, CONTRACT_ABI, HARDHAT_CHAIN_ID } from "./config";
import {
  clearMessages,
  formatErrorMessage,
  lockDashboardActions,
  showError,
  showStatus,
  withButtonLoading,
} from "./ui";

export let provider: ethers.BrowserProvider | null = null;
export let signer: ethers.Signer | null = null;
export let currentAccount: string | null = null;
export let isTransactionPending = false;

type RefreshCallback = () => Promise<void>;
let onStateRefresh: RefreshCallback | null = null;

export function setStateRefreshCallback(cb: RefreshCallback) {
  onStateRefresh = cb;
}

export function getReadContract(): ethers.Contract {
  if (!provider) {
    throw new Error("Wallet provider is not initialized.");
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
  try {
    currentAccount = account;
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();

    const network = await provider.getNetwork();
    if (network.chainId !== HARDHAT_CHAIN_ID) {
      showDashboard(false);
      showError(
        `Wrong network selected. Please switch MetaMask to Hardhat Localhost (Chain ID: ${HARDHAT_CHAIN_ID}).`,
      );
      return;
    }

    clearMessages();

    const addressEl = document.getElementById("user-address");
    const networkEl = document.getElementById("network-id");
    if (addressEl) addressEl.textContent = currentAccount;
    if (networkEl) networkEl.textContent = network.chainId.toString();

    if (onStateRefresh) {
      await onStateRefresh();
    }

    showDashboard(true);
  } catch (err) {
    showDashboard(false);
    showError(formatErrorMessage(err, "Failed to initialize wallet connection."));
    console.error("Account connection error:", err);
  }
}

export async function connectWallet() {
  if (!window.ethereum) {
    showError("MetaMask is not installed. Please install the MetaMask extension.");
    return;
  }

  const connectBtn = document.getElementById(
    "btn-connect",
  ) as HTMLButtonElement | null;

  await withButtonLoading(connectBtn, "Connecting...", async () => {
    try {
      clearMessages();
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });

      if (accounts && accounts.length > 0) {
        await handleAccountConnected(accounts[0]);
      }
    } catch (err) {
      showError(formatErrorMessage(err, "Failed to connect MetaMask wallet."));
      console.error("Wallet connection failed:", err);
    }
  });
}

export async function checkIfAlreadyConnected() {
  if (!window.ethereum) return;
  try {
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    if (accounts.length > 0) {
      await handleAccountConnected(accounts[0]);
    }
  } catch (err) {
    showError(formatErrorMessage(err, "Failed to check existing wallet session."));
    console.error("Auto-connect error:", err);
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
        provider = null;
        signer = null;
        showDashboard(false);
        showError("Wallet disconnected. Connect MetaMask to continue.");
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
  triggerBtn: HTMLButtonElement | null = null,
) {
  if (isTransactionPending) {
    return;
  }

  if (!signer) {
    showError("Please connect your MetaMask wallet first.");
    return;
  }

  isTransactionPending = true;
  const unlockActions = lockDashboardActions();
  const prevBtnText = triggerBtn?.textContent ?? "";

  if (triggerBtn) {
    triggerBtn.setAttribute("aria-busy", "true");
    triggerBtn.textContent = "Processing...";
  }

  showStatus("Please confirm the transaction in your MetaMask wallet...");

  try {
    const contract = new ethers.Contract(
      CONTRACT_ADDRESS,
      CONTRACT_ABI,
      signer,
    );

    const tx = await actionFn(contract);

    showStatus(
      "Transaction submitted. Awaiting confirmation on the blockchain...",
    );
    await tx.wait();

    showStatus("Transaction successful!");
  } catch (err) {
    showError(formatErrorMessage(err, "Contract rejected the transaction."));
    console.error("Transaction error:", err);
  } finally {
    if (triggerBtn && document.body.contains(triggerBtn)) {
      triggerBtn.removeAttribute("aria-busy");
      triggerBtn.textContent = prevBtnText;
    }
    unlockActions();
    isTransactionPending = false;
  }

  if (onStateRefresh) {
    await onStateRefresh();
  }
}
