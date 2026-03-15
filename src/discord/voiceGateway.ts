import type { DiscordGatewayAdapterCreator } from "@discordjs/voice";

export interface JoinVoiceRequest {
  guildId: string;
  channelId: string;
  adapterCreator: DiscordGatewayAdapterCreator;
}

export interface VoiceGateway {
  hasSession(guildId: string): boolean;
  join(request: JoinVoiceRequest): Promise<void>;
  play(guildId: string, filePath: string): Promise<void>;
  stop(guildId: string): Promise<void>;
  leave(guildId: string): Promise<void>;
}
