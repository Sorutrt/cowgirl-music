import type { DiscordGatewayAdapterCreator } from "@discordjs/voice";

export interface JoinVoiceRequest {
  guildId: string;
  channelId: string;
  adapterCreator: DiscordGatewayAdapterCreator;
}

export type PlaybackFinishedListener = (guildId: string) => void | Promise<void>;

export interface VoiceGateway {
  hasSession(guildId: string): boolean;
  getSessionChannelId(guildId: string): string | null;
  join(request: JoinVoiceRequest): Promise<void>;
  onPlaybackFinished(listener: PlaybackFinishedListener): () => void;
  play(guildId: string, filePath: string): Promise<void>;
  stop(guildId: string): Promise<void>;
  leave(guildId: string): Promise<void>;
}
