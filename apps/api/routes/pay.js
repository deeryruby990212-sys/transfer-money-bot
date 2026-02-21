import express from "express";
import { stripe } from "../stripe.js";
import { v4 as uuidv4 } from "uuid";
import { getUser, insertPayment } from "../db.js";

const router = express.Router();

router.post("/create", async (req, res) => {
  const { guildId, payerId, payeeId, amount, currency, note } = req.body || {};

  if (!guildId || !payerId || !payeeId || !amount) {
    return res.status(400).json({ ok: false, error: "Missing required fields" });
  }

  const payee = getUser({ guildId, discordUserId: payeeId });
  if (!payee?.stripe_account_id) {
    return res.json({ ok: false, error: "Payee has not linked Stripe yet" });
  }

  const cur = (currency || process.env.DEFAULT_CURRENCY || "twd").toLowerCase();
  const zeroDecimalCurrencies = new Set(["twd", "jpy", "krw"]);
  const multiplier = zeroDecimalCurrencies.has(cur) ? 1 : 100;

  const amtInt = Math.round(Number(amount) * multiplier);
  if (!Number.isFinite(amtInt) || amtInt <= 0) {
    return res.status(400).json({ ok: false, error: "Invalid amount" });
  }

  const paymentId = uuidv4();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: cur,
          product_data: {
            name: "Transfer Money",
            description: note ? `Note: ${note}` : undefined,
          },
          unit_amount: amtInt,
        },
        quantity: 1,
      },
    ],
    success_url: `${process.env.PUBLIC_BASE_URL}/api/pay/success?pid=${paymentId}`,
    cancel_url: `${process.env.PUBLIC_BASE_URL}/api/pay/cancel?pid=${paymentId}`,
    metadata: {
      paymentId,
      guildId,
      payerId,
      payeeId,
      amount: String(amount),
      currency: cur,
      note: note || "",
      payeeStripeAccountId: payee.stripe_account_id,
    },
  });

  insertPayment({
    id: paymentId,
    guildId,
    payerId,
    payeeId,
    amount,
    currency: cur,
    note,
    status: "pending",
    sessionId: session.id,
  });

  return res.json({ ok: true, paymentId, url: session.url, sessionId: session.id });
});

router.get("/success", (req, res) => {
  res.send("✅ Payment success. You can go back to Discord now.");
});

router.get("/cancel", (req, res) => {
  res.send("⚠️ Payment canceled. You can go back to Discord now.");
});

export default router;