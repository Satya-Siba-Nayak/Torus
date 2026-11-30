import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  detectDeviceUiLanguage,
  normalizeUiLanguage,
  uiLanguageToBcp47,
} from '../packages/shared/dist/index.js';
import { buildSystemPrompt } from '../apps/api/dist/ai/llm.js';
import { SqliteAdapter } from '../packages/db/dist/sqlite.js';
import { createApp } from '../apps/api/dist/app.js';

function createTestHarness() {
  const db = new SqliteAdapter(':memory:');
  const app = createApp({
    getDb: () => db,
    mcpConfig: { useInProcessWorkerDispatch: true },
  });
  return { db, app };
}

test('Issue #5: device language detection defaults to Hindi or Marathi when set, else English', () => {
  assert.equal(detectDeviceUiLanguage(['hi-IN', 'en-US']), 'hi');
  assert.equal(detectDeviceUiLanguage(['mr-IN', 'en-IN']), 'mr');
  assert.equal(detectDeviceUiLanguage(['fr-FR', 'mr']), 'mr');
  assert.equal(detectDeviceUiLanguage(['fr-FR', 'de-DE']), 'en');
  assert.equal(detectDeviceUiLanguage(['en-US', 'hi-IN']), 'en');
  assert.equal(detectDeviceUiLanguage([]), 'en');
  assert.equal(detectDeviceUiLanguage(null), 'en');

  assert.equal(normalizeUiLanguage('hi-IN'), 'hi');
  assert.equal(normalizeUiLanguage('mr-IN'), 'mr');
  assert.equal(normalizeUiLanguage('es-ES'), 'en');

  assert.equal(uiLanguageToBcp47('en'), 'en-IN');
  assert.equal(uiLanguageToBcp47('hi'), 'hi-IN');
  assert.equal(uiLanguageToBcp47('mr'), 'mr-IN');
});

test('Issue #5: AI system prompt and voice assistant responses propagate English, Hindi, and Marathi', async () => {
  // 1. System prompt includes explicit language instruction
  const hiPrompt = buildSystemPrompt([], [], 'Satya', 'hi');
  assert.match(hiPrompt, /Active UI Language: Hindi \(हिन्दी\)/);

  const mrPrompt = buildSystemPrompt([], [], 'Satya', 'mr');
  assert.match(mrPrompt, /Active UI Language: Marathi \(मराठी\)/);

  const enPrompt = buildSystemPrompt([], [], 'Satya', 'en');
  assert.match(enPrompt, /Active UI Language: English/);

  // 2. /api/voice/command & /api/briefing/morning honor x-ui-lang header in Hindi & Marathi
  const { db, app } = createTestHarness();
  await db.ensureSeeded();
  try {
    const hiBriefRes = await app.request('/api/briefing/morning', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ui-lang': 'hi' },
      body: '{}',
    });
    assert.equal(hiBriefRes.status, 200);
    const hiBrief = await hiBriefRes.json();
    assert.match(hiBrief.briefing.spoken_script, /दैनिक स्टोर ब्रीफिंग/);

    const mrBriefRes = await app.request('/api/briefing/morning', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ui-lang': 'mr' },
      body: '{}',
    });
    assert.equal(mrBriefRes.status, 200);
    const mrBrief = await mrBriefRes.json();
    assert.match(mrBrief.briefing.spoken_script, /दैनिक स्टोअर माहिती/);

    const mrUnknownRes = await app.request('/api/voice/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ui-lang': 'mr' },
      body: JSON.stringify({ transcript: 'xyzzy unrecognised test input' }),
    });
    assert.equal(mrUnknownRes.status, 200);
    const mrUnknown = await mrUnknownRes.json();
    assert.match(mrUnknown.spokenReply, /मला हा आदेश समजला नाही/);

    const hiUnknownRes = await app.request('/api/voice/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ui-lang': 'hi' },
      body: JSON.stringify({ transcript: 'xyzzy unrecognised test input' }),
    });
    assert.equal(hiUnknownRes.status, 200);
    const hiUnknown = await hiUnknownRes.json();
    assert.match(hiUnknown.spokenReply, /मैं इस निर्देश को समझ नहीं पाया/);
  } finally {
    db.close();
  }
});

test('Issue #5: Translate button sits beside logo in AppShell and LanguageProvider wraps RootLayout', () => {
  const layoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/app/layout.tsx'),
    'utf8'
  );
  assert.match(layoutSrc, /<LanguageProvider>/);
  assert.match(layoutSrc, /torus_ui_lang_v1/);

  const shellSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/AppShell.tsx'),
    'utf8'
  );
  // Placed beside both desktop sidebar logo and mobile header logo
  const translateMatches = shellSrc.match(/<TranslateButton/g) ?? [];
  assert.ok(
    translateMatches.length >= 2,
    `Expected TranslateButton beside both desktop and mobile logos, found ${translateMatches.length}`
  );
});

test('Issue #5: whole-app i18n dictionary covers multiline, dynamic, and cross-page Hindi/Marathi strings', () => {
  const i18nSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/lib/i18n.ts'),
    'utf8'
  );

  // Verify whitespace normalization & dynamic pattern translators exist
  assert.match(i18nSrc, /text\.replace\(\/\\s\+\/g, ' '\)\.trim\(\)/);
  assert.match(i18nSrc, /COLON_PREFIX_MAP/);
  assert.match(i18nSrc, /COUNT_UNIT_MAP/);
  assert.match(i18nSrc, /function applyKnownPhrases/);

  // Spot-check key pages' native Hindi & Marathi entries
  const expectedSnippets = [
    'इन्वेंटरी और बैच',
    'इन्व्हेंटरी आणि बॅचेस',
    'सेल्स ऑर्डर और कोटेशन',
    'विक्री ऑर्डर्स आणि कोटेशन्स',
    'टैक्स इनवॉइस (GST सहित MRP)',
    'कर इनव्हॉइस (GST सह MRP)',
    'स्टोर और सिस्टम सेटिंग्स',
    'स्टोअर आणि सिस्टीम सेटिंग्ज',
    'कोल्ड-चेन फ्रिज वॉच',
    'कर्मचारी शिफ्ट आणि हजेरी नोंद',
    'शुभ प्रभात',
    'सुप्रभात',
    'डेटाबेस पुसा',
    'दबाकर बोलें',
    'कैमरे से बिल या उत्पाद स्कैन करें',
    'इनवॉइस नहीं बन सका',
  ];
  for (const snippet of expectedSnippets) {
    assert.ok(i18nSrc.includes(snippet), `Expected native translation snippet: ${snippet}`);
  }
});

test('Issue #5: translateUiPhrase keeps product names and emails, and translates leftover UI copy', () => {
  const script = `
    import i18n from './apps/web/src/lib/i18n.ts';
    const { translateUiPhrase } = i18n;
    const hiInvoice = translateUiPhrase('Failed to create invoice', 'hi');
    if (!hiInvoice.includes('इनवॉइस')) throw new Error(hiInvoice);
    const mrWipe = translateUiPhrase('Wipe Database', 'mr');
    if (!mrWipe.includes('डेटाबेस')) throw new Error(mrWipe);
    const product = translateUiPhrase('Amul Taza Milk 500ml', 'hi');
    if (product !== 'Amul Taza Milk 500ml') throw new Error('product name changed: ' + product);
    const email = translateUiPhrase('customer@email.com', 'hi');
    if (email !== 'customer@email.com') throw new Error('email changed: ' + email);
    const greet = translateUiPhrase('Good morning, Satya', 'mr');
    if (!greet.startsWith('सुप्रभात, Satya')) throw new Error(greet);
  `;
  execFileSync(process.execPath, ['--import', 'tsx', '--eval', script], {
    cwd: process.cwd(),
    stdio: 'pipe',
  });
});

test('Switching back to English keeps the stored English source instead of the Hindi on screen', () => {
  const script = `
    import i18n from './apps/web/src/lib/i18n.ts';
    const { recoverUiSource, translateUiPhrase } = i18n;
    const source = 'Barcode bill';
    const hi = translateUiPhrase(source, 'hi');
    const mr = translateUiPhrase(source, 'mr');
    if (hi === source) throw new Error('expected a Hindi rendering');
    if (recoverUiSource(source, hi, 'en') !== source) throw new Error('Hindi was adopted as the English source');
    if (recoverUiSource(source, mr, 'en') !== source) throw new Error('Marathi was adopted as the English source');
    if (recoverUiSource(source, hi, 'mr') !== source) throw new Error('Hindi blocked a switch to Marathi');
    if (recoverUiSource(source, 'A brand new label', 'en') !== 'A brand new label') {
      throw new Error('new copy was ignored');
    }
    if (recoverUiSource(undefined, hi, 'en') !== hi) throw new Error('missing source should keep the live string');
  `;
  execFileSync(process.execPath, ['--import', 'tsx', '--eval', script], {
    cwd: process.cwd(),
    stdio: 'pipe',
  });
});

test('Mic shortcut shown on the home popup and assistant matches the shortcut saved in settings', () => {
  const widgetSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/FloatingAssistantWidget.tsx'),
    'utf8'
  );
  const assistantSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/TorusChatWorkspace.tsx'),
    'utf8'
  );
  const settingsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/SettingsModal.tsx'),
    'utf8'
  );
  const providerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/LanguageProvider.tsx'),
    'utf8'
  );

  for (const src of [widgetSrc, assistantSrc, settingsSrc]) {
    assert.match(src, /voicePrefs\.shortcut\.label/);
    assert.match(src, /data-no-translate="true"/);
  }
  assert.match(widgetSrc, /formatVoiceShortcutHint\(voicePrefs\)/);
  assert.match(assistantSrc, /formatVoiceShortcutHint\(voicePrefs\)/);
  assert.match(widgetSrc, /sendAudioCommand/);
  assert.match(assistantSrc, /sendAudioCommand/);
  assert.doesNotMatch(widgetSrc, /SpeechRecognition/);
  assert.doesNotMatch(assistantSrc, /SpeechRecognition/);
  // Live values must replace the first-paint snapshot instead of being restored to the default.
  assert.match(providerSrc, /resolveOriginal/);
  assert.match(providerSrc, /rememberLiveText/);
});

test('Issues #12-#16: navigation dedupe, desktop sidebar split pills, calendar 14-day highlight & EN/HI/MR translations', () => {
  const shellSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/AppShell.tsx'),
    'utf8'
  );
  // #12 Single Suppliers entry + dedupe guard
  const navSupplierMatches = shellSrc.match(/navSuppliers/g) ?? [];
  assert.equal(navSupplierMatches.length, 1);
  assert.match(shellSrc, /dedupeNavItems/);

  // #14 Desktop sidebar bottom pill layout without Live multi-device sync, mobile untouched
  const desktopSection =
    shellSrc.split('data-testid="desktop-sidebar-bottom"')[1]?.split('Discreet PWA Install Trigger')[0] ??
    '';
  assert.ok(desktopSection.length > 0);
  assert.doesNotMatch(desktopSection, /Live multi-device sync/);
  assert.match(desktopSection, /navCopy\.installApp/);
  assert.match(desktopSection, /navCopy\.themeLabel/);
  assert.match(desktopSection, /navCopy\.settings/);
  assert.match(desktopSection, /navCopy\.mcpTrace/);
  assert.match(shellSrc, /navCopy\.liveSync/); // mobile drawer uses the same live label as the shell copy

  // #13 Calendar always highlights active 7 or 14-day bar graph range & localizes month/weekdays
  const pickerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/dashboard/DateRangePicker.tsx'),
    'utf8'
  );
  assert.match(pickerSrc, /chartStartDate \?\? addDaysIso\(todayIso, -\(rangeDays - 1\)\)/);
  assert.match(pickerSrc, /14-day range highlighted/);
  assert.match(pickerSrc, /7-day range highlighted/);
  assert.match(pickerSrc, /activeSalesDays/);
  assert.match(pickerSrc, /useLanguage/);

  // EN/HI/MR i18n dictionary coverage for new Issues #13-#16 strings
  const i18nSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/lib/i18n.ts'),
    'utf8'
  );
  for (const phrase of [
    '14-day range highlighted',
    'Archive Inactive',
    'Archived',
    'Edit Supplier',
    'Email Address (Optional)',
    'Automatic Regenerate Orders',
    'Manual Restock Orders',
    'Edit Product',
    'Save Product',
  ]) {
    assert.ok(i18nSrc.includes(phrase), `Missing i18n phrase mapping for: ${phrase}`);
  }
});
