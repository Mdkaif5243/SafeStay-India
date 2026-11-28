// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title SafeStayRegistry
 * @notice Privacy-preserving verifiable credential registry for SafeStay India.
 * @dev Stores ONLY cryptographic keccak256 credential hashes, issuer addresses,
 *      expiration timestamps, and revocation flags on-chain. Zero tourist PII
 *      is ever written to the blockchain.
 */
contract SafeStayRegistry is AccessControl {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    struct Issuer {
        string name;
        bool active;
    }

    struct Credential {
        bytes32 credentialHash;
        address issuer;
        uint256 validUntil;
        bool revoked;
    }

    mapping(address => Issuer) private _issuers;
    mapping(bytes32 => Credential) private _credentials;

    event IssuerRegistered(address indexed issuer, string name, uint256 timestamp);
    event IssuerRevoked(address indexed issuer, uint256 timestamp);
    event CredentialAnchored(
        bytes32 indexed credentialHash,
        address indexed issuer,
        uint256 validUntil
    );
    event CredentialRevoked(
        bytes32 indexed credentialHash,
        address indexed revokedBy,
        uint256 timestamp
    );

    error InvalidAddress();
    error EmptyIssuerName();
    error IssuerAlreadyRegistered(address issuer);
    error IssuerNotActive(address issuer);
    error InvalidCredentialHash();
    error InvalidExpiry(uint256 validUntil, uint256 currentTimestamp);
    error CredentialAlreadyAnchored(bytes32 credentialHash);
    error CredentialNotFound(bytes32 credentialHash);
    error CredentialAlreadyRevoked(bytes32 credentialHash);
    error UnauthorizedRevoker(address caller, address originalIssuer);

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /**
     * @notice Registers a verified institutional issuer (e.g., FRRO or verified hotel).
     * @param issuer Wallet address of the issuer.
     * @param name Public institutional label (never tourist PII).
     */
    function registerIssuer(
        address issuer,
        string calldata name
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (issuer == address(0)) revert InvalidAddress();
        if (bytes(name).length == 0) revert EmptyIssuerName();
        if (hasRole(ISSUER_ROLE, issuer)) revert IssuerAlreadyRegistered(issuer);

        _grantRole(ISSUER_ROLE, issuer);
        _issuers[issuer] = Issuer({name: name, active: true});

        emit IssuerRegistered(issuer, name, block.timestamp);
    }

    /**
     * @notice Revokes an institutional issuer's authorization.
     * @param issuer Wallet address of the issuer to revoke.
     */
    function revokeIssuer(address issuer) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (issuer == address(0)) revert InvalidAddress();
        if (!hasRole(ISSUER_ROLE, issuer)) revert IssuerNotActive(issuer);

        _revokeRole(ISSUER_ROLE, issuer);
        _issuers[issuer].active = false;

        emit IssuerRevoked(issuer, block.timestamp);
    }

    /**
     * @notice Anchors a keccak256 hash of a tourist credential on-chain.
     * @param credentialHash Off-chain keccak256 digest of the credential payload.
     * @param validUntil Unix timestamp until which the credential remains valid.
     */
    function anchorCredential(
        bytes32 credentialHash,
        uint256 validUntil
    ) external onlyRole(ISSUER_ROLE) {
        if (credentialHash == bytes32(0)) revert InvalidCredentialHash();
        if (validUntil <= block.timestamp) {
            revert InvalidExpiry(validUntil, block.timestamp);
        }
        if (_credentials[credentialHash].issuer != address(0)) {
            revert CredentialAlreadyAnchored(credentialHash);
        }

        _credentials[credentialHash] = Credential({
            credentialHash: credentialHash,
            issuer: msg.sender,
            validUntil: validUntil,
            revoked: false
        });

        emit CredentialAnchored(credentialHash, msg.sender, validUntil);
    }

    /**
     * @notice Revokes an existing credential. Callable by its active issuer or admin.
     * @param credentialHash The keccak256 hash of the credential to revoke.
     */
    function revokeCredential(bytes32 credentialHash) external {
        Credential storage cred = _credentials[credentialHash];
        if (cred.issuer == address(0)) revert CredentialNotFound(credentialHash);
        if (cred.revoked) revert CredentialAlreadyRevoked(credentialHash);

        bool isActiveOriginalIssuer =
            msg.sender == cred.issuer && hasRole(ISSUER_ROLE, msg.sender);
        bool isAdmin = hasRole(DEFAULT_ADMIN_ROLE, msg.sender);

        if (!isActiveOriginalIssuer && !isAdmin) {
            revert UnauthorizedRevoker(msg.sender, cred.issuer);
        }

        cred.revoked = true;
        emit CredentialRevoked(credentialHash, msg.sender, block.timestamp);
    }

    /**
     * @notice Verifies whether a credential hash is currently valid on-chain.
     * @dev Valid only if anchored, not revoked, before validUntil, and issuer remains active.
     * @param credentialHash The keccak256 hash of the credential to verify.
     * @return isValid True when all validity checks pass.
     * @return issuer Address of the issuer that anchored the credential.
     * @return validUntil Unix expiration timestamp.
     * @return revoked Whether the credential has been explicitly revoked.
     */
    function verify(
        bytes32 credentialHash
    )
        external
        view
        returns (bool isValid, address issuer, uint256 validUntil, bool revoked)
    {
        Credential memory cred = _credentials[credentialHash];
        if (cred.issuer == address(0)) {
            return (false, address(0), 0, false);
        }

        bool issuerActive = hasRole(ISSUER_ROLE, cred.issuer);
        bool notExpired = block.timestamp < cred.validUntil;
        bool valid = !cred.revoked && notExpired && issuerActive;

        return (valid, cred.issuer, cred.validUntil, cred.revoked);
    }

    /**
     * @notice Returns issuer metadata for a given address.
     */
    function getIssuer(
        address issuer
    ) external view returns (string memory name, bool active) {
        Issuer memory info = _issuers[issuer];
        return (info.name, info.active);
    }
}
