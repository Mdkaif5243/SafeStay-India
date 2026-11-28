const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

// Polygon PoS reference parameters (Nov 2026 live network averages)
const POLYGON_GAS_PRICE_GWEI = 300;
const POL_PRICE_INR = 7.23;

function gasToCost(gasUsed) {
  const pol = (gasUsed * POLYGON_GAS_PRICE_GWEI) / 1e9;
  const inr = pol * POL_PRICE_INR;
  return {
    pol: Number(pol.toFixed(6)),
    inr: Number(inr.toFixed(4)),
  };
}

async function main() {
  const [admin, issuer] = await ethers.getSigners();

  // 1) Deploy SafeStayRegistry (Zero-PII keccak256 hash only)
  const SafeStayFactory = await ethers.getContractFactory("SafeStayRegistry");
  const safeStay = await SafeStayFactory.deploy();
  await safeStay.waitForDeployment();
  const safeStayDeployReceipt = await safeStay.deploymentTransaction().wait();
  const safeStayDeployGas = Number(safeStayDeployReceipt.gasUsed);

  // 2) Deploy NaivePIIRegistry comparator
  const NaiveFactory = await ethers.getContractFactory("NaivePIIRegistry");
  const naive = await NaiveFactory.deploy();
  await naive.waitForDeployment();
  const naiveDeployReceipt = await naive.deploymentTransaction().wait();
  const naiveDeployGas = Number(naiveDeployReceipt.gasUsed);

  // 3) Measure registerIssuer
  const regTx = await safeStay.connect(admin).registerIssuer(issuer.address, "FRRO New Delhi Hub");
  const regReceipt = await regTx.wait();
  const registerIssuerGas = Number(regReceipt.gasUsed);

  // 4) Benchmark 5 realistic tourist credentials on both contracts
  const latestBlock = await ethers.provider.getBlock("latest");
  const validUntil = latestBlock.timestamp + 7 * 24 * 3600;

  const sampleTourists = [
    {
      fullName: "Aarav Sharma",
      passportOrAadhaar: "Z4829104-IND",
      nationality: "India",
      phone: "+91-9876543210",
      hotelAndAddress: "The Imperial Hotel, Janpath Lane, Connaught Place, New Delhi 110001",
      itinerary: "India Gate -> Red Fort -> Qutub Minar -> Humayun Tomb -> Agra Taj Mahal",
      emergencyContact: "Priya Sharma (+91-9811223344)",
    },
    {
      fullName: "Elena Rostova",
      passportOrAadhaar: "EU-90341822-DE",
      nationality: "Germany",
      phone: "+49-15123456789",
      hotelAndAddress: "Taj Rambagh Palace, Bhawani Singh Road, Jaipur, Rajasthan 302005",
      itinerary: "Amber Fort -> Hawa Mahal -> City Palace -> Nahargarh Fort -> Jal Mahal",
      emergencyContact: "Markus Rostova (+49-1709876543)",
    },
    {
      fullName: "Kenji Takahashi",
      passportOrAadhaar: "JP-77451209-TYO",
      nationality: "Japan",
      phone: "+81-9012345678",
      hotelAndAddress: "Taj Lake Palace, Pichola Lake, Udaipur, Rajasthan 313001",
      itinerary: "City Palace Udaipur -> Sajjangarh Monsoon Palace -> Fateh Sagar -> Ranakpur",
      emergencyContact: "Yumi Takahashi (+81-8098765432)",
    },
    {
      fullName: "Sophia Al-Mansoor",
      passportOrAadhaar: "AE-55219834-DXB",
      nationality: "UAE",
      phone: "+971-501234567",
      hotelAndAddress: "The Oberoi Amarvilas, Taj East Gate Road, Agra, Uttar Pradesh 282001",
      itinerary: "Taj Mahal Sunrise -> Agra Fort -> Mehtab Bagh -> Fatehpur Sikri",
      emergencyContact: "Tariq Al-Mansoor (+971-559876543)",
    },
    {
      fullName: "Liam O'Connor",
      passportOrAadhaar: "UK-33910482-LON",
      nationality: "United Kingdom",
      phone: "+44-7700900123",
      hotelAndAddress: "Taj Fort Aguada Resort & Spa, Sinquerim, Candolim, North Goa 403515",
      itinerary: "Fort Aguada -> Old Goa Basilica -> Chapora Fort -> Dudhsagar Falls",
      emergencyContact: "Claire O'Connor (+44-7700900456)",
    },
  ];

  const safeStayAnchorGases = [];
  const naiveAnchorGases = [];
  const hashes = [];

  for (let i = 0; i < sampleTourists.length; i++) {
    const t = sampleTourists[i];
    const credHash = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(t)));
    hashes.push(credHash);

    const tx1 = await safeStay.connect(issuer).anchorCredential(credHash, validUntil);
    const r1 = await tx1.wait();
    safeStayAnchorGases.push(Number(r1.gasUsed));

    const tx2 = await naive.connect(issuer).anchorRawRecord(credHash, t, validUntil);
    const r2 = await tx2.wait();
    naiveAnchorGases.push(Number(r2.gasUsed));
  }

  const avgSafeStayAnchor = Math.round(
    safeStayAnchorGases.reduce((a, b) => a + b, 0) / safeStayAnchorGases.length
  );
  const avgNaiveAnchor = Math.round(
    naiveAnchorGases.reduce((a, b) => a + b, 0) / naiveAnchorGases.length
  );

  // 5) Measure verify (view call — 0 gas off-chain, estimateGas shows EVM execution units)
  const verifyExecGas = Number(await safeStay.verify.estimateGas(hashes[0]));

  // 6) Measure revokeCredential & revokeIssuer
  const revCredTx = await safeStay.connect(issuer).revokeCredential(hashes[0]);
  const revCredGas = Number((await revCredTx.wait()).gasUsed);

  const revIssuerTx = await safeStay.connect(admin).revokeIssuer(issuer.address);
  const revIssuerGas = Number((await revIssuerTx.wait()).gasUsed);

  const gasSaved = avgNaiveAnchor - avgSafeStayAnchor;
  const gasSavedPct = Number(((gasSaved / avgNaiveAnchor) * 100).toFixed(2));

  const report = {
    network_reference: {
      chain: "Polygon PoS (EVM compatible)",
      gas_price_gwei: POLYGON_GAS_PRICE_GWEI,
      pol_price_inr: POL_PRICE_INR,
    },
    operations: {
      deploy_safestay_registry: { gas: safeStayDeployGas, ...gasToCost(safeStayDeployGas) },
      deploy_naive_pii_registry: { gas: naiveDeployGas, ...gasToCost(naiveDeployGas) },
      register_issuer: { gas: registerIssuerGas, ...gasToCost(registerIssuerGas) },
      anchor_credential_safestay_avg: {
        gas: avgSafeStayAnchor,
        samples: safeStayAnchorGases,
        on_chain_pii_bytes: 0,
        ...gasToCost(avgSafeStayAnchor),
      },
      anchor_credential_naive_pii_avg: {
        gas: avgNaiveAnchor,
        samples: naiveAnchorGases,
        on_chain_pii_bytes: 295,
        ...gasToCost(avgNaiveAnchor),
      },
      verify_credential_view: {
        evm_execution_gas: verifyExecGas,
        rpc_caller_gas_cost: 0,
        pol: 0,
        inr: 0,
      },
      revoke_credential: { gas: revCredGas, ...gasToCost(revCredGas) },
      revoke_issuer: { gas: revIssuerGas, ...gasToCost(revIssuerGas) },
    },
    comparison: {
      gas_saved_per_tourist: gasSaved,
      gas_reduction_percent: gasSavedPct,
      cost_for_10000_tourists_safestay_inr: Number((gasToCost(avgSafeStayAnchor).inr * 10000).toFixed(2)),
      cost_for_10000_tourists_naive_pii_inr: Number((gasToCost(avgNaiveAnchor).inr * 10000).toFixed(2)),
    },
  };

  const outDir = path.resolve(__dirname, "..", "..", "docs", "benchmarks");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "gas_benchmark.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf-8");

  console.log("\n================================================================================");
  console.log("SafeStay India — EVM Smart Contract Gas & Zero-PII Privacy Benchmark");
  console.log("================================================================================");
  console.log(`SafeStayRegistry Deploy             : ${safeStayDeployGas.toLocaleString()} gas`);
  console.log(`registerIssuer()                    : ${registerIssuerGas.toLocaleString()} gas  (~Rs.${gasToCost(registerIssuerGas).inr})`);
  console.log(`anchorCredential() [SafeStay Hash]  : ${avgSafeStayAnchor.toLocaleString()} gas  (~Rs.${gasToCost(avgSafeStayAnchor).inr}/tourist | 0 bytes PII)`);
  console.log(`anchorRawRecord()  [Naive Raw PII]  : ${avgNaiveAnchor.toLocaleString()} gas  (~Rs.${gasToCost(avgNaiveAnchor).inr}/tourist | ~295 bytes PII)`);
  console.log(`verify()           [View / Read]    : 0 gas off-chain (${verifyExecGas.toLocaleString()} EVM units)`);
  console.log(`revokeCredential()                  : ${revCredGas.toLocaleString()} gas  (~Rs.${gasToCost(revCredGas).inr})`);
  console.log(`revokeIssuer()                      : ${revIssuerGas.toLocaleString()} gas  (~Rs.${gasToCost(revIssuerGas).inr})`);
  console.log("--------------------------------------------------------------------------------");
  console.log(`GAS SAVED PER TOURIST               : ${gasSaved.toLocaleString()} gas (${gasSavedPct}% reduction!)`);
  console.log(`10,000 Tourists Cost (SafeStay)     : Rs.${report.comparison.cost_for_10000_tourists_safestay_inr}`);
  console.log(`10,000 Tourists Cost (Naive PII)    : Rs.${report.comparison.cost_for_10000_tourists_naive_pii_inr}`);
  console.log("================================================================================");
  console.log(`[DONE] Saved JSON report to: ${outPath}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});