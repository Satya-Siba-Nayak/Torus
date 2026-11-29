import assert from 'node:assert/strict';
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
