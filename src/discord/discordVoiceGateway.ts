import {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  VoiceConnectionStatus,
  createAudioPlayer,
  entersState,
  joinVoiceChannel,
  type AudioPlayer,
  type VoiceConnection
} from "@discordjs/voice";
import { recoverOrDestroyConnection } from "./connectionRecovery.js";
import { createLocalFileAudioResource } from "./audioResourceFactory.js";
import { logError, logInfo } from "../logging.js";
import type {
  JoinVoiceRequest,
  PlaybackFinishedListener,
  VoiceGateway
} from "./voiceGateway.js";

interface VoiceSession {
  channelId: string;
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
  createFileResourceLike?: typeof createLocalFileAudioResource;
}

export class DiscordVoiceGateway implements VoiceGateway {
  private readonly playbackFinishedListeners = new Set<PlaybackFinishedListener>();
  private readonly sessions = new Map<string, VoiceSession>();
  private readonly joinVoiceChannelLike: typeof joinVoiceChannel;
  private readonly createAudioPlayerLike: typeof createAudioPlayer;
  private readonly entersStateLike: EntersStateLike;
  private readonly createFileResourceLike: typeof createLocalFileAudioResource;

  constructor(dependencies: DiscordVoiceGatewayDependencies = {}) {
    this.joinVoiceChannelLike = dependencies.joinVoiceChannelLike ?? joinVoiceChannel;
    this.createAudioPlayerLike = dependencies.createAudioPlayerLike ?? createAudioPlayer;
    this.entersStateLike = dependencies.entersStateLike ?? (entersState as EntersStateLike);
    this.createFileResourceLike = dependencies.createFileResourceLike ?? createLocalFileAudioResource;
  }

  hasSession(guildId: string): boolean {
    return this.sessions.has(guildId);
  }

  getSessionChannelId(guildId: string): string | null {
    return this.sessions.get(guildId)?.channelId ?? null;
  }

  onPlaybackFinished(listener: PlaybackFinishedListener): () => void {
    this.playbackFinishedListeners.add(listener);

    return () => {
      this.playbackFinishedListeners.delete(listener);
    };
  }

  async join(request: JoinVoiceRequest): Promise<void> {
    await this.leave(request.guildId);

    logInfo("voice", "creating voice connection", {
      guildId: request.guildId,
      channelId: request.channelId
    });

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
    this.sessions.set(request.guildId, {
      channelId: request.channelId,
      connection,
      player
    });
    logInfo("voice", "session registered", {
      guildId: request.guildId,
      sessionCount: this.sessions.size
    });
    connection.on("stateChange", (oldState, newState) => {
      logInfo("voice", "connection state changed", {
        guildId: request.guildId,
        from: oldState.status,
        to: newState.status
      });
    });
    connection.on(VoiceConnectionStatus.Destroyed, () => {
      logInfo("voice", "connection destroyed", {
        guildId: request.guildId
      });
      this.sessions.delete(request.guildId);
    });
    connection.on(VoiceConnectionStatus.Disconnected, () => {
      logInfo("voice", "connection disconnected; attempting recovery", {
        guildId: request.guildId
      });
      void recoverOrDestroyConnection(connection, request.guildId, (guildId) => {
        logError("voice", "connection permanently disconnected", {
          guildId
        });
        this.sessions.delete(guildId);
      });
    });
    player.on("error", (error) => {
      logError("voice", "audio player error", {
        guildId: request.guildId,
        message: error.message,
        error: error.stack ?? error.message
      });
    });
    player.on("stateChange", (oldState, newState) => {
      logInfo("voice", "player state changed", {
        guildId: request.guildId,
        from: oldState.status,
        to: newState.status
      });
    });
    player.on(AudioPlayerStatus.Idle, async () => {
      logInfo("voice", "player became idle", {
        guildId: request.guildId
      });
      await this.notifyPlaybackFinished(request.guildId);
    });
  }

  async play(guildId: string, filePath: string): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) {
      throw new Error(`Voice session for guild "${guildId}" was not found.`);
    }

    try {
      logInfo("voice", "waiting for connection ready", {
        guildId,
        filePath
      });
      await this.entersStateLike(session.connection, VoiceConnectionStatus.Ready, 20_000);
      logInfo("voice", "connection ready; creating audio resource", {
        guildId,
        filePath
      });
      session.player.play(this.createFileResourceLike(filePath));
      logInfo("voice", "audio resource queued; waiting for player", {
        guildId,
        filePath
      });
      await this.entersStateLike(session.player, AudioPlayerStatus.Playing, 10_000);
      logInfo("voice", "playback started", {
        guildId,
        filePath
      });
    } catch (error) {
      logError("voice", "playback start failed", {
        guildId,
        filePath,
        error: error instanceof Error ? error.stack ?? error.message : String(error)
      });
      throw new Error("Playback failed. Check that ffmpeg can read the file and that the format is supported.");
    }
  }

  async stop(guildId: string): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) {
      logInfo("voice", "stop ignored; no session", { guildId });
      return;
    }

    logInfo("voice", "stopping playback", { guildId });
    session.player.stop(true);
  }

  async leave(guildId: string): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) {
      logInfo("voice", "leave ignored; no session", { guildId });
      return;
    }

    logInfo("voice", "destroying voice session", { guildId });
    session.player.stop(true);
    session.connection.destroy();
    this.sessions.delete(guildId);
  }

  private async notifyPlaybackFinished(guildId: string): Promise<void> {
    for (const listener of this.playbackFinishedListeners) {
      try {
        await listener(guildId);
      } catch (error) {
        logError("voice", "playback finished listener failed", {
          guildId,
          error: error instanceof Error ? error.stack ?? error.message : String(error)
        });
      }
    }
  }
}
