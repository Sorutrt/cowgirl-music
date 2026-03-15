import {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
  type AudioPlayer,
  type VoiceConnection
} from "@discordjs/voice";
import ffmpegPath from "ffmpeg-static";
import { FFmpeg } from "prism-media";
import { recoverOrDestroyConnection } from "./connectionRecovery.js";
import type { JoinVoiceRequest, VoiceGateway } from "./voiceGateway.js";

interface VoiceSession {
  connection: VoiceConnection;
  player: AudioPlayer;
}

type EntersStateLike = (
  target: VoiceConnection | AudioPlayer,
  status: VoiceConnectionStatus | AudioPlayerStatus,
  timeoutOrSignal: number | AbortSignal
) => Promise<unknown>;

interface DiscordVoiceGatewayDependencies {
  joinVoiceChannelLike?: typeof joinVoiceChannel;
  createAudioPlayerLike?: typeof createAudioPlayer;
  entersStateLike?: EntersStateLike;
  createFileResourceLike?: typeof createFileResource;
}

export class DiscordVoiceGateway implements VoiceGateway {
  private readonly sessions = new Map<string, VoiceSession>();
  private readonly joinVoiceChannelLike: typeof joinVoiceChannel;
  private readonly createAudioPlayerLike: typeof createAudioPlayer;
  private readonly entersStateLike: EntersStateLike;
  private readonly createFileResourceLike: typeof createFileResource;

  constructor(dependencies: DiscordVoiceGatewayDependencies = {}) {
    this.joinVoiceChannelLike = dependencies.joinVoiceChannelLike ?? joinVoiceChannel;
    this.createAudioPlayerLike = dependencies.createAudioPlayerLike ?? createAudioPlayer;
    this.entersStateLike = dependencies.entersStateLike ?? (entersState as EntersStateLike);
    this.createFileResourceLike = dependencies.createFileResourceLike ?? createFileResource;
  }

  hasSession(guildId: string): boolean {
    return this.sessions.has(guildId);
  }

  async join(request: JoinVoiceRequest): Promise<void> {
    await this.leave(request.guildId);

    const connection = this.joinVoiceChannelLike({
      guildId: request.guildId,
      channelId: request.channelId,
      adapterCreator: request.adapterCreator,
      selfDeaf: false
    });

    const player = this.createAudioPlayerLike({
      behaviors: {
        noSubscriber: NoSubscriberBehavior.Pause
      }
    });

    connection.subscribe(player);
    this.sessions.set(request.guildId, { connection, player });
    connection.on(VoiceConnectionStatus.Destroyed, () => {
      this.sessions.delete(request.guildId);
    });
    connection.on(VoiceConnectionStatus.Disconnected, () => {
      void recoverOrDestroyConnection(connection, request.guildId, (guildId) => {
        this.sessions.delete(guildId);
      });
    });
    player.on("error", (error) => {
      console.error("Audio player error", error);
    });
    player.on(AudioPlayerStatus.Idle, () => {
      player.stop(true);
    });
  }

  async play(guildId: string, filePath: string): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) {
      throw new Error(`Voice session for guild "${guildId}" was not found.`);
    }

    await this.entersStateLike(session.connection, VoiceConnectionStatus.Ready, 20_000);
    session.player.play(this.createFileResourceLike(filePath));
    await this.entersStateLike(session.player, AudioPlayerStatus.Playing, 10_000);
  }

  async stop(guildId: string): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) {
      return;
    }

    session.player.stop(true);
  }

  async leave(guildId: string): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) {
      return;
    }

    session.player.stop(true);
    session.connection.destroy();
    this.sessions.delete(guildId);
  }
}

function createFileResource(filePath: string) {
  if (!ffmpegPath) {
    throw new Error("ffmpeg-static did not resolve to a binary path.");
  }

  const transcoder = new FFmpeg({
    args: [
      "-hide_banner",
      "-loglevel",
      "panic",
      "-i",
      filePath,
      "-f",
      "s16le",
      "-ar",
      "48000",
      "-ac",
      "2",
      "pipe:1"
    ],
    shell: false
  });

  return createAudioResource(transcoder, { inputType: StreamType.Raw });
}
