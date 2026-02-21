import express from "express";
import cors from "cors";
import Stripe from "stripe";
import "dotenv/config";

const app = express();
app.use(cors());
app.use(express.json());

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// ===== 基本健康檢查 =====
app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "api",
    time: new Date().toISOString(),
  });
});

// ===== 部署測試用 =====
app.get("/debug/ping", (req, res) => {
  res.send("debug-ping-ok");
});

// ===== 假資料 DB（Railway MVP 用） =====
const users = new Map(); 
// key = guildId_userId → stripeAccountId

// ===== 查收款狀態 =====
app.get("/api/status", async (req, res) => {
  try {
    const { guildId, userId } = req.query;
    const key = `${guildId}_${userId}`;
    const accountId = users.get(key);

    if (!accountId) {
      return res.json({
        ok: true,
        linked: false,
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
      });
    }

    const acct = await stripe.accounts.retrieve(accountId);

    res.json({
      ok: true,
      linked: true,
      chargesEnabled: acct.charges_enabled,
      payoutsEnabled: acct.payouts_enabled,
      detailsSubmitted: acct.details_submitted,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== 產生 Stripe Connect onboarding 連結 =====
app.post("/api/connect/link", async (req, res) => {
  try {
    const { guildId, userId } = req.body;
    const key = `${guildId}_${userId}`;

    let accountId = users.get(key);

    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
      });
      accountId = account.id;
      users.set(key, accountId);
    }

    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: process.env.PUBLIC_BASE_URL,
      return_url: process.env.PUBLIC_BASE_URL,
      type: "account_onboarding",
    });

    res.json({ url: link.url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== 建立付款 Checkout =====
app.post("/api/pay/create", async (req, res) => {
  try {
    const { guildId, payerId, payeeId, amount, note } = req.body;

    const key = `${guildId}_${payeeId}`;
    const accountId = users.get(key);

    if (!accountId) {
      return res.status(400).json({
        error: "Payee has not linked Stripe yet",
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "twd",
            product_data: {
              name: note || "Discord Payment",
            },
            unit_amount: Math.round(amount * 100),
          },
          quantity: 1,
        },
      ],
      success_url: process.env.PUBLIC_BASE_URL,
      cancel_url: process.env.PUBLIC_BASE_URL,
      payment_intent_data: {
        application_fee_amount: 0,
        transfer_data: {
          destination: accountId,
        },
      },
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== 啟動 =====
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log("🚀 API BOOT OK");
  console.log("PORT:", PORT);
});