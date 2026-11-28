\# SafeStay India — System Architecture \& Data Flow Diagrams



This document provides the 4-tier system architecture and end-to-end sequence flows for \*\*SafeStay India\*\* (Privacy-Preserving Smart Tourist Safety Monitoring \& Incident Response System).



\---



\## 1. Four-Tier Modular System Architecture



```mermaid

flowchart TB

&#x20;   subgraph L1\["Tier 1: Frontend Portals (React + Vite + Tailwind + Leaflet)"]

&#x20;       GOV\["Government / FRRO Portal (/gov)"]

&#x20;       TOUR\["Tourist Mobile Web App (/tourist)"]

&#x20;       POL\["Police Command Dashboard (/police)"]

&#x20;   end



&#x20;   subgraph L2\["Tier 2: Backend API \& Realtime Engine (Node.js + Express + Socket.IO)"]

&#x20;       API\["REST API Gateway \& JWT RBAC"]

&#x20;       ENC\["AES-256-GCM KYC Vault + secp256k1 QR Signer"]

&#x20;       SOCK\["Socket.IO Live Alert Broker"]

&#x20;       EFIR\["Automated E-FIR PDF Generator"]

&#x20;       DB\[("MongoDB\\n(2dsphere Geo Index + 7-Day TTL)")]

&#x20;   end



&#x20;   subgraph L3\["Tier 3: AI Anomaly \& Geofence Engine (Python FastAPI)"]

&#x20;       GEO\["Shapely GeoJSON Geofencer"]

&#x20;       ML\["IsolationForest Model\\n(97.0% F1 | 20.54 ms/ping)"]

&#x20;       SCORE\["Dynamic Safety Score (0–100)"]

&#x20;   end



&#x20;   subgraph L4\["Tier 4: Blockchain Layer (Hardhat EVM / Polygon PoS)"]

&#x20;       SC\["SafeStayRegistry.sol\\n(OpenZeppelin AccessControl)"]

&#x20;       CHAIN\[("On-Chain State\\nkeccak256 Hashes ONLY\\n(0 Bytes PII | 74.12% Gas Saved)")]

&#x20;   end



&#x20;   GOV -->|Issue KYC Credential| API

&#x20;   TOUR -->|Live GPS Pings \& SOS| API

&#x20;   POL <-->|Live Alerts, Heatmap \& E-FIR| SOCK

&#x20;   POL -->|Scan Rotating QR| API



&#x20;   API --> ENC

&#x20;   API --> DB

&#x20;   API --> EFIR

&#x20;   API <-->|Score Trajectory| GEO

&#x20;   GEO --> ML --> SCORE

&#x20;   SCORE -->|Anomaly / SOS Alert| SOCK



&#x20;   ENC -->|anchorCredential(hash, expiry)| SC

&#x20;   API -->|verify(hash) \[0 Gas View]| SC

&#x20;   SC --> CHAIN

```



\---



\## 2. Privacy-Preserving Onboarding \& Rotating QR Verification Sequence



```mermaid

sequenceDiagram

&#x20;   autonumber

&#x20;   actor Issuer as FRRO / Verified Hotel (/gov)

&#x20;   participant Backend as Node.js Backend

&#x20;   participant Mongo as MongoDB (Encrypted Vault)

&#x20;   participant Chain as SafeStayRegistry.sol (EVM)

&#x20;   actor Tourist as Tourist App (/tourist)

&#x20;   actor Police as Police Officer (/police)



&#x20;   Issuer->>Backend: Submit Tourist KYC \& Trip Dates

&#x20;   Backend->>Backend: Encrypt PII with AES-256-GCM

&#x20;   Backend->>Mongo: Store Encrypted KYC (7-Day TTL)

&#x20;   Backend->>Backend: Compute keccak256(credentialPayload)

&#x20;   Backend->>Chain: anchorCredential(hash, validUntil) \[95,373 gas]

&#x20;   Chain-->>Backend: Emit CredentialAnchored Event

&#x20;   Backend-->>Tourist: Issue Digital Pass + Rotating secp256k1 QR



&#x20;   Note over Tourist,Police: On-Ground Checkpoint Verification

&#x20;   Police->>Tourist: Scan Rotating QR Code

&#x20;   Police->>Backend: POST /verify-qr (signed payload)

&#x20;   Backend->>Backend: Verify secp256k1 Signature \& Timestamp

&#x20;   Backend->>Chain: verify(credentialHash) \[0 Gas RPC Call]

&#x20;   Chain-->>Backend: (isValid: true, issuer, validUntil, revoked: false)

&#x20;   Backend-->>Police: Verified Status (Zero Raw PII Exposed)

```



\---



\## 3. Real-Time AI Anomaly Detection \& Automated E-FIR Pipeline



```mermaid

sequenceDiagram

&#x20;   autonumber

&#x20;   actor Tourist as Tourist App (/tourist)

&#x20;   participant Backend as Node.js Backend

&#x20;   participant AI as FastAPI AI Engine

&#x20;   participant Socket as Socket.IO Broker

&#x20;   actor Police as Police Dashboard (/police)



&#x20;   Tourist->>Backend: GPS Ping (lat, lng, speed, timestamp)

&#x20;   Backend->>AI: POST /analyze-telemetry

&#x20;   AI->>AI: Shapely Geofence Check (Safe / Caution / Restricted)

&#x20;   AI->>AI: IsolationForest Inference (5 Features, \~20.5 ms)

&#x20;   AI-->>Backend: { ml\_is\_outlier, safety\_score, risk\_flags }



&#x20;   alt Anomaly Detected OR Manual SOS Triggered

&#x20;       Backend->>Socket: Emit "critical-alert" (GeoJSON + Risk Score)

&#x20;       Socket-->>Police: Live Map Marker + Audio/Visual Alert

&#x20;       Police->>Backend: Click "Generate E-FIR"

&#x20;       Backend->>Backend: Compile Incident + Cryptographic Hash Proof

&#x20;       Backend-->>Police: Download Signed E-FIR PDF

&#x20;   else Normal Trajectory

&#x20;       Backend-->>Tourist: Update Safety Score (0–100)

&#x20;   end

```

