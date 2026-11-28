const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("SafeStayRegistry — Adversarial Security & Edge-Case Suite", function () {
  async function deployFixture() {
    const [admin, hotelIssuer, attacker, otherIssuer] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("SafeStayRegistry");
    const registry = await Factory.deploy();
    await registry.waitForDeployment();
    return { registry, admin, hotelIssuer, attacker, otherIssuer };
  }

  it("blocks non-admin accounts from registering an issuer (RBAC)", async function () {
    const { registry, attacker } = await deployFixture();
    await expect(
      registry.connect(attacker).registerIssuer(attacker.address, "Fake Hotel")
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
  });

  it("rejects zero-address and empty institutional issuer names", async function () {
    const { registry, hotelIssuer } = await deployFixture();
    await expect(
      registry.registerIssuer(ethers.ZeroAddress, "FRRO Delhi")
    ).to.be.revertedWithCustomError(registry, "InvalidAddress");

    await expect(
      registry.registerIssuer(hotelIssuer.address, "")
    ).to.be.revertedWithCustomError(registry, "EmptyIssuerName");
  });

  it("blocks unauthorized wallets from anchoring tourist credentials", async function () {
    const { registry, attacker } = await deployFixture();
    const now = await time.latest();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("forged-tourist-payload"));

    await expect(
      registry.connect(attacker).anchorCredential(hash, now + 3600)
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
  });

  it("rejects zero hash, expired timestamps, and duplicate credential anchoring", async function () {
    const { registry, hotelIssuer } = await deployFixture();
    await registry.registerIssuer(hotelIssuer.address, "Taj Palace FRRO Desk");

    const now = await time.latest();
    const validHash = ethers.keccak256(ethers.toUtf8Bytes("tourist:IN-9910:canonical"));

    await expect(
      registry.connect(hotelIssuer).anchorCredential(ethers.ZeroHash, now + 3600)
    ).to.be.revertedWithCustomError(registry, "InvalidCredentialHash");

    await expect(
      registry.connect(hotelIssuer).anchorCredential(validHash, now - 10)
    ).to.be.revertedWithCustomError(registry, "InvalidExpiry");

    await registry.connect(hotelIssuer).anchorCredential(validHash, now + 7200);
    await expect(
      registry.connect(hotelIssuer).anchorCredential(validHash, now + 7200)
    ).to.be.revertedWithCustomError(registry, "CredentialAlreadyAnchored");
  });

  it("detects even a 1-character QR payload tamper during on-chain verification", async function () {
    const { registry, hotelIssuer } = await deployFixture();
    await registry.registerIssuer(hotelIssuer.address, "FRRO New Delhi");

    const now = await time.latest();
    const originalHash = ethers.keccak256(ethers.toUtf8Bytes('{"id":"T-101","valid":true}'));
    const tamperedHash = ethers.keccak256(ethers.toUtf8Bytes('{"id":"T-102","valid":true}'));

    await registry.connect(hotelIssuer).anchorCredential(originalHash, now + 86400);

    const [okValid] = await registry.verify(originalHash);
    const [tamperedValid] = await registry.verify(tamperedHash);

    expect(okValid).to.equal(true);
    expect(tamperedValid).to.equal(false);
  });

  it("automatically invalidates expired credentials when validity window ends", async function () {
    const { registry, hotelIssuer } = await deployFixture();
    await registry.registerIssuer(hotelIssuer.address, "Jaipur Heritage Hotel");

    const now = await time.latest();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("short-trip-pass"));
    await registry.connect(hotelIssuer).anchorCredential(hash, now + 3600);

    expect((await registry.verify(hash)).isValid).to.equal(true);

    await time.increase(3601);
    expect((await registry.verify(hash)).isValid).to.equal(false);
  });

  it("blocks unauthorized third parties from revoking another issuer's credential", async function () {
    const { registry, hotelIssuer, otherIssuer, attacker } = await deployFixture();
    await registry.registerIssuer(hotelIssuer.address, "Issuer A");
    await registry.registerIssuer(otherIssuer.address, "Issuer B");

    const now = await time.latest();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("issuer-a-credential"));
    await registry.connect(hotelIssuer).anchorCredential(hash, now + 86400);

    await expect(
      registry.connect(otherIssuer).revokeCredential(hash)
    ).to.be.revertedWithCustomError(registry, "UnauthorizedRevoker");

    await expect(
      registry.connect(attacker).revokeCredential(hash)
    ).to.be.revertedWithCustomError(registry, "UnauthorizedRevoker");
  });

  it("cascades revocation: revoking a compromised issuer invalidates its credentials", async function () {
    const { registry, hotelIssuer } = await deployFixture();
    await registry.registerIssuer(hotelIssuer.address, "Compromised Hotel Node");

    const now = await time.latest();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("active-guest-pass"));
    await registry.connect(hotelIssuer).anchorCredential(hash, now + 86400);

    expect((await registry.verify(hash)).isValid).to.equal(true);

    await registry.revokeIssuer(hotelIssuer.address);
    const [isValid, , , revoked] = await registry.verify(hash);

    expect(isValid).to.equal(false);
    expect(revoked).to.equal(false);
  });
});