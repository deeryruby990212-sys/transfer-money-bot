import "dotenv/config";
import { REST, Routes, SlashCommandBuilder } from "discord.js";

const commands = [
  new SlashCommandBuilder().setName("link").setDescription("連結 Stripe 收款帳戶"),
  new SlashCommandBuilder().setName("status").setDescription("查看收款狀態（整理版）"),
  new SlashCommandBuilder().setName("statusraw").setDescription("查看收款狀態（原始 JSON）"),
  new SlashCommandBuilder()
    .setName("pay")
    .setDescription("向成員付款")
    .addUserOption((opt) => opt.setName("to").setDescription("收款人").setRequired(true))
    .addNumberOption((opt) => opt.setName("amount").setDescription("金額").setRequired(true))
    .addStringOption((opt) => opt.setName("note").setDescription("備註").setRequired(false)),
].map((cmd) => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_BOT_TOKEN);

console.log("🔄 Registering slash commands...");

await rest.put(
  Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.DISCORD_GUILD_ID),
  { body: commands }
);

console.log("✅ Slash commands registered!");