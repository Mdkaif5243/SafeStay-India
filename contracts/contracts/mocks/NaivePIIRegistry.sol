// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title NaivePIIRegistry (Benchmark Comparator ONLY — NOT for production)
 * @notice Stores raw tourist KYC strings on-chain to benchmark EVM storage gas
 *         overhead against SafeStayRegistry's privacy-preserving keccak256 design.
 */
contract NaivePIIRegistry {
    struct TouristPII {
        string fullName;
        string passportOrAadhaar;
        string nationality;
        string phone;
        string hotelAndAddress;
        string itinerary;
        string emergencyContact;
    }

    struct RawRecord {
        TouristPII pii;
        address issuer;
        uint256 validUntil;
        bool revoked;
    }

    mapping(bytes32 => RawRecord) private _records;

    function anchorRawRecord(
        bytes32 recordId,
        TouristPII calldata pii,
        uint256 validUntil
    ) external {
        _records[recordId] = RawRecord({
            pii: pii,
            issuer: msg.sender,
            validUntil: validUntil,
            revoked: false
        });
    }
}