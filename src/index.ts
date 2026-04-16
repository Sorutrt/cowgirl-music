import "dotenv/config";
import { generateDependencyReport } from "@discordjs/voice";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { FileSystemAudioCatalog } from "./audio/fileSystemAudioCatalog.js";
import { PlaybackService } from "./application/playbackService.js";
import { resolveBotConfig } from "./config.js";
import { createInteractionHandler } from "./discord/commandHandler.js";
import { DiscordVoiceGateway } from "./discord/discordVoiceGateway.js";
import { createVoiceInactivityMonitor } from "./discord/voiceInactivityMonitor.js";
import { logInfo } from "./logging.js";

const config = resolveBotConfig();
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

const voiceGateway = new DiscordVoiceGateway();
const playbackService = new PlaybackService(
  new FileSystemAudioCatalog(config.audioDir),
  voiceGateway
);
const voiceInactivityMonitor = createVoiceInactivityMonitor({
  leave: (guildId) => playbackService.leave(guildId),
  voiceSessions: voiceGateway
});

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  logInfo("startup", "voice dependency report\n" + generateDependencyReport());
});

client.on(Events.InteractionCreate, createInteractionHandler(playbackService));
client.on(Events.VoiceStateUpdate, voiceInactivityMonitor.handleVoiceStateUpdate);

await client.login(config.token);
