import express from "express";
import { stripe } from "../stripe.js";
import { upsertUser, setStripeAccount, setStripeStatus, getUser } from "../db.js";

const router = express.Router();

/**
 * POST /api/connect/link
 * body: { guildId, discordUserId }
 */
router.post("/link", async (req, res) => {
  const { guildId, discordUserId } = req.body;
  if (!guildId || !discordUserId) {
    return res.status(400).json({ ok: false, error: "Missing guildId/discordUserId" });
  }

  upsertUser({ guildId, discordUserId });
  const user = getUser({ guildId, discordUserId });

  let accountId = user?.stripe_account_id;

  // If no account yet, create one
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: "standard",
      metadata: {
        guildId,
        discordUserId,
      },
    });
    accountId = account.id;
    setStripeAccount({ guildId, discordUserId, stripeAccountId: accountId });
  }

  // Create onboarding link
  const base = process.env.PUBLIC_BASE_URL;
  const refresh_url = `${base}/api/connect/refresh?guildId=${encodeURIComponent(
    guildId
  )}&discordUserId=${encodeURIComponent(discordUserId)}`;
  const return_url = `${base}/api/connect/return?guildId=${encodeURIComponent(
    guildId
  )}&discordUserId=${encodeURIComponent(discordUserId)}`;

  const link = await stripe.accountLinks.create({
    account: accountId,
    refresh_url,
    return_url,
    type: "account_onboarding",
  });

  res.json({ ok: true, url: link.url });
});

/**
 * GET /api/connect/status?guildId=...&discordUserId=...
 */
router.get("/status", async (req, res) => {
  const { guildId, discordUserId } = req.query;
  if (!guildId || !discordUserId) {
    return res.status(400).json({ ok: false, error: "Missing guildId/discordUserId" });
  }

  const user = getUser({ guildId, discordUserId });
  if (!user?.stripe_account_id) {
    return res.json({
      ok: true,
      linked: false,
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
    });
  }

  const acct = await stripe.accounts.retrieve(user.stripe_account_id);

  setStripeStatus({
    guildId,
    discordUserId,
    chargesEnabled: acct.charges_enabled,
    payoutsEnabled: acct.payouts_enabled,
    detailsSubmitted: acct.details_submitted,
  });

  res.json({
    ok: true,
    linked: true,
    chargesEnabled: !!acct.charges_enabled,
    payoutsEnabled: !!acct.payouts_enabled,
    detailsSubmitted: !!acct.details_submitted,
  });
});

/**
 * Refresh/Return endpoints (simple pages)
 */
router.get("/refresh", (req, res) => {
  res.send("⚠️ Onboarding was not completed. Please run /link again in Discord.");
});

router.get("/return", (req, res) => {
  res.send("✅ Onboarding complete (or continued). Return to Discord and run /status.");
});

export default router;