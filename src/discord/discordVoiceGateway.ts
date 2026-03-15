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
import type { JoinVoiceRequest, VoiceGateway } from "./voiceGateway.js";

interface VoiceSession {
  connection: VoiceConnection;
  player: AudioPlayer;
}

export class DiscordVoiceGateway implements VoiceGateway {
  private readonly sessions = new Map<string, VoiceSession>();

  hasSession(guildId: string): boolean {
    return this.sessions.has(guildId);
  }

  async join(request: JoinVoiceRequest): Promise<void> {
    await this.leave(request.guildId);

    const connection = joinVoiceChannel({
      guildId: request.guildId,
      channelId: request.channelId,
      adapterCreator: request.adapterCreator,
      selfDeaf: false
    });

    const player = createAudioPlayer({
      behaviors: {
        noSubscriber: NoSubscriberBehavior.Pause
      }
    });

    connection.subscribe(player);
    connection.on(VoiceConnectionStatus.Destroyed, () => {
      this.sessions.delete(request.guildId);
    });
    connection.on(VoiceConnectionStatus.Disconnected, () => {
      this.sessions.delete(request.guildId);
    });
    player.on("error", (error) => {
      console.error("Audio player error", error);
    });
    player.on(AudioPlayerStatus.Idle, () => {
      player.stop(true);
    });

    await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    this.sessions.set(request.guildId, { connection, player });
  }

  async play(guildId: string, filePath: string): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) {
      throw new Error(`Voice session for guild "${guildId}" was not found.`);
    }

    session.player.play(createFileResource(filePath));
    await entersState(session.player, AudioPlayerStatus.Playing, 10_000);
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
