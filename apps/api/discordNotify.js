import "dotenv/config";
import { REST, Routes } from "discord.js";

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_BOT_TOKEN);

async function createDMChannel(userId) {
  // POST /users/@me/channels
  const channel = await rest.post(Routes.userChannels(), {
    body: { recipient_id: userId },
  });
  return channel.id;
}

export async function dmUser(userId, content) {
  if (!process.env.DISCORD_BOT_TOKEN) {
    throw new Error("Missing DISCORD_BOT_TOKEN in apps/api/.env");
  }
  const channelId = await createDMChannel(userId);
  await rest.post(Routes.channelMessages(channelId), {
    body: { content },
  });
}