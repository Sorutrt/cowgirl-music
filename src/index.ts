import "dotenv/config";
import { generateDependencyReport } from "@discordjs/voice";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { FileSystemAudioCatalog } from "./audio/fileSystemAudioCatalog.js";
import { PlaybackService } from "./application/playbackService.js";
import { resolveBotConfig } from "./config.js";
import { createInteractionHandler } from "./discord/commandHandler.js";
import { DiscordVoiceGateway } from "./discord/discordVoiceGateway.js";
import { logInfo } from "./logging.js";

const config = resolveBotConfig();
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

const playbackService = new PlaybackService(
  new FileSystemAudioCatalog(config.audioDir),
  new DiscordVoiceGateway()
);

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  logInfo("startup", "voice dependency report\n" + generateDependencyReport());
});

client.on(Events.InteractionCreate, createInteractionHandler(playbackService));

await client.login(config.token);
