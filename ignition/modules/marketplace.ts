import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("MarketplaceModule", (m) => {
  const marketplace = m.contract("Marketplace");

  m.call(
    marketplace,
    "paskelbtiPreke",
    ["Mechanine klaviatura", 100_000_000_000_000_000n, 10_000_000_000_000_000n, 5n],
    { id: "pirmaPreke" }
  );

  m.call(
    marketplace,
    "paskelbtiPreke",
    ["Belaide pele", 50_000_000_000_000_000n, 5_000_000_000_000_000n, 10n],
    { id: "antraPreke" }
  );

  return { marketplace };
});