const PDFDocument = require("pdfkit");
const config = require("../config/env");

function generateEfirPdf(incident, decryptedIdentity = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: "A4", margin: 50 });
      const chunks = [];

      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const touristName =
        decryptedIdentity.name || incident.touristDetails?.name || "Verified Tourist";
      const nationality =
        decryptedIdentity.nationality || incident.touristDetails?.nationality || "N/A";
      const passportOrId = decryptedIdentity.passportOrId || "Encrypted / On File";
      const emergencyContact =
        decryptedIdentity.emergencyContact ||
        incident.touristDetails?.emergencyContact ||
        "N/A";
      const credentialId =
        incident.touristDetails?.credentialId || decryptedIdentity.credentialId || "N/A";
      const txHash = incident.touristDetails?.txHash || "N/A";
      const credentialHash = incident.touristDetails?.credentialHash || "N/A";

      // Header Banner
      doc
        .rect(50, 45, 495, 62)
        .fill("#0f172a");

      doc
        .fillColor("#ffffff")
        .fontSize(17)
        .font("Helvetica-Bold")
        .text("SAFESTAY INDIA — PROVISIONAL E-FIR DOSSIER", 65, 58);

      doc
        .fillColor("#cbd5e1")
        .fontSize(9.5)
        .font("Helvetica")
        .text(
          "Automated Tourist Safety & Blockchain Identity Incident Report (Under Police Verification)",
          65,
          82
        );

      doc.moveDown(2.5);
      doc.fillColor("#0f172a");

      // Section Helper
      const drawSection = (title, rows) => {
        doc
          .fontSize(12)
          .font("Helvetica-Bold")
          .fillColor("#1e3a8a")
          .text(title, 50, doc.y);
        doc
          .moveTo(50, doc.y + 2)
          .lineTo(545, doc.y + 2)
          .strokeColor("#cbd5e1")
          .stroke();
        doc.moveDown(0.5);

        for (const [label, value] of rows) {
          const y = doc.y;
          doc
            .fontSize(10)
            .font("Helvetica-Bold")
            .fillColor("#334155")
            .text(`${label}:`, 50, y, { width: 165 });
          doc
            .fontSize(10)
            .font("Helvetica")
            .fillColor("#0f172a")
            .text(String(value ?? "N/A"), 220, y, { width: 325 });
          doc.moveDown(0.45);
        }
        doc.moveDown(0.6);
      };

      const createdAtIso = incident.createdAt
        ? new Date(incident.createdAt).toISOString()
        : new Date().toISOString();

      drawSection("1. Incident Summary", [
        ["Incident ID", incident.incidentId],
        ["Alert Type", incident.type],
        ["Current Status", incident.status],
        ["Reported Timestamp (UTC)", createdAtIso],
        ["AI / Risk Safety Score", incident.safetyScore !== undefined ? `${incident.safetyScore} / 100` : "N/A"],
        ["Remarks / Notes", incident.notes || "Triggered via SafeStay Tourist Safety Network"],
      ]);

      drawSection("2. Verified Tourist Identity", [
        ["Tourist Full Name", touristName],
        ["Credential ID", credentialId],
        ["Nationality", nationality],
        ["Passport / Govt ID", passportOrId],
        ["Emergency Contact", emergencyContact],
      ]);

      const lat = incident.coordinates?.lat ?? "N/A";
      const lng = incident.coordinates?.lng ?? "N/A";
      drawSection("3. Geospatial Telemetry", [
        ["Last Known Latitude", lat],
        ["Last Known Longitude", lng],
        ["Map Reference", lat !== "N/A" ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}` : "N/A"],
      ]);

      drawSection("4. Blockchain & Cryptographic Proof", [
        ["Registry Contract", config.contract.address],
        ["Network / Chain ID", `${config.contract.network} (${config.contract.chainId})`],
        ["Credential Hash (keccak256)", credentialHash],
        ["Anchor TxHash", txHash],
        ["Issuing Authority", incident.touristDetails?.issuerName || "Verified Issuer"],
      ]);

      doc.moveDown(1);
      doc
        .fontSize(9)
        .font("Helvetica-Oblique")
        .fillColor("#64748b")
        .text(
          "Disclaimer: This provisional E-FIR is auto-generated from AES-256-GCM encrypted KYC records anchored on the SafeStay EVM Registry. Official FIR registration requires Station House Officer (SHO) counter-signature.",
          50,
          doc.y,
          { width: 495 }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateEfirPdf };
