import "dotenv/config";
import { REST, Routes } from "discord.js";
import { resolveBotConfig } from "./config.js";
import { buildCommands } from "./discord/commands.js";

const config = resolveBotConfig();
const rest = new REST().setToken(config.token);

await rest.put(
  Routes.applicationGuildCommands(config.clientId, config.guildId),
  {
    body: buildCommands()
  }
);

console.log(`Registered commands for guild ${config.guildId}`);
