# SafeStay India — System Architecture & Data Flow Diagrams

This document provides the 4-tier system architecture and end-to-end sequence flows for **SafeStay India** (Privacy-Preserving Smart Tourist Safety Monitoring & Incident Response System).

---

## 1. Four-Tier Modular System Architecture

```mermaid
flowchart TB
    subgraph L1["Tier 1: Frontend Portals (React + Vite + Tailwind + Leaflet)"]
        GOV["Government / FRRO Portal (/gov)"]
        TOUR["Tourist Mobile Web App (/tourist)"]
        POL["Police Command Dashboard (/police)"]
    end

    subgraph L2["Tier 2: Backend API & Realtime Engine (Node.js + Express + Socket.IO)"]
        API["REST API Gateway & JWT RBAC"]
        ENC["AES-256-GCM KYC Vault + secp256k1 QR Signer"]
        SOCK["Socket.IO Live Alert Broker"]
        EFIR["Automated E-FIR PDF Generator"]
        DB[("MongoDB<br/>2dsphere Geo Index + 7-Day TTL")]
    end

    subgraph L3["Tier 3: AI Anomaly & Geofence Engine (Python FastAPI)"]
        GEO["Shapely GeoJSON Geofencer"]
        ML["IsolationForest Model<br/>97.0% F1 | 20.54 ms/ping"]
        SCORE["Dynamic Safety Score (0-100)"]
    end

    subgraph L4["Tier 4: Blockchain Layer (Hardhat EVM / Polygon PoS)"]
        SC["SafeStayRegistry.sol<br/>OpenZeppelin AccessControl"]
        CHAIN[("On-Chain State<br/>keccak256 Hashes ONLY<br/>0 Bytes PII | 74.12% Gas Saved")]
    end

    GOV -->|"Issue KYC Credential"| API
    TOUR -->|"Live GPS Pings & SOS"| API
    POL <-->|"Live Alerts, Heatmap & E-FIR"| SOCK
    POL -->|"Scan Rotating QR"| API

    API --> ENC
    API --> DB
    API --> EFIR
    API <-->|"Score Trajectory"| GEO
    GEO --> ML --> SCORE
    SCORE -->|"Anomaly / SOS Alert"| SOCK

    ENC -->|"anchorCredential(hash, expiry)"| SC
    API -->|"verify(hash) - 0 Gas View"| SC
    SC --> CHAIN
```

---

## 2. Privacy-Preserving Onboarding & Rotating QR Verification Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Issuer as FRRO / Verified Hotel (/gov)
    participant Backend as Node.js Backend
    participant Mongo as MongoDB (Encrypted Vault)
    participant Chain as SafeStayRegistry.sol (EVM)
    actor Tourist as Tourist App (/tourist)
    actor Police as Police Officer (/police)

    Issuer->>Backend: Submit Tourist KYC & Trip Dates
    Backend->>Backend: Encrypt PII with AES-256-GCM
    Backend->>Mongo: Store Encrypted KYC (7-Day TTL)
    Backend->>Backend: Compute keccak256(credentialPayload)
    Backend->>Chain: anchorCredential(hash, validUntil) [95,373 gas]
    Chain-->>Backend: Emit CredentialAnchored Event
    Backend-->>Tourist: Issue Digital Pass + Rotating secp256k1 QR

    Note over Tourist,Police: On-Ground Checkpoint Verification
    Police->>Tourist: Scan Rotating QR Code
    Police->>Backend: POST /verify-qr (signed payload)
    Backend->>Backend: Verify secp256k1 Signature & Timestamp
    Backend->>Chain: verify(credentialHash) [0 Gas RPC Call]
    Chain-->>Backend: (isValid: true, issuer, validUntil, revoked: false)
    Backend-->>Police: Verified Status (Zero Raw PII Exposed)
```

---

## 3. Real-Time AI Anomaly Detection & Automated E-FIR Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor Tourist as Tourist App (/tourist)
    participant Backend as Node.js Backend
    participant AI as FastAPI AI Engine
    participant Socket as Socket.IO Broker
    actor Police as Police Dashboard (/police)

    Tourist->>Backend: GPS Ping (lat, lng, speed, timestamp)
    Backend->>AI: POST /analyze-telemetry
    AI->>AI: Shapely Geofence Check (Safe / Caution / Restricted)
    AI->>AI: IsolationForest Inference (5 Features, ~20.5 ms)
    AI-->>Backend: { ml_is_outlier, safety_score, risk_flags }

    alt Anomaly Detected OR Manual SOS Triggered
        Backend->>Socket: Emit "critical-alert" (GeoJSON + Risk Score)
        Socket-->>Police: Live Map Marker + Audio/Visual Alert
        Police->>Backend: Click "Generate E-FIR"
        Backend->>Backend: Compile Incident + Cryptographic Hash Proof
        Backend-->>Police: Download Signed E-FIR PDF
    else Normal Trajectory
        Backend-->>Tourist: Update Safety Score (0-100)
    end
```