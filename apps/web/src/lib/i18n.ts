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
 * Curated whole-app UI phrase dictionary for immediate, reversible translation across
 * all pages, cards, tables, modals, and buttons without breaking layouts.
 */
export const UI_PHRASE_MAP: Record<string, { hi: string; mr: string }> = {
  // Navigation & Common Chrome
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
  Cancel: { hi: 'रद्द करें', mr: 'रद्द करा' },
  Save: { hi: 'सेव करें', mr: 'सेव्ह करा' },
  Close: { hi: 'बंद करें', mr: 'बंद करा' },
  Delete: { hi: 'हटाएँ', mr: 'हटवा' },
  Edit: { hi: 'बदलें', mr: 'संपादित करा' },
  Refresh: { hi: 'रीफ्रेश', mr: 'रीफ्रेश' },
  Print: { hi: 'प्रिंट', mr: 'प्रिंट' },
  'Send Email': { hi: 'ईमेल भेजें', mr: 'ईमेल पाठवा' },
  Search: { hi: 'खोजें', mr: 'शोधा' },
  All: { hi: 'सभी', mr: 'सर्व' },
  Status: { hi: 'स्थिति', mr: 'स्थिती' },
  Actions: { hi: 'कार्रवाई', mr: 'कृती' },
  Date: { hi: 'तिथि', mr: 'तारीख' },
  Amount: { hi: 'राशि', mr: 'रक्कम' },
  Total: { hi: 'कुल', mr: 'एकूण' },
  Customer: { hi: 'ग्राहक', mr: 'ग्राहक' },
  Product: { hi: 'उत्पाद', mr: 'उत्पादन' },
  Category: { hi: 'श्रेणी', mr: 'श्रेणी' },
  Price: { hi: 'मूल्य', mr: 'किंमत' },
  Stock: { hi: 'स्टॉक', mr: 'स्टॉक' },
  Unit: { hi: 'इकाई', mr: 'एकक' },
  Notes: { hi: 'नोट्स', mr: 'टिपा' },
  Phone: { hi: 'फ़ोन', mr: 'फोन' },
  Email: { hi: 'ईमेल', mr: 'ईमेल' },
  Address: { hi: 'पता', mr: 'पत्ता' },
  'Got it': { hi: 'समझ गया', mr: 'समजले' },
  'Not now': { hi: 'अभी नहीं', mr: 'आत्ता नाही' },

  // Dashboard / Overview
  'Store Overview': { hi: 'स्टोर अवलोकन', mr: 'स्टोअर आढावा' },
  'Daily Revenue': { hi: 'दैनिक बिक्री', mr: 'दैनिक विक्री' },
  'Today Revenue': { hi: 'आज की बिक्री', mr: 'आजची विक्री' },
  "Today's Sales": { hi: 'आज की बिक्री', mr: 'आजची विक्री' },
  'Total Revenue': { hi: 'कुल बिक्री', mr: 'एकूण विक्री' },
  'Khata Receivables': { hi: 'खाता बकाया', mr: 'खाते येणेबाकी' },
  'Khata Outstanding': { hi: 'खाता बकाया', mr: 'खाते येणेबाकी' },
  'Receivables': { hi: 'बकाया राशि', mr: 'येणेबाकी' },
  'Low Stock': { hi: 'कम स्टॉक', mr: 'कमी स्टॉक' },
  'Low Stock Alerts': { hi: 'कम स्टॉक अलर्ट', mr: 'कमी स्टॉक सूचना' },
  'Expiring Soon': { hi: 'जल्द एक्सपायर होने वाले', mr: 'लवकरच एक्सपायर होणारे' },
  'Expiring Tomorrow': { hi: 'कल एक्सपायर होने वाले', mr: 'उद्या एक्सपायर होणारे' },
  'Healthy Stock': { hi: 'पर्याप्त स्टॉक', mr: 'पुरेसा स्टॉक' },
  'Dead Stock': { hi: 'धीमा स्टॉक', mr: 'मंद स्टॉक' },
  'Sales Activity': { hi: 'बिक्री गतिविधि', mr: 'विक्री क्रियाकलाप' },
  'Inventory Status': { hi: 'इन्वेंटरी स्थिति', mr: 'इन्व्हेंटरी स्थिती' },
  'Inventory Health': { hi: 'इन्वेंटरी स्वास्थ्य', mr: 'इन्व्हेंटरी स्थिती' },
  'Morning Briefing': { hi: 'सुबह की ब्रीफिंग', mr: 'सकाळची माहिती' },
  'Recent Activity': { hi: 'हाल की गतिविधि', mr: 'अलीकडील व्यवहार' },
  'Recent Transactions': { hi: 'हाल के लेन-देन', mr: 'अलीकडील व्यवहार' },
  'Quick Actions': { hi: 'त्वरित कार्य', mr: 'त्वरित कृती' },
  'View All': { hi: 'सभी देखें', mr: 'सर्व पहा' },
  '7-Day Sales Activity': { hi: '7-दिन की बिक्री गतिविधि', mr: '७ दिवसांची विक्री' },
  'Last 7 Days': { hi: 'पिछले 7 दिन', mr: 'मागील ७ दिवस' },
  'Last 14 Days': { hi: 'पिछले 14 दिन', mr: 'मागील १४ दिवस' },

  // Inventory
  'Inventory & FEFO Batches': { hi: 'इन्वेंटरी और FEFO बैच', mr: 'इन्व्हेंटरी आणि FEFO बॅचेस' },
  'Add Product': { hi: 'नया उत्पाद जोड़ें', mr: 'नवीन उत्पादन जोडा' },
  'New Product': { hi: 'नया उत्पाद', mr: 'नवीन उत्पादन' },
  'All Products': { hi: 'सभी उत्पाद', mr: 'सर्व उत्पादने' },
  'Stock Moves': { hi: 'स्टॉक मूवमेंट', mr: 'स्टॉक हालचाली' },
  'Adjust Stock': { hi: 'स्टॉक समायोजित करें', mr: 'स्टॉक समायोजित करा' },
  'Expiring': { hi: 'एक्सपायर हो रहे', mr: 'एक्सपायर होणारे' },
  'Healthy': { hi: 'पर्याप्त', mr: 'चांगले' },
  'Search products, SKU code, or category...': {
    hi: 'उत्पाद, SKU कोड या श्रेणी खोजें...',
    mr: 'उत्पादन, SKU कोड किंवा श्रेणी शोधा...',
  },

  // CRM & Customers
  'Customers & Khata Ledger': { hi: 'ग्राहक और खाता बही', mr: 'ग्राहक आणि खातेवही' },
  'Add Customer': { hi: 'नया ग्राहक जोड़ें', mr: 'नवीन ग्राहक जोडा' },
  'New Customer': { hi: 'नया ग्राहक', mr: 'नवीन ग्राहक' },
  'Record Payment': { hi: 'भुगतान दर्ज करें', mr: 'पेमेंट नोंदवा' },
  'Khata Balance': { hi: 'खाता बकाया', mr: 'खाते शिल्लक' },
  'Credit Limit': { hi: 'क्रेडिट सीमा', mr: 'क्रेडिट मर्यादा' },
  'CRM Pipeline': { hi: 'CRM पाइपलाइन', mr: 'CRM पाइपलाइन' },
  'Customers': { hi: 'ग्राहक', mr: 'ग्राहक' },
  'Deals': { hi: 'डील्स', mr: 'डील्स' },

  // Sales & Invoicing
  'New Sales Order': { hi: 'नया सेल्स ऑर्डर', mr: 'नवीन विक्री ऑर्डर' },
  'Create Sales Order': { hi: 'सेल्स ऑर्डर बनाएँ', mr: 'विक्री ऑर्डर तयार करा' },
  'Confirm Order': { hi: 'ऑर्डर कन्फर्म करें', mr: 'ऑर्डर कन्फर्म करा' },
  'Create Invoice': { hi: 'इनवॉइस बनाएँ', mr: 'इनव्हॉइस तयार करा' },
  'New Invoice': { hi: 'नया इनवॉइस', mr: 'नवीन इनव्हॉइस' },
  'GST Tax Invoices': { hi: 'GST टैक्स इनवॉइस', mr: 'GST कर इनव्हॉइस' },
  'Mark Paid': { hi: 'भुगतान हुआ चिह्नित करें', mr: 'पैसे भरले चिन्हांकित करा' },
  Paid: { hi: 'भुगतान हुआ', mr: 'भरलेले' },
  Unpaid: { hi: 'बकाया', mr: 'बाकी' },
  Posted: { hi: 'पोस्टेड', mr: 'पोस्ट केलेले' },
  Draft: { hi: 'ड्राफ्ट', mr: 'मसुदा' },
  Confirmed: { hi: 'कन्फर्म', mr: 'कन्फर्म' },
  Invoiced: { hi: 'इनवॉइस बना', mr: 'इनव्हॉइस झाले' },
  Quotation: { hi: 'कोटेशन', mr: 'कोटेशन' },

  // Transactions / Ledger
  'Transactions & Ledger': { hi: 'लेन-देन और बहीखाता', mr: 'व्यवहार आणि खातेवही' },
  'Undo Last': { hi: 'अंतिम प्रविष्टि पूर्ववत करें', mr: 'शेवटचा व्यवहार रद्द करा' },
  Undo: { hi: 'पूर्ववत करें', mr: 'पूर्ववत करा' },
  Cash: { hi: 'नकद', mr: 'रोख' },
  UPI: { hi: 'UPI', mr: 'UPI' },
  Khata: { hi: 'खाता', mr: 'खाते' },

  // Suppliers & Restock
  'Suppliers & Restock': { hi: 'सप्लायर और रीस्टॉक', mr: 'पुरवठादार आणि रीस्टॉक' },
  'Add Supplier': { hi: 'नया सप्लायर जोड़ें', mr: 'नवीन पुरवठादार जोडा' },
  'Edit Supplier': { hi: 'सप्लायर संपादित करें', mr: 'पुरवठादार संपादित करा' },
  'Email Address (Optional)': { hi: 'ईमेल पता (वैकल्पिक)', mr: 'ईमेल पत्ता (ऐच्छिक)' },
  'Supplier Email': { hi: 'सप्लायर ईमेल', mr: 'पुरवठादार ईमेल' },
  'Automatic Regenerate Orders': { hi: 'ऑटोमैटिक रीस्टॉक ऑर्डर बनाएँ', mr: 'स्वयंचलित रीस्टॉक ऑर्डर्स तयार करा' },
  'Manual Restock Orders': { hi: 'मैनुअल रीस्टॉक ऑर्डर', mr: 'मॅन्युअल रीस्टॉक ऑर्डर्स' },
  'Create Manual Restock Order': { hi: 'मैनुअल रीस्टॉक ऑर्डर बनाएँ', mr: 'मॅन्युअल रीस्टॉक ऑर्डर तयार करा' },
  'Order Notes (Optional)': { hi: 'ऑर्डर नोट्स (वैकल्पिक)', mr: 'ऑर्डर टिपा (ऐच्छिक)' },
  'Select Products & Quantities': { hi: 'उत्पाद और मात्रा चुनें', mr: 'उत्पादने आणि प्रमाण निवडा' },
  'Create Restock Draft': { hi: 'रीस्टॉक ड्राफ़्ट बनाएँ', mr: 'रीस्टॉक मसुदा तयार करा' },
  'Generate WhatsApp Orders': { hi: 'WhatsApp ऑर्डर बनाएँ', mr: 'WhatsApp ऑर्डर्स तयार करा' },
  'Send via WhatsApp': { hi: 'WhatsApp पर भेजें', mr: 'WhatsApp वर पाठवा' },

  // Calendar & Range
  'Last 14 days': { hi: 'पिछले 14 दिन', mr: 'मागील 14 दिवस' },
  'Last 7 days': { hi: 'पिछले 7 दिन', mr: 'मागील 7 दिवस' },
  'Pick start day (next 7 days)': { hi: 'शुरुआती दिन चुनें (अगले 7 दिन)', mr: 'सुरुवातीचा दिवस निवडा (पुढील 7 दिवस)' },
  'Pick start day (next 14 days)': { hi: 'शुरुआती दिन चुनें (अगले 14 दिन)', mr: 'सुरुवातीचा दिवस निवडा (पुढील 14 दिवस)' },
  '14-day range highlighted': { hi: '14-दिन की अवधि हाइलाइट की गई', mr: '14-दिवसांचा कालावधी हायलाइट केला' },
  '7-day range highlighted': { hi: '7-दिन की अवधि हाइलाइट की गई', mr: '7-दिवसांचा कालावधी हायलाइट केला' },
  'Sales recorded': { hi: 'बिक्री दर्ज', mr: 'विक्री नोंदवली' },
  Reset: { hi: 'रीसेट', mr: 'रीसेट' },
  'Previous month': { hi: 'पिछला महीना', mr: 'मागील महिना' },
  'Next month': { hi: 'अगला महीना', mr: 'पुढील महिना' },

  // Customers & Archive
  Active: { hi: 'सक्रिय', mr: 'सक्रिय' },
  Archived: { hi: 'आर्काइव्ड', mr: 'संग्रहित' },
  'Archive Inactive': { hi: 'निष्क्रिय आर्काइव करें', mr: 'निष्क्रिय संग्रहित करा' },
  Unarchive: { hi: 'पुनः सक्रिय करें', mr: 'पुन्हा सक्रिय करा' },
  'Archive Customer': { hi: 'ग्राहक आर्काइव करें', mr: 'ग्राहक संग्रहित करा' },
  'Inactive >3 months · ₹0 balance': { hi: '3 महीने से अधिक निष्क्रिय · ₹0 बकाया', mr: '3 महिन्यांपेक्षा जास्त निष्क्रिय · ₹0 बाकी' },
  'Last activity': { hi: 'अंतिम गतिविधि', mr: 'शेवटची हालचाल' },
  'No archived customers yet.': { hi: 'अभी कोई आर्काइव किया गया ग्राहक नहीं है।', mr: 'अद्याप कोणतेही संग्रहित ग्राहक नाहीत.' },

  // Product Editing
  'Edit Product': { hi: 'उत्पाद संपादित करें', mr: 'उत्पादन संपादित करा' },
  'Product Name': { hi: 'उत्पाद का नाम', mr: 'उत्पादनाचे नाव' },
  'Selling Price': { hi: 'विक्रय मूल्य', mr: 'विक्री किंमत' },
  'Cost Price': { hi: 'लागत मूल्य', mr: 'खरेदी किंमत' },
  'Current Stock': { hi: 'वर्तमान स्टॉक', mr: 'सध्याचा साठा' },
  'Reorder Point': { hi: 'रीऑर्डर पॉइंट', mr: 'रीऑर्डर पातळी' },
  'Base Unit': { hi: 'मूल इकाई', mr: 'मूलभूत एकक' },
  'Save Product': { hi: 'उत्पाद सहेजें', mr: 'उत्पादन जतन करा' },
  Supplier: { hi: 'सप्लायर', mr: 'पुरवठादार' },

  // Topology & Addons
  'MCP Command Center & Topology': { hi: 'MCP कमांड सेंटर और टोपोलॉजी', mr: 'MCP कमांड सेंटर आणि टोपोलॉजी' },
  'Probe All MCPs': { hi: 'सभी MCP जाँचें', mr: 'सर्व MCP तपासा' },
  'Open in New Tab': { hi: 'नए टैब में खोलें', mr: 'नवीन टॅबमध्ये उघडा' },
  'Ping Server': { hi: 'सर्वर पिंग करें', mr: 'सर्व्हर पिंग करा' },
  'Interactive MCP Tool Playground': { hi: 'इंटरैक्टिव MCP टूल प्लेग्राउंड', mr: 'इंटरअ‍ॅक्टिव्ह MCP टूल प्लेग्राउंड' },
  'Execute Live Tool': { hi: 'लाइव टूल चलाएँ', mr: 'लाइव्ह टूल चालवा' },
  'Live MCP Traffic': { hi: 'लाइव MCP ट्रैफ़िक', mr: 'लाइव्ह MCP ट्रॅफिक' },
  'Add-ons Marketplace': { hi: 'ऐड-ऑन मार्केटप्लेस', mr: 'अ‍ॅड-ऑन मार्केटप्लेस' },
  'Barcode POS': { hi: 'बारकोड POS', mr: 'बारकोड POS' },
  'Fridge Watch': { hi: 'फ्रिज वॉच', mr: 'फ्रिज वॉच' },
  'Employee Log': { hi: 'कर्मचारी लॉग', mr: 'कर्मचारी नोंद' },
  'CCTV Floor': { hi: 'CCTV फ्लोर', mr: 'CCTV फ्लोर' },
  Install: { hi: 'इंस्टॉल करें', mr: 'इंस्टॉल करा' },
  Installed: { hi: 'इंस्टॉल है', mr: 'इंस्टॉल केलेले' },
  Open: { hi: 'खोलें', mr: 'उघडा' },
  Remove: { hi: 'हटाएँ', mr: 'काढा' },

  // Assistant
  'Torus Assistant': { hi: 'Torus असिस्टेंट', mr: 'Torus असिस्टंट' },
  'Ask Torus': { hi: 'Torus से पूछें', mr: 'Torus ला विचारा' },
  'Clear chat': { hi: 'चैट साफ़ करें', mr: 'चॅट साफ करा' },
  'New Chat': { hi: 'नई चैट', mr: 'नवीन चॅट' },
  'Voice Command': { hi: 'वॉइस कमांड', mr: 'व्हॉइस कमांड' },

  // Settings Modal
  'Store Profile': { hi: 'स्टोर प्रोफ़ाइल', mr: 'स्टोअर प्रोफाइल' },
  'Voice & Shortcuts': { hi: 'वॉइस और शॉर्टकट', mr: 'व्हॉइस आणि शॉर्टकट्स' },
  'AI Providers': { hi: 'AI प्रदाता', mr: 'AI प्रदाते' },
  'Database': { hi: 'डेटाबेस', mr: 'डेटाबेस' },
  'Save Changes': { hi: 'बदलाव सहेजें', mr: 'बदल जतन करा' },
};

/**
 * Translates an English UI phrase into Hindi or Marathi when available.
 * Returns the original string if `lang === 'en'` or if no mapping applies.
 */
export function translateUiPhrase(text: string, lang: UiLanguage): string {
  if (lang === 'en') return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  const direct = UI_PHRASE_MAP[trimmed];
  if (direct) {
    return text.replace(trimmed, direct[lang]);
  }

  // Dynamic patterns: e.g. "Search customers...", "12 products", "Total ₹450"
  const searchMatch = trimmed.match(/^Search\s+(.+)$/i);
  if (searchMatch) {
    const rest = searchMatch[1];
    return lang === 'hi' ? `${rest} खोजें` : `${rest} शोधा`;
  }

  return text;
}
