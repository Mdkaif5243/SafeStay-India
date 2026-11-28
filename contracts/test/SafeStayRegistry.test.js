const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("SafeStayRegistry", function () {
  async function deployRegistryFixture() {
    const [admin, frro, hotel, attacker, otherIssuer] = await ethers.getSigners();
    const SafeStayRegistry = await ethers.getContractFactory("SafeStayRegistry");
    const registry = await SafeStayRegistry.deploy();
    await registry.waitForDeployment();

    return { registry, admin, frro, hotel, attacker, otherIssuer };
  }

  function makeCredentialHash(label = "tourist-credential-001") {
    return ethers.keccak256(ethers.toUtf8Bytes(label));
  }

  describe("Issuer Management (AccessControl)", function () {
    it("grants DEFAULT_ADMIN_ROLE to deployer and allows registering issuers", async function () {
      const { registry, admin, frro, hotel } = await deployRegistryFixture();
      const DEFAULT_ADMIN_ROLE = await registry.DEFAULT_ADMIN_ROLE();
      const ISSUER_ROLE = await registry.ISSUER_ROLE();

      expect(await registry.hasRole(DEFAULT_ADMIN_ROLE, admin.address)).to.equal(true);

      await expect(registry.registerIssuer(frro.address, "FRRO India (Gov)"))
        .to.emit(registry, "IssuerRegistered")
        .withArgs(frro.address, "FRRO India (Gov)", anyValue);

      await registry.registerIssuer(hotel.address, "Taj Heritage Hotel (Verified Issuer)");

      expect(await registry.hasRole(ISSUER_ROLE, frro.address)).to.equal(true);
      expect(await registry.hasRole(ISSUER_ROLE, hotel.address)).to.equal(true);

      const [name, active] = await registry.getIssuer(hotel.address);
      expect(name).to.equal("Taj Heritage Hotel (Verified Issuer)");
      expect(active).to.equal(true);
    });

    it("rejects issuer registration from non-admin accounts", async function () {
      const { registry, attacker, hotel } = await deployRegistryFixture();
      const DEFAULT_ADMIN_ROLE = await registry.DEFAULT_ADMIN_ROLE();

      await expect(
        registry.connect(attacker).registerIssuer(hotel.address, "Fake Hotel")
      )
        .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount")
        .withArgs(attacker.address, DEFAULT_ADMIN_ROLE);
    });

    it("rejects invalid issuer address, empty name, or duplicate registration", async function () {
      const { registry, frro } = await deployRegistryFixture();

      await expect(
        registry.registerIssuer(ethers.ZeroAddress, "FRRO")
      ).to.be.revertedWithCustomError(registry, "InvalidAddress");

      await expect(
        registry.registerIssuer(frro.address, "")
      ).to.be.revertedWithCustomError(registry, "EmptyIssuerName");

      await registry.registerIssuer(frro.address, "FRRO India (Gov)");
      await expect(
        registry.registerIssuer(frro.address, "FRRO Duplicate")
      )
        .to.be.revertedWithCustomError(registry, "IssuerAlreadyRegistered")
        .withArgs(frro.address);
    });

    it("allows admin to revoke an issuer and blocks subsequent anchoring", async function () {
      const { registry, hotel } = await deployRegistryFixture();
      const ISSUER_ROLE = await registry.ISSUER_ROLE();

      await registry.registerIssuer(hotel.address, "Taj Heritage Hotel (Verified Issuer)");
      await expect(registry.revokeIssuer(hotel.address)).to.emit(registry, "IssuerRevoked");

      const [, active] = await registry.getIssuer(hotel.address);
      expect(active).to.equal(false);
      expect(await registry.hasRole(ISSUER_ROLE, hotel.address)).to.equal(false);

      const credHash = makeCredentialHash("after-issuer-revocation");
      const validUntil = (await time.latest()) + 3600;

      await expect(
        registry.connect(hotel).anchorCredential(credHash, validUntil)
      )
        .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount")
        .withArgs(hotel.address, ISSUER_ROLE);
    });
  });

  describe("Credential Anchoring & Verification", function () {
    it("allows a verified issuer to anchor a credential hash and verify it as valid", async function () {
      const { registry, frro } = await deployRegistryFixture();
      await registry.registerIssuer(frro.address, "FRRO India (Gov)");

      const credHash = makeCredentialHash("passport-hash-101");
      const validUntil = (await time.latest()) + 86400;

      await expect(registry.connect(frro).anchorCredential(credHash, validUntil))
        .to.emit(registry, "CredentialAnchored")
        .withArgs(credHash, frro.address, validUntil);

      const [isValid, issuer, storedValidUntil, revoked] = await registry.verify(credHash);
      expect(isValid).to.equal(true);
      expect(issuer).to.equal(frro.address);
      expect(storedValidUntil).to.equal(validUntil);
      expect(revoked).to.equal(false);
    });

    it("returns false for an unanchored/unknown credential hash", async function () {
      const { registry } = await deployRegistryFixture();
      const unknownHash = makeCredentialHash("non-existent");

      const [isValid, issuer, validUntil, revoked] = await registry.verify(unknownHash);
      expect(isValid).to.equal(false);
      expect(issuer).to.equal(ethers.ZeroAddress);
      expect(validUntil).to.equal(0);
      expect(revoked).to.equal(false);
    });

    it("rejects anchoring from an unauthorized account", async function () {
      const { registry, attacker } = await deployRegistryFixture();
      const ISSUER_ROLE = await registry.ISSUER_ROLE();
      const credHash = makeCredentialHash("unauthorized-cred");
      const validUntil = (await time.latest()) + 3600;

      await expect(
        registry.connect(attacker).anchorCredential(credHash, validUntil)
      )
        .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount")
        .withArgs(attacker.address, ISSUER_ROLE);
    });

    it("rejects zero hash, past/current expiry, and duplicate credential hashes", async function () {
      const { registry, hotel } = await deployRegistryFixture();
      await registry.registerIssuer(hotel.address, "Taj Heritage Hotel (Verified Issuer)");

      const now = await time.latest();
      await expect(
        registry.connect(hotel).anchorCredential(ethers.ZeroHash, now + 3600)
      ).to.be.revertedWithCustomError(registry, "InvalidCredentialHash");

      const credHash = makeCredentialHash("valid-once");
      await expect(
        registry.connect(hotel).anchorCredential(credHash, now)
      ).to.be.revertedWithCustomError(registry, "InvalidExpiry");

      await registry.connect(hotel).anchorCredential(credHash, now + 3600);
      await expect(
        registry.connect(hotel).anchorCredential(credHash, now + 7200)
      )
        .to.be.revertedWithCustomError(registry, "CredentialAlreadyAnchored")
        .withArgs(credHash);
    });
  });

  describe("Revocation & Expiry", function () {
    it("allows the original active issuer to revoke a credential and invalidates verification", async function () {
      const { registry, hotel } = await deployRegistryFixture();
      await registry.registerIssuer(hotel.address, "Taj Heritage Hotel (Verified Issuer)");

      const credHash = makeCredentialHash("hotel-checkin-007");
      const validUntil = (await time.latest()) + 86400;
      await registry.connect(hotel).anchorCredential(credHash, validUntil);

      await expect(registry.connect(hotel).revokeCredential(credHash)).to.emit(
        registry,
        "CredentialRevoked"
      );

      const [isValid, issuer, storedValidUntil, revoked] = await registry.verify(credHash);
      expect(isValid).to.equal(false);
      expect(issuer).to.equal(hotel.address);
      expect(storedValidUntil).to.equal(validUntil);
      expect(revoked).to.equal(true);
    });

    it("prevents another issuer or attacker from revoking someone else's credential", async function () {
      const { registry, frro, hotel, attacker } = await deployRegistryFixture();
      await registry.registerIssuer(frro.address, "FRRO India (Gov)");
      await registry.registerIssuer(hotel.address, "Taj Heritage Hotel (Verified Issuer)");

      const credHash = makeCredentialHash("frro-visa-999");
      const validUntil = (await time.latest()) + 86400;
      await registry.connect(frro).anchorCredential(credHash, validUntil);

      await expect(registry.connect(hotel).revokeCredential(credHash))
        .to.be.revertedWithCustomError(registry, "UnauthorizedRevoker")
        .withArgs(hotel.address, frro.address);

      await expect(registry.connect(attacker).revokeCredential(credHash))
        .to.be.revertedWithCustomError(registry, "UnauthorizedRevoker")
        .withArgs(attacker.address, frro.address);
    });

    it("allows admin to revoke a credential (e.g. if issuer is compromised)", async function () {
      const { registry, admin, hotel } = await deployRegistryFixture();
      await registry.registerIssuer(hotel.address, "Taj Heritage Hotel (Verified Issuer)");

      const credHash = makeCredentialHash("compromised-hotel-cred");
      const validUntil = (await time.latest()) + 86400;
      await registry.connect(hotel).anchorCredential(credHash, validUntil);

      await registry.revokeIssuer(hotel.address);
      // Compromised issuer can no longer revoke after losing ISSUER_ROLE
      await expect(registry.connect(hotel).revokeCredential(credHash))
        .to.be.revertedWithCustomError(registry, "UnauthorizedRevoker");

      // Admin can still revoke
      await expect(registry.connect(admin).revokeCredential(credHash)).to.emit(
        registry,
        "CredentialRevoked"
      );
      const [isValid, , , revoked] = await registry.verify(credHash);
      expect(isValid).to.equal(false);
      expect(revoked).to.equal(true);
    });

    it("rejects double revocation and revoking non-existent credentials", async function () {
      const { registry, frro } = await deployRegistryFixture();
      await registry.registerIssuer(frro.address, "FRRO India (Gov)");

      const missingHash = makeCredentialHash("missing");
      await expect(registry.connect(frro).revokeCredential(missingHash))
        .to.be.revertedWithCustomError(registry, "CredentialNotFound")
        .withArgs(missingHash);

      const credHash = makeCredentialHash("double-revoke");
      const validUntil = (await time.latest()) + 3600;
      await registry.connect(frro).anchorCredential(credHash, validUntil);
      await registry.connect(frro).revokeCredential(credHash);

      await expect(registry.connect(frro).revokeCredential(credHash))
        .to.be.revertedWithCustomError(registry, "CredentialAlreadyRevoked")
        .withArgs(credHash);
    });

    it("marks credential invalid once block.timestamp reaches validUntil", async function () {
      const { registry, frro } = await deployRegistryFixture();
      await registry.registerIssuer(frro.address, "FRRO India (Gov)");

      const credHash = makeCredentialHash("time-limited-visa");
      const validUntil = (await time.latest()) + 3600;
      await registry.connect(frro).anchorCredential(credHash, validUntil);

      let [isValid] = await registry.verify(credHash);
      expect(isValid).to.equal(true);

      await time.increaseTo(validUntil);

      const [isValidAfter, issuer, storedValidUntil, revoked] = await registry.verify(credHash);
      expect(isValidAfter).to.equal(false);
      expect(issuer).to.equal(frro.address);
      expect(storedValidUntil).to.equal(validUntil);
      expect(revoked).to.equal(false);
    });

    it("invalidates verification if the issuing authority itself is revoked", async function () {
      const { registry, hotel } = await deployRegistryFixture();
      await registry.registerIssuer(hotel.address, "Taj Heritage Hotel (Verified Issuer)");

      const credHash = makeCredentialHash("issuer-revoked-later");
      const validUntil = (await time.latest()) + 86400;
      await registry.connect(hotel).anchorCredential(credHash, validUntil);

      let [isValidBefore] = await registry.verify(credHash);
      expect(isValidBefore).to.equal(true);

      await registry.revokeIssuer(hotel.address);

      const [isValidAfter, , , revoked] = await registry.verify(credHash);
      expect(isValidAfter).to.equal(false);
      expect(revoked).to.equal(false);
    });
  });
});
