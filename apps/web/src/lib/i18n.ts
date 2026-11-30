import type { UiLanguage } from '@torus/shared';

export interface AppShellCopy {
  translateTitle: string;
  chooseLanguage: string;
  brandSubtitleDefault: string;
  byTorus: string;
  sectionWorkspace: string;
  sectionErp: string;
  sectionSupply: string;
  sectionInstalled: string;
  navOverview: string;
  navAssistant: string;
  navInventory: string;
  navCrm: string;
  navSales: string;
  navInvoicing: string;
  navTransactions: string;
  navBillScanner: string;
  navSuppliers: string;
  navMcpTopology: string;
  navMarketplace: string;
  installApp: string;
  installedApp: string;
  themeLabel: string;
  themeLight: string;
  themeDark: string;
  mcpTrace: string;
  mcpTraceShort: string;
  mcpTopologyShort: string;
  liveSync: string;
  synced: string;
  connecting: string;
  settings: string;
  settingsAi: string;
  scan: string;
  askTorus: string;
  askTorusPlaceholder: string;
  voiceListening: string;
  voiceTranscribing: string;
}

export const APP_SHELL_COPY: Record<UiLanguage, AppShellCopy> = {
  en: {
    translateTitle: 'Translate',
    chooseLanguage: 'Language',
    brandSubtitleDefault: 'Store OS',
    byTorus: 'by Torus',
    sectionWorkspace: 'Workspace',
    sectionErp: 'Commerce & ERP',
    sectionSupply: 'Supply & System',
    sectionInstalled: 'Installed',
    navOverview: 'Overview',
    navAssistant: 'Assistant',
    navInventory: 'Inventory',
    navCrm: 'CRM & Customers',
    navSales: 'Sales Orders',
    navInvoicing: 'Invoicing',
    navTransactions: 'Transactions',
    navBillScanner: 'Bill Scanner',
    navSuppliers: 'Suppliers',
    navMcpTopology: 'MCP Topology',
    navMarketplace: 'Marketplace',
    installApp: 'Install App',
    installedApp: 'App Ready',
    themeLabel: 'Theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    mcpTrace: 'MCP Trace',
    mcpTraceShort: 'Trace',
    mcpTopologyShort: 'Topology',
    liveSync: 'Live multi-device sync',
    synced: 'Synced',
    connecting: 'Connecting',
    settings: 'Settings',
    settingsAi: 'Settings · AI',
    scan: 'Scan',
    askTorus: 'Ask Torus',
    askTorusPlaceholder: 'Ask Torus anything — bill, khata, stock, or restock…',
    voiceListening: 'Listening…',
    voiceTranscribing: 'Transcribing…',
  },
  hi: {
    translateTitle: 'अनुवाद',
    chooseLanguage: 'भाषा चुनें',
    brandSubtitleDefault: 'स्टोर OS',
    byTorus: 'Torus द्वारा',
    sectionWorkspace: 'वर्कस्पेस',
    sectionErp: 'कॉमर्स और ERP',
    sectionSupply: 'सप्लाई और सिस्टम',
    sectionInstalled: 'इंस्टॉल किए गए',
    navOverview: 'अवलोकन',
    navAssistant: 'असिस्टेंट',
    navInventory: 'इन्वेंटरी',
    navCrm: 'ग्राहक और खाता',
    navSales: 'सेल्स ऑर्डर',
    navInvoicing: 'इनवॉइसिंग',
    navTransactions: 'लेन-देन',
    navBillScanner: 'बिल स्कैनर',
    navSuppliers: 'सप्लायर',
    navMcpTopology: 'MCP टोपोलॉजी',
    navMarketplace: 'मार्केटप्लेस',
    installApp: 'ऐप इंस्टॉल करें',
    installedApp: 'ऐप तैयार',
    themeLabel: 'थीम',
    themeLight: 'लाइट',
    themeDark: 'डार्क',
    mcpTrace: 'MCP ट्रेस',
    mcpTraceShort: 'ट्रेस',
    mcpTopologyShort: 'टोपोलॉजी',
    liveSync: 'लाइव मल्टी-डिवाइस सिंक',
    synced: 'सिंक हुआ',
    connecting: 'कनेक्ट हो रहा है',
    settings: 'सेटिंग्स',
    settingsAi: 'सेटिंग्स · AI',
    scan: 'स्कैन',
    askTorus: 'Torus से पूछें',
    askTorusPlaceholder: 'Torus से कुछ भी पूछें — बिल, खाता, स्टॉक या रीस्टॉक…',
    voiceListening: 'सुन रहे हैं…',
    voiceTranscribing: 'लिखा जा रहा है…',
  },
  mr: {
    translateTitle: 'भाषांतर',
    chooseLanguage: 'भाषा निवडा',
    brandSubtitleDefault: 'स्टोअर OS',
    byTorus: 'Torus द्वारे',
    sectionWorkspace: 'वर्कस्पेस',
    sectionErp: 'कॉमर्स आणि ERP',
    sectionSupply: 'पुरवठा आणि सिस्टीम',
    sectionInstalled: 'इंस्टॉल केलेले',
    navOverview: 'आढावा',
    navAssistant: 'असिस्टंट',
    navInventory: 'इन्व्हेंटरी',
    navCrm: 'ग्राहक आणि खाते',
    navSales: 'विक्री ऑर्डर्स',
    navInvoicing: 'इनव्हॉइसिंग',
    navTransactions: 'व्यवहार',
    navBillScanner: 'बिल स्कॅनर',
    navSuppliers: 'पुरवठादार',
    navMcpTopology: 'MCP टोपोलॉजी',
    navMarketplace: 'मार्केटप्लेस',
    installApp: 'अ‍ॅप इंस्टॉल करा',
    installedApp: 'अ‍ॅप तयार',
    themeLabel: 'थीम',
    themeLight: 'लाइट',
    themeDark: 'डार्क',
    mcpTrace: 'MCP ट्रेस',
    mcpTraceShort: 'ट्रेस',
    mcpTopologyShort: 'टोपोलॉजी',
    liveSync: 'लाइव्ह मल्टी-डिव्हाइस सिंक',
    synced: 'सिंक झाले',
    connecting: 'जोडत आहे',
    settings: 'सेटिंग्ज',
    settingsAi: 'सेटिंग्ज · AI',
    scan: 'स्कॅन',
    askTorus: 'Torus ला विचारा',
    askTorusPlaceholder: 'Torus ला काहीही विचारा — बिल, खाते, स्टॉक किंवा रीस्टॉक…',
    voiceListening: 'ऐकत आहे…',
    voiceTranscribing: 'लिहून घेत आहे…',
  },
};

/**
 * Comprehensive whole-app UI phrase dictionary for native Hindi and Marathi
 * translation across all pages, cards, tables, modals, forms, and buttons.
 * Product names, customer names, SKU codes, and numbers remain untouched.
 */
export const UI_PHRASE_MAP: Record<string, { hi: string; mr: string }> = {
  // === Navigation, Chrome & Common Actions ===
  Overview: { hi: 'अवलोकन', mr: 'आढावा' },
  Dashboard: { hi: 'डैशबोर्ड', mr: 'डॅशबोर्ड' },
  Assistant: { hi: 'असिस्टेंट', mr: 'असिस्टंट' },
  Inventory: { hi: 'इन्वेंटरी', mr: 'इन्व्हेंटरी' },
  'CRM & Customers': { hi: 'ग्राहक और खाता', mr: 'ग्राहक आणि खाते' },
  'Sales Orders': { hi: 'सेल्स ऑर्डर', mr: 'विक्री ऑर्डर्स' },
  Invoicing: { hi: 'इनवॉइसिंग', mr: 'इनव्हॉइसिंग' },
  Transactions: { hi: 'लेन-देन', mr: 'व्यवहार' },
  'Bill Scanner': { hi: 'बिल स्कैनर', mr: 'बिल स्कॅनर' },
  Suppliers: { hi: 'सप्लायर', mr: 'पुरवठादार' },
  'MCP Topology': { hi: 'MCP टोपोलॉजी', mr: 'MCP टोपोलॉजी' },
  Marketplace: { hi: 'मार्केटप्लेस', mr: 'मार्केटप्लेस' },
  Settings: { hi: 'सेटिंग्स', mr: 'सेटिंग्ज' },
  Light: { hi: 'लाइट', mr: 'लाइट' },
  Dark: { hi: 'डार्क', mr: 'डार्क' },
  Add: { hi: 'जोड़ें', mr: 'जोडा' },
  Added: { hi: 'जोड़ा गया', mr: 'जोडले' },
  Apply: { hi: 'लागू करें', mr: 'लागू करा' },
  Cancel: { hi: 'रद्द करें', mr: 'रद्द करा' },
  Clear: { hi: 'साफ़ करें', mr: 'साफ करा' },
  Close: { hi: 'बंद करें', mr: 'बंद करा' },
  'Close navigation': { hi: 'नेविगेशन बंद करें', mr: 'नेव्हिगेशन बंद करा' },
  'Close email dialog': { hi: 'ईमेल विंडो बंद करें', mr: 'ईमेल विंडो बंद करा' },
  Copy: { hi: 'कॉपी करें', mr: 'कॉपी करा' },
  Copied: { hi: 'कॉपी हुआ', mr: 'कॉपी झाले' },
  'Copy Order': { hi: 'ऑर्डर कॉपी करें', mr: 'ऑर्डर कॉपी करा' },
  Delete: { hi: 'हटाएँ', mr: 'हटवा' },
  Details: { hi: 'विवरण', mr: 'तपशील' },
  Dismiss: { hi: 'खारिज करें', mr: 'दुर्लक्ष करा' },
  Done: { hi: 'पूर्ण', mr: 'पूर्ण झाले' },
  Edit: { hi: 'बदलें', mr: 'संपादित करा' },
  Open: { hi: 'खोलें', mr: 'उघडा' },
  Print: { hi: 'प्रिंट', mr: 'प्रिंट' },
  'Print / Save PDF': { hi: 'प्रिंट / PDF सहेजें', mr: 'प्रिंट / PDF जतन करा' },
  Refresh: { hi: 'रीफ्रेश', mr: 'रीफ्रेश' },
  Remove: { hi: 'हटाएँ', mr: 'काढा' },
  'Remove item': { hi: 'आइटम हटाएँ', mr: 'वस्तू काढा' },
  Reset: { hi: 'रीसेट', mr: 'रीसेट' },
  Save: { hi: 'सहेजें', mr: 'जतन करा' },
  'Save Changes': { hi: 'बदलाव सहेजें', mr: 'बदल जतन करा' },
  Search: { hi: 'खोजें', mr: 'शोधा' },
  Selected: { hi: 'चयनित', mr: 'निवडलेले' },
  Send: { hi: 'भेजें', mr: 'पाठवा' },
  'Send Email': { hi: 'ईमेल भेजें', mr: 'ईमेल पाठवा' },
  'Sending...': { hi: 'भेजा जा रहा है...', mr: 'पाठवत आहे...' },
  Share: { hi: 'शेयर करें', mr: 'शेअर करा' },
  Skip: { hi: 'छोड़ें', mr: 'वगळा' },
  Undo: { hi: 'पूर्ववत करें', mr: 'पूर्ववत करा' },
  'Undo Last': { hi: 'अंतिम प्रविष्टि पूर्ववत करें', mr: 'शेवटचा व्यवहार रद्द करा' },
  'Undo Last Entry': { hi: 'अंतिम प्रविष्टि पूर्ववत करें', mr: 'शेवटची नोंद पूर्ववत करा' },
  'Undo / Remove': { hi: 'पूर्ववत करें / हटाएँ', mr: 'पूर्ववत करा / काढा' },
  'Undo / Revert': { hi: 'पूर्ववत करें', mr: 'पूर्ववत करा' },
  'Undo bill': { hi: 'बिल पूर्ववत करें', mr: 'बिल पूर्ववत करा' },
  'Undo entry': { hi: 'प्रविष्टि पूर्ववत करें', mr: 'नोंद पूर्ववत करा' },
  View: { hi: 'देखें', mr: 'पहा' },
  'View all': { hi: 'सभी देखें', mr: 'सर्व पहा' },
  'View All': { hi: 'सभी देखें', mr: 'सर्व पहा' },
  'View →': { hi: 'देखें →', mr: 'पहा →' },
  'Got it': { hi: 'समझ गया', mr: 'समजले' },
  'Not now': { hi: 'अभी नहीं', mr: 'आत्ता नाही' },
  Language: { hi: 'भाषा', mr: 'भाषा' },
  'Theme mode': { hi: 'थीम मोड', mr: 'थीम मोड' },
  'Toggle theme': { hi: 'थीम बदलें', mr: 'थीम बदला' },
  'Open menu': { hi: 'मेनू खोलें', mr: 'मेनू उघडा' },
  'Open live activity trace': { hi: 'लाइव गतिविधि ट्रेस खोलें', mr: 'लाइव्ह क्रियाकलाप ट्रेस उघडा' },
  'Live Activity Trace': { hi: 'लाइव गतिविधि ट्रेस', mr: 'लाइव्ह क्रियाकलाप ट्रेस' },
  'Install App': { hi: 'ऐप इंस्टॉल करें', mr: 'अ‍ॅप इंस्टॉल करा' },
  'Install app': { hi: 'ऐप इंस्टॉल करें', mr: 'अ‍ॅप इंस्टॉल करा' },
  'Install PWA': { hi: 'PWA इंस्टॉल करें', mr: 'PWA इंस्टॉल करा' },
  'Add to Home Screen': { hi: 'होम स्क्रीन पर जोड़ें', mr: 'होम स्क्रीनवर जोडा' },
  'Add to Sidebar': { hi: 'साइडबार में जोड़ें', mr: 'साइडबारमध्ये जोडा' },
  'Progressive Web App (PWA)': { hi: 'प्रोग्रेसिव वेब ऐप (PWA)', mr: 'प्रोग्रेसिव्ह वेब अ‍ॅप (PWA)' },
  'Progressive Web App · Desktop & Mobile': {
    hi: 'प्रोग्रेसिव वेब ऐप · डेस्कटॉप और मोबाइल',
    mr: 'प्रोग्रेसिव्ह वेब अ‍ॅप · डेस्कटॉप आणि मोबाइल',
  },
  'Live multi-device sync': { hi: 'लाइव मल्टी-डिवाइस सिंक', mr: 'लाइव्ह मल्टी-डिव्हाइस सिंक' },
  'Loading dashboard': { hi: 'डैशबोर्ड लोड हो रहा है', mr: 'डॅशबोर्ड लोड होत आहे' },
  'Loading store data': { hi: 'स्टोर डेटा लोड हो रहा है', mr: 'स्टोअर डेटा लोड होत आहे' },
  'Loading feed…': { hi: 'फ़ीड लोड हो रही है…', mr: 'फीड लोड होत आहे…' },
  'Fresh Empty Store Ready': { hi: 'नया खाली स्टोर तैयार है', mr: 'नवीन रिकामे स्टोअर तयार आहे' },
  'Load Demo Data': { hi: 'डेमो डेटा लोड करें', mr: 'डेमो डेटा लोड करा' },
  'Log First Sale': { hi: 'पहली बिक्री दर्ज करें', mr: 'पहिली विक्री नोंदवा' },
  'Scan First Bill': { hi: 'पहला बिल स्कैन करें', mr: 'पहिले बिल स्कॅन करा' },
  'Your database is clean. Record your first sale via voice, barcode scanner, or invoice — or load rich showcase data from Settings.': {
    hi: 'आपका डेटाबेस साफ़ है। वॉइस, बारकोड स्कैनर या इनवॉइस से पहली बिक्री दर्ज करें — या सेटिंग्स से डेमो डेटा लोड करें।',
    mr: 'तुमचा डेटाबेस रिकामा आहे. व्हॉइस, बारकोड स्कॅनर किंवा इनव्हॉइसद्वारे पहिली विक्री नोंदवा — किंवा सेटिंग्जमधून डेमो डेटा लोड करा.',
  },
  'Your database is clean. Add products manually, scan a wholesale bill with Camera OCR, or repopulate the 30-SKU showcase demo data using your Admin PIN.': {
    hi: 'आपका डेटाबेस साफ़ है। मैन्युअल रूप से उत्पाद जोड़ें, कैमरा OCR से बिल स्कैन करें, या एडमिन PIN से 30-SKU डेमो डेटा लोड करें।',
    mr: 'तुमचा डेटाबेस रिकामा आहे. स्वतः उत्पादने जोडा, कॅमेरा OCR ने बिल स्कॅन करा किंवा अ‍ॅडमिन PIN वापरून 30-SKU डेमो डेटा लोड करा.',
  },

  // === Generic Table Headers & Form Fields ===
  All: { hi: 'सभी', mr: 'सर्व' },
  Action: { hi: 'कार्रवाई', mr: 'कृती' },
  Actions: { hi: 'कार्रवाई', mr: 'कृती' },
  Address: { hi: 'पता', mr: 'पत्ता' },
  'Address / Landmark': { hi: 'पता / लैंडमार्क', mr: 'पत्ता / खूण' },
  Amount: { hi: 'राशि', mr: 'रक्कम' },
  Available: { hi: 'उपलब्ध', mr: 'उपलब्ध' },
  'Balance Due': { hi: 'बकाया राशि', mr: 'देय बाकी' },
  'Base Unit': { hi: 'मूल इकाई', mr: 'मूलभूत एकक' },
  Batches: { hi: 'बैच', mr: 'बॅचेस' },
  Category: { hi: 'श्रेणी', mr: 'श्रेणी' },
  'Category / Supplier': { hi: 'श्रेणी / सप्लायर', mr: 'श्रेणी / पुरवठादार' },
  'All Categories': { hi: 'सभी श्रेणियाँ', mr: 'सर्व श्रेण्या' },
  'All Customers': { hi: 'सभी ग्राहक', mr: 'सर्व ग्राहक' },
  'All Statuses': { hi: 'सभी स्थितियाँ', mr: 'सर्व स्थिती' },
  'Contact Number': { hi: 'संपर्क नंबर', mr: 'संपर्क क्रमांक' },
  'Contact Person': { hi: 'संपर्क व्यक्ति', mr: 'संपर्क व्यक्ती' },
  'Country code': { hi: 'देश कोड', mr: 'देश कोड' },
  'Cost (₹)': { hi: 'लागत (₹)', mr: 'किंमत (₹)' },
  'Cost / MRP': { hi: 'लागत / MRP', mr: 'खरेदी / MRP' },
  'Cost Price': { hi: 'लागत मूल्य', mr: 'खरेदी किंमत' },
  Current: { hi: 'वर्तमान', mr: 'सध्याचे' },
  'Current Stock': { hi: 'वर्तमान स्टॉक', mr: 'सध्याचा साठा' },
  Customer: { hi: 'ग्राहक', mr: 'ग्राहक' },
  'Customer & Items': { hi: 'ग्राहक और आइटम', mr: 'ग्राहक आणि वस्तू' },
  'Customer / Account': { hi: 'ग्राहक / खाता', mr: 'ग्राहक / खाते' },
  Customers: { hi: 'ग्राहक', mr: 'ग्राहक' },
  Date: { hi: 'तिथि', mr: 'तारीख' },
  Distributor: { hi: 'वितरक', mr: 'वितरक' },
  Due: { hi: 'बकाया', mr: 'बाकी' },
  'Due Date': { hi: 'देय तिथि', mr: 'देय तारीख' },
  Email: { hi: 'ईमेल', mr: 'ईमेल' },
  'Email ID': { hi: 'ईमेल आईडी', mr: 'ईमेल आयडी' },
  'Email Address (Optional)': { hi: 'ईमेल पता (वैकल्पिक)', mr: 'ईमेल पत्ता (ऐच्छिक)' },
  'Recipient Email': { hi: 'प्राप्तकर्ता ईमेल', mr: 'प्राप्तकर्त्याचा ईमेल' },
  'Full Name': { hi: 'पूरा नाम', mr: 'पूर्ण नाव' },
  GST: { hi: 'GST', mr: 'GST' },
  'GST Rate (%)': { hi: 'GST दर (%)', mr: 'GST दर (%)' },
  'GSTIN (Optional)': { hi: 'GSTIN (वैकल्पिक)', mr: 'GSTIN (ऐच्छिक)' },
  'Customer GSTIN (Optional)': { hi: 'ग्राहक GSTIN (वैकल्पिक)', mr: 'ग्राहक GSTIN (ऐच्छिक)' },
  HSN: { hi: 'HSN', mr: 'HSN' },
  'HSN Code': { hi: 'HSN कोड', mr: 'HSN कोड' },
  High: { hi: 'उच्च', mr: 'उच्च' },
  Medium: { hi: 'मध्यम', mr: 'मध्यम' },
  Low: { hi: 'कम', mr: 'कमी' },
  ID: { hi: 'आईडी', mr: 'आयडी' },
  Idle: { hi: 'निष्क्रिय', mr: 'निष्क्रिय' },
  'In Stock': { hi: 'स्टॉक में', mr: 'स्टॉकमध्ये' },
  'Item / Order': { hi: 'आइटम / ऑर्डर', mr: 'वस्तू / ऑर्डर' },
  'Line Items': { hi: 'आइटम सूची', mr: 'वस्तूंची यादी' },
  MRP: { hi: 'MRP', mr: 'MRP' },
  'MRP Incl. GST (₹)': { hi: 'MRP (GST सहित ₹)', mr: 'MRP (GST सह ₹)' },
  Notes: { hi: 'नोट्स', mr: 'टिपा' },
  'Delivery notes (optional)': { hi: 'डिलीवरी नोट्स (वैकल्पिक)', mr: 'डिलिव्हरी टिपा (ऐच्छिक)' },
  'Order Notes (Optional)': { hi: 'ऑर्डर नोट्स (वैकल्पिक)', mr: 'ऑर्डर टिपा (ऐच्छिक)' },
  Phone: { hi: 'फ़ोन', mr: 'फोन' },
  'Phone / WhatsApp': { hi: 'फ़ोन / WhatsApp', mr: 'फोन / WhatsApp' },
  'Phone Number': { hi: 'फ़ोन नंबर', mr: 'फोन नंबर' },
  Price: { hi: 'मूल्य', mr: 'किंमत' },
  Priority: { hi: 'प्राथमिकता', mr: 'प्राधान्य' },
  Product: { hi: 'उत्पाद', mr: 'उत्पादन' },
  'Product Name': { hi: 'उत्पाद का नाम', mr: 'उत्पादनाचे नाव' },
  Qty: { hi: 'मात्रा', mr: 'प्रमाण' },
  'Qty Delta': { hi: 'मात्रा परिवर्तन', mr: 'प्रमाण बदल' },
  'Qty Delta (+/-)': { hi: 'मात्रा परिवर्तन (+/-)', mr: 'प्रमाण बदल (+/-)' },
  Reason: { hi: 'कारण', mr: 'कारण' },
  Reference: { hi: 'संदर्भ', mr: 'संदर्भ' },
  Role: { hi: 'भूमिका', mr: 'भूमिका' },
  'Selling Price': { hi: 'विक्रय मूल्य', mr: 'विक्री किंमत' },
  Status: { hi: 'स्थिति', mr: 'स्थिती' },
  Stock: { hi: 'स्टॉक', mr: 'स्टॉक' },
  'Stock Level': { hi: 'स्टॉक स्तर', mr: 'स्टॉक पातळी' },
  Supplier: { hi: 'सप्लायर', mr: 'पुरवठादार' },
  Timestamp: { hi: 'समय', mr: 'वेळ' },
  Total: { hi: 'कुल', mr: 'एकूण' },
  Type: { hi: 'प्रकार', mr: 'प्रकार' },
  Unit: { hi: 'इकाई', mr: 'एकक' },
  When: { hi: 'कब', mr: 'कधी' },

  // === Dashboard / Overview ===
  'Store Overview': { hi: 'स्टोर अवलोकन', mr: 'स्टोअर आढावा' },
  "Here's your store overview": { hi: 'यहाँ आपके स्टोर का अवलोकन है', mr: 'येथे तुमच्या स्टोअरचा आढावा आहे' },
  'Live inventory batches, GST billing, and customer receivables synced in real time.': {
    hi: 'लाइव इन्वेंटरी बैच, GST बिलिंग और ग्राहक बकाया रियल-टाइम में सिंक हैं।',
    mr: 'लाइव्ह इन्व्हेंटरी बॅचेस, GST बिलिंग आणि ग्राहक येणेबाकी रिअल-टाइममध्ये सिंक आहेत.',
  },
  'Daily Revenue': { hi: 'दैनिक बिक्री', mr: 'दैनिक विक्री' },
  'Live Revenue': { hi: 'लाइव बिक्री', mr: 'लाइव्ह विक्री' },
  'Today Revenue': { hi: 'आज की बिक्री', mr: 'आजची विक्री' },
  "Today's Sales": { hi: 'आज की बिक्री', mr: 'आजची विक्री' },
  'Total Revenue': { hi: 'कुल बिक्री', mr: 'एकूण विक्री' },
  Revenue: { hi: 'बिक्री आय', mr: 'महसूल' },
  'Khata Receivables': { hi: 'खाता बकाया', mr: 'खाते येणेबाकी' },
  'Khata Outstanding': { hi: 'खाता बकाया', mr: 'खाते येणेबाकी' },
  Receivables: { hi: 'बकाया राशि', mr: 'येणेबाकी' },
  'Stock Value (Cost)': { hi: 'स्टॉक मूल्य (लागत)', mr: 'स्टॉक मूल्य (खरेदी)' },
  'Retail Value (MRP)': { hi: 'खुदरा मूल्य (MRP)', mr: 'किरकोळ मूल्य (MRP)' },
  'Total Products': { hi: 'कुल उत्पाद', mr: 'एकूण उत्पादने' },
  'Needs Attention': { hi: 'ध्यान आवश्यक', mr: 'लक्ष आवश्यक' },
  'Priority Watchlist': { hi: 'प्राथमिकता सूची', mr: 'प्राधान्य यादी' },
  'Low Stock': { hi: 'कम स्टॉक', mr: 'कमी स्टॉक' },
  'Low Stock Alerts': { hi: 'कम स्टॉक अलर्ट', mr: 'कमी स्टॉक सूचना' },
  'Expiring Soon': { hi: 'जल्द एक्सपायर होने वाले', mr: 'लवकरच एक्सपायर होणारे' },
  'Expiring Tomorrow': { hi: 'कल एक्सपायर होने वाले', mr: 'उद्या एक्सपायर होणारे' },
  'Healthy Stock': { hi: 'पर्याप्त स्टॉक', mr: 'पुरेसा स्टॉक' },
  'Dead Stock': { hi: 'धीमा स्टॉक', mr: 'मंद स्टॉक' },
  'Dead Stock (30d+)': { hi: 'धीमा स्टॉक (30+ दिन)', mr: 'मंद स्टॉक (30+ दिवस)' },
  'Slow / Idle': { hi: 'धीमा / निष्क्रिय', mr: 'मंद / निष्क्रिय' },
  'Sales Activity': { hi: 'बिक्री गतिविधि', mr: 'विक्री क्रियाकलाप' },
  'Order Trend': { hi: 'ऑर्डर रुझान', mr: 'ऑर्डर कल' },
  'Order Volume': { hi: 'ऑर्डर संख्या', mr: 'ऑर्डर प्रमाण' },
  'Orders / Bills': { hi: 'ऑर्डर / बिल', mr: 'ऑर्डर्स / बिले' },
  '100% live aggregation from your database sales, confirmed orders & GST invoices.': {
    hi: 'आपके डेटाबेस की बिक्री, कन्फर्म ऑर्डर और GST इनवॉइस से 100% लाइव गणना।',
    mr: 'तुमच्या डेटाबेसमधील विक्री, कन्फर्म ऑर्डर्स आणि GST इनव्हॉइसमधून 100% लाइव्ह गणना.',
  },
  'Inventory Status': { hi: 'इन्वेंटरी स्थिति', mr: 'इन्व्हेंटरी स्थिती' },
  'Inventory by Status': { hi: 'स्थिति के अनुसार इन्वेंटरी', mr: 'स्थितीनुसार इन्व्हेंटरी' },
  'Inventory Health': { hi: 'इन्वेंटरी स्वास्थ्य', mr: 'इन्व्हेंटरी स्थिती' },
  'Live breakdown across all tracked SKUs & batches.': {
    hi: 'सभी ट्रैक किए गए उत्पादों और बैच का लाइव विवरण।',
    mr: 'सर्व ट्रॅक केलेल्या उत्पादनांचा आणि बॅचेसचा लाइव्ह तपशील.',
  },
  'Batch & Order Timeline': { hi: 'बैच और ऑर्डर टाइमलाइन', mr: 'बॅच आणि ऑर्डर टाइमलाइन' },
  'Track FEFO batch sell-through and active customer orders.': {
    hi: 'FEFO बैच बिक्री और सक्रिय ग्राहक ऑर्डर ट्रैक करें।',
    mr: 'FEFO बॅच विक्री आणि सक्रिय ग्राहक ऑर्डर्स ट्रॅक करा.',
  },
  'All batches are fresh and no pending orders.': {
    hi: 'सभी बैच ताज़ा हैं और कोई लंबित ऑर्डर नहीं है।',
    mr: 'सर्व बॅचेस ताजे आहेत आणि कोणतेही प्रलंबित ऑर्डर्स नाहीत.',
  },
  'No expiring or low-stock alerts right now.': {
    hi: 'अभी कोई एक्सपायरिंग या कम स्टॉक अलर्ट नहीं है।',
    mr: 'सध्या कोणतीही एक्सपायरी किंवा कमी स्टॉक सूचना नाही.',
  },
  'No sales yet. Tap Ask Torus below to log a voice sale.': {
    hi: 'अभी कोई बिक्री नहीं। वॉइस बिक्री दर्ज करने के लिए नीचे "Torus से पूछें" दबाएँ।',
    mr: 'अद्याप कोणतीही विक्री नाही. व्हॉइस विक्री नोंदवण्यासाठी खाली "Torus ला विचारा" दाबा.',
  },
  'Morning Briefing': { hi: 'सुबह की ब्रीफिंग', mr: 'सकाळची माहिती' },
  'Daily Briefing': { hi: 'दैनिक ब्रीफिंग', mr: 'दैनिक माहिती' },
  'Recent Activity': { hi: 'हाल की गतिविधि', mr: 'अलीकडील व्यवहार' },
  'Recent Transactions': { hi: 'हाल के लेन-देन', mr: 'अलीकडील व्यवहार' },
  'Quick Actions': { hi: 'त्वरित कार्य', mr: 'त्वरित कृती' },
  '7-Day Sales Activity': { hi: '7-दिन की बिक्री गतिविधि', mr: '7 दिवसांची विक्री' },
  'Last 7 Days': { hi: 'पिछले 7 दिन', mr: 'मागील 7 दिवस' },
  'Last 14 Days': { hi: 'पिछले 14 दिन', mr: 'मागील 14 दिवस' },
  'Last 14 days': { hi: 'पिछले 14 दिन', mr: 'मागील 14 दिवस' },
  'Last 7 days': { hi: 'पिछले 7 दिन', mr: 'मागील 7 दिवस' },
  'Chart range': { hi: 'चार्ट अवधि', mr: 'चार्ट कालावधी' },
  'Select 7 or 14 day range': { hi: '7 या 14 दिन की अवधि चुनें', mr: '7 किंवा 14 दिवसांचा कालावधी निवडा' },
  'Pick start day (next 7 days)': { hi: 'शुरुआती दिन चुनें (अगले 7 दिन)', mr: 'सुरुवातीचा दिवस निवडा (पुढील 7 दिवस)' },
  'Pick start day (next 14 days)': { hi: 'शुरुआती दिन चुनें (अगले 14 दिन)', mr: 'सुरुवातीचा दिवस निवडा (पुढील 14 दिवस)' },
  '14-day range highlighted': { hi: '14-दिन की अवधि हाइलाइट की गई', mr: '14-दिवसांचा कालावधी हायलाइट केला' },
  '7-day range highlighted': { hi: '7-दिन की अवधि हाइलाइट की गई', mr: '7-दिवसांचा कालावधी हायलाइट केला' },
  'Sales recorded': { hi: 'बिक्री दर्ज', mr: 'विक्री नोंदवली' },
  'Previous month': { hi: 'पिछला महीना', mr: 'मागील महिना' },
  'Next month': { hi: 'अगला महीना', mr: 'पुढील महिना' },
  'Next 7d': { hi: 'अगले 7 दिन', mr: 'पुढील 7 दिवस' },
  'Week 1': { hi: 'सप्ताह 1', mr: 'आठवडा 1' },
  'Inspect All Batches →': { hi: 'सभी बैच देखें →', mr: 'सर्व बॅचेस पहा →' },
  'Open Inventory →': { hi: 'इन्वेंटरी खोलें →', mr: 'इन्व्हेंटरी उघडा →' },
  'View Inventory →': { hi: 'इन्वेंटरी देखें →', mr: 'इन्व्हेंटरी पहा →' },
  'Open Customers →': { hi: 'ग्राहक खोलें →', mr: 'ग्राहक उघडा →' },
  'Open Customer →': { hi: 'ग्राहक खोलें →', mr: 'ग्राहक उघडा →' },
  'Scan a Supplier Bill →': { hi: 'सप्लायर बिल स्कैन करें →', mr: 'पुरवठादार बिल स्कॅन करा →' },
  'GST PDFs →': { hi: 'GST PDFs →', mr: 'GST PDFs →' },
  '← Marketplace': { hi: '← मार्केटप्लेस', mr: '← मार्केटप्लेस' },

  // === Inventory Page ===
  'Inventory & Batches': { hi: 'इन्वेंटरी और बैच', mr: 'इन्व्हेंटरी आणि बॅचेस' },
  'Inventory & FEFO Batches': { hi: 'इन्वेंटरी और FEFO बैच', mr: 'इन्व्हेंटरी आणि FEFO बॅचेस' },
  'Live Stock & Batches': { hi: 'लाइव स्टॉक और बैच', mr: 'लाइव्ह स्टॉक आणि बॅचेस' },
  'Live batch shelf-life tracking, stock receipts, and reorder thresholds': {
    hi: 'लाइव बैच शेल्फ-लाइफ़ ट्रैकिंग, स्टॉक रसीदें और रीऑर्डर सीमा',
    mr: 'लाइव्ह बॅच शेल्फ-लाइफ ट्रॅकिंग, स्टॉक पावत्या आणि रीऑर्डर मर्यादा',
  },
  'Add Product': { hi: 'नया उत्पाद जोड़ें', mr: 'नवीन उत्पादन जोडा' },
  'New Product': { hi: 'नया उत्पाद', mr: 'नवीन उत्पादन' },
  'New Inventory Product': { hi: 'नया इन्वेंटरी उत्पाद', mr: 'नवीन इन्व्हेंटरी उत्पादन' },
  'Edit Product': { hi: 'उत्पाद संपादित करें', mr: 'उत्पादन संपादित करा' },
  'Save Product': { hi: 'उत्पाद सहेजें', mr: 'उत्पादन जतन करा' },
  'All Products': { hi: 'सभी उत्पाद', mr: 'सर्व उत्पादने' },
  'Stock Moves': { hi: 'स्टॉक मूवमेंट', mr: 'स्टॉक हालचाली' },
  'Adjust Stock': { hi: 'स्टॉक समायोजित करें', mr: 'स्टॉक समायोजित करा' },
  'Adjust / Scrap': { hi: 'समायोजन / स्क्रैप', mr: 'समायोजन / स्क्रॅप' },
  'Stock Adjustment / Scrap': { hi: 'स्टॉक समायोजन / स्क्रैप', mr: 'स्टॉक समायोजन / स्क्रॅप' },
  'Cycle Count Adjustment': { hi: 'स्टॉक गिनती समायोजन', mr: 'स्टॉक मोजणी समायोजन' },
  'Manual Stock Receipt': { hi: 'मैनुअल स्टॉक रसीद', mr: 'मॅन्युअल स्टॉक पावती' },
  'Scrap / Expired Write-off': { hi: 'खराब / एक्सपायर स्टॉक हटाएँ', mr: 'खराब / एक्सपायर स्टॉक काढून टाका' },
  'Reorder Point': { hi: 'रीऑर्डर पॉइंट', mr: 'रीऑर्डर पातळी' },
  'Opening Qty': { hi: 'प्रारंभिक मात्रा', mr: 'प्रारंभिक प्रमाण' },
  'Expiry Date': { hi: 'एक्सपायरी तिथि', mr: 'एक्सपायरी तारीख' },
  Expiry: { hi: 'एक्सपायरी', mr: 'एक्सपायरी' },
  Expiring: { hi: 'एक्सपायर हो रहे', mr: 'एक्सपायर होणारे' },
  Healthy: { hi: 'पर्याप्त', mr: 'चांगले' },
  'FEFO Batch Queue (Earliest expiry sold first unless overridden)': {
    hi: 'FEFO बैच क्रम (पहले एक्सपायर होने वाला स्टॉक पहले बिकेगा)',
    mr: 'FEFO बॅच रांग (आधी एक्सपायर होणारा माल आधी विकला जाईल)',
  },
  'Camera OCR Add': { hi: 'कैमरा OCR से जोड़ें', mr: 'कॅमेरा OCR ने जोडा' },
  'No active stock batches.': { hi: 'कोई सक्रिय स्टॉक बैच नहीं है।', mr: 'कोणतेही सक्रिय स्टॉक बॅचेस नाहीत.' },
  'No matching products found.': { hi: 'कोई मिलता-जुलता उत्पाद नहीं मिला।', mr: 'कोणतेही जुळणारे उत्पादन सापडले नाही.' },
  'No stock moves recorded yet.': { hi: 'अभी कोई स्टॉक मूवमेंट दर्ज नहीं है।', mr: 'अद्याप कोणत्याही स्टॉक हालचाली नोंदवलेल्या नाहीत.' },
  'From → To': { hi: 'कहाँ से → कहाँ तक', mr: 'पासून → पर्यंत' },
  'Override GST % (optional)': { hi: 'GST % बदलें (वैकल्पिक)', mr: 'GST % बदला (ऐच्छिक)' },
  '0% (Exempt / Nil)': { hi: '0% (कर-मुक्त)', mr: '0% (करमुक्त)' },
  '5% (Merit)': { hi: '5% (मेरिट)', mr: '5% (मेरिट)' },
  '12% (Legacy)': { hi: '12% (पुराना)', mr: '12% (जुना)' },
  '18% (Standard)': { hi: '18% (मानक)', mr: '18% (मानक)' },
  '40% (De-merit)': { hi: '40% (डी-मेरिट)', mr: '40% (डी-मेरिट)' },
  'Search item, category, supplier...': {
    hi: 'उत्पाद, श्रेणी या सप्लायर खोजें...',
    mr: 'वस्तू, श्रेणी किंवा पुरवठादार शोधा...',
  },
  'Search products, SKU code, or category...': {
    hi: 'उत्पाद, SKU कोड या श्रेणी खोजें...',
    mr: 'उत्पादन, SKU कोड किंवा श्रेणी शोधा...',
  },
  'Filter products...': { hi: 'उत्पाद फ़िल्टर करें...', mr: 'उत्पादने फिल्टर करा...' },
  'Filter product or EAN...': { hi: 'उत्पाद या EAN खोजें...', mr: 'उत्पादन किंवा EAN शोधा...' },

  // === CRM & Customers ===
  'Customers & Credit': { hi: 'ग्राहक और उधार खाता', mr: 'ग्राहक आणि उधार खाते' },
  'Customers & Khata Ledger': { hi: 'ग्राहक और खाता बही', mr: 'ग्राहक आणि खातेवही' },
  'Customer Accounts': { hi: 'ग्राहक खाते', mr: 'ग्राहक खाती' },
  'Customer Balances': { hi: 'ग्राहक बकाया', mr: 'ग्राहक शिल्लक' },
  'Manage regular customer accounts, contact details, and balance payments': {
    hi: 'नियमित ग्राहक खातों, संपर्क विवरण और बकाया भुगतान का प्रबंधन करें',
    mr: 'नियमित ग्राहक खाती, संपर्क तपशील आणि बाकी पेमेंट व्यवस्थापित करा',
  },
  'Add Customer': { hi: 'नया ग्राहक जोड़ें', mr: 'नवीन ग्राहक जोडा' },
  'New Customer': { hi: 'नया ग्राहक', mr: 'नवीन ग्राहक' },
  'New Customer Account': { hi: 'नया ग्राहक खाता', mr: 'नवीन ग्राहक खाते' },
  'Edit Customer Details': { hi: 'ग्राहक विवरण संपादित करें', mr: 'ग्राहक तपशील संपादित करा' },
  'Record Payment': { hi: 'भुगतान दर्ज करें', mr: 'पेमेंट नोंदवा' },
  'Khata Balance': { hi: 'खाता बकाया', mr: 'खाते शिल्लक' },
  'Credit Limit': { hi: 'क्रेडिट सीमा', mr: 'क्रेडिट मर्यादा' },
  'Credit Limit (₹)': { hi: 'क्रेडिट सीमा (₹)', mr: 'क्रेडिट मर्यादा (₹)' },
  'Credit Used': { hi: 'उपयोग की गई क्रेडिट', mr: 'वापरलेले क्रेडिट' },
  'Open Balance': { hi: 'बकाया राशि', mr: 'बाकी रक्कम' },
  'CRM Pipeline': { hi: 'CRM पाइपलाइन', mr: 'CRM पाइपलाइन' },
  'Active Pipeline': { hi: 'सक्रिय पाइपलाइन', mr: 'सक्रिय पाइपलाइन' },
  'New Opportunity': { hi: 'नया अवसर', mr: 'नवीन संधी' },
  'Opportunity Title': { hi: 'अवसर का शीर्षक', mr: 'संधीचे शीर्षक' },
  'Expected Revenue (₹)': { hi: 'अपेक्षित आय (₹)', mr: 'अपेक्षित महसूल (₹)' },
  'New Lead': { hi: 'नया लीड', mr: 'नवीन लीड' },
  Qualified: { hi: 'योग्य', mr: 'पात्र' },
  Proposal: { hi: 'प्रस्ताव', mr: 'प्रस्ताव' },
  Won: { hi: 'सफल', mr: 'यशस्वी' },
  'Advance stage': { hi: 'अगले चरण पर बढ़ाएँ', mr: 'पुढील टप्प्यावर न्या' },
  'Move back': { hi: 'पीछे ले जाएँ', mr: 'मागे न्या' },
  Deals: { hi: 'डील्स', mr: 'डील्स' },
  Active: { hi: 'सक्रिय', mr: 'सक्रिय' },
  'Active Only': { hi: 'केवल सक्रिय', mr: 'फक्त सक्रिय' },
  Archived: { hi: 'आर्काइव्ड', mr: 'संग्रहित' },
  'Archive Inactive': { hi: 'निष्क्रिय आर्काइव करें', mr: 'निष्क्रिय संग्रहित करा' },
  Unarchive: { hi: 'पुनः सक्रिय करें', mr: 'पुन्हा सक्रिय करा' },
  'Archive Customer': { hi: 'ग्राहक आर्काइव करें', mr: 'ग्राहक संग्रहित करा' },
  'Close account': { hi: 'खाता बंद करें', mr: 'खाते बंद करा' },
  'Closed by the shop': { hi: 'दुकान ने बंद किया', mr: 'दुकानने बंद केले' },
  'Settle the balance before closing this account': {
    hi: 'खाता बंद करने से पहले बकाया चुकाएँ',
    mr: 'खाते बंद करण्यापूर्वी बाकी भरा',
  },
  'Close this account. They can be brought back later.': {
    hi: 'यह खाता बंद करें। बाद में फिर से खोल सकते हैं।',
    mr: 'हे खाते बंद करा. नंतर पुन्हा सुरू करता येईल.',
  },
  'Customer status filter': { hi: 'ग्राहक स्थिति फ़िल्टर', mr: 'ग्राहक स्थिती फिल्टर' },
  'Inactive >3 months · ₹0 balance': {
    hi: '3 महीने से अधिक निष्क्रिय · ₹0 बकाया',
    mr: '3 महिन्यांपेक्षा जास्त निष्क्रिय · ₹0 बाकी',
  },
  'Last activity': { hi: 'अंतिम गतिविधि', mr: 'शेवटची हालचाल' },
  'No archived customers yet.': {
    hi: 'अभी कोई आर्काइव किया गया ग्राहक नहीं है।',
    mr: 'अद्याप कोणतेही संग्रहित ग्राहक नाहीत.',
  },
  'Select a customer from the directory to inspect their account.': {
    hi: 'खाता देखने के लिए सूची से किसी ग्राहक को चुनें।',
    mr: 'खाते पाहण्यासाठी यादीतून ग्राहक निवडा.',
  },
  'Search customer, address, phone...': {
    hi: 'ग्राहक, पता या फ़ोन खोजें...',
    mr: 'ग्राहक, पत्ता किंवा फोन शोधा...',
  },
  'Payment method': { hi: 'भुगतान माध्यम', mr: 'पेमेंट पद्धत' },
  'Payment note (optional)': { hi: 'भुगतान नोट (वैकल्पिक)', mr: 'पेमेंट टीप (ऐच्छिक)' },
  'Select Customer': { hi: 'ग्राहक चुनें', mr: 'ग्राहक निवडा' },
  'Walk-in': { hi: 'वॉक-इन', mr: 'वॉक-इन' },
  'Walk-in Customer': { hi: 'वॉक-इन ग्राहक', mr: 'वॉक-इन ग्राहक' },
  'Walk-in Customer Name': { hi: 'वॉक-इन ग्राहक का नाम', mr: 'वॉक-इन ग्राहकाचे नाव' },

  // === Sales Orders & Invoicing ===
  'Sales Orders & Quotations': { hi: 'सेल्स ऑर्डर और कोटेशन', mr: 'विक्री ऑर्डर्स आणि कोटेशन्स' },
  'Create quotations, confirm orders to deduct FEFO stock, and generate GST invoices': {
    hi: 'कोटेशन बनाएँ, FEFO स्टॉक घटाने के लिए ऑर्डर कन्फर्म करें और GST इनवॉइस बनाएँ',
    mr: 'कोटेशन तयार करा, FEFO स्टॉक वजा करण्यासाठी ऑर्डर कन्फर्म करा आणि GST इनव्हॉइस तयार करा',
  },
  'New Sales Order': { hi: 'नया सेल्स ऑर्डर', mr: 'नवीन विक्री ऑर्डर' },
  'Create Sales Order': { hi: 'सेल्स ऑर्डर बनाएँ', mr: 'विक्री ऑर्डर तयार करा' },
  'New Quotation': { hi: 'नया कोटेशन', mr: 'नवीन कोटेशन' },
  'New Quotation / Sales Order': { hi: 'नया कोटेशन / सेल्स ऑर्डर', mr: 'नवीन कोटेशन / विक्री ऑर्डर' },
  Quotations: { hi: 'कोटेशन', mr: 'कोटेशन्स' },
  'Confirm Order': { hi: 'ऑर्डर कन्फर्म करें', mr: 'ऑर्डर कन्फर्म करा' },
  'Confirmed Orders': { hi: 'कन्फर्म ऑर्डर', mr: 'कन्फर्म ऑर्डर्स' },
  'Order #': { hi: 'ऑर्डर #', mr: 'ऑर्डर #' },
  'Order Lines': { hi: 'ऑर्डर आइटम', mr: 'ऑर्डर वस्तू' },
  'Create Invoice': { hi: 'इनवॉइस बनाएँ', mr: 'इनव्हॉइस तयार करा' },
  'New Invoice': { hi: 'नया इनवॉइस', mr: 'नवीन इनव्हॉइस' },
  'New GST Invoice': { hi: 'नया GST इनवॉइस', mr: 'नवीन GST इनव्हॉइस' },
  'Create GST Tax Invoice': { hi: 'GST टैक्स इनवॉइस बनाएँ', mr: 'GST कर इनव्हॉइस तयार करा' },
  'GST Tax Invoices': { hi: 'GST टैक्स इनवॉइस', mr: 'GST कर इनव्हॉइस' },
  'Invoicing & GST Tax Bills': { hi: 'इनवॉइसिंग और GST टैक्स बिल', mr: 'इनव्हॉइसिंग आणि GST कर बिले' },
  'MRP-inclusive Indian GST 2.0 billing (0% / 5% / 18% / 40%), HSN breakdown, and printable A4 PDF tax invoices': {
    hi: 'MRP-समावेशी भारतीय GST 2.0 बिलिंग (0% / 5% / 18% / 40%), HSN विवरण और प्रिंट करने योग्य A4 PDF टैक्स इनवॉइस',
    mr: 'MRP-समावेशित भारतीय GST 2.0 बिलिंग (0% / 5% / 18% / 40%), HSN तपशील आणि प्रिंट करण्यायोग्य A4 PDF कर इनव्हॉइस',
  },
  'Invoice #': { hi: 'इनवॉइस #', mr: 'इनव्हॉइस #' },
  'Total Invoiced': { hi: 'कुल बिल राशि', mr: 'एकूण इनव्हॉइस' },
  'Collected (Paid)': { hi: 'प्राप्त (भुगतान हुआ)', mr: 'वसूल (भरलेले)' },
  'Overdue Invoices': { hi: 'अतिदेय इनवॉइस', mr: 'थकीत इनव्हॉइस' },
  Overdue: { hi: 'अतिदेय', mr: 'थकीत' },
  'Mark Paid': { hi: 'भुगतान हुआ चिह्नित करें', mr: 'पैसे भरले चिन्हांकित करा' },
  'Mark Paid via:': { hi: 'भुगतान माध्यम:', mr: 'पेमेंट माध्यम:' },
  Paid: { hi: 'भुगतान हुआ', mr: 'भरलेले' },
  'Paid Via': { hi: 'भुगतान माध्यम', mr: 'पेमेंट माध्यम' },
  Unpaid: { hi: 'बकाया', mr: 'बाकी' },
  Posted: { hi: 'पोस्टेड', mr: 'पोस्ट केलेले' },
  Draft: { hi: 'ड्राफ्ट', mr: 'मसुदा' },
  Confirmed: { hi: 'कन्फर्म', mr: 'कन्फर्म' },
  Invoiced: { hi: 'इनवॉइस बना', mr: 'इनव्हॉइस झाले' },
  Quotation: { hi: 'कोटेशन', mr: 'कोटेशन' },
  Billed: { hi: 'बिल हुआ', mr: 'बिल झाले' },
  'Billed To (Customer)': { hi: 'बिल प्राप्तकर्ता (ग्राहक)', mr: 'बिल प्राप्तकर्ता (ग्राहक)' },
  'TAX INVOICE (MRP INCLUSIVE OF GST)': {
    hi: 'टैक्स इनवॉइस (GST सहित MRP)',
    mr: 'कर इनव्हॉइस (GST सह MRP)',
  },
  'Taxable Value': { hi: 'कर-योग्य मूल्य', mr: 'करपात्र मूल्य' },
  'Taxable Value (Excl. GST)': { hi: 'कर-योग्य मूल्य (GST छोड़कर)', mr: 'करपात्र मूल्य (GST वगळून)' },
  'Taxable Subtotal': { hi: 'कर-योग्य उप-योग', mr: 'करपात्र उप-बेरीज' },
  Taxable: { hi: 'कर-योग्य', mr: 'करपात्र' },
  'Subtotal / GST': { hi: 'उप-योग / GST', mr: 'उप-बेरीज / GST' },
  'Tax (CGST+SGST)': { hi: 'कर (CGST+SGST)', mr: 'कर (CGST+SGST)' },
  'Included CGST': { hi: 'शामिल CGST', mr: 'समाविष्ट CGST' },
  'Included SGST': { hi: 'शामिल SGST', mr: 'समाविष्ट SGST' },
  'Total CGST': { hi: 'कुल CGST', mr: 'एकूण CGST' },
  'Total SGST': { hi: 'कुल SGST', mr: 'एकूण SGST' },
  'Grand Total': { hi: 'महायोग', mr: 'एकूण रक्कम' },
  'Grand Total (MRP Incl. of All Taxes)': {
    hi: 'कुल देय राशि (सभी करों सहित MRP)',
    mr: 'एकूण देय रक्कम (सर्व करांसह MRP)',
  },
  'Total (MRP Incl.)': { hi: 'कुल (MRP सहित)', mr: 'एकूण (MRP सह)' },
  'Total Payable': { hi: 'कुल देय', mr: 'एकूण देय' },
  'Amount in Words:': { hi: 'शब्दों में राशि:', mr: 'अक्षरी रक्कम:' },
  'Authorized Signatory': { hi: 'अधिकृत हस्ताक्षरकर्ता', mr: 'अधिकृत स्वाक्षरीकर्ता' },
  'GST Slab Summary (Included in MRP)': {
    hi: 'GST स्लैब सारांश (MRP में शामिल)',
    mr: 'GST स्लॅब सारांश (MRP मध्ये समाविष्ट)',
  },
  'All prices are MRP inclusive of applicable GST.': {
    hi: 'सभी मूल्य लागू GST सहित MRP हैं।',
    mr: 'सर्व किमती लागू GST सह MRP आहेत.',
  },
  'Subject to local jurisdiction. E.&O.E.': {
    hi: 'स्थानीय न्यायक्षेत्र के अधीन। भूल-चूक लेनी-देनी।',
    mr: 'स्थानिक न्यायक्षेत्रास अधीन. चूकभूल देणेघेणे.',
  },
  'Generated by Torus Retail OS · CBIC GST 2.0 Compliant': {
    hi: 'Torus रिटेल OS द्वारा जनित · CBIC GST 2.0 अनुरूप',
    mr: 'Torus रिटेल OS द्वारे तयार · CBIC GST 2.0 अनुरूप',
  },
  'No matching GST invoices found. Create a new invoice or adjust your filters.': {
    hi: 'कोई GST इनवॉइस नहीं मिला। नया इनवॉइस बनाएँ या फ़िल्टर बदलें।',
    mr: 'कोणतेही GST इनव्हॉइस सापडले नाहीत. नवीन इनव्हॉइस तयार करा किंवा फिल्टर बदला.',
  },
  'No matching sales orders found. Create a new quotation or adjust your filters.': {
    hi: 'कोई सेल्स ऑर्डर नहीं मिला। नया कोटेशन बनाएँ या फ़िल्टर बदलें।',
    mr: 'कोणतेही विक्री ऑर्डर्स सापडले नाहीत. नवीन कोटेशन तयार करा किंवा फिल्टर बदला.',
  },
  'Search invoice #, customer...': {
    hi: 'इनवॉइस # या ग्राहक खोजें...',
    mr: 'इनव्हॉइस # किंवा ग्राहक शोधा...',
  },
  'Search order #, customer, SKU...': {
    hi: 'ऑर्डर #, ग्राहक या उत्पाद खोजें...',
    mr: 'ऑर्डर #, ग्राहक किंवा उत्पादन शोधा...',
  },
  'Open prefilled draft in Mail App': {
    hi: 'मेल ऐप में भरा हुआ ड्राफ़्ट खोलें',
    mr: 'मेल अ‍ॅपमध्ये तयार मसुदा उघडा',
  },

  // === Transactions / Ledger ===
  'Transactions & Ledger': { hi: 'लेन-देन और बहीखाता', mr: 'व्यवहार आणि खातेवही' },
  'Complete sales & settlement history with payment mode breakdown and 1-click rollback': {
    hi: 'भुगतान माध्यम विवरण और 1-क्लिक पूर्ववत विकल्प के साथ संपूर्ण बिक्री और खाता इतिहास',
    mr: 'पेमेंट माध्यम तपशील आणि 1-क्लिक पूर्ववत पर्यायासह संपूर्ण विक्री व व्यवहार इतिहास',
  },
  'Recorded Sales': { hi: 'दर्ज बिक्री', mr: 'नोंदवलेली विक्री' },
  'Cash Sales': { hi: 'नकद बिक्री', mr: 'रोख विक्री' },
  'UPI / Digital': { hi: 'UPI / डिजिटल', mr: 'UPI / डिजिटल' },
  'UPI / Card': { hi: 'UPI / कार्ड', mr: 'UPI / कार्ड' },
  'Cash / UPI': { hi: 'नकद / UPI', mr: 'रोख / UPI' },
  'Khata (Credit)': { hi: 'खाता (उधार)', mr: 'खाते (उधार)' },
  'Khata (Credit) Billed': { hi: 'खाते (उधार) में बिल', mr: 'खात्यावर (उधार) बिल' },
  'Khata Settlements': { hi: 'खाता वसूली', mr: 'खाते वसुली' },
  Settlements: { hi: 'भुगतान वसूली', mr: 'वसुली' },
  Cash: { hi: 'नकद', mr: 'रोख' },
  Card: { hi: 'कार्ड', mr: 'कार्ड' },
  'Bank Transfer': { hi: 'बैंक ट्रांसफर', mr: 'बँक ट्रान्सफर' },
  Khata: { hi: 'खाता', mr: 'खाते' },
  REVERTED: { hi: 'पूर्ववत किया गया', mr: 'रद्द केलेले' },
  'Reverted Only': { hi: 'केवल पूर्ववत', mr: 'फक्त रद्द केलेले' },
  'Sort: Newest': { hi: 'क्रम: नवीनतम', mr: 'क्रम: नवीनतम' },
  'Sort: Highest Value': { hi: 'क्रम: सबसे अधिक राशि', mr: 'क्रम: सर्वाधिक रक्कम' },
  'Sort: Lowest Value': { hi: 'क्रम: सबसे कम राशि', mr: 'क्रम: सर्वात कमी रक्कम' },
  'No matching transactions found.': {
    hi: 'कोई मिलता-जुलता लेन-देन नहीं मिला।',
    mr: 'कोणतेही जुळणारे व्यवहार सापडले नाहीत.',
  },
  'Search customer, mode, item...': {
    hi: 'ग्राहक, माध्यम या आइटम खोजें...',
    mr: 'ग्राहक, माध्यम किंवा वस्तू शोधा...',
  },

  // === Suppliers & Restock ===
  'Suppliers & Restock': { hi: 'सप्लायर और रीस्टॉक', mr: 'पुरवठादार आणि रीस्टॉक' },
  'Supplier-grouped purchase order drafts and wholesale distributor directory': {
    hi: 'सप्लायर के अनुसार खरीद ऑर्डर ड्राफ़्ट और होलसेल वितरक निर्देशिका',
    mr: 'पुरवठादारानुसार खरेदी ऑर्डर मसुदे आणि घाऊक वितरक यादी',
  },
  'Add Supplier': { hi: 'नया सप्लायर जोड़ें', mr: 'नवीन पुरवठादार जोडा' },
  'Add Wholesale Supplier': { hi: 'होलसेल सप्लायर जोड़ें', mr: 'घाऊक पुरवठादार जोडा' },
  'Edit Supplier': { hi: 'सप्लायर संपादित करें', mr: 'पुरवठादार संपादित करा' },
  'Save Supplier': { hi: 'सप्लायर सहेजें', mr: 'पुरवठादार जतन करा' },
  'Delete supplier': { hi: 'सप्लायर हटाएँ', mr: 'पुरवठादार हटवा' },
  'Supplier / Distributor Name *': { hi: 'सप्लायर / वितरक का नाम *', mr: 'पुरवठादार / वितरकाचे नाव *' },
  'Supplier Email': { hi: 'सप्लायर ईमेल', mr: 'पुरवठादार ईमेल' },
  'Lead Time': { hi: 'डिलीवरी समय', mr: 'पुरवठा कालावधी' },
  'Lead Time (Days)': { hi: 'डिलीवरी समय (दिन)', mr: 'पुरवठा कालावधी (दिवस)' },
  'Automatic Regenerate Orders': { hi: 'ऑटोमैटिक रीस्टॉक ऑर्डर बनाएँ', mr: 'स्वयंचलित रीस्टॉक ऑर्डर्स तयार करा' },
  'Manual Restock Orders': { hi: 'मैनुअल रीस्टॉक ऑर्डर', mr: 'मॅन्युअल रीस्टॉक ऑर्डर्स' },
  'Create Manual Restock Order': { hi: 'मैनुअल रीस्टॉक ऑर्डर बनाएँ', mr: 'मॅन्युअल रीस्टॉक ऑर्डर तयार करा' },
  'Pick a distributor and set custom quantities for any product': {
    hi: 'वितरक चुनें और किसी भी उत्पाद के लिए मनचाही मात्रा तय करें',
    mr: 'वितरक निवडा आणि कोणत्याही उत्पादनासाठी हवे ते प्रमाण ठरवा',
  },
  'Select Products & Quantities': { hi: 'उत्पाद और मात्रा चुनें', mr: 'उत्पादने आणि प्रमाण निवडा' },
  'Create Restock Draft': { hi: 'रीस्टॉक ड्राफ़्ट बनाएँ', mr: 'रीस्टॉक मसुदा तयार करा' },
  'Draft Restock': { hi: 'रीस्टॉक ड्राफ़्ट', mr: 'रीस्टॉक मसुदा' },
  'Draft Restock Orders': { hi: 'रीस्टॉक ऑर्डर ड्राफ़्ट', mr: 'रीस्टॉक ऑर्डर मसुदे' },
  'Generate WhatsApp Orders': { hi: 'WhatsApp ऑर्डर बनाएँ', mr: 'WhatsApp ऑर्डर्स तयार करा' },
  'Send via WhatsApp': { hi: 'WhatsApp पर भेजें', mr: 'WhatsApp वर पाठवा' },
  'Email Order': { hi: 'ऑर्डर ईमेल करें', mr: 'ऑर्डर ईमेल करा' },
  'Search suppliers...': { hi: 'सप्लायर खोजें...', mr: 'पुरवठादार शोधा...' },
  'Saved via restock_mcp for purchase orders & inventory assignment': {
    hi: 'खरीद ऑर्डर और इन्वेंटरी के लिए restock_mcp द्वारा सहेजा जाएगा',
    mr: 'खरेदी ऑर्डर आणि इन्व्हेंटरीसाठी restock_mcp द्वारे जतन केले जाईल',
  },
  'Update distributor details and optional email address': {
    hi: 'वितरक विवरण और वैकल्पिक ईमेल पता अपडेट करें',
    mr: 'वितरक तपशील आणि ऐच्छिक ईमेल पत्ता अपडेट करा',
  },
  'No suppliers found. Click “Add Supplier” above to add a wholesale distributor.': {
    hi: 'कोई सप्लायर नहीं मिला। नया वितरक जोड़ने के लिए ऊपर "नया सप्लायर जोड़ें" दबाएँ।',
    mr: 'कोणतेही पुरवठादार सापडले नाहीत. नवीन वितरक जोडण्यासाठी वर "नवीन पुरवठादार जोडा" दाबा.',
  },
  'No supplier stock receipts recorded yet.': {
    hi: 'अभी कोई सप्लायर स्टॉक रसीद दर्ज नहीं हुई है।',
    mr: 'अद्याप कोणत्याही पुरवठादार स्टॉक पावत्या नोंदवलेल्या नाहीत.',
  },

  // === MCP Topology Page ===
  'MCP Command Center & Topology': { hi: 'MCP कमांड सेंटर और टोपोलॉजी', mr: 'MCP कमांड सेंटर आणि टोपोलॉजी' },
  'Inspect decoupled Streamable HTTP MCP servers, execute live JSON-RPC tools, and launch multi-tab ERP workspaces': {
    hi: 'अलग-अलग Streamable HTTP MCP सर्वर जाँचें, लाइव JSON-RPC टूल चलाएँ और मल्टी-टैब ERP खोलें',
    mr: 'स्वतंत्र Streamable HTTP MCP सर्व्हर तपासा, लाइव्ह JSON-RPC टूल्स चालवा आणि मल्टी-टॅब ERP उघडा',
  },
  'Probe All MCPs': { hi: 'सभी MCP जाँचें', mr: 'सर्व MCP तपासा' },
  'Open in New Tab': { hi: 'नए टैब में खोलें', mr: 'नवीन टॅबमध्ये उघडा' },
  'Ping Server': { hi: 'सर्वर पिंग करें', mr: 'सर्व्हर पिंग करा' },
  'Interactive MCP Tool Playground': { hi: 'इंटरैक्टिव MCP टूल प्लेग्राउंड', mr: 'इंटरअ‍ॅक्टिव्ह MCP टूल प्लेग्राउंड' },
  'Invoke any registered MCP tool live over Streamable HTTP and inspect real DB diffs': {
    hi: 'किसी भी पंजीकृत MCP टूल को लाइव चलाएँ और डेटाबेस बदलाव देखें',
    mr: 'कोणतेही नोंदणीकृत MCP टूल लाइव्ह चालवा आणि डेटाबेस बदल पहा',
  },
  'Execute Live Tool': { hi: 'लाइव टूल चलाएँ', mr: 'लाइव्ह टूल चालवा' },
  'JSON Arguments': { hi: 'JSON आर्ग्युमेंट्स', mr: 'JSON आर्ग्युमेंट्स' },
  'Live MCP Traffic': { hi: 'लाइव MCP ट्रैफ़िक', mr: 'लाइव्ह MCP ट्रॅफिक' },
  'Real-time SSE': { hi: 'रियल-टाइम SSE', mr: 'रिअल-टाइम SSE' },
  'Execute any tool in the Playground above or speak to Torus to watch live JSON-RPC traffic.': {
    hi: 'लाइव JSON-RPC ट्रैफ़िक देखने के लिए ऊपर कोई टूल चलाएँ या Torus से बात करें।',
    mr: 'लाइव्ह JSON-RPC ट्रॅफिक पाहण्यासाठी वर कोणतेही टूल चालवा किंवा Torus शी बोला.',
  },
  'Torus API Orchestrator (Hono + Multi-Key AI Router)': {
    hi: 'Torus API ऑर्केस्ट्रेटर (Hono + मल्टी-की AI राउटर)',
    mr: 'Torus API ऑर्केस्ट्रेटर (Hono + मल्टी-की AI राउटर)',
  },
  ONLINE: { hi: 'ऑनलाइन', mr: 'ऑनलाइन' },
  'Click ↗ to open any module in its own tab': {
    hi: 'किसी भी मॉड्यूल को नए टैब में खोलने के लिए ↗ दबाएँ',
    mr: 'कोणतेही मॉड्यूल नवीन टॅबमध्ये उघडण्यासाठी ↗ दाबा',
  },

  // === Marketplace & Addons ===
  'Add-ons Marketplace': { hi: 'ऐड-ऑन मार्केटप्लेस', mr: 'अ‍ॅड-ऑन मार्केटप्लेस' },
  'Torus Marketplace': { hi: 'Torus मार्केटप्लेस', mr: 'Torus मार्केटप्लेस' },
  'Shop Addons & Automations': { hi: 'स्टोर ऐड-ऑन और ऑटोमेशन', mr: 'स्टोअर अ‍ॅड-ऑन्स आणि ऑटोमेशन' },
  'Install modular retail tools into your workspace. Every addon connects directly to your live inventory, GST billing, and MCP servers.': {
    hi: 'अपने वर्कस्पेस में मॉड्यूलर रिटेल टूल्स जोड़ें। हर ऐड-ऑन आपकी लाइव इन्वेंटरी, GST बिलिंग और MCP सर्वर से सीधा जुड़ता है।',
    mr: 'तुमच्या वर्कस्पेसमध्ये मॉड्यूलर रिटेल टूल्स जोडा. प्रत्येक अ‍ॅड-ऑन थेट तुमच्या लाइव्ह इन्व्हेंटरी, GST बिलिंग आणि MCP सर्व्हरशी जोडलेले असते.',
  },
  'Barcode POS': { hi: 'बारकोड POS', mr: 'बारकोड POS' },
  'QR & Barcode Auto-Billing POS': { hi: 'QR और बारकोड ऑटो-बिलिंग POS', mr: 'QR आणि बारकोड ऑटो-बिलिंग POS' },
  'Scan incoming products via camera, USB barcode gun, or quick-scan shelf to deduct FEFO stock and generate MRP-inclusive GST bills automatically.': {
    hi: 'कैमरा, USB बारकोड गन या क्विक-स्कैन से उत्पाद स्कैन करें, FEFO स्टॉक घटाएँ और स्वतः GST बिल बनाएँ।',
    mr: 'कॅमेरा, USB बारकोड गन किंवा क्विक-स्कॅनने उत्पादने स्कॅन करा, FEFO स्टॉक वजा करा आणि आपोआप GST बिल तयार करा.',
  },
  'Live Scanner & USB Barcode Gun Input': { hi: 'लाइव स्कैनर और USB बारकोड इनपुट', mr: 'लाइव्ह स्कॅनर आणि USB बारकोड इनपुट' },
  'Point camera at any product QR code or EAN barcode': {
    hi: 'कैमरा किसी भी उत्पाद के QR या EAN बारकोड पर रखें',
    mr: 'कॅमेरा कोणत्याही उत्पादनाच्या QR किंवा EAN बारकोडवर धरा',
  },
  'Incoming Bill Cart': { hi: 'बिल कार्ट', mr: 'बिल कार्ट' },
  'Items in Scan Cart': { hi: 'स्कैन कार्ट में आइटम', mr: 'स्कॅन कार्टमधील वस्तू' },
  'Cart Total (MRP Incl.)': { hi: 'कार्ट योग (MRP सहित)', mr: 'कार्ट एकूण (MRP सह)' },
  'Bills Completed (Session)': { hi: 'पूर्ण बिल (सत्र)', mr: 'पूर्ण बिले (सत्र)' },
  'Catalog Ready to Scan': { hi: 'स्कैन के लिए तैयार उत्पाद', mr: 'स्कॅनसाठी तयार उत्पादने' },
  'Product Barcode Labels (Tap to Simulate Incoming Scan)': {
    hi: 'उत्पाद बारकोड लेबल (स्कैन करने के लिए टैप करें)',
    mr: 'उत्पादन बारकोड लेबल्स (स्कॅन करण्यासाठी टॅप करा)',
  },
  'Auto-generate GST Tax Invoice (printable PDF in Invoicing)': {
    hi: 'स्वतः GST टैक्स इनवॉइस बनाएँ (इनवॉइसिंग में प्रिंट करने योग्य PDF)',
    mr: 'आपोआप GST कर इनव्हॉइस तयार करा (इनव्हॉइसिंगमध्ये प्रिंट करण्यायोग्य PDF)',
  },
  'Completed barcode bills will appear here with instant Undo & GST invoice links.': {
    hi: 'पूर्ण हुए बारकोड बिल यहाँ तुरंत पूर्ववत और GST इनवॉइस लिंक के साथ दिखेंगे।',
    mr: 'पूर्ण झालेली बारकोड बिले येथे त्वरित पूर्ववत आणि GST इनव्हॉइस लिंकसह दिसतील.',
  },
  'Fridge Watch': { hi: 'फ्रिज वॉच', mr: 'फ्रिज वॉच' },
  'Cold-Chain Fridge Watch': { hi: 'कोल्ड-चेन फ्रिज वॉच', mr: 'कोल्ड-चेन फ्रिज वॉच' },
  'Live chiller & freezer telemetry, door alerts, and perishable dairy protection.': {
    hi: 'लाइव चिलर व फ़्रीज़र तापमान, दरवाज़ा अलर्ट और डेयरी सुरक्षा।',
    mr: 'लाइव्ह चिलर व फ्रीजर तापमान, दरवाजा सूचना आणि डेअरी संरक्षण.',
  },
  'Cold Units': { hi: 'कोल्ड यूनिट्स', mr: 'कोल्ड युनिट्स' },
  'Open Doors': { hi: 'खुले दरवाज़े', mr: 'उघडे दरवाजे' },
  'Read Sensors': { hi: 'सेंसर पढ़ें', mr: 'सेन्सर्स वाचा' },
  'Safe Range': { hi: 'सुरक्षित सीमा', mr: 'सुरक्षित मर्यादा' },
  Safe: { hi: 'सुरक्षित', mr: 'सुरक्षित' },
  'Target Zone': { hi: 'लक्ष्य तापमान', mr: 'लक्ष्य तापमान' },
  'Dairy & chilled beverages currently monitored by your fridge sensors.': {
    hi: 'आपके फ्रिज सेंसर द्वारा निगरानी किए जा रहे डेयरी और ठंडे पेय।',
    mr: 'तुमच्या फ्रिज सेन्सर्सद्वारे निरीक्षण केले जाणारे डेअरी आणि थंड पेये.',
  },
  'Employee Log': { hi: 'कर्मचारी लॉग', mr: 'कर्मचारी नोंद' },
  'Employee Shift & Punch Log': { hi: 'कर्मचारी शिफ़्ट और उपस्थिति लॉग', mr: 'कर्मचारी शिफ्ट आणि हजेरी नोंद' },
  'Live staff headcount, role roster, and timestamped sign-in / sign-out records.': {
    hi: 'लाइव स्टाफ़ संख्या, भूमिका सूची और समय के साथ साइन-इन / साइन-आउट रिकॉर्ड।',
    mr: 'लाइव्ह कर्मचारी संख्या, भूमिका यादी आणि वेळेसह साइन-इन / साइन-आउट नोंदी.',
  },
  'Add Employee': { hi: 'कर्मचारी जोड़ें', mr: 'कर्मचारी जोडा' },
  'Staff Roster': { hi: 'कर्मचारी सूची', mr: 'कर्मचारी यादी' },
  'Total Staff': { hi: 'कुल स्टाफ़', mr: 'एकूण कर्मचारी' },
  'On Shift Now': { hi: 'अभी ड्यूटी पर', mr: 'सध्या ड्युटीवर' },
  'Off Shift': { hi: 'ड्यूटी से बाहर', mr: 'ड्युटीवर नाही' },
  'Logged Punches': { hi: 'दर्ज उपस्थिति', mr: 'नोंदवलेली हजेरी' },
  'Recent Attendance Punches': { hi: 'हाल की उपस्थिति प्रविष्टियाँ', mr: 'अलीकडील हजेरी नोंदी' },
  'Sign In': { hi: 'साइन इन', mr: 'साइन इन' },
  'Sign Out': { hi: 'साइन आउट', mr: 'साइन आउट' },
  Employee: { hi: 'कर्मचारी', mr: 'कर्मचारी' },
  'Search name or role...': { hi: 'नाम या भूमिका खोजें...', mr: 'नाव किंवा भूमिका शोधा...' },
  'Add employee name (e.g. Vikram Patil)': {
    hi: 'कर्मचारी का नाम लिखें (जैसे विक्रम पाटिल)',
    mr: 'कर्मचाऱ्याचे नाव लिहा (उदा. विक्रम पाटील)',
  },
  'CCTV Floor': { hi: 'CCTV फ्लोर', mr: 'CCTV फ्लोर' },
  'CCTV Floor Intelligence': { hi: 'CCTV फ़्लोर इंटेलिजेंस', mr: 'CCTV फ्लोर इंटेलिजन्स' },
  'Live shelf attention heatmaps, dwell tracking, and unpaid walk-out cross-checks against your billing ledger.': {
    hi: 'लाइव शेल्फ़ ध्यान हीटमैप, ठहराव ट्रैकिंग और बिना बिल बाहर जाने की जाँच।',
    mr: 'लाइव्ह शेल्फ लक्ष हीटमॅप, थांबण्याचा वेळ आणि बिलाशिवाय बाहेर पडण्याची तपासणी.',
  },
  'Active Cameras': { hi: 'सक्रिय कैमरे', mr: 'सक्रिय कॅमेरे' },
  'Active Alerts': { hi: 'सक्रिय अलर्ट', mr: 'सक्रिय सूचना' },
  'Open Walk-out Alerts': { hi: 'खुले वॉक-आउट अलर्ट', mr: 'उघड्या वॉक-आउट सूचना' },
  'Unpaid walk-outs': { hi: 'बिना बिल वॉक-आउट', mr: 'बिलाशिवाय बाहेर पडणे' },
  'Top Attention SKU': { hi: 'सबसे ज़्यादा देखा गया उत्पाद', mr: 'सर्वाधिक पाहिलेले उत्पादन' },
  'Total Shelf Dwell': { hi: 'कुल शेल्फ़ ठहराव समय', mr: 'एकूण शेल्फ वेळ' },
  'What people linger on': { hi: 'ग्राहक किन उत्पादों को ज़्यादा देखते हैं', mr: 'ग्राहक कोणत्या वस्तू जास्त पाहतात' },
  'Floor Feed': { hi: 'फ़्लोर फ़ीड', mr: 'फ्लोर फीड' },
  'Scan Frame': { hi: 'फ़्रेम स्कैन करें', mr: 'फ्रेम स्कॅन करा' },
  'Recent vision events': { hi: 'हाल की विज़न घटनाएँ', mr: 'अलीकडील व्हिजन घटना' },
  'No shelf attention yet.': { hi: 'अभी कोई शेल्फ़ गतिविधि नहीं।', mr: 'अद्याप कोणतीही शेल्फ हालचाल नाही.' },
  'Match bill': { hi: 'बिल मिलाएँ', mr: 'बिल जुळवा' },
  Install: { hi: 'इंस्टॉल करें', mr: 'इंस्टॉल करा' },
  Installed: { hi: 'इंस्टॉल है', mr: 'इंस्टॉल केलेले' },

  // === Assistant & Voice ===
  'Torus Assistant': { hi: 'Torus असिस्टेंट', mr: 'Torus असिस्टंट' },
  'Ask Torus': { hi: 'Torus से पूछें', mr: 'Torus ला विचारा' },
  'Clear chat': { hi: 'चैट साफ़ करें', mr: 'चॅट साफ करा' },
  'New Chat': { hi: 'नई चैट', mr: 'नवीन चॅट' },
  'New conversation': { hi: 'नई बातचीत', mr: 'नवीन संभाषण' },
  'Voice Command': { hi: 'वॉइस कमांड', mr: 'व्हॉइस कमांड' },
  'Speak or type naturally to log sales, check stock, update customer balances, get your daily briefing, or draft supplier restock orders.': {
    hi: 'बिक्री दर्ज करने, स्टॉक जाँचने, ग्राहक खाता अपडेट करने, दैनिक ब्रीफिंग या सप्लायर ऑर्डर के लिए स्वाभाविक रूप से बोलें या लिखें।',
    mr: 'विक्री नोंदवण्यासाठी, स्टॉक तपासण्यासाठी, ग्राहक खाते अपडेट करण्यासाठी, दैनिक माहिती किंवा पुरवठादार ऑर्डरसाठी सहज बोला किंवा लिहा.',
  },
  'Speak or type to bill items, add customers, check stock, or run your daily briefing.': {
    hi: 'बिल बनाने, ग्राहक जोड़ने, स्टॉक जाँचने या दैनिक ब्रीफिंग के लिए बोलें या लिखें।',
    mr: 'बिल करण्यासाठी, ग्राहक जोडण्यासाठी, स्टॉक तपासण्यासाठी किंवा दैनिक माहितीसाठी बोला किंवा लिहा.',
  },
  'Message Torus or tap mic to speak...': {
    hi: 'Torus को संदेश लिखें या बोलने के लिए माइक दबाएँ...',
    mr: 'Torus ला संदेश लिहा किंवा बोलण्यासाठी माइक दाबा...',
  },
  'Message or tap mic to speak...': {
    hi: 'लिखें या बोलने के लिए माइक दबाएँ...',
    mr: 'लिहा किंवा बोलण्यासाठी माइक दाबा...',
  },
  'Tap to speak to Torus': { hi: 'Torus से बोलने के लिए टैप करें', mr: 'Torus शी बोलण्यासाठी टॅप करा' },
  'Listening — speak clearly': { hi: 'सुन रहे हैं — स्पष्ट बोलें', mr: 'ऐकत आहे — स्पष्ट बोला' },
  'Transcribing your voice...': { hi: 'आपकी आवाज़ लिखी जा रही है...', mr: 'तुमचा आवाज लिहिला जात आहे...' },
  'Running MCP tools...': { hi: 'MCP टूल्स चल रहे हैं...', mr: 'MCP टूल्स सुरू आहेत...' },
  'Finish & Send': { hi: 'पूरा करें और भेजें', mr: 'पूर्ण करा आणि पाठवा' },
  'Finish & send': { hi: 'पूरा करें और भेजें', mr: 'पूर्ण करा आणि पाठवा' },
  'Cancel recording': { hi: 'रिकॉर्डिंग रद्द करें', mr: 'रेकॉर्डिंग रद्द करा' },
  'Expand Assistant': { hi: 'असिस्टेंट बड़ा करें', mr: 'असिस्टंट मोठा करा' },
  'Expand full Assistant': { hi: 'पूर्ण असिस्टेंट खोलें', mr: 'संपूर्ण असिस्टंट उघडा' },
  Minimize: { hi: 'छोटा करें', mr: 'लहान करा' },
  Speak: { hi: 'बोलें', mr: 'बोला' },
  'Speak command': { hi: 'कमांड बोलें', mr: 'कमांड बोला' },
  'Send message': { hi: 'संदेश भेजें', mr: 'संदेश पाठवा' },
  'Check Milk Stock': { hi: 'दूध का स्टॉक जाँचें', mr: 'दुधाचा स्टॉक तपासा' },
  'Credit Sale (Fresh Batch)': { hi: 'उधार बिक्री (ताज़ा बैच)', mr: 'उधार विक्री (ताजा बॅच)' },
  'Mixed Units Cash Sale': { hi: 'मिश्रित इकाई नकद बिक्री', mr: 'मिश्र एकक रोख विक्री' },
  'Record Sale': { hi: 'बिक्री दर्ज करें', mr: 'विक्री नोंदवा' },
  'Scan Bill': { hi: 'बिल स्कैन करें', mr: 'बिल स्कॅन करा' },
  'Snap Bill or Product Label': { hi: 'बिल या उत्पाद लेबल की फ़ोटो लें', mr: 'बिल किंवा उत्पादन लेबलचा फोटो घ्या' },
  'Take Photo (Camera)': { hi: 'फ़ोटो लें (कैमरा)', mr: 'फोटो घ्या (कॅमेरा)' },
  'Upload Image / Receipt': { hi: 'इमेज / रसीद अपलोड करें', mr: 'इमेज / पावती अपलोड करा' },
  'Send to AI': { hi: 'AI को भेजें', mr: 'AI ला पाठवा' },
  'Extracted Items & Expiry Dates': { hi: 'निकाले गए आइटम और एक्सपायरी तिथियाँ', mr: 'काढलेल्या वस्तू आणि एक्सपायरी तारखा' },
  'Send Extracted Info to Torus Assistant (Any Task)': {
    hi: 'स्कैन की गई जानकारी Torus असिस्टेंट को भेजें',
    mr: 'स्कॅन केलेली माहिती Torus असिस्टंटला पाठवा',
  },
  'Scan Another': { hi: 'नया स्कैन करें', mr: 'नवीन स्कॅन करा' },
  'Or Test Instantly with Sample Wholesale Bills': {
    hi: 'या सैंपल होलसेल बिल से तुरंत परीक्षण करें',
    mr: 'किंवा नमुना घाऊक बिलाने लगेच चाचणी करा',
  },
  'Model Used': { hi: 'प्रयुक्त मॉडल', mr: 'वापरलेले मॉडेल' },
  'Attempt Trace': { hi: 'प्रयास ट्रेस', mr: 'प्रयत्न ट्रेस' },
  'Key Pool Slot': { hi: 'की पूल स्लॉट', mr: 'की पूल स्लॉट' },
  'Select AI Model': { hi: 'AI मॉडल चुनें', mr: 'AI मॉडेल निवडा' },

  // === Settings Modal ===
  'Store & System Settings': { hi: 'स्टोर और सिस्टम सेटिंग्स', mr: 'स्टोअर आणि सिस्टीम सेटिंग्ज' },
  'Shop identity, voice mic shortcuts, AI keys, and PIN-protected database controls': {
    hi: 'स्टोर प्रोफ़ाइल, वॉइस शॉर्टकट, AI कुंजियाँ और PIN-सुरक्षित डेटाबेस नियंत्रण',
    mr: 'स्टोअर ओळख, व्हॉइस शॉर्टकट्स, AI कीज आणि PIN-संरक्षित डेटाबेस नियंत्रण',
  },
  Shop: { hi: 'स्टोर', mr: 'स्टोअर' },
  Voice: { hi: 'वॉइस', mr: 'व्हॉइस' },
  'AI Keys': { hi: 'AI कुंजियाँ', mr: 'AI कीज' },
  Database: { hi: 'डेटाबेस', mr: 'डेटाबेस' },
  'Store Profile': { hi: 'स्टोर प्रोफ़ाइल', mr: 'स्टोअर प्रोफाइल' },
  'Voice & Shortcuts': { hi: 'वॉइस और शॉर्टकट', mr: 'व्हॉइस आणि शॉर्टकट्स' },
  'AI Providers': { hi: 'AI प्रदाता', mr: 'AI प्रदाते' },
  'Your Name': { hi: 'आपका नाम', mr: 'तुमचे नाव' },
  'Shop / Store Name': { hi: 'दुकान / स्टोर का नाम', mr: 'दुकानाचे / स्टोअरचे नाव' },
  'Shop GSTIN (15-digit)': { hi: 'दुकान GSTIN (15-अंकीय)', mr: 'दुकान GSTIN (15-अंकी)' },
  'Shop Phone': { hi: 'दुकान फ़ोन', mr: 'दुकान फोन' },
  'Shop Email (for Tax Invoices)': { hi: 'दुकान ईमेल (टैक्स इनवॉइस के लिए)', mr: 'दुकान ईमेल (कर इनव्हॉइससाठी)' },
  'Shop Address (printed on PDF GST Bills)': {
    hi: 'दुकान का पता (PDF GST बिल पर छपेगा)',
    mr: 'दुकानाचा पत्ता (PDF GST बिलावर छापला जाईल)',
  },
  'State / Place of Supply': { hi: 'राज्य / आपूर्ति स्थान', mr: 'राज्य / पुरवठा ठिकाण' },
  'Microphone Activation Mode': { hi: 'माइक्रोफ़ोन सक्रियण मोड', mr: 'मायक्रोफोन मोड' },
  'Hold to Talk': { hi: 'दबाकर बोलें', mr: 'दाबून बोला' },
  'Single Press': { hi: 'एक बार दबाएँ', mr: 'एकदा दाबा' },
  'Double-Tap': { hi: 'दो बार टैप करें', mr: 'दोनदा टॅप करा' },
  'Keyboard Shortcut': { hi: 'कीबोर्ड शॉर्टकट', mr: 'कीबोर्ड शॉर्टकट' },
  'Max Mic Recording Limit': { hi: 'अधिकतम माइक रिकॉर्डिंग सीमा', mr: 'कमाल माइक रेकॉर्डिंग मर्यादा' },
  'Voice Recognition Language': { hi: 'आवाज़ पहचान भाषा', mr: 'आवाज ओळख भाषा' },
  'Language used for browser speech-to-text (default: Hindi / Hinglish)': {
    hi: 'ब्राउज़र स्पीच-टू-टेक्स्ट के लिए भाषा',
    mr: 'ब्राउझर स्पीच-टू-टेक्स्टसाठी भाषा',
  },
  'Clear Local Keys': { hi: 'स्थानीय कुंजियाँ हटाएँ', mr: 'स्थानिक कीज काढा' },
  'Store Database State': { hi: 'स्टोर डेटाबेस स्थिति', mr: 'स्टोअर डेटाबेस स्थिती' },
  'PIN Protection': { hi: 'PIN सुरक्षा', mr: 'PIN सुरक्षा' },
  'Admin PIN': { hi: 'एडमिन PIN', mr: 'अ‍ॅडमिन PIN' },
  'Enter ADMIN_RESET_PIN...': { hi: 'ADMIN_RESET_PIN दर्ज करें...', mr: 'ADMIN_RESET_PIN टाका...' },
  'Wipe Database (Start Empty)': { hi: 'डेटाबेस साफ़ करें (खाली शुरू करें)', mr: 'डेटाबेस रिकामा करा (नव्याने सुरू करा)' },
  'Repopulate Clean Showcase Demo': { hi: 'स्वच्छ डेमो डेटा पुनः लोड करें', mr: 'स्वच्छ डेमो डेटा पुन्हा लोड करा' },
  'Add Rich Showcase Data (Keep Existing)': {
    hi: 'डेमो डेटा जोड़ें (मौजूदा डेटा रखें)',
    mr: 'डेमो डेटा जोडा (विद्यमान डेटा ठेवा)',
  },
  'Clears all products, batches, customers, sales, invoices, deals & suppliers to zero so you can start completely fresh.': {
    hi: 'सभी उत्पाद, बैच, ग्राहक, बिक्री, इनवॉइस और सप्लायर हटाकर बिल्कुल नए सिरे से शुरुआत करें।',
    mr: 'सर्व उत्पादने, बॅचेस, ग्राहक, विक्री, इनव्हॉइस आणि पुरवठादार काढून पूर्णपणे नव्याने सुरुवात करा.',
  },
  'Resets all tables to a fresh 30-SKU, 10-customer, 14-day live demo baseline across all 3 MCP servers.': {
    hi: 'सभी टेबल को 30 उत्पाद, 10 ग्राहक और 14-दिन के लाइव डेमो डेटा पर रीसेट करता है।',
    mr: 'सर्व टेबल्स 30 उत्पादने, 10 ग्राहक आणि 14 दिवसांच्या लाइव्ह डेमो डेटावर रीसेट करते.',
  },
  'Adds extra products (0%–40% GST), B2B customers, 6 suppliers & 14-day sales without deleting anything you created.': {
    hi: 'आपके बनाए डेटा को हटाए बिना अतिरिक्त उत्पाद (0%–40% GST), ग्राहक, 6 सप्लायर और 14-दिन की बिक्री जोड़ता है।',
    mr: 'तुम्ही तयार केलेला डेटा न हटवता अतिरिक्त उत्पादने (0%–40% GST), ग्राहक, 6 पुरवठादार आणि 14 दिवसांची विक्री जोडते.',
  },

  // === Product Categories ===
  Dairy: { hi: 'डेयरी', mr: 'डेअरी' },
  'Fresh Milk & Paneer': { hi: 'ताज़ा दूध और पनीर', mr: 'ताजे दूध आणि पनीर' },
  Bakery: { hi: 'बेकरी', mr: 'बेकरी' },
  Eggs: { hi: 'अंडे', mr: 'अंडी' },
  Staples: { hi: 'किराना / स्टेपल्स', mr: 'किराणा / धान्य' },
  Grains: { hi: 'अनाज', mr: 'धान्य' },
  'Edible Oils': { hi: 'खाद्य तेल', mr: 'खाद्यतेल' },
  Spices: { hi: 'मसाले', mr: 'मसाले' },
  Snacks: { hi: 'नाश्ता / स्नैक्स', mr: 'स्नॅक्स / खाऊ' },
  Confectionery: { hi: 'मिठाई / चॉकलेट', mr: 'चॉकलेट / मिठाई' },
  Beverages: { hi: 'पेय पदार्थ', mr: 'पेये' },
  'Aerated Drinks': { hi: 'कोल्ड ड्रिंक्स', mr: 'शीतपेये' },
  'Personal Care': { hi: 'पर्सनल केयर', mr: 'पर्सनल केअर' },
  Household: { hi: 'घरेलू सामान', mr: 'घरगुती वस्तू' },
  OTC: { hi: 'दवाइयाँ (OTC)', mr: 'औषधे (OTC)' },
  Gourmet: { hi: 'गॉरमेट', mr: 'गॉरमेट' },
  Stationery: { hi: 'स्टेशनरी', mr: 'स्टेशनरी' },

  // === Remaining visible UI (buttons, errors, settings, placeholders) ===
  "Action Completed": { hi: "काम पूरा हुआ", mr: "काम पूर्ण झाले" },
  "Add Deal": { hi: "डील जोड़ें", mr: "डील जोडा" },
  "Add a product in Inventory or load Demo Data first.": { hi: "पहले इन्वेंटरी में उत्पाद जोड़ें या डेमो डेटा लोड करें।", mr: "आधी इन्व्हेंटरीमध्ये उत्पादन जोडा किंवा डेमो डेटा लोड करा." },
  "Added opportunity to CRM pipeline.": { hi: "ग्राहक पाइपलाइन में अवसर जोड़ा गया।", mr: "ग्राहक पाइपलाइनमध्ये संधी जोडली." },
  "Adding...": { hi: "जोड़ा जा रहा है...", mr: "जोडले जात आहे..." },
  "Address not set": { hi: "पता नहीं है", mr: "पत्ता दिलेला नाही" },
  "All items are above reorder thresholds. Use Manual Restock Orders to draft an order anytime.": { hi: "सभी सामान रीऑर्डर सीमा से ऊपर है। कभी भी मैन्युअल रीस्टॉक ऑर्डर से ऑर्डर बना सकते हैं।", mr: "सर्व माल रीऑर्डर मर्यादेपेक्षा जास्त आहे. कधीही मॅन्युअल रीस्टॉक ऑर्डरने ऑर्डर तयार करता येईल." },
  "Andhra Pradesh (37)": { hi: "आंध्र प्रदेश (37)", mr: "आंध्र प्रदेश (37)" },
  "App installed! You can now launch it from your desktop or home screen.": { hi: "ऐप इंस्टॉल हो गया! अब इसे डेस्कटॉप या होम स्क्रीन से खोलें।", mr: "अ‍ॅप इंस्टॉल झाले! आता ते डेस्कटॉप किंवा होम स्क्रीनवरून उघडा." },
  "Apply Adjustment": { hi: "समायोजन लागू करें", mr: "समायोजन लागू करा" },
  "Applying...": { hi: "लागू हो रहा है...", mr: "लागू होत आहे..." },
  "Assam (18)": { hi: "असम (18)", mr: "आसाम (18)" },
  "Auto": { hi: "ऑटो", mr: "ऑटो" },
  "Auto-Failover:": { hi: "ऑटो-फेलओवर:", mr: "ऑटो-फेलओव्हर:" },
  "Auto-Poll (12s)": { hi: "ऑटो-पोल (12 सेकंड)", mr: "ऑटो-पोल (12 सेकंद)" },
  "Auto-Watch (10s)": { hi: "ऑटो-वॉच (10 सेकंड)", mr: "ऑटो-वॉच (10 सेकंद)" },
  "Auto-Watch: ON": { hi: "ऑटो-वॉच: चालू", mr: "ऑटो-वॉच: सुरू" },
  "Auto-billing failed": { hi: "ऑटो-बिलिंग नहीं हो सकी", mr: "ऑटो-बिलिंग झाली नाही" },
  "Back store": { hi: "पिछला स्टोर", mr: "मागील स्टोअर" },
  "Bihar (10)": { hi: "बिहार (10)", mr: "बिहार (10)" },
  "Billing": { hi: "बिलिंग", mr: "बिलिंग" },
  "Billing via MCP...": { hi: "MCP से बिल बन रहा है...", mr: "MCP ने बिल तयार होत आहे..." },
  "Browser SpeechSynthesis": { hi: "ब्राउज़र वाणी", mr: "ब्राउझर आवाज" },
  "Browser Web Speech API": { hi: "ब्राउज़र वाणी API", mr: "ब्राउझर आवाज API" },
  "Browser voice capture unavailable — type below or tap a pill.": { hi: "ब्राउज़र से आवाज़ नहीं ली जा सकती — नीचे लिखें या सुझाव दबाएँ।", mr: "ब्राउझरमधून आवाज घेता येत नाही — खाली लिहा किंवा सूचना दाबा." },
  "Built-in Fast Engine": { hi: "अंदरूनी तेज़ इंजन", mr: "अंगभूत जलद इंजिन" },
  "CGST + SGST (Incl.)": { hi: "CGST + SGST (सहित)", mr: "CGST + SGST (सह)" },
  "CRM & Pipeline": { hi: "ग्राहक और पाइपलाइन", mr: "ग्राहक आणि पाइपलाइन" },
  "Camera & Document OCR (Send to Assistant or Inventory)": { hi: "कैमरा और दस्तावेज़ OCR (असिस्टेंट या इन्वेंटरी को भेजें)", mr: "कॅमेरा आणि कागद OCR (असिस्टंट किंवा इन्व्हेंटरीकडे पाठवा)" },
  "Camera API unavailable in this browser. Use a USB scanner or click product barcodes below.": { hi: "इस ब्राउज़र में कैमरा उपलब्ध नहीं है। USB स्कैनर का उपयोग करें या नीचे बारकोड दबाएँ।", mr: "या ब्राउझरमध्ये कॅमेरा उपलब्ध नाही. USB स्कॅनर वापरा किंवा खालील बारकोड दाबा." },
  "Camera OCR Scanner": { hi: "कैमरा OCR स्कैनर", mr: "कॅमेरा OCR स्कॅनर" },
  "Camera Scan": { hi: "कैमरा स्कैन", mr: "कॅमेरा स्कॅन" },
  "Camera permission denied. You can still use a USB barcode gun or quick-scan cards below.": { hi: "कैमरा अनुमति नहीं मिली। USB बारकोड गन या नीचे के कार्ड इस्तेमाल कर सकते हैं।", mr: "कॅमेरा परवानगी नाकारली. USB बारकोड गन किंवा खालील कार्ड वापरू शकता." },
  "Cancel Edit": { hi: "संपादन रद्द करें", mr: "संपादन रद्द करा" },
  "Cannot delete supplier linked to SKUs": { hi: "उत्पादों से जुड़े सप्लायर को हटा नहीं सकते", mr: "उत्पादनांशी जोडलेला पुरवठादार काढता येत नाही" },
  "Cart Mode": { hi: "कार्ट मोड", mr: "कार्ट मोड" },
  "Chhattisgarh (22)": { hi: "छत्तीसगढ़ (22)", mr: "छत्तीसगड (22)" },
  "Click to record custom shortcut key": { hi: "अपनी शॉर्टकट कुंजी रिकॉर्ड करने के लिए दबाएँ", mr: "स्वतःची शॉर्टकट की नोंदवण्यासाठी दाबा" },
  "Confirm Seed": { hi: "डेमो डेटा की पुष्टि करें", mr: "डेमो डेटाची खात्री करा" },
  "Confirm Top-Up": { hi: "टॉप-अप की पुष्टि करें", mr: "टॉप-अपची खात्री करा" },
  "Connecting": { hi: "कनेक्ट हो रहा है", mr: "जोडत आहे" },
  "Could not add employee": { hi: "कर्मचारी नहीं जुड़ सका", mr: "कर्मचारी जोडता आला नाही" },
  "Could not assign barcodes": { hi: "बारकोड नहीं जुड़ सके", mr: "बारकोड जोडता आले नाहीत" },
  "Could not hear clearly — try again or type below.": { hi: "आवाज़ साफ़ नहीं सुनाई दी — फिर कोशिश करें या नीचे लिखें।", mr: "आवाज स्पष्ट ऐकू आला नाही — पुन्हा प्रयत्न करा किंवा खाली लिहा." },
  "Could not pair unit": { hi: "यूनिट नहीं जुड़ सकी", mr: "युनिट जोडता आले नाही" },
  "Could not record punch": { hi: "हाजिरी दर्ज नहीं हो सकी", mr: "हजेरी नोंदवता आली नाही" },
  "Could not update alert": { hi: "अलर्ट अपडेट नहीं हो सका", mr: "अलर्ट अपडेट करता आला नाही" },
  "Could not update door": { hi: "दरवाज़े की स्थिति अपडेट नहीं हुई", mr: "दाराची स्थिती अपडेट करता आली नाही" },
  "Could not update model": { hi: "मॉडल अपडेट नहीं हो सका", mr: "मॉडेल अपडेट करता आले नाही" },
  "Could not update product": { hi: "उत्पाद अपडेट नहीं हो सका", mr: "उत्पादन अपडेट करता आले नाही" },
  "Counter": { hi: "काउंटर", mr: "काउंटर" },
  "Counter Sale": { hi: "काउंटर बिक्री", mr: "काउंटर विक्री" },
  "Create Account": { hi: "खाता बनाएँ", mr: "खाते तयार करा" },
  "Create Product": { hi: "उत्पाद बनाएँ", mr: "उत्पादन तयार करा" },
  "Create Quotation": { hi: "कोटेशन बनाएँ", mr: "कोटेशन तयार करा" },
  "Creating...": { hi: "बन रहा है...", mr: "तयार होत आहे..." },
  "Credit Sale": { hi: "उधार बिक्री", mr: "उधार विक्री" },
  "Customer removed": { hi: "ग्राहक हटाया गया", mr: "ग्राहक काढला" },
  "Cycle count adjustment": { hi: "स्टॉक गिनती समायोजन", mr: "स्टॉक मोजणी समायोजन" },
  "Dairy & Bakery": { hi: "डेयरी और बेकरी", mr: "डेअरी आणि बेकरी" },
  "Database operation failed.": { hi: "डेटाबेस काम नहीं हो सका।", mr: "डेटाबेस काम झाले नाही." },
  "Database wiped clean.": { hi: "डेटाबेस साफ़ हो गया।", mr: "डेटाबेस स्वच्छ केला." },
  "Delhi (07)": { hi: "दिल्ली (07)", mr: "दिल्ली (07)" },
  "Delivery": { hi: "डिलीवरी", mr: "डिलिव्हरी" },
  "Demo": { hi: "डेमो", mr: "डेमो" },
  "Demo Bill Parser": { hi: "डेमो बिल रीडर", mr: "डेमो बिल वाचक" },
  "Demo Customer": { hi: "डेमो ग्राहक", mr: "डेमो ग्राहक" },
  "Demo data reset to rich 30-SKU baseline.": { hi: "डेमो डेटा 30 उत्पादों पर रीसेट हो गया।", mr: "डेमो डेटा 30 उत्पादनांवर रीसेट झाला." },
  "Door Closed": { hi: "दरवाज़ा बंद", mr: "दार बंद" },
  "Door Open": { hi: "दरवाज़ा खुला", mr: "दार उघडे" },
  "Due Settled": { hi: "बकाया चुकता", mr: "बाकी भरले" },
  "Dwell": { hi: "रुकने का समय", mr: "थांबण्याची वेळ" },
  "Edit / Refine": { hi: "बदलें / सुधारें", mr: "बदला / सुधारा" },
  "Edited stock level in product modal": { hi: "उत्पाद विंडो में स्टॉक बदला गया", mr: "उत्पादन विंडोमध्ये स्टॉक बदलला" },
  "Empty Store": { hi: "खाली दुकान", mr: "रिकामे दुकान" },
  "Enter a valid email address or leave blank.": { hi: "सही ईमेल लिखें या खाली छोड़ें।", mr: "योग्य ईमेल लिहा किंवा रिकामे सोडा." },
  "Enter a valid recipient email address.": { hi: "प्राप्तकर्ता का सही ईमेल लिखें।", mr: "प्राप्तकर्त्याचा योग्य ईमेल लिहा." },
  "Enter your Admin PIN (ADMIN_RESET_PIN) to run this database action.": { hi: "यह डेटाबेस काम करने के लिए एडमिन PIN (ADMIN_RESET_PIN) डालें।", mr: "हे डेटाबेस काम करण्यासाठी अ‍ॅडमिन PIN (ADMIN_RESET_PIN) टाका." },
  "Event": { hi: "घटना", mr: "घटना" },
  "Extract details from this scanned document and tell me what to do": { hi: "इस स्कैन दस्तावेज़ से विवरण निकालें और बताएँ क्या करना है", mr: "या स्कॅन कागदातून तपशील काढा आणि काय करायचे ते सांगा" },
  "Failed to add scanned items": { hi: "स्कैन आइटम नहीं जुड़ सके", mr: "स्कॅन वस्तू जोडता आल्या नाहीत" },
  "Failed to add supplier": { hi: "सप्लायर नहीं जुड़ सका", mr: "पुरवठादार जोडता आला नाही" },
  "Failed to adjust stock": { hi: "स्टॉक समायोजन नहीं हो सका", mr: "स्टॉक समायोजन झाले नाही" },
  "Failed to confirm order": { hi: "ऑर्डर की पुष्टि नहीं हुई", mr: "ऑर्डरची खात्री झाली नाही" },
  "Failed to create GST invoice": { hi: "GST इनवॉइस नहीं बन सका", mr: "GST इनव्हॉइस तयार झाली नाही" },
  "Failed to create deal": { hi: "डील नहीं बन सकी", mr: "डील तयार झाली नाही" },
  "Failed to create invoice": { hi: "इनवॉइस नहीं बन सका", mr: "इनव्हॉइस तयार झाली नाही" },
  "Failed to create manual restock order": { hi: "मैन्युअल रीस्टॉक ऑर्डर नहीं बन सका", mr: "मॅन्युअल रीस्टॉक ऑर्डर तयार झाला नाही" },
  "Failed to create product": { hi: "उत्पाद नहीं बन सका", mr: "उत्पादन तयार झाले नाही" },
  "Failed to create quotation": { hi: "कोटेशन नहीं बन सका", mr: "कोटेशन तयार झाले नाही" },
  "Failed to fetch dashboard": { hi: "डैशबोर्ड लोड नहीं हो सका", mr: "डॅशबोर्ड लोड झाला नाही" },
  "Failed to load CCTV addon": { hi: "CCTV ऐड-ऑन लोड नहीं हुआ", mr: "CCTV अ‍ॅड-ऑन लोड झाले नाही" },
  "Failed to load MCP topology": { hi: "MCP टोपोलॉजी लोड नहीं हुई", mr: "MCP टोपोलॉजी लोड झाली नाही" },
  "Failed to load employee log": { hi: "कर्मचारी लॉग लोड नहीं हुआ", mr: "कर्मचारी नोंद लोड झाली नाही" },
  "Failed to load fridges": { hi: "फ्रिज लोड नहीं हुए", mr: "फ्रिज लोड झाले नाहीत" },
  "Failed to mark invoice paid": { hi: "इनवॉइस भुगतान दर्ज नहीं हो सका", mr: "इनव्हॉइस पेमेंट नोंदवता आले नाही" },
  "Failed to move deal": { hi: "डील नहीं खिसक सकी", mr: "डील हलवता आली नाही" },
  "Failed to probe MCP topology": { hi: "MCP टोपोलॉजी जाँच नहीं हो सकी", mr: "MCP टोपोलॉजी तपासता आली नाही" },
  "Failed to reset settings.": { hi: "सेटिंग्स रीसेट नहीं हुईं।", mr: "सेटिंग्ज रीसेट झाल्या नाहीत." },
  "Failed to save API keys.": { hi: "API कुंजी सहेजी नहीं जा सकीं।", mr: "API की जतन करता आल्या नाहीत." },
  "Failed to save store profile.": { hi: "दुकान प्रोफ़ाइल सहेजी नहीं जा सकी।", mr: "दुकान प्रोफाइल जतन करता आली नाही." },
  "Failed to send email.": { hi: "ईमेल नहीं भेजा जा सका।", mr: "ईमेल पाठवता आला नाही." },
  "Failed to update batch": { hi: "बैच अपडेट नहीं हो सका", mr: "बॅच अपडेट करता आला नाही" },
  "Failed to update supplier": { hi: "सप्लायर अपडेट नहीं हो सका", mr: "पुरवठादार अपडेट करता आला नाही" },
  "Finish and send voice": { hi: "आवाज़ पूरा करके भेजें", mr: "आवाज पूर्ण करून पाठवा" },
  "GSTIN must be 15 characters (e.g. 27AABCT1234F1Z5), or leave blank if unregistered.": { hi: "GSTIN 15 अक्षर का होना चाहिए (जैसे 27AABCT1234F1Z5), या बिना रजिस्ट्रेशन के खाली छोड़ें।", mr: "GSTIN 15 अक्षरी असावा (उदा. 27AABCT1234F1Z5), किंवा नोंदणी नसल्यास रिकामा सोडा." },
  "GSTIN:": { hi: "GSTIN:", mr: "GSTIN:" },
  "General Wholesale": { hi: "सामान्य थोक", mr: "सामान्य घाऊक" },
  "Generate & View GST Bill": { hi: "GST बिल बनाएँ और देखें", mr: "GST बिल तयार करा आणि पहा" },
  "Generating...": { hi: "बन रहा है...", mr: "तयार होत आहे..." },
  "Goa (30)": { hi: "गोवा (30)", mr: "गोवा (30)" },
  "Gujarat (24)": { hi: "गुजरात (24)", mr: "गुजरात (24)" },
  "Hands-Free Auto-Bill": { hi: "हाथ-मुक्त ऑटो-बिल", mr: "हातमुक्त ऑटो-बिल" },
  "Haryana (06)": { hi: "हरियाणा (06)", mr: "हरियाणा (06)" },
  "Hide extracted text": { hi: "निकाला गया टेक्स्ट छिपाएँ", mr: "काढलेला मजकूर लपवा" },
  "Home": { hi: "होम", mr: "होम" },
  "Inspect AI model & failover info": { hi: "AI मॉडल और फेलओवर जानकारी देखें", mr: "AI मॉडेल आणि फेलओव्हर माहिती पहा" },
  "Instant Auto-Bill is ON — every scanned product bills automatically into your ledger & GST invoices.": { hi: "तुरंत ऑटो-बिल चालू है — हर स्कैन उत्पाद अपने आप खाते और GST इनवॉइस में जुड़ जाएगा।", mr: "त्वरित ऑटो-बिल सुरू आहे — प्रत्येक स्कॅन उत्पादन आपोआप खात्यात आणि GST इनव्हॉइसमध्ये जाईल." },
  "Instant Auto-Bill: OFF": { hi: "तुरंत ऑटो-बिल: बंद", mr: "त्वरित ऑटो-बिल: बंद" },
  "Instant Auto-Bill: ON": { hi: "तुरंत ऑटो-बिल: चालू", mr: "त्वरित ऑटो-बिल: सुरू" },
  "Instant QR": { hi: "तुरंत QR", mr: "त्वरित QR" },
  "Invalid JSON in arguments box.": { hi: "आर्गुमेंट बॉक्स में JSON गलत है।", mr: "आर्गुमेंट बॉक्समधील JSON चुकीचा आहे." },
  "Inventory ERP": { hi: "इन्वेंटरी ERP", mr: "इन्व्हेंटरी ERP" },
  "Inventory adjustment": { hi: "इन्वेंटरी समायोजन", mr: "इन्व्हेंटरी समायोजन" },
  "Jharkhand (20)": { hi: "झारखंड (20)", mr: "झारखंड (20)" },
  "Karnataka (29)": { hi: "कर्नाटक (29)", mr: "कर्नाटक (29)" },
  "Kerala (32)": { hi: "केरल (32)", mr: "केरळ (32)" },
  "Layer 1 · Multi-Tab ERP Workspaces (Auto-synced across tabs & devices)": { hi: "परत 1 · कई टैब वाले ERP वर्कस्पेस (टैब और डिवाइस पर अपने आप सिंक)", mr: "थर 1 · अनेक टॅबचे ERP वर्कस्पेस (टॅब आणि डिव्हाइसवर आपोआप सिंक)" },
  "Listen": { hi: "सुनें", mr: "ऐका" },
  "Listening... speak naturally": { hi: "सुन रहे हैं... सामान्य तरीके से बोलें", mr: "ऐकत आहे... नैसर्गिकपणे बोला" },
  "Live": { hi: "लाइव", mr: "लाइव्ह" },
  "Live AI Mode": { hi: "लाइव AI मोड", mr: "लाइव्ह AI मोड" },
  "Live Poll: ON": { hi: "लाइव पोल: चालू", mr: "लाइव्ह पोल: सुरू" },
  "Live camera preview is active, but native BarcodeDetector is not enabled in this browser. Use a USB barcode gun or tap any product barcode below.": { hi: "कैमरा चालू है, लेकिन इस ब्राउज़र में बारकोड डिटेक्टर नहीं है। USB बारकोड गन का उपयोग करें या नीचे बारकोड दबाएँ।", mr: "कॅमेरा सुरू आहे, पण या ब्राउझरमध्ये बारकोड डिटेक्टर नाही. USB बारकोड गन वापरा किंवा खालील बारकोड दाबा." },
  "Loading...": { hi: "लोड हो रहा है...", mr: "लोड होत आहे..." },
  "Madhya Pradesh (23)": { hi: "मध्य प्रदेश (23)", mr: "मध्य प्रदेश (23)" },
  "Maharashtra (27)": { hi: "महाराष्ट्र (27)", mr: "महाराष्ट्र (27)" },
  "Managed Server Key Pool": { hi: "सर्वर कुंजी पूल", mr: "सर्व्हर की पूल" },
  "Manager": { hi: "मैनेजर", mr: "मॅनेजर" },
  "Manual Entry": { hi: "मैन्युअल एंट्री", mr: "मॅन्युअल नोंद" },
  "Manual Supplier Bill Entry": { hi: "सप्लायर बिल हाथ से डालें", mr: "पुरवठादार बिल हाताने टाका" },
  "Mark Closed": { hi: "बंद चिह्नित करें", mr: "बंद म्हणून चिन्हांकित करा" },
  "Mark Open": { hi: "खुला चिह्नित करें", mr: "उघडे म्हणून चिन्हांकित करा" },
  "Microphone access denied — type below or tap a suggestion.": { hi: "माइक्रोफ़ोन की अनुमति नहीं मिली — नीचे लिखें या सुझाव दबाएँ।", mr: "मायक्रोफोन परवानगी नाकारली — खाली लिहा किंवा सूचना दाबा." },
  "Microphone access denied.": { hi: "माइक्रोफ़ोन की अनुमति नहीं मिली।", mr: "मायक्रोफोन परवानगी नाकारली." },
  "NEFT / IMPS": { hi: "NEFT / IMPS", mr: "NEFT / IMPS" },
  "New Customer Added": { hi: "नया ग्राहक जुड़ा", mr: "नवा ग्राहक जोडला" },
  "New Deal": { hi: "नई डील", mr: "नवी डील" },
  "No address": { hi: "पता नहीं", mr: "पत्ता नाही" },
  "No customer email address on file": { hi: "ग्राहक का ईमेल दर्ज नहीं है", mr: "ग्राहकाचा ईमेल नोंदलेला नाही" },
  "No customers match your filter.": { hi: "इस फ़िल्टर पर कोई ग्राहक नहीं मिला।", mr: "या फिल्टरवर ग्राहक सापडला नाही." },
  "No itemized orders or bills found yet.": { hi: "अभी कोई आइटम वाला ऑर्डर या बिल नहीं है।", mr: "अजून कोणताही आयटमचा ऑर्डर किंवा बिल नाही." },
  "No phone": { hi: "फ़ोन नहीं", mr: "फोन नाही" },
  "No punches yet": { hi: "अभी कोई हाजिरी नहीं", mr: "अजून हजेरी नाही" },
  "No sales recorded yet": { hi: "अभी कोई बिक्री दर्ज नहीं", mr: "अजून विक्री नोंदलेली नाही" },
  "OCR Receipt": { hi: "OCR रसीद", mr: "OCR पावती" },
  "OCR scan failed. Please try again.": { hi: "OCR स्कैन नहीं हो सका। फिर कोशिश करें।", mr: "OCR स्कॅन झाले नाही. पुन्हा प्रयत्न करा." },
  "Odisha (21)": { hi: "ओडिशा (21)", mr: "ओडिशा (21)" },
  "On Account": { hi: "उधार खाते पर", mr: "उधार खात्यावर" },
  "On Shift": { hi: "शिफ्ट पर", mr: "शिफ्टवर" },
  "POS Swipe": { hi: "POS स्वाइप", mr: "POS स्वाइप" },
  "Packaged Foods": { hi: "पैक्ड खाद्य", mr: "पॅक केलेले अन्न" },
  "Paused": { hi: "रुका हुआ", mr: "थांबवले" },
  "Payment": { hi: "भुगतान", mr: "पेमेंट" },
  "Personal & Home Care": { hi: "पर्सनल और होम केयर", mr: "पर्सनल आणि होम केअर" },
  "Phone not set": { hi: "फ़ोन नहीं है", mr: "फोन दिलेला नाही" },
  "Press and hold your shortcut while speaking; release to send.": { hi: "बोलते समय शॉर्टकट दबाए रखें; भेजने के लिए छोड़ें।", mr: "बोलताना शॉर्टकट धरून ठेवा; पाठवण्यासाठी सोडा." },
  "Press any key or combo now (e.g. Right Alt + Space, Esc to cancel)...": { hi: "अभी कोई कुंजी या कॉम्बो दबाएँ (जैसे Right Alt + Space, रद्द करने के लिए Esc)...", mr: "आता कोणतीही की किंवा कॉम्बो दाबा (उदा. Right Alt + Space, रद्द करण्यासाठी Esc)..." },
  "Printed": { hi: "प्रिंट हो गया", mr: "प्रिंट झाले" },
  "Priority FEFO Sell-Through": { hi: "प्राथमिक FEFO बिक्री", mr: "प्राधान्य FEFO विक्री" },
  "Process this scanned document": { hi: "इस स्कैन दस्तावेज़ पर काम करें", mr: "या स्कॅन कागदावर काम करा" },
  "Punjab (03)": { hi: "पंजाब (03)", mr: "पंजाब (03)" },
  "Rajasthan (08)": { hi: "राजस्थान (08)", mr: "राजस्थान (08)" },
  "Read this scanned document and help me process it": { hi: "यह स्कैन दस्तावेज़ पढ़ें और इसे निपटाने में मदद करें", mr: "हा स्कॅन कागद वाचा आणि तो पूर्ण करण्यात मदत करा" },
  "Recording was too short — hold or tap mic, speak clearly, then send.": { hi: "रिकॉर्डिंग बहुत छोटी थी — माइक दबाएँ, साफ़ बोलें, फिर भेजें।", mr: "रेकॉर्डिंग खूप लहान होती — माइक दाबा, स्पष्ट बोला, मग पाठवा." },
  "Recording...": { hi: "रिकॉर्ड हो रहा है...", mr: "रेकॉर्ड होत आहे..." },
  "Restock Orders Ready": { hi: "रीस्टॉक ऑर्डर तैयार", mr: "रीस्टॉक ऑर्डर तयार" },
  "Rich showcase demo data loaded.": { hi: "भरा हुआ डेमो डेटा लोड हो गया।", mr: "भरलेला डेमो डेटा लोड झाला." },
  "SKUs": { hi: "उत्पाद", mr: "उत्पादने" },
  "Sales Desk": { hi: "सेल्स डेस्क", mr: "विक्री डेस्क" },
  "Sample OCR failed": { hi: "नमूना OCR नहीं हो सका", mr: "नमुना OCR झाले नाही" },
  "Save Customer Details": { hi: "ग्राहक विवरण सहेजें", mr: "ग्राहक तपशील जतन करा" },
  "Save Keys": { hi: "कुंजियाँ सहेजें", mr: "की जतन करा" },
  "Save Store Profile": { hi: "दुकान प्रोफ़ाइल सहेजें", mr: "दुकान प्रोफाइल जतन करा" },
  "Saving...": { hi: "सहेजा जा रहा है...", mr: "जतन होत आहे..." },
  "Scan a barcode or tap any product label on the left to queue items for instant billing.": { hi: "तुरंत बिल के लिए बारकोड स्कैन करें या बाईं ओर उत्पाद लेबल दबाएँ।", mr: "त्वरित बिलासाठी बारकोड स्कॅन करा किंवा डावीकडील उत्पादन लेबल दाबा." },
  "Scan bill or product with Camera OCR": { hi: "कैमरा OCR से बिल या उत्पाद स्कैन करें", mr: "कॅमेरा OCR ने बिल किंवा उत्पादन स्कॅन करा" },
  "Scan bill or product with camera": { hi: "कैमरे से बिल या उत्पाद स्कैन करें", mr: "कॅमेर्याने बिल किंवा उत्पादन स्कॅन करा" },
  "Scan document or bill with camera": { hi: "कैमरे से दस्तावेज़ या बिल स्कैन करें", mr: "कॅमेर्याने कागद किंवा बिल स्कॅन करा" },
  "Scan failed": { hi: "स्कैन नहीं हो सका", mr: "स्कॅन झाले नाही" },
  "Scan with USB gun or enter EAN-13 / SKU code (e.g. 8901000000001 or AMUL-MLK-500)...": { hi: "USB गन से स्कैन करें या EAN-13 / SKU कोड लिखें (जैसे 8901000000001 या AMUL-MLK-500)...", mr: "USB गनने स्कॅन करा किंवा EAN-13 / SKU कोड लिहा (उदा. 8901000000001 किंवा AMUL-MLK-500)..." },
  "Scan with camera": { hi: "कैमरे से स्कैन करें", mr: "कॅमेर्याने स्कॅन करा" },
  "Scanned Document": { hi: "स्कैन किया दस्तावेज़", mr: "स्कॅन केलेला कागद" },
  "Scanned document": { hi: "स्कैन किया दस्तावेज़", mr: "स्कॅन केलेला कागद" },
  "Scanning low-stock SKUs across suppliers...": { hi: "सप्लायरों के कम स्टॉक उत्पाद देखे जा रहे हैं...", mr: "पुरवठादारांची कमी स्टॉक उत्पादने तपासली जात आहेत..." },
  "Select a customer account before billing on Store Credit.": { hi: "उधार बिल से पहले ग्राहक खाता चुनें।", mr: "उधार बिलापूर्वी ग्राहक खाते निवडा." },
  "Send to Email": { hi: "ईमेल पर भेजें", mr: "ईमेलवर पाठवा" },
  "Sensor read failed": { hi: "सेंसर रीडिंग नहीं मिली", mr: "सेन्सर रीडिंग मिळाली नाही" },
  "Set ADMIN_RESET_PIN in Cloudflare Secrets": { hi: "Cloudflare Secrets में ADMIN_RESET_PIN सेट करें", mr: "Cloudflare Secrets मध्ये ADMIN_RESET_PIN सेट करा" },
  "Set Shop GSTIN": { hi: "दुकान GSTIN सेट करें", mr: "दुकान GSTIN सेट करा" },
  "Signed Out": { hi: "शिफ्ट समाप्त", mr: "शिफ्ट संपली" },
  "Tap shortcut once to start talking, tap again to finish & send.": { hi: "बोलना शुरू करने के लिए शॉर्टकट एक बार दबाएँ, खत्म करके भेजने के लिए फिर दबाएँ।", mr: "बोलणे सुरू करण्यासाठी शॉर्टकट एकदा दाबा, संपवून पाठवण्यासाठी पुन्हा दाबा." },
  "Tap shortcut twice quickly to start hands-free dictation; tap once to stop.": { hi: "हाथ-मुक्त बोलने के लिए शॉर्टकट दो बार जल्दी दबाएँ; रोकने के लिए एक बार दबाएँ।", mr: "हातमुक्त बोलण्यासाठी शॉर्टकट दोनदा लवकर दाबा; थांबवण्यासाठी एकदा दाबा." },
  "Slab": { hi: "स्लैब", mr: "स्लॅब" },
  "Snacks & Beverages": { hi: "स्नैक्स और पेय", mr: "स्नॅक्स आणि पेये" },
  "Staff": { hi: "कर्मचारी", mr: "कर्मचारी" },
  "Staples & Grains": { hi: "किराना और अनाज", mr: "किराणा आणि धान्य" },
  "Start Camera Scanner": { hi: "कैमरा स्कैनर शुरू करें", mr: "कॅमेरा स्कॅनर सुरू करा" },
  "State:": { hi: "राज्य:", mr: "राज्य:" },
  "Stop Audio": { hi: "आवाज़ रोकें", mr: "आवाज थांबवा" },
  "Stop Camera": { hi: "कैमरा रोकें", mr: "कॅमेरा थांबवा" },
  "Suppliers & PO": { hi: "सप्लायर और परचेस ऑर्डर", mr: "पुरवठादार आणि खरेदी ऑर्डर" },
  "Switched": { hi: "बदल गया", mr: "बदलले" },
  "Switched to Zero-Key Demo Mode": { hi: "ज़ीरो-की डेमो मोड पर आ गए", mr: "झिरो-की डेमो मोडवर आलो" },
  "Synced": { hi: "सिंक हुआ", mr: "सिंक झाले" },
  "Tamil Nadu (33)": { hi: "तमिलनाडु (33)", mr: "तामिळनाडू (33)" },
  "Telangana (36)": { hi: "तेलंगाना (36)", mr: "तेलंगणा (36)" },
  "Tomorrow": { hi: "कल", mr: "उद्या" },
  "Track": { hi: "ट्रैक", mr: "ट्रॅक" },
  "Transaction Reverted": { hi: "लेन-देन वापस हुआ", mr: "व्यवहार परत केला" },
  "Transaction Total": { hi: "लेन-देन कुल", mr: "व्यवहार एकूण" },
  "Transcribing speech...": { hi: "बोली लिखी जा रही है...", mr: "बोलणे लिहिले जात आहे..." },
  "Transcribing voice...": { hi: "आवाज़ लिखा जा रहा है...", mr: "आवाज लिहिला जात आहे..." },
  "Transcribing your voice in real time...": { hi: "आपकी आवाज़ तुरंत लिखी जा रही है...", mr: "तुमचा आवाज लगेच लिहिला जात आहे..." },
  "Understanding & running MCP tools...": { hi: "समझकर MCP टूल्स चलाए जा रहे हैं...", mr: "समजून MCP टूल्स चालवले जात आहेत..." },
  "Unregistered / Not Set": { hi: "अनरजिस्टर्ड / सेट नहीं", mr: "नोंदणी नाही / सेट नाही" },
  "Upcoming": { hi: "आने वाले", mr: "येणारे" },
  "Uttar Pradesh (09)": { hi: "उत्तर प्रदेश (09)", mr: "उत्तर प्रदेश (09)" },
  "Uttarakhand (05)": { hi: "उत्तराखंड (05)", mr: "उत्तराखंड (05)" },
  "View raw extracted text": { hi: "निकाला गया मूल टेक्स्ट देखें", mr: "काढलेला मूळ मजकूर पहा" },
  "Voice capture unavailable — type below or tap a pill.": { hi: "आवाज़ नहीं ली जा सकती — नीचे लिखें या सुझाव दबाएँ।", mr: "आवाज घेता येत नाही — खाली लिहा किंवा सूचना दाबा." },
  "Voice recognition is unavailable in this browser — type your command below.": { hi: "इस ब्राउज़र में आवाज़ पहचान नहीं है — नीचे आदेश लिखें।", mr: "या ब्राउझरमध्ये आवाज ओळख नाही — खाली आदेश लिहा." },
  "Voice-first AI retail assistant with FEFO inventory, CBIC GST 2.0 invoicing, customer accounts, Bill OCR, and barcode POS.": { hi: "आवाज़ से चलने वाला रिटेल असिस्टेंट: FEFO इन्वेंटरी, GST बिल, ग्राहक खाते, बिल OCR और बारकोड POS।", mr: "आवाजाने चालणारा रिटेल असिस्टंट: FEFO इन्व्हेंटरी, GST बिल, ग्राहक खाती, बिल OCR आणि बारकोड POS." },
  "Waiting for scan": { hi: "स्कैन की प्रतीक्षा", mr: "स्कॅनची वाट" },
  "West Bengal (19)": { hi: "पश्चिम बंगाल (19)", mr: "पश्चिम बंगाल (19)" },
  "Wipe Database": { hi: "डेटाबेस मिटाएँ", mr: "डेटाबेस पुसा" },
  "Workflow": { hi: "कार्यप्रवाह", mr: "कार्यप्रवाह" },
  "Yes, Wipe All": { hi: "हाँ, सब मिटाएँ", mr: "होय, सर्व पुसा" },
  "Zero-Key Demo Mode": { hi: "ज़ीरो-की डेमो मोड", mr: "झिरो-की डेमो मोड" },
  "(Optional in local dev)": { hi: "(लोकल डेव में वैकल्पिक)", mr: "(लोकल डेव्हमध्ये ऐच्छिक)" },
  "(STT · TTS · OCR)": { hi: "(आवाज़ · बोलना · OCR)", mr: "(आवाज · बोलणे · OCR)" },
  "(this device only — personalizes greetings & AI replies)": { hi: "(सिर्फ़ इस डिवाइस पर — अभिवादन और AI जवाब आपके नाम से)", mr: "(फक्त या डिव्हाइसवर — अभिवादन आणि AI उत्तरे तुमच्या नावाने)" },
  "Updates app header (“by Torus”) & PDF GST invoices": { hi: "ऐप हेडर (“Torus द्वारा”) और PDF GST इनवॉइस अपडेट करता है", mr: "अ‍ॅप हेडर (“Torus द्वारे”) आणि PDF GST इनव्हॉइस अपडेट करते" },
  "Install Torus OS on your phone or desktop as a fast Progressive Web App (PWA) for one-tap home-screen launch, full-screen POS billing, and smooth camera and voice workflows.": { hi: "Torus OS को फ़ोन या कंप्यूटर पर तेज़ प्रोग्रेसिव वेब ऐप (PWA) के रूप में इंस्टॉल करें, ताकि होम स्क्रीन से एक टैप में खुले, पूरा POS बिल बने, और कैमरा व आवाज़ आसानी से चलें।", mr: "Torus OS फोन किंवा संगणकावर जलद प्रोग्रेसिव्ह वेब अ‍ॅप (PWA) म्हणून इंस्टॉल करा, जेणेकरून होम स्क्रीनवरून एका टॅपने उघडेल, पूर्ण POS बिल होईल, आणि कॅमेरा व आवाज सहज चालतील." },
  "To install from this browser, open your browser menu (Share on iOS Safari or the menu on Android / Chrome) and tap Add to Home Screen or Install App.": { hi: "इस ब्राउज़र से इंस्टॉल करने के लिए मेनू खोलें (iOS Safari पर Share, Android / Chrome पर मेनू) और Add to Home Screen या Install App दबाएँ।", mr: "या ब्राउझरमधून इंस्टॉल करण्यासाठी मेनू उघडा (iOS Safari वर Share, Android / Chrome वर मेनू) आणि Add to Home Screen किंवा Install App दाबा." },
  "On mobile, tap the large Ask Torus mic button anytime to speak. Desktop keyboard shortcuts automatically hide on phones.": { hi: "मोबाइल पर कभी भी बड़े Ask Torus माइक बटन को दबाकर बोलें। कंप्यूटर के कीबोर्ड शॉर्टकट फ़ोन पर अपने आप छिप जाते हैं।", mr: "मोबाइलवर कधीही मोठे Ask Torus माइक बटन दाबून बोला. संगणकाचे कीबोर्ड शॉर्टकट फोनवर आपोआप लपतात." },
  "Tip: Unmodified keys like Space automatically pause while you are typing inside a text field.": { hi: "सुझाव: Space जैसी बिना मॉडिफायर की, टेक्स्ट लिखते समय अपने आप रुक जाती है।", mr: "टीप: Space सारखी की, मजकूर लिहिताना आपोआप थांबते." },
  "(Required)": { hi: "(ज़रूरी)", mr: "(आवश्यक)" },
  "Top-Up Data": { hi: "डेटा टॉप-अप", mr: "डेटा टॉप-अप" },
  "Preserve Store Profile (": { hi: "दुकान प्रोफ़ाइल रखें (", mr: "दुकान प्रोफाइल ठेवा (" },
  "Shop Addons": { hi: "दुकान ऐड-ऑन", mr: "दुकान अ‍ॅड-ऑन्स" },
  "live DB": { hi: "लाइव डेटा", mr: "लाइव्ह डेटा" },
  "Live DB": { hi: "लाइव डेटा", mr: "लाइव्ह डेटा" },
  "at risk tomorrow": { hi: "कल एक्सपायर जोखिम", mr: "उद्या एक्सपायरी धोका" },
  "expiring tomorrow": { hi: "कल एक्सपायर होने वाले", mr: "उद्या एक्सपायर होणारे" },
  "low stock": { hi: "कम स्टॉक", mr: "कमी स्टॉक" },
  "customer accounts": { hi: "ग्राहक खाते", mr: "ग्राहक खाती" },
  "e.g. Bill these items to Sharma ji, or create customer from this card...": { hi: "उदाहरण: ये सामान शर्मा जी के नाम बिल करें, या इस कार्ड से ग्राहक बनाएँ...", mr: "उदाहरण: हा माल शर्मा जी यांच्या नावे बिल करा, किंवा या कार्डवरून ग्राहक तयार करा..." },
  "e.g. Make it 3 Amul milk instead of 2 on UPI...": { hi: "उदाहरण: UPI पर 2 की जगह 3 Amul दूध कर दें...", mr: "उदाहरण: UPI वर 2 ऐवजी 3 Amul दूध करा..." },
  "e.g. Monthly Apartment Bulk Supply": { hi: "उदाहरण: महीने की सोसाइटी थोक सप्लाई", mr: "उदाहरण: महिन्याचा सोसायटी घाऊक पुरवठा" },
  "e.g. Morning priority delivery before 8 AM": { hi: "उदाहरण: सुबह 8 बजे से पहले प्राथमिक डिलीवरी", mr: "उदाहरण: सकाळी 8 पूर्वी प्राधान्य डिलिव्हरी" },
  "e.g. Flat 204, Shivaji Nagar": { hi: "उदाहरण: फ्लैट 204, शिवाजी नगर", mr: "उदाहरण: फ्लॅट 204, शिवाजी नगर" },
  "e.g. Shree Ganesh Store": { hi: "उदाहरण: श्री गणेश स्टोर", mr: "उदाहरण: श्री गणेश स्टोअर" },
  "e.g. Amul Masti Dahi 400g": { hi: "उदाहरण: Amul Masti Dahi 400g", mr: "उदाहरण: Amul Masti Dahi 400g" },
  "e.g. Metro Cash & Carry Pune": { hi: "उदाहरण: Metro Cash & Carry Pune", mr: "उदाहरण: Metro Cash & Carry Pune" },
  "e.g. Rajesh Verma": { hi: "उदाहरण: राजेश वर्मा", mr: "उदाहरण: राजेश वर्मा" },
  "e.g. Sharma ji": { hi: "उदाहरण: शर्मा जी", mr: "उदाहरण: शर्मा जी" },
  "e.g. Satya": { hi: "उदाहरण: सत्य", mr: "उदाहरण: सत्य" },
  "e.g. Suresh Patil": { hi: "उदाहरण: सुरेश पाटिल", mr: "उदाहरण: सुरेश पाटील" },
  "Shop 12, FC Road, Shivaji Nagar, Pune - 411004": { hi: "दुकान 12, FC रोड, शिवाजी नगर, पुणे - 411004", mr: "दुकान 12, FC रोड, शिवाजी नगर, पुणे - 411004" },
  "Gemini API Key": { hi: "Gemini API कुंजी", mr: "Gemini API की" },
  "Groq API Key": { hi: "Groq API कुंजी", mr: "Groq API की" },
  "Sarvam AI Key": { hi: "Sarvam AI कुंजी", mr: "Sarvam AI की" },
  "OpenRouter API Key": { hi: "OpenRouter API कुंजी", mr: "OpenRouter API की" },
  "Auto (Smart Failover)": { hi: "ऑटो (स्मार्ट फेलओवर)", mr: "ऑटो (स्मार्ट फेलओव्हर)" },
  "Llama 3.3 70B (Groq)": { hi: "Llama 3.3 70B (Groq)", mr: "Llama 3.3 70B (Groq)" },
  "Nemotron 3.5 (OpenRouter)": { hi: "Nemotron 3.5 (OpenRouter)", mr: "Nemotron 3.5 (OpenRouter)" },
  "Gemini 3.8 Flash": { hi: "Gemini 3.8 Flash", mr: "Gemini 3.8 Flash" },
  "Torus Fast": { hi: "Torus Fast", mr: "Torus Fast" },
  "HTTP REST + SSE + BroadcastChannel Live Sync": { hi: "HTTP REST + SSE + BroadcastChannel लाइव सिंक", mr: "HTTP REST + SSE + BroadcastChannel लाइव्ह सिंक" },
  "MCP Live": { hi: "MCP लाइव", mr: "MCP लाइव्ह" },
  "Cold-chain perishables protected": { hi: "सुरक्षित कोल्ड-चेन उत्पाद", mr: "सुरक्षित कोल्ड-चेन उत्पादने" },
  "FEFO + GST synced to ledger": { hi: "FEFO + GST खाते से सिंक", mr: "FEFO + GST खात्याशी सिंक" },
  "EAN-13 + QR + SKU codes": { hi: "EAN-13 + QR + SKU कोड", mr: "EAN-13 + QR + SKU कोड" },
  "Each inventory SKU has a unique EAN-13 barcode & CBIC GST slab attached.": { hi: "हर उत्पाद का अपना EAN-13 बारकोड और GST स्लैब है।", mr: "प्रत्येक उत्पादनाचा स्वतःचा EAN-13 बारकोड आणि GST स्लॅब आहे." },
  "Category GST (0% / 5% / 18% / 40%) is automatically extracted from each product's MRP": { hi: "हर उत्पाद के MRP से GST (0% / 5% / 18% / 40%) अपने आप निकलता है", mr: "प्रत्येक उत्पादनाच्या MRP मधून GST (0% / 5% / 18% / 40%) आपोआप काढला जातो" },
  "Click the highlighted button again to confirm — affects the shared live store.": { hi: "पुष्टि के लिए हाइलाइट बटन फिर दबाएँ — यह साझा लाइव दुकान पर लागू होगा।", mr: "खात्रीसाठी हायलाइट बटण पुन्हा दाबा — हे सामायिक लाइव्ह दुकानावर लागू होईल." },
  "Edit or refine this entry (will revert & re-apply your corrected command):": { hi: "इस एंट्री को सुधारें (पुराना आदेश हटेगा और सही आदेश फिर लगेगा):", mr: "ही नोंद सुधारा (जुनी आज्ञा काढली जाईल आणि दुरुस्त आज्ञा पुन्हा लागू होईल):" },
  "Free MCP: openrouter/free · Nemotron 3.5 · Gemma 4": { hi: "मुफ़्त MCP: openrouter/free · Nemotron 3.5 · Gemma 4", mr: "मोफत MCP: openrouter/free · Nemotron 3.5 · Gemma 4" },
  "(Free MCP: openrouter/free · Nemotron 3.5 · Gemma 4)": { hi: "(मुफ़्त MCP: openrouter/free · Nemotron 3.5 · Gemma 4)", mr: "(मोफत MCP: openrouter/free · Nemotron 3.5 · Gemma 4)" },
  "billing@yourstore.in": { hi: "billing@yourstore.in", mr: "billing@yourstore.in" },
  "orders@distributor.in": { hi: "orders@distributor.in", mr: "orders@distributor.in" },
  "customer@email.com": { hi: "customer@email.com", mr: "customer@email.com" },
  "rajesh@email.com": { hi: "rajesh@email.com", mr: "rajesh@email.com" },
  "Linked": { hi: "जुड़ा हुआ", mr: "जोडलेले" },
  "Manual": { hi: "मैन्युअल", mr: "मॅन्युअल" },
  "Payment received": { hi: "भुगतान मिला", mr: "पेमेंट मिळाले" },
  "Store Credit": { hi: "उधार खाता", mr: "उधार खाते" },
  "Theme": { hi: "थीम", mr: "थीम" },
  "App Ready": { hi: "ऐप तैयार", mr: "अ‍ॅप तयार" },
  "Trace": { hi: "ट्रेस", mr: "ट्रेस" },
  "Topology": { hi: "टोपोलॉजी", mr: "टोपोलॉजी" },
  "Copy JSON": { hi: "JSON कॉपी करें", mr: "JSON कॉपी करा" },
  "Runtime:": { hi: "रनटाइम:", mr: "रनटाइम:" },
  "Transport:": { hi: "ट्रांसपोर्ट:", mr: "ट्रान्सपोर्ट:" },
  "Base:": { hi: "आधार:", mr: "आधार:" },
  "Customer:": { hi: "ग्राहक:", mr: "ग्राहक:" },
  "1 min": { hi: "1 मिनट", mr: "1 मिनिट" },
  "3 min": { hi: "3 मिनट", mr: "3 मिनिटे" },
  "5 min (Default)": { hi: "5 मिनट (डिफ़ॉल्ट)", mr: "5 मिनिटे (डीफॉल्ट)" },
  "10 min": { hi: "10 मिनट", mr: "10 मिनिटे" },
  "Exp 1d": { hi: "एक्सपायरी 1 दिन", mr: "एक्सपायरी 1 दिवस" },
  "GST PDF": { hi: "GST PDF", mr: "GST PDF" },
  "Add Shop GSTIN": { hi: "दुकान GSTIN जोड़ें", mr: "दुकान GSTIN जोडा" },
  "& GSTIN)": { hi: "और GSTIN)", mr: "आणि GSTIN)" },
  "for one-tap home-screen launch, full-screen POS billing, and smooth camera & voice workflows.": { hi: "ताकि होम स्क्रीन से एक टैप में खुले, पूरा POS बिल बने, और कैमरा व आवाज़ आसानी से चलें।", mr: "जेणेकरून होम स्क्रीनवरून एका टॅपने उघडेल, पूर्ण POS बिल होईल, आणि कॅमेरा व आवाज सहज चालतील." },
  "on iOS Safari or": { hi: "iOS Safari पर या", mr: "iOS Safari वर किंवा" },
  "To install from this browser, open your browser menu (": { hi: "इस ब्राउज़र से इंस्टॉल करने के लिए मेनू खोलें (", mr: "या ब्राउझरमधून इंस्टॉल करण्यासाठी मेनू उघडा (" },
  "automatically pause while you are typing inside a text field.": { hi: "टेक्स्ट लिखते समय अपने आप रुक जाती हैं।", mr: "मजकूर लिहिताना आपोआप थांबतात." },
  "mic button anytime to speak. Desktop keyboard shortcuts automatically hide on phones.": { hi: "माइक बटन कभी भी दबाकर बोलें। कीबोर्ड शॉर्टकट फ़ोन पर अपने आप छिप जाते हैं।", mr: "माइक बटन कधीही दाबून बोला. कीबोर्ड शॉर्टकट फोनवर आपोआप लपतात." },
  "On mobile, tap the large": { hi: "मोबाइल पर बड़ा बटन दबाएँ", mr: "मोबाइलवर मोठे बटन दाबा" },
  "Tip: Unmodified keys like": { hi: "सुझाव: बिना मॉडिफायर की जैसे", mr: "टीप: मॉडिफायर नसलेल्या की जसे" },
  "ADMIN_RESET_PIN Active": { hi: "ADMIN_RESET_PIN सक्रिय", mr: "ADMIN_RESET_PIN सक्रिय" },
  "Voice shortcut set to": { hi: "आवाज़ शॉर्टकट सेट", mr: "आवाज शॉर्टकट सेट" },
  "Could not complete that request": { hi: "यह काम पूरा नहीं हो सका", mr: "ही विनंती पूर्ण करता आली नाही" },
  "Prepared": { hi: "तैयार", mr: "तयार" },
  "supplier order draft(s):": { hi: "सप्लायर ऑर्डर ड्राफ़्ट:", mr: "पुरवठादार ऑर्डर मसुदे:" },
  "No sales recorded in this": { hi: "इस अवधि में कोई बिक्री नहीं", mr: "या कालावधीत विक्री नाही" },
  "days from": { hi: "दिन से", mr: "दिवस पासून" },
  "active days": { hi: "सक्रिय दिन", mr: "सक्रिय दिवस" },
  "Batch(es) to Inventory": { hi: "बैच इन्वेंटरी में", mr: "बॅच इन्व्हेंटरीमध्ये" },
  "item(s)": { hi: "आइटम", mr: "वस्तू" },
  "Supplier Directory": { hi: "सप्लायर निर्देशिका", mr: "पुरवठादार यादी" },
  "Restock Order Drafts": { hi: "रीस्टॉक ऑर्डर ड्राफ़्ट", mr: "रीस्टॉक ऑर्डर मसुदे" },
  "Deals Pipeline": { hi: "डील्स पाइपलाइन", mr: "डील्स पाइपलाइन" },
  "Registered Tools": { hi: "पंजीकृत टूल्स", mr: "नोंदणीकृत टूल्स" },
  "Recent Auto-Billed Scans": { hi: "हाल के ऑटो-बिल स्कैन", mr: "अलीकडील ऑटो-बिल स्कॅन" },
  "Cold-Chain Perishables Protected": { hi: "सुरक्षित कोल्ड-चेन उत्पाद", mr: "सुरक्षित कोल्ड-चेन उत्पादने" },
  "Good morning": { hi: "शुभ प्रभात", mr: "सुप्रभात" },
  "Good afternoon": { hi: "नमस्कार", mr: "नमस्कार" },
  "Good evening": { hi: "शुभ संध्या", mr: "शुभ संध्याकाळ" },
  "Welcome": { hi: "स्वागत है", mr: "स्वागत आहे" },

  "Stock & orders": { hi: "स्टॉक और ऑर्डर", mr: "स्टॉक आणि ऑर्डर्स" },
  "See stock that expires soon, and open customer orders.": {
    hi: "जल्दी एक्सपायर होने वाला स्टॉक और खुले ग्राहक ऑर्डर देखें।",
    mr: "लवकर एक्सपायर होणारा स्टॉक आणि उघडे ग्राहक ऑर्डर्स पहा.",
  },
  "Sell this first": { hi: "यह पहले बेचें", mr: "हे आधी विका" },
  "Sell first": { hi: "पहले बेचें", mr: "आधी विका" },
  "1 day left": { hi: "1 दिन बचा", mr: "1 दिवस बाकी" },
  "All stock is fresh, and there are no open orders.": {
    hi: "सारा स्टॉक ताज़ा है, और कोई खुला ऑर्डर नहीं है।",
    mr: "सर्व स्टॉक ताजा आहे, आणि कोणताही उघडा ऑर्डर नाही.",
  },
  "Product / customer": { hi: "उत्पाद / ग्राहक", mr: "उत्पादन / ग्राहक" },
  Earlier: { hi: "पहले", mr: "आधी" },
  Now: { hi: "अभी", mr: "आता" },
  "Next week": { hi: "अगला हफ़्ता", mr: "पुढील आठवडा" },
  Later: { hi: "बाद में", mr: "नंतर" },
  "Watch these": { hi: "इन पर नज़र रखें", mr: "यांकडे लक्ष ठेवा" },
  "Old stock": { hi: "पुराना स्टॉक", mr: "जुना स्टॉक" },
  "New stock": { hi: "नया स्टॉक", mr: "नवा स्टॉक" },
  quote: { hi: "कोट", mr: "कोट" },
  billed: { hi: "बिल हुआ", mr: "बिल झाले" },
  cancelled: { hi: "रद्द", mr: "रद्द" },
  "Stock & batches": { hi: "स्टॉक और बैच", mr: "स्टॉक आणि बॅचेस" },
  "See how long each batch lasts, when stock comes in, and when to reorder.": {
    hi: "हर बैच कितने दिन चलेगा, नया स्टॉक कब आया, और कब फिर मंगाना है।",
    mr: "प्रत्येक बॅच किती दिवस टिकेल, नवीन स्टॉक कधी आला, आणि पुन्हा कधी मागवायचा.",
  },
  "Scan a bill": { hi: "बिल स्कैन करें", mr: "बिल स्कॅन करा" },
  "Oldest stock sells first (unless you pick a newer batch)": {
    hi: "सबसे पुराना स्टॉक पहले बिकता है (जब तक आप नया बैच न चुनें)",
    mr: "सर्वात जुना स्टॉक आधी विकला जातो (जोपर्यंत तुम्ही नवीन बॅच निवडत नाही)",
  },
  "0% (no tax)": { hi: "0% (बिना टैक्स)", mr: "0% (कर नाही)" },
  "5%": { hi: "5%", mr: "5%" },
  "12% (old rate)": { hi: "12% (पुरानी दर)", mr: "12% (जुना दर)" },
  "18%": { hi: "18%", mr: "18%" },
  "40%": { hi: "40%", mr: "40%" },
  "Change GST % (optional)": { hi: "GST % बदलें (ज़रूरी नहीं)", mr: "GST % बदला (ऐच्छिक)" },
  "Tax code": { hi: "टैक्स कोड", mr: "कर कोड" },
  "Stock count fix": { hi: "स्टॉक गिनती सुधारें", mr: "स्टॉक मोजणी दुरुस्त करा" },
  "Throw out expired stock": { hi: "एक्सपायर स्टॉक हटाएँ", mr: "एक्सपायर स्टॉक काढा" },
  "Stock came in": { hi: "स्टॉक आया", mr: "स्टॉक आला" },
  "Quantity change (+/−)": { hi: "मात्रा बदलाव (+/−)", mr: "प्रमाण बदल (+/−)" },
  "The shop is empty. Add products yourself, scan a supplier bill with the camera, or load the 30-product sample with your admin PIN.": {
    hi: "दुकान खाली है। खुद उत्पाद जोड़ें, कैमरे से सप्लायर बिल स्कैन करें, या एडमिन PIN से 30 उत्पादों का नमूना लोड करें।",
    mr: "दुकान रिकामी आहे. स्वतः उत्पादने जोडा, कॅमेर्याने पुरवठादार बिल स्कॅन करा, किंवा अ‍ॅडमिन PIN ने 30 उत्पादनांचा नमुना लोड करा.",
  },
  "Voice shop assistant for stock, GST bills, customer accounts, bill photos, and barcode billing.": {
    hi: "आवाज़ वाला दुकान सहायक: स्टॉक, GST बिल, ग्राहक खाते, बिल की फ़ोटो और बारकोड बिलिंग।",
    mr: "आवाजाचा दुकान सहाय्यक: स्टॉक, GST बिल, ग्राहक खाती, बिलाचे फोटो आणि बारकोड बिलिंग.",
  },
  "Sales & quotes": { hi: "बिक्री और कोट", mr: "विक्री आणि कोट" },
  "Make a quote, confirm the order so the oldest stock sells first, then make a GST bill.": {
    hi: "कोट बनाएँ, ऑर्डर पक्का करें ताकि पुराना स्टॉक पहले बिके, फिर GST बिल बनाएँ।",
    mr: "कोट तयार करा, ऑर्डर पक्का करा म्हणजे जुना स्टॉक आधी विकेल, मग GST बिल तयार करा.",
  },
  "New quote": { hi: "नया कोट", mr: "नवीन कोट" },
  "Save quote": { hi: "कोट सहेजें", mr: "कोट जतन करा" },
  Quotes: { hi: "कोट", mr: "कोट" },
  "Total sales": { hi: "कुल बिक्री", mr: "एकूण विक्री" },
  "Could not save the quote": { hi: "कोट सहेजा नहीं जा सका", mr: "कोट जतन करता आला नाही" },
  "No matching orders. Make a new quote, or change the filters.": {
    hi: "कोई मेल खाता ऑर्डर नहीं। नया कोट बनाएँ, या फ़िल्टर बदलें।",
    mr: "जुळणारा ऑर्डर नाही. नवीन कोट तयार करा, किंवा फिल्टर बदला.",
  },
  "Search order #, customer, or product...": {
    hi: "ऑर्डर #, ग्राहक या उत्पाद खोजें...",
    mr: "ऑर्डर #, ग्राहक किंवा उत्पादन शोधा...",
  },
  "How your products and batches are split right now.": {
    hi: "अभी आपके उत्पाद और बैच कैसे बँटे हैं।",
    mr: "सध्या तुमची उत्पादने आणि बॅचेस कशी विभागली आहेत.",
  },
  "Stock by condition": { hi: "हालत के हिसाब से स्टॉक", mr: "स्थितीनुसार स्टॉक" },
  Products: { hi: "उत्पाद", mr: "उत्पादने" },
  "Not sold in 30 days": { hi: "30 दिन में नहीं बिका", mr: "30 दिवसांत विकले नाही" },
  "Backup model:": { hi: "बैकअप मॉडल:", mr: "बॅकअप मॉडेल:" },
  "See which model answered": { hi: "देखें किस मॉडल ने जवाब दिया", mr: "कोणत्या मॉडेलने उत्तर दिले ते पहा" },
  "Scan a bill or product": { hi: "बिल या उत्पाद स्कैन करें", mr: "बिल किंवा उत्पादन स्कॅन करा" },
  "Barcode billing": { hi: "बारकोड बिलिंग", mr: "बारकोड बिलिंग" },
  "Barcode bill": { hi: "बारकोड बिल", mr: "बारकोड बिल" },
  Connected: { hi: "जुड़ा है", mr: "जोडले आहे" },
  "Scan a product with the camera, a barcode gun, or a shelf label. Stock comes off the oldest batch, and a GST bill is made.": {
    hi: "कैमरा, बारकोड गन या शेल्फ लेबल से उत्पाद स्कैन करें। स्टॉक सबसे पुराने बैच से कटेगा और GST बिल बनेगा।",
    mr: "कॅमेरा, बारकोड गन किंवा शेल्फ लेबलने उत्पादन स्कॅन करा. स्टॉक सर्वात जुन्या बॅचमधून कमी होईल आणि GST बिल तयार होईल.",
  },
  "Scan a product barcode with the camera or a gun. The bill is made, stock comes off the oldest batch, and the price includes GST.": {
    hi: "कैमरा या गन से बारकोड स्कैन करें। बिल बनेगा, स्टॉक पुराने बैच से कटेगा, और कीमत में GST शामिल है।",
    mr: "कॅमेरा किंवा गनने बारकोड स्कॅन करा. बिल तयार होईल, स्टॉक जुन्या बॅचमधून कमी होईल, आणि किमतीत GST आहे.",
  },
  "Camera scanner and barcode gun": { hi: "कैमरा स्कैनर और बारकोड गन", mr: "कॅमेरा स्कॅनर आणि बारकोड गन" },
  "Bill right away, or add several items to a cart": {
    hi: "तुरंत बिल बनाएँ, या कई सामान कार्ट में डालें",
    mr: "लगेच बिल करा, किंवा अनेक वस्तू कार्टमध्ये घाला",
  },
  "Makes a GST bill and takes stock from the oldest batch": {
    hi: "GST बिल बनता है और स्टॉक सबसे पुराने बैच से कटता है",
    mr: "GST बिल तयार होते आणि स्टॉक सर्वात जुन्या बॅचमधून कमी होतो",
  },
  "Bill right away: ON": { hi: "तुरंत बिल: चालू", mr: "लगेच बिल: सुरू" },
  "Bill right away: OFF": { hi: "तुरंत बिल: बंद", mr: "लगेच बिल: बंद" },
  "Stock and GST saved in the books": { hi: "स्टॉक और GST खाते में सहेजे गए", mr: "स्टॉक आणि GST खात्यात जतन झाले" },
  "Barcodes and product codes": { hi: "बारकोड और उत्पाद कोड", mr: "बारकोड आणि उत्पादन कोड" },
  "Bills itself": { hi: "खुद बिल बनता है", mr: "स्वतः बिल होते" },
  Cart: { hi: "कार्ट", mr: "कार्ट" },
  "Cart total": { hi: "कार्ट योग", mr: "कार्ट एकूण" },
  "Camera and barcode gun": { hi: "कैमरा और बारकोड गन", mr: "कॅमेरा आणि बारकोड गन" },
  "Scan with a barcode gun, or type a barcode or product code (e.g. 8901000000001 or AMUL-MLK-500)...": {
    hi: "बारकोड गन से स्कैन करें, या बारकोड या उत्पाद कोड लिखें (जैसे 8901000000001 या AMUL-MLK-500)...",
    mr: "बारकोड गनने स्कॅन करा, किंवा बारकोड किंवा उत्पादन कोड लिहा (उदा. 8901000000001 किंवा AMUL-MLK-500)...",
  },
  "Product barcodes (tap to try a scan)": {
    hi: "उत्पाद बारकोड (स्कैन आज़माने के लिए दबाएँ)",
    mr: "उत्पादन बारकोड (स्कॅन करून पाहण्यासाठी दाबा)",
  },
  "Each product has its own barcode and GST rate.": {
    hi: "हर उत्पाद का अपना बारकोड और GST दर है।",
    mr: "प्रत्येक उत्पादनाचा स्वतःचा बारकोड आणि GST दर आहे.",
  },
  "Bill right away is on. Each scan makes a bill and saves stock and GST.": {
    hi: "तुरंत बिल चालू है। हर स्कैन पर बिल बनता है और स्टॉक व GST सहेजे जाते हैं।",
    mr: "लगेच बिल सुरू आहे. प्रत्येक स्कॅनवर बिल होते आणि स्टॉक व GST जतन होतात.",
  },
  "Making the bill...": { hi: "बिल बन रहा है...", mr: "बिल तयार होत आहे..." },
  "Recent bills": { hi: "हाल के बिल", mr: "अलीकडील बिले" },
  "Fridge watch": { hi: "फ्रिज वॉच", mr: "फ्रिज वॉच" },
  "Fridge and freezer temperatures, open-door alerts, and dairy that can spoil.": {
    hi: "फ्रिज और फ़्रीज़र का तापमान, खुले दरवाज़े की चेतावनी, और जल्दी खराब होने वाली डेयरी।",
    mr: "फ्रिज आणि फ्रीजरचे तापमान, उघड्या दरवाजाची सूचना, आणि लवकर खराब होणारी डेअरी.",
  },
  "Dairy kept cold": { hi: "ठंड में रखी डेयरी", mr: "थंड ठेवलेली डेअरी" },
  "Shop cameras": { hi: "दुकान के कैमरे", mr: "दुकानाचे कॅमेरे" },
  Cameras: { hi: "कैमरे", mr: "कॅमेरे" },
  "Which shelves people look at, how long they stand there, and alerts if someone leaves without paying.": {
    hi: "लोग कौन सी शेल्फ देखते हैं, कितनी देर खड़े रहते हैं, और बिना भुगतान निकले तो चेतावनी।",
    mr: "लोक कोणते शेल्फ पाहतात, किती वेळ उभे राहतात, आणि पैसे न देता गेले तर सूचना.",
  },
  "See which shelves people look at, how long they stand there, and get an alert if someone leaves without paying.": {
    hi: "देखें लोग कौन सी शेल्फ देखते हैं, कितनी देर खड़े रहते हैं, और बिना भुगतान जाएँ तो सूचना पाएँ।",
    mr: "लोक कोणते शेल्फ पाहतात, किती वेळ उभे राहतात ते पहा, आणि पैसे न देता गेले तर सूचना मिळवा.",
  },
  "Several cameras, with live watching": { hi: "कई कैमरे, लाइव देखना", mr: "अनेक कॅमेरे, लाइव्ह पाहणे" },
  "Which products people stand near the longest": {
    hi: "किस उत्पाद के पास लोग सबसे देर खड़े रहते हैं",
    mr: "कोणत्या उत्पादनाजवळ लोक सर्वात जास्त वेळ उभे राहतात",
  },
  "Match a walk-out alert to recent bills": {
    hi: "बिना भुगतान जाने की चेतावनी को हाल के बिल से मिलाएँ",
    mr: "पैसे न देता जाण्याची सूचना अलीकडील बिलाशी जुळवा",
  },
  "Most looked-at product": { hi: "सबसे ज़्यादा देखा गया उत्पाद", mr: "सर्वाधिक पाहिलेले उत्पादन" },
  "Left without paying": { hi: "बिना भुगतान निकले", mr: "पैसे न देता गेले" },
  "Time at shelves": { hi: "शेल्फ पर समय", mr: "शेल्फवर वेळ" },
  "Time stood": { hi: "खड़े रहने का समय", mr: "उभे राहण्याची वेळ" },
  "GST bills with the price including tax (0%, 5%, 18%, 40%), a tax breakup, and a printable A4 bill.": {
    hi: "GST बिल, कीमत में टैक्स शामिल (0%, 5%, 18%, 40%), टैक्स का ब्यौरा, और प्रिंट होने वाला A4 बिल।",
    mr: "GST बिल, किमतीत कर समाविष्ट (0%, 5%, 18%, 40%), कराचा तपशील, आणि छापता येणारे A4 बिल.",
  },
  "Made by Torus · GST bill": { hi: "Torus ने बनाया · GST बिल", mr: "Torus ने बनवले · GST बिल" },
  "Clears the shop and loads a sample of 30 products, 10 customers, and 14 days of sales.": {
    hi: "दुकान साफ़ करके 30 उत्पाद, 10 ग्राहक और 14 दिन की बिक्री का नमूना लोड करता है।",
    mr: "दुकान साफ करून 30 उत्पादने, 10 ग्राहक आणि 14 दिवसांच्या विक्रीचा नमुना लोड करते.",
  },
  "Sample data loaded: 30 products.": { hi: "नमूना डेटा लोड हुआ: 30 उत्पाद।", mr: "नमुना डेटा लोड झाला: 30 उत्पादने." },
  "Phone and computer": { hi: "फ़ोन और कंप्यूटर", mr: "फोन आणि संगणक" },
  "Install Torus on your phone or computer. It opens from the home screen, bills in full screen, and camera and voice stay easy to use.": {
    hi: "Torus को फ़ोन या कंप्यूटर पर इंस्टॉल करें। होम स्क्रीन से खुलता है, बिल पूरी स्क्रीन पर बनता है, और कैमरा व आवाज़ आसान रहते हैं।",
    mr: "Torus फोन किंवा संगणकावर इंस्टॉल करा. होम स्क्रीनवरून उघडते, बिल पूर्ण स्क्रीनवर होते, आणि कॅमेरा व आवाज सोपे राहतात.",
  },
  App: { hi: "ऐप", mr: "अ‍ॅप" },
  "Card machine": { hi: "कार्ड मशीन", mr: "कार्ड मशीन" },
  "Cannot delete a supplier that still has products": {
    hi: "जिस सप्लायर के उत्पाद हैं उसे हटा नहीं सकते",
    mr: "ज्या पुरवठादाराची उत्पादने आहेत त्याला काढता येत नाही",
  },
  "Looking for products that are low, supplier by supplier...": {
    hi: "कम स्टॉक उत्पाद सप्लायर के हिसाब से देखे जा रहे हैं...",
    mr: "कमी स्टॉक उत्पादने पुरवठादारानुसार तपासली जात आहेत...",
  },
  "Could not read the bill. Please try again.": {
    hi: "बिल पढ़ा नहीं जा सका। फिर कोशिश करें।",
    mr: "बिल वाचता आले नाही. पुन्हा प्रयत्न करा.",
  },
  "Sample bill did not work": { hi: "नमूना बिल नहीं चला", mr: "नमुना बिल चालले नाही" },
  "(voice in · voice out · bill reading)": {
    hi: "(आवाज़ सुनना · बोलना · बिल पढ़ना)",
    mr: "(आवाज ऐकणे · बोलणे · बिल वाचणे)",
  },
  "Voice in:": { hi: "आवाज़ सुनना:", mr: "आवाज ऐकणे:" },
  "Voice out:": { hi: "बोलना:", mr: "बोलणे:" },
  "Bill reading:": { hi: "बिल पढ़ना:", mr: "बिल वाचणे:" },
  "Chat model:": { hi: "चैट मॉडल:", mr: "चॅट मॉडेल:" },
  Orders: { hi: "ऑर्डर", mr: "ऑर्डर्स" },
  tomorrow: { hi: "कल", mr: "उद्या" },
  "old stock": { hi: "पुराना स्टॉक", mr: "जुना स्टॉक" },
};

const COLON_PREFIX_MAP: Record<string, { hi: string; mr: string }> = {
  Customer: { hi: 'ग्राहक', mr: 'ग्राहक' },
  Supplier: { hi: 'सप्लायर', mr: 'पुरवठादार' },
  Email: { hi: 'ईमेल', mr: 'ईमेल' },
  Phone: { hi: 'फ़ोन', mr: 'फोन' },
  Ph: { hi: 'फ़ोन', mr: 'फोन' },
  State: { hi: 'राज्य', mr: 'राज्य' },
  Cost: { hi: 'लागत', mr: 'किंमत' },
  Qty: { hi: 'मात्रा', mr: 'प्रमाण' },
  Base: { hi: 'आधार', mr: 'आधार' },
  'Due Date': { hi: 'देय तिथि', mr: 'देय तारीख' },
  'Invoice Date': { hi: 'इनवॉइस तिथि', mr: 'इनव्हॉइस तारीख' },
  'Buyer GSTIN': { hi: 'खरीदार GSTIN', mr: 'खरेदीदार GSTIN' },
  Endpoint: { hi: 'एंडपॉइंट', mr: 'एंडपॉइंट' },
  Transport: { hi: 'ट्रांसपोर्ट', mr: 'ट्रान्सपोर्ट' },
  Runtime: { hi: 'रनटाइम', mr: 'रनटाइम' },
  Active: { hi: 'सक्रिय', mr: 'सक्रिय' },
  'DB Mutations Recorded': { hi: 'डेटाबेस बदलाव दर्ज', mr: 'डेटाबेस बदल नोंदवले' },
  GSTIN: { hi: 'GSTIN', mr: 'GSTIN' },
  LLM: { hi: 'LLM', mr: 'LLM' },
  OCR: { hi: 'OCR', mr: 'OCR' },
  STT: { hi: 'STT', mr: 'STT' },
  TTS: { hi: 'TTS', mr: 'TTS' },
  AI: { hi: 'AI', mr: 'AI' },
  SSE: { hi: 'SSE', mr: 'SSE' },
  Calls: { hi: 'कॉल', mr: 'कॉल्स' },
  HSN: { hi: 'HSN', mr: 'HSN' },
  Workflow: { hi: 'कार्यप्रवाह', mr: 'कार्यप्रवाह' },
  'Amount in Words': { hi: 'राशि शब्दों में', mr: 'रक्कम अक्षरी' },
  'Auto-Failover': { hi: 'ऑटो-फेलओवर', mr: 'ऑटो-फेलओव्हर' },
  From: { hi: 'से', mr: 'कडून' },
  Read: { hi: 'पढ़ा', mr: 'वाचले' },
  'Voice in': { hi: 'आवाज़ सुनना', mr: 'आवाज ऐकणे' },
  'Voice out': { hi: 'बोलना', mr: 'बोलणे' },
  'Bill reading': { hi: 'बिल पढ़ना', mr: 'बिल वाचणे' },
  'Chat model': { hi: 'चैट मॉडल', mr: 'चॅट मॉडेल' },
  'Backup model': { hi: 'बैकअप मॉडल', mr: 'बॅकअप मॉडेल' },
};

const COUNT_UNIT_MAP: Record<string, { hi: string; mr: string }> = {
  item: { hi: 'आइटम', mr: 'वस्तू' },
  items: { hi: 'आइटम', mr: 'वस्तू' },
  'item(s)': { hi: 'आइटम', mr: 'वस्तू' },
  'item(s) detected': { hi: 'आइटम मिले', mr: 'वस्तू आढळल्या' },
  product: { hi: 'उत्पाद', mr: 'उत्पादन' },
  products: { hi: 'उत्पाद', mr: 'उत्पादने' },
  customer: { hi: 'ग्राहक', mr: 'ग्राहक' },
  customers: { hi: 'ग्राहक', mr: 'ग्राहक' },
  'customer accounts': { hi: 'ग्राहक खाते', mr: 'ग्राहक खाती' },
  order: { hi: 'ऑर्डर', mr: 'ऑर्डर' },
  orders: { hi: 'ऑर्डर', mr: 'ऑर्डर्स' },
  invoice: { hi: 'इनवॉइस', mr: 'इनव्हॉइस' },
  invoices: { hi: 'इनवॉइस', mr: 'इनव्हॉइस' },
  batch: { hi: 'बैच', mr: 'बॅच' },
  batches: { hi: 'बैच', mr: 'बॅचेस' },
  supplier: { hi: 'सप्लायर', mr: 'पुरवठादार' },
  suppliers: { hi: 'सप्लायर', mr: 'पुरवठादार' },
  'low stock': { hi: 'कम स्टॉक', mr: 'कमी स्टॉक' },
  'low-stock SKUs': { hi: 'कम स्टॉक उत्पाद', mr: 'कमी स्टॉक उत्पादने' },
  'slow-moving SKUs': { hi: 'धीमे उत्पाद', mr: 'मंद उत्पादने' },
  'products selling slowly': { hi: 'धीमे बिकने वाले उत्पाद', mr: 'हळू विकणारी उत्पादने' },
  'products low on stock': { hi: 'कम स्टॉक वाले उत्पाद', mr: 'कमी स्टॉकची उत्पादने' },
  'expiring tomorrow': { hi: 'कल एक्सपायर होने वाले', mr: 'उद्या एक्सपायर होणारे' },
  'at risk tomorrow': { hi: 'कल एक्सपायर जोखिम', mr: 'उद्या एक्सपायरी धोका' },
  'live trace(s)': { hi: 'लाइव ट्रेस', mr: 'लाइव्ह ट्रेस' },
  'modules linked': { hi: 'जुड़े मॉड्यूल', mr: 'जोडलेले मॉड्यूल्स' },
  'row(s) updated': { hi: 'पंक्तियाँ अपडेट हुईं', mr: 'ओळी अपडेट झाल्या' },
  'key(s)': { hi: 'कुंजियाँ', mr: 'कीज' },
  day: { hi: 'दिन', mr: 'दिवस' },
  days: { hi: 'दिन', mr: 'दिवस' },
  min: { hi: 'मिनट', mr: 'मिनिटे' },
  installed: { hi: 'इंस्टॉल है', mr: 'इंस्टॉल केलेले' },
  due: { hi: 'बकाया', mr: 'बाकी' },
  receivables: { hi: 'बकाया', mr: 'येणेबाकी' },
  open: { hi: 'खुले', mr: 'उघडे' },

  // Marketplace cards and Fridge Watch pairing (must match the English on screen)
  Billing: { hi: 'बिलिंग', mr: 'बिलिंग' },
  Staff: { hi: 'स्टाफ', mr: 'कर्मचारी' },
  'Employee Shift & Punch Log': { hi: 'कर्मचारी शिफ्ट और हाजिरी', mr: 'कर्मचारी शिफ्ट आणि हजेरी' },
  'Track staff attendance, live on-shift headcount, role assignments, and timestamped sign-in / sign-out logs.': {
    hi: 'स्टाफ की हाजिरी, अभी ड्यूटी पर कितने लोग हैं, भूमिका, और साइन-इन / साइन-आउट का समय।',
    mr: 'कर्मचाऱ्यांची हजेरी, आत्ता ड्युटीवर किती जण आहेत, भूमिका, आणि साइन-इन / साइन-आउटची वेळ.',
  },
  'Live on-shift counter & active duration indicators': {
    hi: 'अभी ड्यूटी पर गिनती और कितनी देर से',
    mr: 'आत्ता ड्युटीवरील मोजणी आणि किती वेळापासून',
  },
  'One-tap Sign In / Sign Out for counter & stock staff': {
    hi: 'काउंटर और स्टॉक स्टाफ के लिए एक टैप साइन इन / साइन आउट',
    mr: 'काउंटर आणि स्टॉक कर्मचाऱ्यांसाठी एक टॅप साइन इन / साइन आउट',
  },
  'Role-tagged attendance ledger & search filter': {
    hi: 'भूमिका के साथ हाजिरी सूची और खोज',
    mr: 'भूमिकेसह हजेरी यादी आणि शोध',
  },
  Fridge: { hi: 'फ्रिज', mr: 'फ्रिज' },
  'Monitor chiller & freezer temperatures, open-door warnings, and safe-range gauges protecting expiring Dairy & Bakery stock.': {
    hi: 'चिलर और फ़्रीज़र का तापमान, खुला दरवाज़ा, और खराब होने वाले डेयरी व बेकरी स्टॉक की सुरक्षित सीमा।',
    mr: 'चिलर आणि फ्रीजरचे तापमान, उघडा दरवाजा, आणि खराब होणाऱ्या डेअरी व बेकरी स्टॉकची सुरक्षित मर्यादा.',
  },
  'Live safe-range temperature gauge bars per unit': {
    hi: 'हर यूनिट पर सुरक्षित तापमान की पट्टी',
    mr: 'प्रत्येक युनिटवर सुरक्षित तापमानाची पट्टी',
  },
  'Door-open & thermal breach alerting with auto-poll': {
    hi: 'खुला दरवाज़ा और तापमान अलर्ट, अपने आप जाँच',
    mr: 'उघडा दरवाजा आणि तापमान सूचना, आपोआप तपासणी',
  },
  'Linked perishable dairy & beverage risk visibility': {
    hi: 'जल्दी खराब होने वाली डेयरी और पेय की जोखिम दिखे',
    mr: 'लवकर खराब होणारी डेअरी आणि पेये यांचा धोका दिसेल',
  },
  'Pair a freezer': { hi: 'फ्रीजर जोड़ें', mr: 'फ्रीजर जोडा' },
  'Demo registration over the shop Wi-Fi. The unit starts reporting temperature and door state.': {
    hi: 'दुकान के वाई-फाई पर डेमो रजिस्ट्रेशन। यूनिट तापमान और दरवाज़ा बताना शुरू कर देगी।',
    mr: 'दुकानाच्या वाय-फायवर डेमो नोंदणी. युनिट तापमान आणि दार कळवू लागेल.',
  },
  'Unit name': { hi: 'यूनिट का नाम', mr: 'युनिटचे नाव' },
  Freezer: { hi: 'फ्रीजर', mr: 'फ्रीजर' },
  'Deep freezer': { hi: 'डीप फ्रीजर', mr: 'डीप फ्रीजर' },
  'Pair on shop Wi-Fi': { hi: 'दुकान वाई-फाई पर जोड़ें', mr: 'दुकान वाय-फायवर जोडा' },
  'Pairing…': { hi: 'जुड़ रहा है…', mr: 'जोडत आहे…' },
  'Freezer paired': { hi: 'फ्रीजर जुड़ गया', mr: 'फ्रीजर जोडला' },
  Chiller: { hi: 'चिलर', mr: 'चिलर' },
  'Stored in': { hi: 'किस फ्रिज में', mr: 'कोणत्या फ्रिजमध्ये' },
  'Not assigned': { hi: 'असाइन नहीं', mr: 'असाइन नाही' },
  'Mark Closed': { hi: 'बंद चिह्नित करें', mr: 'बंद म्हणून नोंदवा' },
  'Mark Open': { hi: 'खुला चिह्नित करें', mr: 'उघडे म्हणून नोंदवा' },
  'No shelf attention yet.': { hi: 'अभी किसी शेल्फ पर ध्यान नहीं।', mr: 'अजून कोणत्याही शेल्फवर लक्ष नाही.' },
  'Scan barcode': { hi: 'बारकोड स्कैन करें', mr: 'बारकोड स्कॅन करा' },
  'Or type the barcode': { hi: 'या बारकोड टाइप करें', mr: 'किंवा बारकोड टाइप करा' },
  'Edit product': { hi: 'प्रोडक्ट बदलें', mr: 'प्रॉडक्ट बदला' },
  'Point the camera at a barcode': { hi: 'कैमरा बारकोड पर रखें', mr: 'कॅमेरा बारकोडवर धरा' },
  'Barcode saved': { hi: 'बारकोड सेव हो गया', mr: 'बारकोड सेव्ह झाला' },
  'Camera is unavailable. Type the barcode instead.': {
    hi: 'कैमरा उपलब्ध नहीं है। बारकोड टाइप करें।',
    mr: 'कॅमेरा उपलब्ध नाही. बारकोड टाइप करा.',
  },
};

function preserveOuterWhitespace(original: string, translatedCore: string): string {
  const lead = original.match(/^\s*/)?.[0] ?? '';
  const trail = original.match(/\s*$/)?.[0] ?? '';
  return `${lead}${translatedCore}${trail}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

let phraseMatchers: Array<{ key: string; re: RegExp; hi: string; mr: string }> | null = null;

function knownPhraseMatchers(): Array<{ key: string; re: RegExp; hi: string; mr: string }> {
  if (phraseMatchers) return phraseMatchers;
  const entries = [
    ...Object.entries(UI_PHRASE_MAP),
    ...Object.entries(COUNT_UNIT_MAP),
    ...Object.entries(COLON_PREFIX_MAP),
  ];
  phraseMatchers = entries
    .filter(([key, value]) => key.length >= 4 && /[A-Za-z]/.test(key) && value.hi !== key)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([key, value]) => ({
      key: key.toLowerCase(),
      re: new RegExp(`(^|[^A-Za-z0-9])(${escapeRegExp(key)})(?=$|[^A-Za-z0-9])`, 'gi'),
      hi: value.hi,
      mr: value.mr,
    }));
  return phraseMatchers;
}

/** Replace known UI phrases inside a longer string. Unknown tokens (product and person names) stay. */
function applyKnownPhrases(text: string, lang: 'hi' | 'mr'): string {
  const lower = text.toLowerCase();
  let out = text;
  for (const matcher of knownPhraseMatchers()) {
    if (!lower.includes(matcher.key) && !out.toLowerCase().includes(matcher.key)) continue;
    matcher.re.lastIndex = 0;
    out = out.replace(matcher.re, (_full, prefix: string) => `${prefix}${matcher[lang]}`);
  }
  return out;
}

function lookupPhrase(norm: string): { hi: string; mr: string } | undefined {
  const folded = norm.replace(/\.{3}/g, '…');
  const unfolded = norm.replace(/…/g, '...');
  return UI_PHRASE_MAP[norm] || UI_PHRASE_MAP[folded] || UI_PHRASE_MAP[unfolded];
}

function translateTemplate(norm: string, lang: 'hi' | 'mr'): string | null {
  const hi = lang === 'hi';
  let match: RegExpMatchArray | null;

  match = norm.match(/^(\d+)\s+min(?:utes)?(?:\s+\((Default)\))?$/i);
  if (match) {
    return `${match[1]} ${hi ? 'मिनट' : 'मिनिटे'}${match[2] ? (hi ? ' (डिफ़ॉल्ट)' : ' (डीफॉल्ट)') : ''}`;
  }

  match = norm.match(/^(\d+)\s+days\s+from$/i);
  if (match) return hi ? `${match[1]} दिन से` : `${match[1]} दिवस पासून`;

  match = norm.match(/^(?:Added|Committed)\s+(\d+)\s+Batch(?:es|\(es\))?\s+to\s+Inventory$/i);
  if (match) {
    return hi
      ? `इन्वेंटरी में ${match[1]} बैच जोड़े गए`
      : `इन्व्हेंटरीमध्ये ${match[1]} बॅच जोडले`;
  }

  match = norm.match(/^All\s+\((\d+)\)$/);
  if (match) return `${hi ? 'सभी' : 'सर्व'} (${match[1]})`;

  match = norm.match(/^Active:\s*(.+)$/);
  if (match) return `${hi ? 'सक्रिय' : 'सक्रिय'}: ${match[1]}`;

  match = norm.match(/^(\d+)\s+of\s+(\d+)\s+installed$/i);
  if (match) {
    return hi
      ? `${match[2]} में से ${match[1]} जोड़े गए`
      : `${match[2]} पैकी ${match[1]} जोडले`;
  }

  match = norm.match(/^Open\s+(.+)$/);
  if (match && !/ in a new (tab|window)$/i.test(norm)) {
    const rest = applyKnownPhrases(match[1], lang);
    return hi ? `${rest} खोलें` : `${rest} उघडा`;
  }

  match = norm.match(/^Install\s+(.+)$/);
  if (match && !/^(app|pwa)$/i.test(match[1])) {
    return hi ? `${match[1]} इंस्टॉल करें` : `${match[1]} इंस्टॉल करा`;
  }

  if (norm.startsWith('Remove ')) {
    const rest = applyKnownPhrases(norm.slice('Remove '.length), lang);
    return hi ? `${rest} हटाएँ` : `${rest} काढा`;
  }

  if (norm.startsWith('Open ') && norm.endsWith(' in a new tab')) {
    const rest = applyKnownPhrases(norm.slice(5, -' in a new tab'.length), lang);
    return hi ? `${rest} नई टैब में खोलें` : `${rest} नवीन टॅबमध्ये उघडा`;
  }

  match = norm.match(/^Voice shortcut (?:bound|set) to (.+)$/i);
  if (match) return hi ? `आवाज़ शॉर्टकट ${match[1]} पर सेट हुआ` : `आवाज शॉर्टकट ${match[1]} वर सेट झाला`;

  match = norm.match(/^Voice language set to (.+)$/i);
  if (match) return hi ? `आवाज़ की भाषा: ${match[1]}` : `आवाजाची भाषा: ${match[1]}`;

  match = norm.match(/^No sales recorded in (?:this|the last) (\d+)-day(?: window)?$/i);
  if (match) return hi ? `इन ${match[1]} दिनों में कोई बिक्री नहीं` : `या ${match[1]} दिवसांत विक्री नाही`;

  match = norm.match(/^(\d+)\/(\d+)\s+active days\b(.*)$/i);
  if (match) {
    const tail = applyKnownPhrases(match[3], lang);
    return `${match[1]}/${match[2]} ${hi ? 'सक्रिय दिन' : 'सक्रिय दिवस'}${tail}`;
  }

  match = norm.match(/^Choose starting day for (\d+)-day stats$/i);
  if (match) {
    return hi
      ? `${match[1]} दिन के आँकड़ों के लिए आरंभ दिन चुनें`
      : `${match[1]} दिवसांच्या आकडेवारीसाठी सुरुवातीचा दिवस निवडा`;
  }

  match = norm.match(/^Reached (\d+)-minute mic limit — sending voice command\.?$/i);
  if (match) {
    return hi
      ? `${match[1]} मिनट की माइक सीमा पूरी — आवाज़ भेजी जा रही है`
      : `${match[1]} मिनिटांची माइक मर्यादा पूर्ण — आवाज पाठवला जात आहे`;
  }

  match = norm.match(/^Could not complete that request:\s*(.*)$/i);
  if (match) return hi ? `यह काम पूरा नहीं हो सका: ${match[1]}` : `ही विनंती पूर्ण करता आली नाही: ${match[1]}`;

  match = norm.match(/^Saved store profile for (.+)$/i);
  if (match) return hi ? `${match[1]} की दुकान प्रोफ़ाइल सहेजी गई` : `${match[1]} ची दुकान प्रोफाइल जतन केली`;

  match = norm.match(/^Add an email address on (.+)'s customer profile to send via email$/i);
  if (match) {
    return hi
      ? `ईमेल भेजने के लिए ${match[1]} की प्रोफ़ाइल में ईमेल जोड़ें`
      : `ईमेल पाठवण्यासाठी ${match[1]} च्या प्रोफाइलवर ईमेल जोडा`;
  }

  match = norm.match(/^Speak \((.+)\)$/);
  if (match) return hi ? `बोलें (${match[1]})` : `बोला (${match[1]})`;

  match = norm.match(/^Hold (.+)$/);
  if (match && match[1].toLowerCase() !== 'to talk') {
    return hi ? `${match[1]} दबाकर रखें` : `${match[1]} धरून ठेवा`;
  }

  match = norm.match(/^Expires\s+(.+)$/i);
  if (match) {
    const when = /^tomorrow$/i.test(match[1]) ? (hi ? 'कल' : 'उद्या') : match[1];
    return hi ? `एक्सपायरी ${when}` : `एक्सपायरी ${when}`;
  }

  match = norm.match(/^Quote\s+(.+)\s+saved\s+\(₹(.+)\)$/);
  if (match) {
    return hi
      ? `कोट ${match[1]} सहेजा (₹${match[2]})`
      : `कोट ${match[1]} जतन केला (₹${match[2]})`;
  }

  match = norm.match(/^Due\s+(.+?)\s+·\s+(\d+)\s+item\(s\)$/i);
  if (match) return hi ? `देय ${match[1]} · ${match[2]} आइटम` : `देय ${match[1]} · ${match[2]} वस्तू`;

  match = norm.match(/^e\.g\.\s+(.+)$/i);
  if (match) return `${hi ? 'उदाहरण' : 'उदाहरण'}: ${applyKnownPhrases(match[1], lang)}`;

  match = norm.match(/^Updated\s+(.+)$/);
  if (match) {
    const rest = applyKnownPhrases(match[1], lang);
    return hi ? `${rest} अपडेट हुआ` : `${rest} अपडेट झाले`;
  }

  match = norm.match(/^Clear ₹(.+) on (.+) before closing the account$/i);
  if (match) {
    return hi
      ? `${match[2]} का खाता बंद करने से पहले ₹${match[1]} चुकाएँ`
      : `${match[2]} चे खाते बंद करण्यापूर्वी ₹${match[1]} भरा`;
  }

  match = norm.match(/^(.+) is out of stock$/i);
  if (match) return hi ? `${match[1]} स्टॉक में नहीं है` : `${match[1]} स्टॉकमध्ये नाही`;

  match = norm.match(/^Only (.+) of (.+) left$/i);
  if (match) {
    return hi
      ? `${match[2]} के केवल ${match[1]} बचे हैं`
      : `${match[2]} चे फक्त ${match[1]} शिल्लक आहेत`;
  }

  return null;
}

/**
 * Translates an English UI phrase (including multi-line JSX text and dynamic
 * count/prefix patterns) into native Hindi or Marathi while preserving product
 * names, customer names, codes, and numeric values.
 */
export function translateUiPhrase(text: string, lang: UiLanguage): string {
  if (lang === 'en') return text;
  const norm = text.replace(/\s+/g, ' ').trim();
  if (!norm) return text;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm) || /^https?:\/\//i.test(norm)) return text;

  // 1. Direct exact phrase lookup (handles multi-line JSX text after whitespace normalization)
  const direct = lookupPhrase(norm);
  if (direct) {
    return preserveOuterWhitespace(text, direct[lang]);
  }

  // 2. Parenthesized count headings: e.g. "Low Stock (4)", "Supplier Directory (6)"
  const parenCount = norm.match(/^(.+?)\s*\((\d+(?:\/\d+)?)\)$/);
  if (parenCount) {
    const base = parenCount[1].trim();
    const count = parenCount[2];
    const baseTrans =
      UI_PHRASE_MAP[base]?.[lang] ??
      (base === 'Supplier Directory'
        ? lang === 'hi'
          ? 'सप्लायर निर्देशिका'
          : 'पुरवठादार यादी'
        : base === 'Restock Order Drafts'
          ? lang === 'hi'
            ? 'रीस्टॉक ऑर्डर ड्राफ़्ट'
            : 'रीस्टॉक ऑर्डर मसुदे'
          : base === 'Deals Pipeline'
            ? lang === 'hi'
              ? 'डील्स पाइपलाइन'
              : 'डील्स पाइपलाइन'
            : base === 'Registered Tools'
              ? lang === 'hi'
                ? 'पंजीकृत टूल्स'
                : 'नोंदणीकृत टूल्स'
              : base === 'Recent Auto-Billed Scans'
                ? lang === 'hi'
                  ? 'हाल के ऑटो-बिल स्कैन'
                  : 'अलीकडील ऑटो-बिल स्कॅन'
                : base === 'Cold-Chain Perishables Protected' || base === 'Dairy kept cold'
                  ? lang === 'hi'
                    ? 'ठंड में रखी डेयरी'
                    : 'थंड ठेवलेली डेअरी'
                  : base === 'Recent bills'
                    ? lang === 'hi'
                      ? 'हाल के बिल'
                      : 'अलीकडील बिले'
                    : null);
    if (baseTrans) {
      return preserveOuterWhitespace(text, `${baseTrans} (${count})`);
    }
  }

  // 3. Colon-prefixed labels: e.g. "Cost: ₹25", "Customer: Sharma ji", "Due Date: 2026-12-01"
  const colonMatch = norm.match(/^([A-Za-z][A-Za-z\s]{1,22}):\s*(.*)$/);
  if (colonMatch) {
    const prefix = colonMatch[1].trim();
    const rest = colonMatch[2];
    const mapped = COLON_PREFIX_MAP[prefix];
    if (mapped) {
      return preserveOuterWhitespace(text, rest ? `${mapped[lang]}: ${rest}` : `${mapped[lang]}:`);
    }
  }

  // 4. Greetings: "Good morning, Satya" / "Good afternoon" / "Good evening"
  const greetMatch = norm.match(/^(Good morning|Good afternoon|Good evening)(.*)$/i);
  if (greetMatch) {
    const g = greetMatch[1].toLowerCase();
    const rest = greetMatch[2];
    const translatedGreet =
      g === 'good morning'
        ? lang === 'hi'
          ? 'शुभ प्रभात'
          : 'सुप्रभात'
        : g === 'good afternoon'
          ? lang === 'hi'
            ? 'नमस्कार'
            : 'नमस्कार'
          : lang === 'hi'
            ? 'शुभ संध्या'
            : 'शुभ संध्याकाळ';
    return preserveOuterWhitespace(text, `${translatedGreet}${rest}`);
  }

  // 5. Numeric count + known unit: e.g. "12 items", "6 suppliers", "3 expiring tomorrow"
  const countUnitMatch = norm.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
  if (countUnitMatch) {
    const num = countUnitMatch[1];
    const unit = countUnitMatch[2].trim();
    const unitMapped = COUNT_UNIT_MAP[unit] ?? COUNT_UNIT_MAP[unit.toLowerCase()];
    if (unitMapped) {
      return preserveOuterWhitespace(text, `${num} ${unitMapped[lang]}`);
    }
  }

  // 6. Standalone unit fragments (often rendered in adjacent spans after a number)
  const standaloneUnit = COUNT_UNIT_MAP[norm] ?? COUNT_UNIT_MAP[norm.toLowerCase()];
  if (standaloneUnit) {
    return preserveOuterWhitespace(text, standaloneUnit[lang]);
  }

  // 7. Dynamic currency prefixes: "Total ₹450", "Taxable ₹200", "Limit ₹3,000"
  const moneyPrefix = norm.match(/^(Total|Taxable|Incl\.|Limit|Due)\s+(₹[\d,]+(?:\.\d+)?.*)$/);
  if (moneyPrefix) {
    const label = moneyPrefix[1];
    const amount = moneyPrefix[2];
    const labelTrans =
      label === 'Total'
        ? lang === 'hi'
          ? 'कुल'
          : 'एकूण'
        : label === 'Taxable'
          ? lang === 'hi'
            ? 'कर-योग्य'
            : 'करपात्र'
          : label === 'Incl.'
            ? lang === 'hi'
              ? 'सहित'
              : 'सह'
            : label === 'Limit'
              ? lang === 'hi'
                ? 'सीमा'
                : 'मर्यादा'
              : lang === 'hi'
                ? 'बकाया'
                : 'बाकी';
    return preserveOuterWhitespace(text, `${labelTrans} ${amount}`);
  }

  // 8. Date range summaries: "7 days from ..." / "14 days from ..."
  const rangeFrom = norm.match(/^(\d+)\s+days\s+from\s+(.+)$/i);
  if (rangeFrom) {
    return preserveOuterWhitespace(
      text,
      lang === 'hi'
        ? `${rangeFrom[2]} से ${rangeFrom[1]} दिन`
        : `${rangeFrom[2]} पासून ${rangeFrom[1]} दिवस`
    );
  }

  // 9. Dynamic search placeholders: "Search ..."
  const searchMatch = norm.match(/^Search\s+(.+)$/i);
  if (searchMatch) {
    const rest = applyKnownPhrases(searchMatch[1], lang);
    return preserveOuterWhitespace(text, lang === 'hi' ? `${rest} खोजें` : `${rest} शोधा`);
  }

  // 10. Count, install, and other templated sentences that embed names or numbers
  const templated = translateTemplate(norm, lang);
  if (templated) return preserveOuterWhitespace(text, templated);

  // 11. Glossary pass: translate known words inside leftover sentences; leave product names
  const glossed = applyKnownPhrases(norm, lang);
  if (glossed !== norm) return preserveOuterWhitespace(text, glossed);

  return text;
}

/**
 * The DOM translator remembers the English source of each node. After a language
 * switch the node can still show Hindi or Marathi. That rendering is not new copy.
 * Returning the stored English source lets English mode put the original label back.
 */
export function recoverUiSource(
  stored: string | undefined,
  current: string,
  targetLang: UiLanguage
): string {
  if (stored === undefined) return current;
  if (current === stored) return stored;
  if (current === translateUiPhrase(stored, 'hi')) return stored;
  if (current === translateUiPhrase(stored, 'mr')) return stored;
  if (targetLang !== 'en' && current === translateUiPhrase(stored, targetLang)) return stored;
  return current;
}
