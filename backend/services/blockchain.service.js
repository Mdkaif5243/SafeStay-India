const { ethers } = require("ethers");
const config = require("../config/env");

let providerInstance = null;

function getProvider() {
  if (!providerInstance) {
    providerInstance = new ethers.JsonRpcProvider(config.hardhatRpcUrl);
  }
  return providerInstance;
}

function getContract(signerOrProvider = getProvider()) {
  return new ethers.Contract(
    config.contract.address,
    config.contract.abi,
    signerOrProvider
  );
}

function getIssuerConfig(role) {
  if (role === "FRRO_ISSUER") {
    return {
      privateKey: config.frroPrivateKey,
      issuerName: "FRRO India (Gov)",
    };
  }
  if (role === "HOTEL_ISSUER") {
    return {
      privateKey: config.hotelPrivateKey,
      issuerName: "Taj Heritage Hotel (Verified Issuer)",
    };
  }
  throw new Error(`Unsupported issuer role: ${role}`);
}

function getIssuerPrivateKeyByAddress(issuerAddress) {
  const normalized = String(issuerAddress || "").toLowerCase();
  const candidates = [config.frroPrivateKey, config.hotelPrivateKey].filter(Boolean);
  for (const key of candidates) {
    const wallet = new ethers.Wallet(key);
    if (wallet.address.toLowerCase() === normalized) {
      return key;
    }
  }
  return null;
}

async function anchorCredential(credentialHash, validUntil, issuerRole) {
  const { privateKey, issuerName } = getIssuerConfig(issuerRole);
  if (!privateKey) {
    throw new Error(`Private key missing for role ${issuerRole}`);
  }
  const provider = getProvider();
  const wallet = new ethers.Wallet(privateKey, provider);
  const contract = getContract(wallet);

  const tx = await contract.anchorCredential(credentialHash, validUntil);
  const receipt = await tx.wait();

  return {
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    issuerAddress: wallet.address,
    issuerName,
  };
}

async function revokeCredentialOnChain(credentialHash, issuerRole) {
  const { privateKey } = getIssuerConfig(issuerRole);
  const provider = getProvider();
  const wallet = new ethers.Wallet(privateKey, provider);
  const contract = getContract(wallet);

  const tx = await contract.revokeCredential(credentialHash);
  const receipt = await tx.wait();
  return { txHash: receipt.hash, blockNumber: receipt.blockNumber };
}

async function verifyCredential(credentialHash) {
  const contract = getContract();
  const [isValid, issuer, validUntil, revoked] = await contract.verify(credentialHash);

  let issuerName = "";
  let issuerActive = false;

  if (issuer && issuer !== ethers.ZeroAddress) {
    const [name, active] = await contract.getIssuer(issuer);
    issuerName = name;
    issuerActive = active;
  }

  return {
    isValid,
    issuer,
    validUntil: Number(validUntil),
    revoked,
    issuerName,
    issuerActive,
  };
}

module.exports = {
  getProvider,
  getContract,
  getIssuerConfig,
  getIssuerPrivateKeyByAddress,
  anchorCredential,
  revokeCredentialOnChain,
  verifyCredential,
};
