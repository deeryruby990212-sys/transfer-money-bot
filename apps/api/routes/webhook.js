import express from "express";
import { stripe } from "../stripe.js";
import { markPaymentPaid, getPaymentById } from "../db.js";
import { dmUser } from "../discordNotify.js";

const router = express.Router();

// Stripe webhook needs RAW body
router.post(
  "/stripe",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      console.error("❌ Webhook signature verify failed:", err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
      if (event.type === "checkout.session.completed") {
        const session = event.data.object;
        const md = session.metadata || {};
        const paymentId = md.paymentId;

        console.log("✅ checkout.session.completed", {
          paymentId,
          sessionId: session.id,
        });

        // 1) DB 更新 paid
        markPaymentPaid({ id: paymentId, sessionId: session.id });

        // 2) 取回 payment（拿 payer/payee）
        const p = getPaymentById(paymentId);

        // 3) 發 DM（失敗也不要讓 webhook 掛掉）
        const amountText = `${md.amount || p?.amount || "?"} ${(md.currency || p?.currency || "").toUpperCase()}`.trim();
        const noteText = (md.note || p?.note || "").trim();

        const msg = [
          "✅ 付款成功！",
          `交易ID：${paymentId}`,
          `金額：${amountText}`,
          noteText ? `備註：${noteText}` : null,
        ].filter(Boolean).join("\n");

        if (p?.payer_id) {
          dmUser(p.payer_id, `你已付款成功。\n${msg}`).catch((e) =>
            console.error("⚠️ DM payer failed:", e?.message || e)
          );
        }
        if (p?.payee_id) {
          dmUser(p.payee_id, `你已收到一筆付款。\n${msg}`).catch((e) =>
            console.error("⚠️ DM payee failed:", e?.message || e)
          );
        }
      }

      return res.json({ received: true });
    } catch (err) {
      console.error("❌ Webhook handler error:", err?.message || err);
      // 這裡回 200，避免 Stripe 一直重送（你可之後改成更嚴謹的重試/佇列）
      return res.json({ received: true });
    }
  }
);

export default router;