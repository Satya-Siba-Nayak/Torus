import type { McpUiLang } from './mcp-trace-i18n';

export interface BillsScannerLabels {
  pageTitle: string;
  pageSubtitle: string;
  modalTitle: string;
  modalSubtitle: string;
  snapPhoto: string;
  uploadImage: string;
  runSampleOcr: string;
  sampleSectionTitle: string;
  scanningTitle: string;
  scanningSubtitle: string;
  ocrProviderLabel: string;
  sarvamDefaultLabel: string;
  geminiFallbackLabel: string;
  demoParserLabel: string;
  fallbackBadge: string;
  extractedText: string;
  showRawText: string;
  hideRawText: string;
  sendToAssistantTitle: string;
  sendToAssistantPlaceholder: string;
  sendToAssistantBtn: string;
  addManualItem: string;
  manualProductPlaceholder: string;
  addItemBtn: string;
  addBatchesBtn: string;
  scanAnother: string;
  itemsDetected: string;
  totalLabel: string;
  qtyLabel: string;
  costLabel: string;
  expiryLabel: string;
  printedTag: string;
  autoTag: string;
  autoMatchedBadge: string;
  createNewOption: string;
  closestMatchLabel: string;
  useSuggestedBtn: string;
  createNewInlineBadge: string;
  newProductNameLabel: string;
  categoryPromptLabel: string;
  selectCategoryPlaceholder: string;
  categoryRequiredHint: string;
  categoryRequiredToast: string;
  gstAppliedLabel: string;
  ocrFailedError: string;
  commitFailedError: string;
}

export const BILLS_SCANNER_TRANSLATIONS: Record<McpUiLang, BillsScannerLabels> = {
  en: {
    pageTitle: 'Universal Camera & Bill Scanner (OCR)',
    pageSubtitle:
      'Sarvam OCR default with Gemini Vision fallback — snap supplier bills, match catalog SKUs, and apply accurate GST categories',
    modalTitle: 'Universal Camera & Bill OCR',
    modalSubtitle: 'Sarvam OCR default · Gemini Vision fallback · Add to stock or send to Assistant',
    snapPhoto: 'Snap Photo (Camera)',
    uploadImage: 'Upload Image',
    runSampleOcr: 'Run Sample OCR →',
    sampleSectionTitle: 'Or Test Instantly with Sample Wholesale Bills',
    scanningTitle: 'Reading image with Sarvam OCR (Gemini Vision fallback ready)…',
    scanningSubtitle: 'Extracting products, quantities, MRP/costs, and printed expiry dates',
    ocrProviderLabel: 'OCR Engine',
    sarvamDefaultLabel: 'Sarvam OCR (Default)',
    geminiFallbackLabel: 'Gemini Vision (Fallback)',
    demoParserLabel: 'Demo Bill Parser',
    fallbackBadge: 'Fallback used',
    extractedText: 'Extracted Text',
    showRawText: 'View raw extracted text',
    hideRawText: 'Hide extracted text',
    sendToAssistantTitle:
      'Send Scanned Info to Torus Assistant (Bill, Create Customer, Check Stock, Anything)',
    sendToAssistantPlaceholder: 'Tell Torus what to do with this scan...',
    sendToAssistantBtn: 'Send to Assistant',
    addManualItem: 'Add / test product line',
    manualProductPlaceholder: 'Type a product name from supplier bill (e.g. Amul Taza 500ml)...',
    addItemBtn: 'Add line',
    addBatchesBtn: 'Add to Inventory',
    scanAnother: 'Scan Another',
    itemsDetected: 'item(s)',
    totalLabel: 'Total',
    qtyLabel: 'Qty',
    costLabel: 'Cost (₹)',
    expiryLabel: 'Expiry',
    printedTag: 'Printed',
    autoTag: 'Auto',
    autoMatchedBadge: 'Auto-matched',
    createNewOption: '+ Create New Product',
    closestMatchLabel: 'Closest match in database',
    useSuggestedBtn: 'Use suggested product',
    createNewInlineBadge: 'Create New Product',
    newProductNameLabel: 'New product name',
    categoryPromptLabel: 'Product Category (Required for GST)',
    selectCategoryPlaceholder: 'Select category for GST calculation…',
    categoryRequiredHint: 'Choose a category so Torus applies the right GST slab & HSN code.',
    categoryRequiredToast:
      'Please select a Product Category for every new product so GST can be calculated accurately.',
    gstAppliedLabel: 'GST',
    ocrFailedError: 'OCR scan failed. Please retake a clearer photo or try again.',
    commitFailedError: 'Failed to commit bill batches to inventory.',
  },
  hi: {
    pageTitle: 'यूनिवर्सल कैमरा और बिल स्कैनर (OCR)',
    pageSubtitle:
      'Sarvam OCR डिफ़ॉल्ट और Gemini Vision फ़ॉलबैक — सप्लायर बिल स्कैन करें, उत्पाद मिलाएँ और सही GST लागू करें',
    modalTitle: 'कैमरा और बिल OCR स्कैनर',
    modalSubtitle: 'Sarvam OCR डिफ़ॉल्ट · Gemini Vision फ़ॉलबैक · स्टॉक में जोड़ें या असिस्टेंट को भेजें',
    snapPhoto: 'फ़ोटो लें (कैमरा)',
    uploadImage: 'इमेज अपलोड करें',
    runSampleOcr: 'सैंपल OCR चलाएँ →',
    sampleSectionTitle: 'या सैंपल होलसेल बिल से तुरंत परीक्षण करें',
    scanningTitle: 'Sarvam OCR से बिल पढ़ा जा रहा है (Gemini Vision फ़ॉलबैक तैयार)…',
    scanningSubtitle: 'उत्पाद, मात्रा, मूल्य और एक्सपायरी तिथि निकाली जा रही है',
    ocrProviderLabel: 'OCR इंजन',
    sarvamDefaultLabel: 'Sarvam OCR (डिफ़ॉल्ट)',
    geminiFallbackLabel: 'Gemini Vision (फ़ॉलबैक)',
    demoParserLabel: 'डेमो बिल पार्सर',
    fallbackBadge: 'फ़ॉलबैक सक्रिय',
    extractedText: 'निकाला गया टेक्स्ट',
    showRawText: 'पूरा टेक्स्ट देखें',
    hideRawText: 'टेक्स्ट छिपाएँ',
    sendToAssistantTitle: 'स्कैन की गई जानकारी Torus असिस्टेंट को भेजें',
    sendToAssistantPlaceholder: 'Torus को बताएँ कि इस स्कैन का क्या करना है...',
    sendToAssistantBtn: 'असिस्टेंट को भेजें',
    addManualItem: 'उत्पाद लाइन जोड़ें / जाँचें',
    manualProductPlaceholder: 'सप्लायर बिल से उत्पाद का नाम लिखें (जैसे Amul Taza 500ml)...',
    addItemBtn: 'जोड़ें',
    addBatchesBtn: 'इन्वेंटरी में जोड़ें',
    scanAnother: 'नया स्कैन करें',
    itemsDetected: 'आइटम',
    totalLabel: 'कुल',
    qtyLabel: 'मात्रा',
    costLabel: 'लागत (₹)',
    expiryLabel: 'एक्सपायरी',
    printedTag: 'प्रिंटेड',
    autoTag: 'ऑटो',
    autoMatchedBadge: 'स्वतः मिलाया गया',
    createNewOption: '+ नया उत्पाद बनाएँ',
    closestMatchLabel: 'डेटाबेस में सबसे करीबी उत्पाद',
    useSuggestedBtn: 'सुझाया गया उत्पाद चुनें',
    createNewInlineBadge: 'नया उत्पाद बनाएँ',
    newProductNameLabel: 'नए उत्पाद का नाम',
    categoryPromptLabel: 'उत्पाद श्रेणी (GST के लिए आवश्यक)',
    selectCategoryPlaceholder: 'सही GST के लिए श्रेणी चुनें…',
    categoryRequiredHint: 'सही GST दर और HSN कोड के लिए उत्पाद श्रेणी चुनना आवश्यक है।',
    categoryRequiredToast: 'कृपया हर नए उत्पाद के लिए उत्पाद श्रेणी चुनें ताकि सही GST लागू हो।',
    gstAppliedLabel: 'GST',
    ocrFailedError: 'OCR स्कैन विफल रहा। कृपया स्पष्ट फ़ोटो लेकर पुनः प्रयास करें।',
    commitFailedError: 'बिल बैच इन्वेंटरी में सहेजे नहीं जा सके।',
  },
  mr: {
    pageTitle: 'युनिव्हर्सल कॅमेरा आणि बिल स्कॅनर (OCR)',
    pageSubtitle:
      'Sarvam OCR डीफॉल्ट आणि Gemini Vision फॉलबॅक — पुरवठादार बिल स्कॅन करा, उत्पादने जुळवा आणि अचूक GST लावा',
    modalTitle: 'कॅमेरा आणि बिल OCR स्कॅनर',
    modalSubtitle: 'Sarvam OCR डीफॉल्ट · Gemini Vision फॉलबॅक · स्टॉकमध्ये जोडा किंवा असिस्टंटला पाठवा',
    snapPhoto: 'फोटो घ्या (कॅमेरा)',
    uploadImage: 'इमेज अपलोड करा',
    runSampleOcr: 'नमुना OCR चालवा →',
    sampleSectionTitle: 'किंवा नमुना घाऊक बिलाने लगेच चाचणी करा',
    scanningTitle: 'Sarvam OCR ने बिल वाचले जात आहे (Gemini Vision फॉलबॅक तयार)…',
    scanningSubtitle: 'उत्पादने, प्रमाण, किंमत आणि एक्सपायरी तारीख काढली जात आहे',
    ocrProviderLabel: 'OCR इंजिन',
    sarvamDefaultLabel: 'Sarvam OCR (डीफॉल्ट)',
    geminiFallbackLabel: 'Gemini Vision (फॉलबॅक)',
    demoParserLabel: 'डेमो बिल पार्सर',
    fallbackBadge: 'फॉलबॅक वापरले',
    extractedText: 'काढलेला मजकूर',
    showRawText: 'संपूर्ण मजकूर पहा',
    hideRawText: 'मजकूर लपवा',
    sendToAssistantTitle: 'स्कॅन केलेली माहिती Torus असिस्टंटला पाठवा',
    sendToAssistantPlaceholder: 'या स्कॅनचे काय करायचे ते Torus ला सांगा...',
    sendToAssistantBtn: 'असिस्टंटला पाठवा',
    addManualItem: 'उत्पादन ओळ जोडा / तपासा',
    manualProductPlaceholder: 'पुरवठादार बिलातील उत्पादनाचे नाव लिहा (उदा. Amul Taza 500ml)...',
    addItemBtn: 'जोडा',
    addBatchesBtn: 'इन्व्हेंटरीमध्ये जोडा',
    scanAnother: 'नवीन स्कॅन करा',
    itemsDetected: 'वस्तू',
    totalLabel: 'एकूण',
    qtyLabel: 'प्रमाण',
    costLabel: 'किंमत (₹)',
    expiryLabel: 'एक्सपायरी',
    printedTag: 'छापलेले',
    autoTag: 'ऑटो',
    autoMatchedBadge: 'स्वयंचलित जुळले',
    createNewOption: '+ नवीन उत्पादन तयार करा',
    closestMatchLabel: 'डेटाबेसमधील सर्वात जवळचे उत्पादन',
    useSuggestedBtn: 'सुचवलेले उत्पादन निवडा',
    createNewInlineBadge: 'नवीन उत्पादन तयार करा',
    newProductNameLabel: 'नवीन उत्पादनाचे नाव',
    categoryPromptLabel: 'उत्पादन श्रेणी (GST साठी आवश्यक)',
    selectCategoryPlaceholder: 'अचूक GST साठी श्रेणी निवडा…',
    categoryRequiredHint: 'योग्य GST दर आणि HSN कोडसाठी उत्पादन श्रेणी निवडणे आवश्यक आहे.',
    categoryRequiredToast: 'कृपया प्रत्येक नवीन उत्पादनासाठी श्रेणी निवडा म्हणजे अचूक GST लागू होईल.',
    gstAppliedLabel: 'GST',
    ocrFailedError: 'OCR स्कॅन अयशस्वी झाले. कृपया स्पष्ट फोटो घेऊन पुन्हा प्रयत्न करा.',
    commitFailedError: 'बिल बॅचेस इन्व्हेंटरीमध्ये जतन करता आले नाहीत.',
  },
};
