import { Hono } from 'hono';
import {
  extractInclusiveGst,
  normalizeUiLanguage,
  resolveGstForProduct,
  roundMoney,
  uiLanguageToBcp47,
  type BatchDeduction,
  type ConfidenceFlag,
  type KhataCustomer,
  type McpTraceEvent,
  type RestockOrderGroup,
  type SkuRecord,
  type Supplier,
  type TransactionLineItem,
  type TransactionRecord,
  type VoiceCommandResponse,
} from '@torus/shared';
import { parseSupplierBill } from '../ai/bill-ocr.js';
import { parseHinglishCommand } from '../ai/hinglish-parser.js';
import { buildModelTelemetry, orchestrateLlmPlan } from '../ai/llm.js';
import { synthesizeWithBulbulV4Flash, transcribeWithSarvamDictate } from '../ai/sarvam.js';
import {
  buildMorningBriefing,
  computeAiStatus,
  mapInvoiceRow,
  mapSalesOrderRow,
  type AppBindings,
  type AppRouteContext,
} from './context.js';

export function createVoiceRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  router.post('/api/voice/command', async (c) => {
    const db = await ctx.getDb(c);
    const settings = ctx.getSettings(c);
    const aiStatus = computeAiStatus(settings);
    const mcp = ctx.getMcp(db);
    const traceId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const traces: McpTraceEvent[] = [];

    const body = (await c.req.json().catch(() => ({}))) as {
      transcript?: string;
      audioBase64?: string;
      mimeType?: string;
      userName?: string;
      language?: string;
    };
    const uiLang = body.language ? normalizeUiLanguage(body.language) : settings.uiLang;
    const bcp47Lang = uiLanguageToBcp47(uiLang);

    const [invCatalog, khataCatalog] = await Promise.all([
      mcp.callTool<{ skus: SkuRecord[] }>('inventory_mcp', 'list_inventory', {}, { traceId, mode: aiStatus.mode }),
      mcp.callTool<{ customers: KhataCustomer[] }>(
        'billing_khata_mcp',
        'get_khata_ledger',
        {},
        { traceId, mode: aiStatus.mode }
      ),
    ]);
    traces.push(invCatalog.trace, khataCatalog.trace);

    const skus = invCatalog.data.skus ?? [];
    const customers = khataCatalog.data.customers ?? [];

    let transcript = (body.transcript || '').trim();
    let sttPrefix: string | null = null;

    if (body.audioBase64) {
      if (settings.sarvamKeys.length === 0) {
        return c.json({ error: 'Sarvam Saaras v4 is not configured for speech-to-text.' }, 503);
      }
      const vocab = [
        ...skus.map((s) => s.name),
        ...skus.flatMap((s) => s.hinglish_aliases),
        ...customers.map((cu) => cu.name),
      ];
      try {
        const stt = await transcribeWithSarvamDictate(
          body.audioBase64,
          body.mimeType || 'audio/webm',
          vocab,
          settings.sarvamKeys,
          bcp47Lang
        );
        transcript = stt.transcript;
        sttPrefix = `Saaras v4 (${stt.vocabularyInjectedCount} vocab)`;
      } catch (err) {
        return c.json(
          { error: err instanceof Error ? err.message : 'Sarvam Saaras v4 transcription failed' },
          502
        );
      }
    }

    if (!transcript) {
      return c.json({ error: 'No voice transcript or audio provided.' }, 400);
    }

    const effectiveUserName = settings.userName || body.userName?.trim() || undefined;
    const { plan: llmPlan, attempts } = await orchestrateLlmPlan({
      transcript,
      skus,
      customers,
      geminiKeys: settings.geminiKeys,
      openrouterKeys: settings.openrouterKeys,
      groqKeys: settings.groqKeys,
      sarvamKeys: settings.sarvamKeys,
      geminiKeySource: settings.geminiKeySource,
      openrouterKeySource: settings.openrouterKeySource,
      groqKeySource: settings.groqKeySource,
      sarvamKeySource: settings.sarvamKeySource,
      geminiModel: settings.geminiModel,
      openrouterModel: settings.openrouterModel,
      groqModel: settings.groqModel,
      preferredProvider: settings.preferredProvider,
      userName: effectiveUserName,
      uiLang,
    });

    const detStart = performance.now();
    const deterministic = parseHinglishCommand(transcript, skus, customers);
    const detLatencyMs = Math.max(1, Math.round(performance.now() - detStart));

    const overrideDeterministic =
      llmPlan?.intent === 'chat' &&
      (deterministic.intent === 'create_customer' ||
        deterministic.intent === 'create_supplier' ||
        deterministic.intent === 'add_stock');
    const effectiveIntent = overrideDeterministic
      ? deterministic.intent
      : (llmPlan?.intent ?? deterministic.intent);
    const effectivePlan = overrideDeterministic ? null : llmPlan;
    const modeUsed: 'live_ai' | 'zero_key_demo' = effectivePlan ? 'live_ai' : 'zero_key_demo';
    const providerUsed = effectivePlan
      ? sttPrefix
        ? `${sttPrefix} + ${effectivePlan.provider}`
        : effectivePlan.provider
      : sttPrefix
        ? `${sttPrefix} + Torus Fast`
        : 'Torus Fast';

    const modelTelemetry = buildModelTelemetry(effectivePlan, attempts, detLatencyMs);

    const respond = (
      payload: Omit<
        VoiceCommandResponse,
        'traceId' | 'mode' | 'providerUsed' | 'modelTelemetry' | 'transcript' | 'traces'
      >
    ) =>
      c.json<VoiceCommandResponse>({
        traceId,
        mode: modeUsed,
        providerUsed,
        modelTelemetry,
        transcript,
        ...payload,
        traces,
      });

    // --- Intent 1: Undo Last Entry ---
    if (effectiveIntent === 'undo') {
      const undoRes = await mcp.callTool<{
        undone: boolean;
        transaction_id?: number;
        reverted_summary?: string;
        reverted_amount?: number;
        restored_batches?: BatchDeduction[];
      }>('billing_khata_mcp', 'undo_last_transaction', {}, { traceId, mode: modeUsed });
      traces.push(undoRes.trace);

      return respond({
        intent: 'undo',
        headline: undoRes.data.undone
          ? uiLang === 'hi'
            ? `प्रविष्टि #${undoRes.data.transaction_id} पूर्ववत हुई`
            : uiLang === 'mr'
              ? `नोंद #${undoRes.data.transaction_id} पूर्ववत झाली`
              : `Entry #${undoRes.data.transaction_id} Rolled Back`
          : uiLang === 'hi'
            ? 'पूर्ववत करने के लिए कुछ नहीं'
            : uiLang === 'mr'
              ? 'पूर्ववत करण्यासाठी काहीही नाही'
              : 'Nothing to Undo',
        spokenReply: undoRes.data.undone
          ? uiLang === 'hi'
            ? `अंतिम प्रविष्टि पूर्ववत कर दी गई है। ${undoRes.data.reverted_summary || ''} वापस बहाल हो गया।`
            : uiLang === 'mr'
              ? `शेवटची नोंद पूर्ववत करण्यात आली आहे. ${undoRes.data.reverted_summary || ''} पुन्हा पूर्वस्थितीत आले.`
              : `Last entry has been undone. ${undoRes.data.reverted_summary || ''} was restored.`
          : uiLang === 'hi'
            ? 'पूर्ववत करने के लिए कोई सक्रिय प्रविष्टि नहीं मिली।'
            : uiLang === 'mr'
              ? 'पूर्ववत करण्यासाठी कोणतीही सक्रिय नोंद आढळली नाही.'
              : 'No active entry found to undo.',
        confirmationCard: {
          title: undoRes.data.undone ? 'Undo Complete — Stock & Khata Restored' : 'No Active Entry Found',
          subtitle: undoRes.data.reverted_summary || 'All previous transactions are already reverted.',
          totalAmount: undoRes.data.reverted_amount,
          confidenceFlags: [],
          canUndo: false,
        },
      });
    }

    // --- Intent 2: Morning Store Briefing ---
    if (effectiveIntent === 'briefing') {
      const { briefing, traces: bTraces } = await buildMorningBriefing(
        mcp,
        traceId,
        modeUsed,
        settings.sarvamKeys,
        uiLang
      );
      traces.push(...bTraces);

      return respond({
        intent: 'briefing',
        headline:
          uiLang === 'hi'
            ? 'दैनिक स्टोर ब्रीफिंग तैयार'
            : uiLang === 'mr'
              ? 'दैनिक स्टोअर माहिती तयार'
              : 'Morning Galla Briefing Ready',
        spokenReply: briefing.spoken_script,
        briefing,
      });
    }

    // --- Intent 3: 1-Command WhatsApp Restock ---
    if (effectiveIntent === 'restock') {
      const restockRes = await mcp.callTool<{ groups: RestockOrderGroup[] }>(
        'restock_mcp',
        'generate_whatsapp_restock_orders',
        {},
        { traceId, mode: modeUsed }
      );
      traces.push(restockRes.trace);
      const groups = restockRes.data.groups ?? [];

      return respond({
        intent: 'restock',
        headline:
          uiLang === 'hi'
            ? `${groups.length} सप्लायर WhatsApp ऑर्डर तैयार`
            : uiLang === 'mr'
              ? `${groups.length} पुरवठादार WhatsApp ऑर्डर तयार`
              : `${groups.length} Supplier WhatsApp Order(s) Ready`,
        spokenReply:
          groups.length > 0
            ? uiLang === 'hi'
              ? `${groups.length} सप्लायर के लिए WhatsApp रीस्टॉक संदेश तैयार हैं: ${groups.map((g) => g.supplier_name).join(', ')}।`
              : uiLang === 'mr'
                ? `${groups.length} पुरवठादारांसाठी WhatsApp रीस्टॉक संदेश तयार आहेत: ${groups.map((g) => g.supplier_name).join(', ')}.`
                : `WhatsApp restock orders are ready for ${groups.length} supplier(s): ${groups.map((g) => g.supplier_name).join(', ')}.`
            : uiLang === 'hi'
              ? 'अभी कोई भी आइटम कम स्टॉक में नहीं है।'
              : uiLang === 'mr'
                ? 'सध्या कोणतीही वस्तू कमी स्टॉकमध्ये नाही.'
                : 'No items are currently below reorder threshold.',
        restockGroups: groups,
      });
    }

    if (effectiveIntent === 'fridge_watch') {
      const fridgeRes = await mcp.callTool<{ fridges: Array<{ name: string; temperature_c: number; door_open: boolean }> }>(
        'inventory_mcp',
        'list_fridges',
        {},
        { traceId, mode: modeUsed }
      );
      traces.push(fridgeRes.trace);
      const units = fridgeRes.data.fridges ?? [];
      return respond({
        intent: 'fridge_watch',
        headline: 'Fridge Watch',
        spokenReply: units.length
          ? units.map((unit) => `${unit.name} ${unit.temperature_c} degrees, door ${unit.door_open ? 'open' : 'closed'}`).join('. ')
          : 'No fridges are registered yet.',
      });
    }

    if (effectiveIntent === 'staff_log') {
      const action = effectivePlan?.addonAction || deterministic.addonAction || 'list';
      const name = effectivePlan?.queryTarget || deterministic.queryTarget || '';
      if (action === 'in' || action === 'out') {
        const punchRes = await mcp.callTool<{ name: string; action: string }>(
          'billing_khata_mcp',
          'punch_employee',
          { employee_name: name, action },
          { traceId, mode: modeUsed }
        );
        traces.push(punchRes.trace);
        return respond({
          intent: 'staff_log',
          headline: 'Employee Log',
          spokenReply: punchRes.summary,
        });
      }
      const logRes = await mcp.callTool('billing_khata_mcp', 'list_employee_log', {}, { traceId, mode: modeUsed });
      traces.push(logRes.trace);
      return respond({
        intent: 'staff_log',
        headline: 'Employee Log',
        spokenReply: logRes.summary,
      });
    }

    if (effectiveIntent === 'cctv_floor') {
      const cctvRes = await mcp.callTool<{ alerts: unknown[] }>(
        'restock_mcp',
        'get_cctv_snapshot',
        {},
        { traceId, mode: modeUsed }
      );
      traces.push(cctvRes.trace);
      return respond({
        intent: 'cctv_floor',
        headline: 'CCTV Floor',
        spokenReply: cctvRes.summary,
      });
    }

    // --- Intent 4: Khata Payment ---
    if (effectiveIntent === 'khata_payment') {
      const customerQuery = effectivePlan?.customerName || deterministic.customer?.name || '';
      const amount = effectivePlan?.paymentAmount || deterministic.paymentAmount || 0;
      const payRes = await mcp.callTool<{
        transaction_id: number;
        customer: KhataCustomer;
        amount_paid: number;
        new_balance: number;
      }>(
        'billing_khata_mcp',
        'record_khata_payment',
        { customer_query: customerQuery, amount, transcript },
        { traceId, mode: modeUsed }
      );
      traces.push(payRes.trace);

      return respond({
        intent: 'khata_payment',
        headline:
          uiLang === 'hi'
            ? `${payRes.data.customer.name} से ₹${payRes.data.amount_paid} प्राप्त हुए`
            : uiLang === 'mr'
              ? `${payRes.data.customer.name} कडून ₹${payRes.data.amount_paid} प्राप्त झाले`
              : `₹${payRes.data.amount_paid} Received from ${payRes.data.customer.name}`,
        spokenReply:
          uiLang === 'hi'
            ? `${payRes.data.customer.name} के खाते में ₹${payRes.data.amount_paid} जमा हो गए। नया बकाया ₹${payRes.data.new_balance} है।`
            : uiLang === 'mr'
              ? `${payRes.data.customer.name} यांच्या खात्यात ₹${payRes.data.amount_paid} जमा झाले. नवीन बाकी ₹${payRes.data.new_balance} आहे.`
              : `Recorded ₹${payRes.data.amount_paid} payment for ${payRes.data.customer.name}. New Khata balance is ₹${payRes.data.new_balance}.`,
        confirmationCard: {
          title: `Khata Payment Recorded — ${payRes.data.customer.name}`,
          subtitle: `New Khata Balance: ₹${payRes.data.new_balance}`,
          totalAmount: payRes.data.amount_paid,
          paymentMode: 'Khata Payment',
          customerName: payRes.data.customer.name,
          confidenceFlags: deterministic.confidenceFlags,
          canUndo: true,
          transactionId: payRes.data.transaction_id,
        },
      });
    }

    // --- Intent 4.2: Create New Customer via MCP ---
    if (effectiveIntent === 'create_customer') {
      const name = (effectivePlan?.customerName || deterministic.newCustomer?.name || '').trim();
      const phone = effectivePlan?.customerPhone ?? deterministic.newCustomer?.phone;
      const email = effectivePlan?.customerEmail ?? deterministic.newCustomer?.email;
      const address = effectivePlan?.customerAddress ?? deterministic.newCustomer?.address;
      const gstin = effectivePlan?.customerGstin ?? deterministic.newCustomer?.gstin;
      const creditLimit =
        effectivePlan?.customerCreditLimit ?? deterministic.newCustomer?.credit_limit;
      const openingBalance =
        effectivePlan?.openingBalance ?? deterministic.newCustomer?.opening_balance;

      if (name) {
        const custRes = await mcp.callTool<{
          customer: KhataCustomer;
          already_existed: boolean;
        }>(
          'billing_khata_mcp',
          'create_customer',
          {
            name,
            ...(phone ? { phone } : {}),
            ...(email ? { email } : {}),
            ...(address ? { address } : {}),
            ...(gstin ? { gstin } : {}),
            ...(creditLimit !== undefined ? { credit_limit: creditLimit } : {}),
            ...(openingBalance !== undefined ? { opening_balance: openingBalance } : {}),
          },
          { traceId, mode: modeUsed }
        );
        traces.push(custRes.trace);
        const created = custRes.data.customer;
        const existed = Boolean(custRes.data.already_existed);

        return respond({
          intent: 'create_customer',
          headline: existed
            ? `${created.name} is Already in Your Customer List`
            : `Added Customer: ${created.name}`,
          spokenReply: existed
            ? `${created.name} is already registered (balance ₹${created.khata_balance}). You can update their phone, address, or credit limit below.`
            : `Added ${created.name} to your customer list with a ₹${created.credit_limit.toLocaleString('en-IN')} credit limit. You can fill in their phone number and address right now.`,
          createdCustomer: created,
          confirmationCard: {
            title: existed ? `Existing Customer · ${created.name}` : `New Customer Added · ${created.name}`,
            subtitle: `${created.phone || 'Phone not set'} · ${created.address || 'Address not set'} · Limit ₹${created.credit_limit.toLocaleString('en-IN')}`,
            customerName: created.name,
            confidenceFlags: [],
            canUndo: false,
          },
        });
      }
    }

    // --- Intent 4.25: Add Stock / Create SKU via inventory_mcp ---
    if (effectiveIntent === 'add_stock') {
      const skuQuery = (effectivePlan?.skuQuery || deterministic.stockAction?.skuQuery || '').trim();
      const qty = Number(effectivePlan?.stockQty ?? deterministic.stockAction?.qty ?? 0);
      const unitCost = effectivePlan?.unitCost ?? deterministic.stockAction?.unitCost;
      const sellingPrice = effectivePlan?.sellingPrice ?? deterministic.stockAction?.sellingPrice;
      const expiryDate = effectivePlan?.expiryDate ?? deterministic.stockAction?.expiryDate;
      const category = effectivePlan?.category ?? deterministic.stockAction?.category;
      const baseUnit = effectivePlan?.baseUnit ?? deterministic.stockAction?.baseUnit;
      const notes = effectivePlan?.notes;

      const qLower = skuQuery.toLowerCase();
      const existingSku =
        (effectivePlan?.skuId ? skus.find((s) => s.id === effectivePlan.skuId) : undefined) ||
        deterministic.stockAction?.sku ||
        (qLower
          ? skus.find(
              (s) =>
                s.name.toLowerCase() === qLower ||
                s.sku_code.toLowerCase() === qLower ||
                s.hinglish_aliases.some((a) => a.toLowerCase() === qLower) ||
                s.name.toLowerCase().includes(qLower) ||
                qLower.includes(s.name.toLowerCase())
            )
          : undefined);

      if (existingSku && qty > 0) {
        const addRes = await mcp.callTool<{
          sku_id: number;
          sku_name: string;
          batch: { batch_code: string; qty_remaining: number; expiry_date: string; cost_price: number };
          new_total_stock: number;
        }>(
          'inventory_mcp',
          'add_stock_batch',
          {
            sku_id: existingSku.id,
            qty,
            ...(unitCost !== undefined ? { unit_cost: unitCost } : {}),
            ...(expiryDate ? { expiry_date: expiryDate } : {}),
            ...(notes ? { notes } : {}),
          },
          { traceId, mode: modeUsed }
        );
        traces.push(addRes.trace);

        return respond({
          intent: 'add_stock',
          headline: `Added ${qty} ${existingSku.base_unit} · ${addRes.data.sku_name}`,
          spokenReply: `Added ${qty} ${existingSku.base_unit} of ${addRes.data.sku_name} (batch ${addRes.data.batch.batch_code}, exp ${addRes.data.batch.expiry_date}). Total stock is now ${addRes.data.new_total_stock} ${existingSku.base_unit}.`,
          confirmationCard: {
            title: `Stock Added · ${addRes.data.sku_name}`,
            subtitle: `Batch ${addRes.data.batch.batch_code} · Exp ${addRes.data.batch.expiry_date} · New Total: ${addRes.data.new_total_stock} ${existingSku.base_unit}`,
            totalAmount: roundMoney(qty * addRes.data.batch.cost_price),
            confidenceFlags: [],
            canUndo: false,
          },
        });
      }

      if (skuQuery) {
        const resolvedSellingPrice =
          sellingPrice !== undefined && sellingPrice > 0
            ? sellingPrice
            : unitCost !== undefined && unitCost > 0
              ? roundMoney(unitCost * 1.2)
              : 0;

        if (resolvedSellingPrice > 0) {
          const skuRes = await mcp.callTool<{
            sku: SkuRecord;
            already_existed: boolean;
          }>(
            'inventory_mcp',
            'create_sku',
            {
              name: skuQuery,
              ...(category ? { category } : {}),
              ...(baseUnit ? { base_unit: baseUnit } : {}),
              selling_price: resolvedSellingPrice,
              ...(unitCost !== undefined ? { cost_price: unitCost } : {}),
              ...(qty > 0 ? { opening_qty: qty } : {}),
              ...(expiryDate ? { expiry_date: expiryDate } : {}),
            },
            { traceId, mode: modeUsed }
          );
          traces.push(skuRes.trace);
          const created = skuRes.data.sku;

          return respond({
            intent: 'add_stock',
            headline: skuRes.data.already_existed
              ? `Product Exists · ${created.name}`
              : `Created SKU · ${created.name}`,
            spokenReply: `Added product ${created.name} (MRP ₹${created.selling_price}, GST ${created.gst_rate}%)${qty > 0 ? ` with ${qty} ${created.base_unit} opening stock` : ''}.`,
            confirmationCard: {
              title: `New Product · ${created.name}`,
              subtitle: `MRP ₹${created.selling_price} · GST ${created.gst_rate}% (HSN ${created.hsn_code}) · Stock ${created.total_stock} ${created.base_unit}`,
              totalAmount: roundMoney(qty * created.cost_price),
              confidenceFlags: [],
              canUndo: false,
            },
          });
        }

        return respond({
          intent: 'add_stock',
          headline: `Product "${skuQuery}" Not Found`,
          spokenReply: `"${skuQuery}" was not found in your catalog. Include a selling price to create it automatically (e.g., "Add ${qty || 10} packs of ${skuQuery} at ₹25").`,
        });
      }
    }

    // --- Intent 4.3: Create New Supplier via restock_mcp ---
    if (effectiveIntent === 'create_supplier') {
      const name = (effectivePlan?.supplierName || deterministic.newSupplier?.name || '').trim();
      const contactName =
        effectivePlan?.supplierContact ?? deterministic.newSupplier?.contact_name;
      const whatsappPhone =
        effectivePlan?.supplierPhone ?? deterministic.newSupplier?.whatsapp_phone;
      const category =
        effectivePlan?.supplierCategory ?? deterministic.newSupplier?.category;
      const leadTimeDays =
        effectivePlan?.leadTimeDays ?? deterministic.newSupplier?.lead_time_days;

      if (name) {
        const supRes = await mcp.callTool<{
          supplier: Supplier;
          already_existed: boolean;
        }>(
          'restock_mcp',
          'create_supplier',
          {
            name,
            ...(contactName ? { contact_name: contactName } : {}),
            ...(whatsappPhone ? { whatsapp_phone: whatsappPhone } : {}),
            ...(category ? { category } : {}),
            ...(leadTimeDays !== undefined ? { lead_time_days: leadTimeDays } : {}),
          },
          { traceId, mode: modeUsed }
        );
        traces.push(supRes.trace);
        const created = supRes.data.supplier;
        const existed = Boolean(supRes.data.already_existed);

        return respond({
          intent: 'create_supplier',
          headline: existed
            ? `${created.name} Already in Suppliers`
            : `Added Supplier: ${created.name}`,
          spokenReply: existed
            ? `${created.name} is already registered in your supplier list.`
            : `Added supplier ${created.name} (${created.category}${created.whatsapp_phone ? `, ${created.whatsapp_phone}` : ''}).`,
          confirmationCard: {
            title: existed ? `Existing Supplier · ${created.name}` : `New Supplier · ${created.name}`,
            subtitle: `${created.contact_name} · ${created.whatsapp_phone || 'Phone not set'} · ${created.category}`,
            confidenceFlags: [],
            canUndo: false,
          },
        });
      }
    }

    // --- Intent 4.4: Direct Grounded Conversational LLM Reply ---
    if (effectiveIntent === 'chat' && effectivePlan?.directReply) {
      return respond({
        intent: 'chat',
        headline: 'Torus Assistant',
        spokenReply: effectivePlan.directReply,
      });
    }

    // --- Intent 4.5: Natural Language Store Queries ---
    if (effectiveIntent === 'query') {
      const qKind = effectivePlan?.queryKind ?? deterministic.queryKind ?? 'sku_lookup';
      const qTarget = effectivePlan?.queryTarget ?? deterministic.queryTarget;

      if (qKind === 'customer_history' && qTarget) {
        const [khataRes, txRes] = await Promise.all([
          mcp.callTool<{
            customers: KhataCustomer[];
            matched_customer: KhataCustomer | null;
            total_outstanding: number;
          }>('billing_khata_mcp', 'get_khata_ledger', { customer_query: qTarget }, { traceId, mode: modeUsed }),
          mcp.callTool<{ transactions: TransactionRecord[] }>(
            'billing_khata_mcp',
            'list_recent_transactions',
            { limit: 30 },
            { traceId, mode: modeUsed }
          ),
        ]);
        traces.push(khataRes.trace, txRes.trace);

        const matched = khataRes.data.matched_customer ?? khataRes.data.customers?.[0] ?? null;
        const custTxs = matched
          ? (txRes.data.transactions ?? []).filter(
              (t) => t.customer_id === matched.id && !t.undone
            )
          : [];

        const rawInvs = matched
          ? await db.all<Record<string, unknown>>(
              'SELECT * FROM invoices WHERE customer_id = ? ORDER BY id DESC',
              [matched.id]
            )
          : [];
        const rawSos = matched
          ? await db.all<Record<string, unknown>>(
              'SELECT * FROM sales_orders WHERE customer_id = ? ORDER BY id DESC',
              [matched.id]
            )
          : [];

        const custInvoices = rawInvs.map(mapInvoiceRow);
        const custOrders = rawSos.map(mapSalesOrderRow);

        const summaryParts: string[] = [];
        for (const inv of custInvoices) {
          const itemStr = inv.items.map((i) => `${i.qty} ${i.unit} ${i.sku_name}`).join(', ');
          summaryParts.push(
            `Invoice ${inv.invoice_number} (${inv.status}, ₹${inv.total_amount}): ${itemStr}`
          );
        }
        for (const tx of custTxs) {
          summaryParts.push(`${tx.summary} (₹${tx.total_amount})`);
        }
        for (const so of custOrders.filter((o) => o.status !== 'invoiced')) {
          const itemStr = so.items.map((i) => `${i.qty} ${i.unit} ${i.sku_name}`).join(', ');
          summaryParts.push(`Order ${so.order_number} (${so.status}, ₹${so.total_amount}): ${itemStr}`);
        }

        const reply = matched
          ? `${matched.name} — Current Balance Due: ₹${matched.khata_balance.toLocaleString('en-IN')}. ${
              summaryParts.length > 0
                ? `Purchases & Records: ${summaryParts.join(' | ')}.`
                : 'No itemized bills recorded yet in this session.'
            }`
          : `Could not find a customer matching "${qTarget}".`;

        return respond({
          intent: 'query',
          headline: matched
            ? `${matched.name} · ₹${matched.khata_balance.toLocaleString('en-IN')} due`
            : 'Customer Lookup',
          spokenReply: reply,
          queryData: {
            kind: 'customer_history',
            customer: matched,
            customers: matched ? [matched] : [],
            transactions: custTxs,
            invoices: custInvoices,
            salesOrders: custOrders,
          },
        });
      }

      if (qKind === 'khata_lookup') {
        const khataRes = await mcp.callTool<{
          customers: KhataCustomer[];
          matched_customer: KhataCustomer | null;
          total_outstanding: number;
        }>(
          'billing_khata_mcp',
          'get_khata_ledger',
          qTarget ? { customer_query: qTarget } : {},
          { traceId, mode: modeUsed }
        );
        traces.push(khataRes.trace);
        const matched = khataRes.data.matched_customer;
        const list = khataRes.data.customers ?? [];
        const total = Number(khataRes.data.total_outstanding ?? 0);

        const reply = matched
          ? `${matched.name} ka current Khata balance ₹${matched.khata_balance.toLocaleString('en-IN')} hai (credit limit ₹${matched.credit_limit.toLocaleString('en-IN')}).`
          : list.length === 0
            ? 'No customer Khata accounts exist yet.'
            : `Total Khata outstanding ₹${total.toLocaleString('en-IN')} hai across ${list.length} customers. Sabse zyada ${list[0]?.name || 'customer'} (₹${list[0]?.khata_balance ?? 0}) ka baaki hai.`;

        return respond({
          intent: 'query',
          headline: matched ? `${matched.name} · ₹${matched.khata_balance}` : `Total Khata · ₹${total}`,
          spokenReply: reply,
          queryData: {
            kind: 'khata_lookup',
            customers: list,
            totalOutstanding: total,
          },
        });
      }

      const lookupQuery = qTarget || transcript;
      const skuRes = await mcp.callTool<{
        matches: Array<{ sku: SkuRecord; score: number }>;
      }>('inventory_mcp', 'lookup_sku', { query: lookupQuery, limit: 4 }, { traceId, mode: modeUsed });
      traces.push(skuRes.trace);
      const matchedSkus = (skuRes.data.matches ?? []).map((m) => m.sku);
      const top = matchedSkus[0];

      const reply = top
        ? `${top.name}: ${top.total_stock} ${top.base_unit} stock mein hai (MRP ₹${top.selling_price}). ${
            top.batches.length > 0
              ? `Batches: ${top.batches.map((b) => `${b.batch_code} (${b.qty_remaining}, exp ${b.expiry_date})`).join(', ')}.`
              : 'Filhaal out of stock hai.'
          }`
        : `Matching items nahi mile. Store mein total ${skus.length} SKUs tracked hain — ${skus.filter((s) => s.is_low_stock).length} low stock aur ${skus.filter((s) => s.has_expiring_tomorrow).length} kal expire ho rahe hain.`;

      return respond({
        intent: 'query',
        headline: top ? `${top.name} · ${top.total_stock} ${top.base_unit}` : 'Inventory Snapshot',
        spokenReply: reply,
        queryData: {
          kind: 'sku_lookup',
          skus: matchedSkus.length > 0 ? matchedSkus : skus.filter((s) => s.is_low_stock).slice(0, 5),
        },
      });
    }

    // --- Intent 5: Voice Billing & FEFO / Override Stock Deduction ---
    if (effectiveIntent === 'sale') {
      const plannedItems = effectivePlan?.items?.length
        ? effectivePlan.items.map((it) => ({
            sku_id: undefined as number | undefined,
            sku_query: it.sku_query,
            quantity: it.quantity,
            unit: it.unit,
            prefer_newest_batch: Boolean(it.prefer_newest_batch),
          }))
        : deterministic.items.map((it) => ({
            sku_id: it.sku.id,
            sku_query: it.sku.name,
            quantity: it.rawQty,
            unit: it.rawUnit,
            prefer_newest_batch: it.preferNewestBatch,
          }));

      const confidenceFlags: ConfidenceFlag[] = [...deterministic.confidenceFlags];
      if (effectivePlan?.amberNotes?.length) {
        for (const note of effectivePlan.amberNotes) {
          confidenceFlags.push({
            field: 'llm_flag',
            label: 'AI Review Flag',
            value: note,
            reason: 'Flagged by live tool-calling orchestrator',
            severity: 'amber',
            confidence: 0.8,
          });
        }
      }

      const lineItems: TransactionLineItem[] = [];
      const fefoNotes: string[] = [];
      const unmatchedQueries: string[] = [];

      for (const item of plannedItems) {
        let dedRes: {
          data: {
            sku_id: number;
            sku_name: string;
            raw_qty: number;
            raw_unit: string;
            actual_deducted: number;
            shortfall: number;
            base_unit: string;
            unit_price: number;
            line_total: number;
            strategy: 'FEFO' | 'NEWEST_OVERRIDE';
            unit_conversion: { explanation: string; amberFlag?: string };
            batch_deductions: BatchDeduction[];
          };
          trace: McpTraceEvent;
        };

        try {
          dedRes = await mcp.callTool(
            'inventory_mcp',
            'deduct_stock_fefo',
            {
              ...(item.sku_id ? { sku_id: item.sku_id } : { sku_query: item.sku_query }),
              quantity: item.quantity,
              unit: item.unit,
              prefer_newest_batch: item.prefer_newest_batch,
            },
            { traceId, mode: modeUsed }
          );
          traces.push(dedRes.trace);
        } catch (err) {
          unmatchedQueries.push(item.sku_query);
          confidenceFlags.push({
            field: `unmatched_${item.sku_query}`,
            label: 'Item Not Found in Inventory',
            value: item.sku_query,
            reason: err instanceof Error ? err.message : `SKU "${item.sku_query}" not found`,
            severity: 'amber',
            confidence: 0.3,
          });
          continue;
        }

        const d = dedRes.data;
        if (d.unit_conversion?.amberFlag) {
          confidenceFlags.push({
            field: `unit_conv_${d.sku_id}`,
            label: 'Unit Conversion Assumed',
            value: d.unit_conversion.explanation,
            reason: d.unit_conversion.amberFlag,
            severity: 'amber',
            confidence: 0.76,
          });
        }
        if (d.shortfall > 0) {
          confidenceFlags.push({
            field: `stock_${d.sku_id}`,
            label: 'Partial Stock Deduction',
            value: `Short by ${d.shortfall} ${d.base_unit}`,
            reason: `Only ${d.actual_deducted} ${d.base_unit} available in inventory`,
            severity: 'amber',
            confidence: 0.65,
          });
        }

        const batchStr = d.batch_deductions
          .map((b) => `${b.batch_code} (exp ${b.expiry_date})`)
          .join(' + ');
        fefoNotes.push(`${d.sku_name.split(' ').slice(0, 2).join(' ')}: ${d.strategy} → ${batchStr}`);

        const skuRecord = skus.find((s) => s.id === d.sku_id);
        const gstMeta = skuRecord
          ? { gst_rate: skuRecord.gst_rate, hsn_code: skuRecord.hsn_code }
          : resolveGstForProduct('Staples', d.sku_name);
        const gstSplit = extractInclusiveGst(d.line_total, gstMeta.gst_rate);

        lineItems.push({
          sku_id: d.sku_id,
          sku_name: d.sku_name,
          raw_qty: d.raw_qty,
          raw_unit: d.raw_unit,
          qty: d.actual_deducted,
          unit: d.base_unit,
          unit_price: d.unit_price,
          line_total: d.line_total,
          hsn_code: gstMeta.hsn_code,
          gst_rate: gstMeta.gst_rate,
          taxable_value: gstSplit.taxableValue,
          cgst_amount: gstSplit.cgstAmount,
          sgst_amount: gstSplit.sgstAmount,
          prefer_newest_batch: item.prefer_newest_batch,
          batch_deductions: d.batch_deductions,
        });
      }

      if (lineItems.length === 0) {
        const missingLabel =
          unmatchedQueries.length > 0
            ? unmatchedQueries.map((q) => `"${q}"`).join(', ')
            : 'requested item(s)';
        return respond({
          intent: 'sale',
          headline: 'Item Not Found in Inventory',
          spokenReply: `Could not find ${missingLabel} in store inventory. You can add it first (e.g. "Add 20 packs of ${unmatchedQueries[0] || 'Product'} at ₹20") or check the SKU name.`,
          confirmationCard: {
            title: 'No Matching Inventory Items Billed',
            subtitle:
              unmatchedQueries.length > 0
                ? `Unmatched: ${unmatchedQueries.join(', ')}`
                : 'No inventory item matched the command.',
            confidenceFlags,
            canUndo: false,
          },
        });
      }

      const paymentMode = effectivePlan?.paymentMode ?? deterministic.paymentMode;
      const customerName = effectivePlan?.customerName ?? deterministic.customer?.name ?? null;
      const customerId =
        customers.find(
          (cu) =>
            customerName &&
            (cu.name.toLowerCase() === customerName.toLowerCase() ||
              cu.aliases.some((a) => a.toLowerCase() === customerName.toLowerCase()))
        )?.id ?? deterministic.customer?.id ?? null;

      const summary = `Sold ${lineItems
        .map((li) => `${li.qty} ${li.unit} ${li.sku_name.split(' ').slice(0, 3).join(' ')}`)
        .join(' + ')}${customerName && paymentMode === 'sale_khata' ? ` to ${customerName} (Khata)` : paymentMode === 'sale_upi' ? ' (UPI)' : ' (Cash)'}`;

      const billRes = await mcp.callTool<{
        transaction: TransactionRecord;
        customer_updated: KhataCustomer | null;
      }>(
        'billing_khata_mcp',
        'create_bill_entry',
        {
          tx_type: paymentMode,
          customer_id: customerId,
          customer_name: customerName,
          transcript,
          summary,
          items: lineItems as unknown as Array<Record<string, unknown>>,
          confidence_flags: confidenceFlags as unknown as Array<Record<string, unknown>>,
        },
        { traceId, mode: modeUsed }
      );
      traces.push(billRes.trace);

      const tx = billRes.data.transaction;
      const paymentLabel =
        paymentMode === 'sale_khata'
          ? `Khata — ${tx.customer_name || customerName || 'Customer'}`
          : paymentMode === 'sale_upi'
            ? 'UPI Paid'
            : 'Cash Sale';

      return respond({
        intent: 'sale',
        headline:
          uiLang === 'hi'
            ? `₹${tx.total_amount} बिल दर्ज (${paymentLabel})`
            : uiLang === 'mr'
              ? `₹${tx.total_amount} बिल नोंदवले (${paymentLabel})`
              : `₹${tx.total_amount} Billed (${paymentLabel})`,
        spokenReply:
          uiLang === 'hi'
            ? `हो गया! ${summary}। कुल ₹${tx.total_amount}। गलती होने पर "last entry undo kar do" बोलें।`
            : uiLang === 'mr'
              ? `झाले! ${summary}. एकूण ₹${tx.total_amount}. चूक झाल्यास "last entry undo kar do" म्हणा.`
              : `Done! ${summary}. Total ₹${tx.total_amount}. Say "undo last entry" if anything needs correction.`,
        transaction: tx,
        confirmationCard: {
          title: `₹${tx.total_amount} · ${paymentLabel}`,
          subtitle: summary,
          totalAmount: tx.total_amount,
          paymentMode: paymentLabel,
          customerName: tx.customer_name ?? customerName,
          items: lineItems,
          confidenceFlags,
          canUndo: true,
          transactionId: tx.id,
          selfCorrectionApplied: effectivePlan?.selfCorrectionNote ?? deterministic.selfCorrectionApplied,
          fefoNote: fefoNotes.join(' | '),
        },
      });
    }

    return respond({
      intent: 'unknown',
      headline:
        uiLang === 'hi'
          ? 'कमांड समझ नहीं आया'
          : uiLang === 'mr'
            ? 'कमांड समजले नाही'
            : 'Could Not Match Command',
      spokenReply:
        uiLang === 'hi'
          ? 'मैं इस निर्देश को समझ नहीं पाया। आप किसी ग्राहक का खाता पूछ सकते हैं, स्टॉक जाँच सकते हैं, बिक्री दर्ज कर सकते हैं, या सुबह की ब्रीफिंग माँग सकते हैं।'
          : uiLang === 'mr'
            ? 'मला हा आदेश समजला नाही. तुम्ही ग्राहकाचे खाते विचारू शकता, स्टॉक तपासू शकता, विक्री नोंदवू शकता किंवा सकाळची माहिती मागू शकता.'
            : 'I did not match a specific action. You can ask about any customer history (e.g. "What did Patel Bhai buy?"), check stock ("Check Amul milk stock"), log a sale, undo the last entry, or ask for the daily briefing.',
    });
  });

  // --- Direct Undo Endpoint ---
  router.post('/api/transactions/undo', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `undo_${Date.now()}`;
    const body = (await c.req.json().catch(() => ({}))) as { transactionId?: number };

    const res = await mcp.callTool(
      'billing_khata_mcp',
      'undo_last_transaction',
      body.transactionId ? { transaction_id: body.transactionId } : {},
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, data: res.data, summary: res.summary, trace: res.trace });
  });

  // --- Morning Store Briefing ---
  router.post('/api/briefing/morning', async (c) => {
    const db = await ctx.getDb(c);
    const settings = ctx.getSettings(c);
    const aiStatus = computeAiStatus(settings);
    const mcp = ctx.getMcp(db);
    const traceId = `brief_${Date.now()}`;

    const result = await buildMorningBriefing(
      mcp,
      traceId,
      aiStatus.mode,
      settings.sarvamKeys,
      settings.uiLang
    );
    return c.json(result);
  });

  // --- TTS Endpoint ---
  router.post('/api/voice/tts', async (c) => {
    const settings = ctx.getSettings(c);
    const body = (await c.req.json().catch(() => ({}))) as { text?: string; language?: string };
    const text = (body.text || '').trim();
    if (!text) return c.json({ error: 'Missing text' }, 400);
    const uiLang = body.language ? normalizeUiLanguage(body.language) : settings.uiLang;

    if (settings.sarvamKeys.length > 0) {
      const tts = await synthesizeWithBulbulV4Flash(
        text,
        settings.sarvamKeys,
        uiLanguageToBcp47(uiLang)
      );
      return c.json(tts);
    }
    return c.json({
      audioBase64: null,
      provider: 'browser_web_speech',
    });
  });

  // --- Supplier Bill Camera / Upload OCR ---
  router.post('/api/bill/ocr', async (c) => {
    const db = await ctx.getDb(c);
    const settings = ctx.getSettings(c);
    const aiStatus = computeAiStatus(settings);
    const mcp = ctx.getMcp(db);
    const traceId = `ocr_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      sampleId?: string;
      imageBase64?: string;
      mimeType?: string;
      filename?: string;
    };

    const inv = await mcp.callTool<{ skus: SkuRecord[] }>(
      'inventory_mcp',
      'list_inventory',
      {},
      { traceId, mode: aiStatus.mode }
    );

    try {
      const parsed = await parseSupplierBill({
        sampleId: body.sampleId,
        imageBase64: body.imageBase64,
        mimeType: body.mimeType,
        filename: body.filename,
        skus: inv.data.skus ?? [],
        geminiApiKey: settings.geminiKeys[0],
        geminiApiKeys: settings.geminiKeys,
        geminiModel: settings.geminiModel,
        sarvamApiKey: settings.sarvamKeys[0],
        sarvamApiKeys: settings.sarvamKeys,
      });

      return c.json({
        parsed,
        ocrMeta: {
          defaultProvider: 'sarvam_ocr',
          fallbackProvider: 'gemini_vision',
          providerUsed: parsed.ocr_provider_used ?? 'demo_parser',
          fallbackUsed: Boolean(parsed.ocr_fallback_used),
          fallbackReason: parsed.ocr_fallback_reason,
          attempts: parsed.ocr_attempts ?? [],
        },
        trace: {
          ...inv.trace,
          resultSummary: `${inv.trace.resultSummary} · OCR: ${parsed.ocr_provider_used ?? parsed.source_mode}${
            parsed.ocr_fallback_used ? ' (fallback)' : ''
          }`,
        },
      });
    } catch (err) {
      return c.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Live Vision OCR failed to read this image. Please retake a clearer photo or try again.',
        },
        502
      );
    }
  });

  router.post('/api/bill/commit', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `ingest_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      supplier_id: number;
      invoice_no: string;
      items: Array<{
        sku_id?: number | null;
        create_if_missing?: boolean;
        sku_name?: string;
        category?: string;
        base_unit?: string;
        selling_price?: number;
        qty: number;
        unit_cost: number;
        expiry_date?: string;
        notes?: string;
      }>;
    };

    const normalizedItems = (body.items ?? [])
      .filter((i) => Number(i.qty) > 0 && ((i.sku_id && Number(i.sku_id) > 0) || i.sku_name))
      .map((i) => ({
        sku_id: i.sku_id ? Number(i.sku_id) : 0,
        create_if_missing: Boolean(i.create_if_missing || !i.sku_id || Number(i.sku_id) === 0),
        ...(i.sku_name ? { sku_name: String(i.sku_name).trim() } : {}),
        ...(i.category ? { category: String(i.category).trim() } : {}),
        ...(i.base_unit ? { base_unit: String(i.base_unit).trim() } : {}),
        ...(i.selling_price && Number(i.selling_price) > 0
          ? { selling_price: Number(i.selling_price) }
          : {}),
        qty: Number(i.qty),
        unit_cost: Math.max(0, Number(i.unit_cost || 0)),
        ...(i.expiry_date ? { expiry_date: String(i.expiry_date).trim() } : {}),
        ...(i.notes ? { notes: String(i.notes).trim() } : {}),
      }));

    // Enforce product category for newly created supplier-bill products so GST is calculated accurately
    const missingCategoryItem = normalizedItems.find(
      (i) => i.create_if_missing && (!i.sku_id || i.sku_id <= 0) && !i.category
    );
    if (missingCategoryItem) {
      return c.json(
        {
          error: `Product category is required for new product "${missingCategoryItem.sku_name || 'item'}" so GST can be calculated accurately.`,
        },
        400
      );
    }

    const res = await mcp.callTool<{
      invoice_no: string;
      supplier_id: number;
      batches?: Array<Record<string, unknown>>;
      batches_created?: Array<Record<string, unknown>>;
      total_cost: number;
    }>(
      'inventory_mcp',
      'ingest_supplier_bill_batches',
      {
        supplier_id: Number(body.supplier_id || 1),
        invoice_no: String(body.invoice_no || `INV-${Date.now()}`),
        items: normalizedItems,
      },
      { traceId, mode: aiStatus.mode }
    );

    const batches = res.data.batches ?? res.data.batches_created ?? [];
    return c.json({
      ok: true,
      data: res.data,
      batches,
      summary: res.summary,
      trace: res.trace,
    });
  });

  // --- 1-Command WhatsApp Restock Generator ---
  router.post('/api/restock/generate', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `restock_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as { supplier_id?: number; shop_name?: string };
    const res = await mcp.callTool<{ groups: RestockOrderGroup[] }>(
      'restock_mcp',
      'generate_whatsapp_restock_orders',
      {
        ...(body.supplier_id ? { supplier_id: body.supplier_id } : {}),
        ...(body.shop_name ? { shop_name: body.shop_name } : {}),
      },
      { traceId, mode: aiStatus.mode }
    );

    return c.json({ ok: true, groups: res.data.groups ?? [], summary: res.summary, trace: res.trace });
  });

  return router;
}
