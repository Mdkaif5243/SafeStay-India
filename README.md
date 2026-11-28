# SafeStay India

**Privacy-Preserving Digital Tourist Identity, Blockchain Credential Registry, AI Anomaly Detection & Police Command Center**

100% locally runnable Final Year Project with **zero paid APIs** across a 4-tier modular architecture:

- `contracts/` — Local Hardhat EVM + Solidity (`0.8.24`) + OpenZeppelin `AccessControl` (`SafeStayRegistry.sol`). Stores **zero PII on-chain** (only `keccak256` hash, issuer address, `validUntil`, `revoked`).
- `backend/` — Node.js + Express + MongoDB (Mongoose `2dsphere` + 7-day TTL indexes) + AES-256-GCM field-level PII encryption + RFC 8785 (`json-canonicalize`) + `secp256k1` rotating QR signing + Socket.IO + `pdfkit` E-FIR PDF generator.
- `ai-engine/` — Python FastAPI + `scikit-learn` `IsolationForest` + `shapely` corridor deviation (`>500m`) & prolonged inactivity (`<15m` over `>=20m`) + transparent Safety Score (`0–100`) with 2-step escalation (`NONE` / `SOFT_CHECKIN` / `ESCALATE_POLICE`).
- `frontend/` — React (Vite) + Tailwind CSS + Leaflet (OpenStreetMap) + `leaflet.heat` + `qrcode.react` + `html5-qrcode` + Socket.IO + `EN / हिन्दी` bilingual UI across `/login`, `/gov`, `/tourist`, and `/police`.

---

## Prerequisites

- **Node.js** `>= 20` & **npm**
- **Python** `3.10+`
- **Local MongoDB** running on `mongodb://127.0.0.1:27017`

---

## 1-Click Local Startup (Windows)

From the project root:

```powershell
.\start-local.ps1
```

This launches 4 terminal windows in order:
1. Hardhat local EVM node (`http://127.0.0.1:8545`) + deploys `SafeStayRegistry.sol` and exports ABI/address to `backend/config/contract.json`.
2. Python FastAPI AI Engine (`http://127.0.0.1:8000`).
3. Node.js Backend (`http://127.0.0.1:5000`) after running `node seed.js`.
4. React Vite Frontend (`http://localhost:5173`).

---

## Manual Setup & Run Commands

### 1. Smart Contracts (`contracts/`)
```powershell
cd contracts
npm install
npx hardhat test
npx hardhat node
# In another terminal:
npx hardhat run scripts/deploy.js --network localhost
```

### 2. Python AI Engine (`ai-engine/`)
```powershell
cd ai-engine
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe test_ai.py
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

### 3. Node.js Backend (`backend/`)
```powershell
cd backend
npm install
npm test
node seed.js
npm start
```

### 4. React Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run build
npm run dev
```

---

## Seeded Demo Login Credentials (All Passwords: `Password@123`)

| Role | Email | Badge ID | Portal Route |
| :--- | :--- | :--- | :--- |
| **FRRO India (Gov Issuer)** | `frro@safestay.gov.in` | `FRRO-IND-01` | `/gov` |
| **Taj Heritage Hotel (Issuer & Verifier)** | `concierge@tajheritage.in` | `HTL-TAJ-01` | `/gov` |
| **Tourist Police Officer** | `inspector.sharma@police.gov.in` | `POL-ML-104` | `/police` |
| **Demo Tourist** | `tourist@demo.com` | `TST-DEMO-01` | `/tourist` |

---

## Viva & Architecture Documentation

See [VIVA_NOTES.md](./VIVA_NOTES.md) for Hinglish dry-runs, tough examiner Q&As for every phase, and the 5-minute live demo checklist.

## AI Model Benchmarking & Evaluation

Evaluated on an unseen held-out test set (**N = 1,300** trajectory pings covering normal tourism, route deviations, prolonged inactivity, restricted zone intrusions, and subtle multi-factor anomalies):

| Model | Precision | Recall | F1-Score | ROC-AUC | FPR | Avg Latency / Ping |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Static Rule-Based | 100.0% | 80.0% | 88.9% | 100.0% | 0.0% | 0.05 ms |
| One-Class SVM (RBF) | 91.0% | 70.3% | 79.3% | 92.6% | 2.1% | 0.89 ms |
| Local Outlier Factor | 45.7% | 31.7% | 37.4% | 66.9% | 11.3% | 2.11 ms |
| **SafeStay IsolationForest** | **96.7%** | **97.3%** | **97.0%** | **99.9%** | **1.0%** | **20.54 ms** |

### Scenario-Wise Recall (Why Hybrid AI + Geofencing Matters)
* **Subtle Multi-Factor Anomalies:** Static Rules = `0.0%` vs. **SafeStay IsolationForest = `100.0%`**
* **Prolonged Inactivity & High-Risk Zones:** Both achieve **`100.0%`** recall
* **Sharp Route Deviation (`>500m`):** Static Rules (`100.0%`) complement IsolationForest (`90.0%`), validating SafeStay's hybrid `Shapely + IsolationForest` pipeline

### Evaluation Charts
Reproduce locally via `python ai-engine/evaluate_model.py`:

![Model Comparison](docs/benchmarks/model_comparison.png)
![Confusion Matrix](docs/benchmarks/confusion_matrix.png)
![ROC Curves](docs/benchmarks/roc_curves.png)
![Anomaly Score Distribution](docs/benchmarks/score_distribution.png)

## Smart Contract Security & EVM Gas Benchmark

Verified locally via Hardhat EVM (`npx hardhat test` — **22/22 passing unit & adversarial security tests**) covering OpenZeppelin `AccessControl` RBAC, 1-character QR payload tamper rejection, expiry invalidation, unauthorized revoker blocking, and cascading issuer revocation.

| Smart Contract Operation | Gas Used | Est. Cost (Polygon PoS) | On-Chain PII |
| :--- | :---: | :---: | :---: |
| `SafeStayRegistry` Deploy | 900,791 | One-time | 0 bytes |
| `registerIssuer()` | 97,382 | ₹0.2112 | Institutional label only |
| **`anchorCredential()` (SafeStay Hash)** | **95,373** | **₹0.2069 / tourist** | **0 bytes (DPDP-safe)** |
| `anchorRawRecord()` (Naive Raw PII) | 368,508 | ₹0.7993 / tourist | ~295 bytes exposed |
| `verify()` (Read / View) | 0 (off-chain RPC) | **₹0.00** | Read-only |
| `revokeCredential()` | 52,982 | ₹0.1149 | 0 bytes |
| `revokeIssuer()` | 30,851 | ₹0.0669 | 0 bytes |

* **Gas Saved per Tourist:** **273,135 gas (`74.12%` reduction)** compared to naive on-chain PII storage
* **Cost at Scale (10,000 Tourists):** **₹2,069** (SafeStay Zero-PII) vs. **₹7,993** (Naive Raw PII)

Reproduce locally via `cd contracts && npx hardhat test && npx hardhat run scripts/benchmark_gas.js`:

![Smart Contract Gas Benchmark](docs/benchmarks/gas_benchmark.png)
## System Architecture & Sequence Diagrams

Full 4-tier architecture, privacy-preserving QR verification flow, and real-time AI anomaly/E-FIR sequence diagrams are available in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (natively rendered with Mermaid on GitHub).

## Live Smart Contract Deployment (Ethereum Sepolia Testnet)

| Parameter | Value |
| :--- | :--- |
| **Contract** | `SafeStayRegistry.sol` |
| **Network** | Ethereum Sepolia (`Chain ID: 11155111`) |
| **Contract Address** | `0x0f48D66169aBcD84D9E14189D1AD954437601B03` |
| **Transaction Hash** | `0xc94cc82560e8e92989de96f8713c96ffebdd0893154c77594a6514ab6ee7bec6` |
| **Gas Used** | `6,192,805` |
| **Block Explorer** | [View on Sepolia Etherscan](https://sepolia.etherscan.io/address/0x0f48D66169aBcD84D9E14189D1AD954437601B03) |