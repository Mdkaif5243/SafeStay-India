import { createContext, useContext, useState } from "react";

const TRANSLATIONS = {
  en: {
    brandName: "SafeStay India",
    brandTagline: "Zero-PII Blockchain & AI Tourist Safety Grid",
    navGov: "Issuer Portal",
    navTourist: "Tourist App",
    navPolice: "Police Command",
    logout: "Logout",
    loginTitle: "Authorized Portal Sign-In",
    loginSubtitle:
      "Role-based access for FRRO India, Verified Hotels, Tourist Police, and Visitors.",
    emailLabel: "Official Email or Badge ID",
    passwordLabel: "Password",
    signInBtn: "Sign In Securely",
    quickDemoTitle: "Quick Demo Fill (Viva Shortcuts)",
    govTitle: "FRRO / Verified Hotel Tourist Onboarding",
    govSubtitle:
      "Encrypt PII with AES-256-GCM off-chain and anchor only the keccak256 credential hash on EVM.",
    fillSampleBtn: "Fill Sample Tourist",
    anchorBtn: "Issue & Anchor on Blockchain",
    anchoringBtn: "Anchoring to Hardhat EVM...",
    receiptTitle: "On-Chain Anchoring Receipt",
    touristTitle: "Tourist Digital Safety Companion",
    touristSubtitle:
      "Dynamic 30s signed QR pass, AI trajectory risk score, and instant emergency dispatch.",
    qrCardTitle: "Verifiable Digital Tourist ID",
    qrRefreshIn: "Next signature rotation in",
    copyQrBtn: "Copy Live QR JSON",
    tamperedQrBtn: "Generate Tampered QR JSON",
    safetyScoreTitle: "AI Safety Score",
    whyScoreBtn: "Why this score?",
    softCheckinBanner:
      "Unusual route or movement detected. Please confirm you are safe.",
    imSafeBtn: "I'm Safe",
    needHelpBtn: "Need Help",
    dpdpConsentTitle: "Live Location Tracking Opt-In (DPDP Act 2023)",
    dpdpConsentDesc:
      "Off by default. Pings auto-expire after 7 days via MongoDB TTL.",
    simulatorTitle: "Classroom GPS Simulator (Viva Demo)",
    simNormal: "Walk Normal (Shillong)",
    simDeviate: "Deviate >500m Off Route",
    simNight: "Simulate Night Inactivity (25m)",
    simRiskZone: "Enter High-Risk Zone",
    sosHoldTitle: "Emergency SOS Dispatch",
    sosHoldLabel: "HOLD 3s FOR SOS",
    sosHoldHint: "Press and hold for 3 full seconds to alert Tourist Police.",
    sosActiveBanner: "ACTIVE SOS ALERT BROADCASTED TO POLICE COMMAND",
    cancelSosBtn: "Cancel False Alarm",
    captchaModalTitle: "Verify Human to Cancel SOS",
    captchaSubmitBtn: "Verify & Cancel SOS",
    policePlaceholderTitle: "Authority Command Center — Phase 4B",
    policeTitle: "Tourist Police Authority Command Center",
    policeSubtitle:
      "Real-time Socket.IO telemetry, GeoJSON risk heatmap, 6-step QR verification, and E-FIR dispatch.",
    activeAlertsBadge: "ACTIVE ALERTS",
    toggleHeatmap: "Density Heatmap",
    tacticalMapTitle: "Tactical Corridor & Tourist Density Map",
    incidentQueueTitle: "Live SOS & Anomaly Response Queue",
    locateOnMapBtn: "Locate on Map",
    downloadEfirBtn: "Download E-FIR PDF",
    markResolvedBtn: "Mark Resolved",
    scannerTitle: "6-Step Cryptographic QR Verifier",
    tabPasteJson: "Paste QR JSON",
    tabCamera: "Live Camera",
    verifyQrBtn: "Verify Cryptographic QR",
    verdictVerified: "VERIFIED DIGITAL CREDENTIAL",
    verdictRejected: "FRAUD / VERIFICATION REJECTED",
    auditLogTitle: "Scan Audit Log",
    tabHotelCheckin: "Tourist Check-In",
    tabHotelVerify: "Verify Guest QR (Hotel View)",
  },
  hi: {
    brandName: "सेफस्टे इंडिया",
    brandTagline: "जीरो-PII ब्लॉकचेन और AI पर्यटक सुरक्षा नेटवर्क",
    navGov: "जारीकर्ता पोर्टल",
    navTourist: "पर्यटक ऐप",
    navPolice: "पुलिस कमांड",
    logout: "लॉगआउट",
    loginTitle: "अधिकृत पोर्टल लॉगिन",
    loginSubtitle:
      "FRRO इंडिया, सत्यापित होटल, पर्यटक पुलिस और यात्रियों के लिए सुरक्षित प्रवेश।",
    emailLabel: "आधिकारिक ईमेल या बैज आईडी",
    passwordLabel: "पासवर्ड",
    signInBtn: "सुरक्षित लॉगिन करें",
    quickDemoTitle: "त्वरित डेमो लॉगिन (वाइवा शॉर्टकट)",
    govTitle: "FRRO / सत्यापित होटल पर्यटक पंजीकरण",
    govSubtitle:
      "PII को ऑफ-चेन AES-256-GCM से एन्क्रिप्ट करें और केवल keccak256 हैश ब्लॉकचेन पर सेव करें।",
    fillSampleBtn: "नमूना डेटा भरें",
    anchorBtn: "जारी करें और ब्लॉकचेन पर एंकर करें",
    anchoringBtn: "हार्डहैट EVM पर एंकर हो रहा है...",
    receiptTitle: "ऑन-चेन एंकरिंग रसीद",
    touristTitle: "पर्यटक डिजिटल सुरक्षा साथी",
    touristSubtitle:
      "30-सेकंड रोटेटिंग हस्ताक्षरित QR पास, AI सुरक्षा स्कोर और त्वरित आपातकालीन SOS।",
    qrCardTitle: "सत्यापित डिजिटल पर्यटक आईडी",
    qrRefreshIn: "अगला QR रोटेशन",
    copyQrBtn: "लाइव QR JSON कॉपी करें",
    tamperedQrBtn: "छेड़छाड़ वाला QR JSON बनाएं",
    safetyScoreTitle: "AI सुरक्षा स्कोर",
    whyScoreBtn: "यह स्कोर क्यों?",
    softCheckinBanner:
      "असामान्य मार्ग या गतिविधि पाई गई। कृपया पुष्टि करें कि आप सुरक्षित हैं।",
    imSafeBtn: "मैं सुरक्षित हूँ",
    needHelpBtn: "मदद चाहिए",
    dpdpConsentTitle: "लाइव लोकेशन ट्रैकिंग सहमति (DPDP अधिनियम 2023)",
    dpdpConsentDesc:
      "डिफ़ॉल्ट रूप से बंद। डेटा 7 दिनों में स्वतः समाप्त हो जाता है।",
    simulatorTitle: "क्लासरूम GPS सिम्युलेटर (वाइवा डेमो)",
    simNormal: "सामान्य पैदल चलें (शिलांग)",
    simDeviate: "मार्ग से >500m भटकें",
    simNight: "रात्रि निष्क्रियता (25m)",
    simRiskZone: "उच्च जोखिम क्षेत्र में प्रवेश",
    sosHoldTitle: "आपातकालीन SOS अलर्ट",
    sosHoldLabel: "SOS के लिए 3s दबाएं",
    sosHoldHint: "पर्यटक पुलिस को सूचित करने के लिए 3 सेकंड दबाए रखें।",
    sosActiveBanner: "सक्रिय SOS अलर्ट पुलिस कमांड को भेजा गया",
    cancelSosBtn: "गलत अलार्म रद्द करें",
    captchaModalTitle: "SOS रद्द करने के लिए मानव सत्यापन",
    captchaSubmitBtn: "सत्यापित करें और रद्द करें",
    policePlaceholderTitle: "अधिकारी कमांड सेंटर — चरण 4B",
    policeTitle: "पर्यटक पुलिस कमांड सेंटर",
    policeSubtitle:
      "रीयल-टाइम Socket.IO टेलीमेट्री, हीटमैप, 6-चरणीय QR सत्यापन और त्वरित E-FIR डाउनलोड।",
    activeAlertsBadge: "सक्रिय अलर्ट",
    toggleHeatmap: "डेंसिटी हीटमैप",
    tacticalMapTitle: "सामरिक कॉरिडोर और पर्यटक घनत्व मानचित्र",
    incidentQueueTitle: "लाइव SOS और विसंगति प्रतिक्रिया कतार",
    locateOnMapBtn: "मानचित्र पर देखें",
    downloadEfirBtn: "E-FIR PDF डाउनलोड करें",
    markResolvedBtn: "सुलझा हुआ चिह्नित करें",
    scannerTitle: "6-चरणीय क्रिप्टोग्राफ़िक QR सत्यापनकर्ता",
    tabPasteJson: "QR JSON पेस्ट करें",
    tabCamera: "लाइव कैमरा",
    verifyQrBtn: "QR सत्यापित करें",
    verdictVerified: "सत्यापित डिजिटल पहचान पत्र",
    verdictRejected: "धोखाधड़ी / सत्यापन अस्वीकृत",
    auditLogTitle: "स्कैन ऑडिट लॉग",
    tabHotelCheckin: "पर्यटक चेक-इन",
    tabHotelVerify: "अतिथि QR सत्यापित करें (होटल व्यू)",
  },
};

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(
    () => localStorage.getItem("safestay_lang") || "en"
  );

  const toggleLanguage = () => {
    const next = lang === "en" ? "hi" : "en";
    setLang(next);
    localStorage.setItem("safestay_lang", next);
  };

  const t = (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside LanguageProvider");
  return ctx;
}
