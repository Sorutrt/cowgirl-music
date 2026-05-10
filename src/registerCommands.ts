import "dotenv/config";
import { REST } from "discord.js";
import { resolveBotConfig } from "./config.js";
import { buildCommands } from "./discord/commands.js";
import { registerGuildCommands } from "./discord/registerGuildCommands.js";

const config = resolveBotConfig();
const rest = new REST().setToken(config.token);
const commands = buildCommands();

await registerGuildCommands({
  rest,
  clientId: config.clientId,
  guildIds: config.guildIds,
  commands
});

console.log(
  `Registered commands for ${config.guildIds.length} guild(s): ${config.guildIds.join(", ")}`
);
