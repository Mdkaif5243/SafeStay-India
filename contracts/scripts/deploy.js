const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const [deployer, frroAccount, hotelAccount] = await hre.ethers.getSigners();

  console.log("Deploying SafeStayRegistry with Admin (Account #0):", deployer.address);

  const SafeStayRegistry = await hre.ethers.getContractFactory("SafeStayRegistry");
  const registry = await SafeStayRegistry.deploy();
  await registry.waitForDeployment();

  const contractAddress = await registry.getAddress();
  console.log("SafeStayRegistry deployed to:", contractAddress);

  // Register Account #1 as FRRO India (Gov)
  const tx1 = await registry.registerIssuer(frroAccount.address, "FRRO India (Gov)");
  await tx1.wait();
  console.log("Registered Account #1 as FRRO India (Gov):", frroAccount.address);

  // Register Account #2 as Taj Heritage Hotel (Verified Issuer)
  const tx2 = await registry.registerIssuer(
    hotelAccount.address,
    "Taj Heritage Hotel (Verified Issuer)"
  );
  await tx2.wait();
  console.log(
    "Registered Account #2 as Taj Heritage Hotel (Verified Issuer):",
    hotelAccount.address
  );

  const artifact = await hre.artifacts.readArtifact("SafeStayRegistry");
  const network = await hre.ethers.provider.getNetwork();

  const exportPayload = {
    contractName: "SafeStayRegistry",
    address: contractAddress,
    network: hre.network.name,
    chainId: Number(network.chainId),
    accounts: {
      admin: deployer.address,
      frro: frroAccount.address,
      hotel: hotelAccount.address,
    },
    abi: artifact.abi,
    deployedAt: new Date().toISOString(),
  };

  const outputPath = path.resolve(__dirname, "../../backend/config/contract.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(exportPayload, null, 2), "utf8");

  console.log("Exported contract address and ABI to:", outputPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
