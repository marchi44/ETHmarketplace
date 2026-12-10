import deployedAddresses from "../../ignition/deployments/chain-31337/deployed_addresses.json";
import contractArtifact from "../../artifacts/contracts/marketplace.sol/Marketplace.json";

export const CONTRACT_ADDRESS = deployedAddresses["MarketplaceModule#Marketplace"];
export const CONTRACT_ABI = contractArtifact.abi;
export const HARDHAT_CHAIN_ID = 31337n;

export const STATUS_NAMES = [
  "Paid",
  "Confirmed",
  "Delivered",
  "Completed",
  "Cancelled",
];

declare global {
  interface Window {
    ethereum?: any;
  }
}
