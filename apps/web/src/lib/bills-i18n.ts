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
    pageTitle: 'Scan supplier bills',
    pageSubtitle:
      'Take a photo of a supplier bill, match the products, and apply the right GST.',
    modalTitle: 'Scan a bill',
    modalSubtitle: 'Read the bill, add it to stock, or send it to the assistant',
    snapPhoto: 'Snap Photo (Camera)',
    uploadImage: 'Upload Image',
    runSampleOcr: 'Try a sample bill →',
    sampleSectionTitle: 'Or try a sample supplier bill',
    scanningTitle: 'Reading the bill…',
    scanningSubtitle: 'Finding products, quantities, prices, and expiry dates',
    ocrProviderLabel: 'Bill reader',
    sarvamDefaultLabel: 'Sarvam OCR (usual)',
    geminiFallbackLabel: 'Gemini Vision (backup)',
    demoParserLabel: 'Demo Bill Parser',
    fallbackBadge: 'Backup reader used',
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
    autoMatchedBadge: 'Matched',
    createNewOption: '+ Create New Product',
    closestMatchLabel: 'Closest match in database',
    useSuggestedBtn: 'Use suggested product',
    createNewInlineBadge: 'Create New Product',
    newProductNameLabel: 'New product name',
    categoryPromptLabel: 'Product Category (Required for GST)',
    selectCategoryPlaceholder: 'Select category for GST calculation…',
    categoryRequiredHint: 'Pick a category so the GST rate is right.',
    categoryRequiredToast:
      'Pick a category for every new product so the GST rate is right.',
    gstAppliedLabel: 'GST',
    ocrFailedError: 'Could not read the bill. Take a clearer photo and try again.',
    commitFailedError: 'Could not add this bill to stock.',
  },
  hi: {
    pageTitle: 'सप्लायर बिल स्कैन करें',
    pageSubtitle:
      'सप्लायर बिल की फ़ोटो लें, उत्पाद मिलाएँ, और सही GST लगाएँ।',
    modalTitle: 'बिल स्कैन करें',
    modalSubtitle: 'बिल पढ़ें, स्टॉक में जोड़ें, या असिस्टेंट को भेजें',
    snapPhoto: 'फ़ोटो लें (कैमरा)',
    uploadImage: 'इमेज अपलोड करें',
    runSampleOcr: 'नमूना बिल आज़माएँ →',
    sampleSectionTitle: 'या एक नमूना सप्लायर बिल आज़माएँ',
    scanningTitle: 'बिल पढ़ा जा रहा है…',
    scanningSubtitle: 'उत्पाद, मात्रा, कीमत और एक्सपायरी तिथि निकाली जा रही है',
    ocrProviderLabel: 'बिल पढ़ने वाला',
    sarvamDefaultLabel: 'Sarvam OCR (आम)',
    geminiFallbackLabel: 'Gemini Vision (बैकअप)',
    demoParserLabel: 'डेमो बिल पार्सर',
    fallbackBadge: 'बैकअप रीडर चला',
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
    autoMatchedBadge: 'मिल गया',
    createNewOption: '+ नया उत्पाद बनाएँ',
    closestMatchLabel: 'डेटाबेस में सबसे करीबी उत्पाद',
    useSuggestedBtn: 'सुझाया गया उत्पाद चुनें',
    createNewInlineBadge: 'नया उत्पाद बनाएँ',
    newProductNameLabel: 'नए उत्पाद का नाम',
    categoryPromptLabel: 'उत्पाद श्रेणी (GST के लिए आवश्यक)',
    selectCategoryPlaceholder: 'सही GST के लिए श्रेणी चुनें…',
    categoryRequiredHint: 'सही GST दर के लिए श्रेणी चुनें।',
    categoryRequiredToast: 'हर नए उत्पाद की श्रेणी चुनें ताकि GST दर सही लगे।',
    gstAppliedLabel: 'GST',
    ocrFailedError: 'बिल पढ़ा नहीं जा सका। साफ़ फ़ोटो लेकर फिर कोशिश करें।',
    commitFailedError: 'यह बिल स्टॉक में नहीं जुड़ सका।',
  },
  mr: {
    pageTitle: 'पुरवठादार बिल स्कॅन करा',
    pageSubtitle:
      'पुरवठादार बिलाचा फोटो घ्या, उत्पादने जुळवा आणि योग्य GST लावा.',
    modalTitle: 'बिल स्कॅन करा',
    modalSubtitle: 'बिल वाचा, स्टॉकमध्ये जोडा किंवा असिस्टंटला पाठवा',
    snapPhoto: 'फोटो घ्या (कॅमेरा)',
    uploadImage: 'इमेज अपलोड करा',
    runSampleOcr: 'नमुना बिल वापरून पहा →',
    sampleSectionTitle: 'किंवा नमुना पुरवठादार बिल वापरून पहा',
    scanningTitle: 'बिल वाचले जात आहे…',
    scanningSubtitle: 'उत्पादने, प्रमाण, किंमत आणि एक्सपायरी तारीख काढली जात आहे',
    ocrProviderLabel: 'बिल वाचणारा',
    sarvamDefaultLabel: 'Sarvam OCR (नेहमीचे)',
    geminiFallbackLabel: 'Gemini Vision (बॅकअप)',
    demoParserLabel: 'डेमो बिल पार्सर',
    fallbackBadge: 'बॅकअप रीडर वापरला',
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
    autoMatchedBadge: 'जुळले',
    createNewOption: '+ नवीन उत्पादन तयार करा',
    closestMatchLabel: 'डेटाबेसमधील सर्वात जवळचे उत्पादन',
    useSuggestedBtn: 'सुचवलेले उत्पादन निवडा',
    createNewInlineBadge: 'नवीन उत्पादन तयार करा',
    newProductNameLabel: 'नवीन उत्पादनाचे नाव',
    categoryPromptLabel: 'उत्पादन श्रेणी (GST साठी आवश्यक)',
    selectCategoryPlaceholder: 'अचूक GST साठी श्रेणी निवडा…',
    categoryRequiredHint: 'योग्य GST दरासाठी श्रेणी निवडा.',
    categoryRequiredToast: 'प्रत्येक नवीन उत्पादनासाठी श्रेणी निवडा म्हणजे GST दर बरोबर लागेल.',
    gstAppliedLabel: 'GST',
    ocrFailedError: 'बिल वाचता आले नाही. स्पष्ट फोटो घेऊन पुन्हा प्रयत्न करा.',
    commitFailedError: 'हे बिल स्टॉकमध्ये जोडता आले नाही.',
  },
};
