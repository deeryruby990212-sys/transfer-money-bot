import "dotenv/config";
import {
  Client,
  GatewayIntentBits,
  Events,
  EmbedBuilder,
  MessageFlags,
} from "discord.js";

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const API_BASE = process.env.API_BASE_URL || "http://localhost:3001";

function embed(title, desc) {
  return new EmbedBuilder().setTitle(title).setDescription(desc);
}

// ✅ 防止單次錯誤把 bot 弄掛
process.on("unhandledRejection", (err) => {
  console.error("❌ unhandledRejection:", err);
});
process.on("uncaughtException", (err) => {
  console.error("❌ uncaughtException:", err);
});
client.on("error", (err) => console.error("❌ Discord client error:", err));

client.once(Events.ClientReady, () => {
  console.log(`✅ Bot logged in as ${client.user.tag}`);
});

async function safeDefer(interaction) {
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    return true;
  } catch (e) {
    // 常見：bot 重啟後舊 interaction 失效
    console.error("⚠️ deferReply failed (ignored):", e?.message || e);
    return false;
  }
}

async function safeEdit(interaction, payload) {
  try {
    return await interaction.editReply(payload);
  } catch (e) {
    console.error("⚠️ editReply failed (ignored):", e?.message || e);
    return;
  }
}

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const cmd = interaction.commandName;
  const guildId = interaction.guildId;
  const discordUserId = interaction.user.id;

  console.log(`➡️ /${cmd} guildId=${guildId} userId=${discordUserId}`);

  const deferred = await safeDefer(interaction);
  if (!deferred) return;

  try {
    // /link -> Stripe Connect onboarding link
    if (cmd === "link") {
      const resp = await fetch(`${API_BASE}/api/connect/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guildId, discordUserId }),
      });

      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || "Failed to create link");

      return safeEdit(interaction, {
        embeds: [
          embed(
            "🔗 連結收款帳戶（Stripe）",
            `點這裡完成收款設定：\n${data.url}\n\n完成後回 Discord 輸入 /status 查看狀態。`
          ),
        ],
      });
    }

    // /status + /statusraw -> check connect status
    if (cmd === "status" || cmd === "statusraw") {
      const qs = new URLSearchParams({ guildId, discordUserId });
      const resp = await fetch(`${API_BASE}/api/connect/status?${qs.toString()}`);

      const text = await resp.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`API did not return JSON:\n${text.slice(0, 300)}`);
      }
      if (!data.ok) throw new Error(data.error || "Failed to fetch status");

      if (cmd === "statusraw") {
        return safeEdit(interaction, {
          embeds: [
            embed(
              "🧾 /statusraw（原始回傳）",
              "```json\n" + JSON.stringify(data, null, 2) + "\n```"
            ),
          ],
        });
      }

      const b = (v) => (v ? "✅ true" : "❌ false");
      const lines = [
        `linked：${b(!!data.linked)}`,
        `detailsSubmitted：${b(!!data.detailsSubmitted)}`,
        `chargesEnabled：${b(!!data.chargesEnabled)}`,
        `payoutsEnabled：${b(!!data.payoutsEnabled)}`,
      ];

      return safeEdit(interaction, {
        embeds: [embed("📊 收款狀態", lines.join("\n"))],
      });
    }

    // /pay -> create Stripe Checkout link
    if (cmd === "pay") {
      const toUser = interaction.options.getUser("to");
      const amount = interaction.options.getNumber("amount");
      const note = interaction.options.getString("note") ?? "";

      const resp = await fetch(`${API_BASE}/api/pay/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guildId,
          payerId: discordUserId,
          payeeId: toUser.id,
          amount,
          note,
        }),
      });

      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || "Failed to create checkout session");

      return safeEdit(interaction, {
        embeds: [
          embed(
            "💸 付款連結（Stripe Checkout）",
            `收款人：${toUser}\n金額：${amount}\n備註：${note || "(無)"}\n\n點這裡付款：\n${data.url}`
          ),
        ],
      });
    }

    // fallback
    return safeEdit(interaction, {
      embeds: [embed("⚠️ 未知指令", `/${cmd}`)],
    });
  } catch (err) {
    const msg = String(err?.message || err);
    console.error(`❌ Command error (${cmd}):`, msg);
    return safeEdit(interaction, { embeds: [embed("❌ 發生錯誤", msg)] });
  }
});

client.login(process.env.DISCORD_BOT_TOKEN);