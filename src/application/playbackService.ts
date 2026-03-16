import type { AudioCatalog, AudioEntry } from "../audio/audioCatalog.js";
import { UserFacingError } from "./errors.js";
import type { JoinVoiceRequest, VoiceGateway } from "../discord/voiceGateway.js";
import { logError } from "../logging.js";

export interface PlayRequest {
  guildId: string;
  requestedByChannelId: string;
  audioName: string;
}

export interface PlayResult {
  audio: AudioEntry;
  queuePosition: number | null;
  startedImmediately: boolean;
}

export interface QueueSnapshot {
  current: AudioEntry | null;
  pending: AudioEntry[];
}

interface GuildPlaybackState {
  current: AudioEntry | null;
  handlingPlaybackFinished: boolean;
  pending: AudioEntry[];
}

export class PlaybackService {
  private readonly playbackStates = new Map<string, GuildPlaybackState>();

  constructor(
    private readonly audioCatalog: AudioCatalog,
    private readonly voiceGateway: VoiceGateway
  ) {
    this.voiceGateway.onPlaybackFinished((guildId) => this.handlePlaybackFinished(guildId));
  }

  listAudio(): Promise<AudioEntry[]> {
    return this.audioCatalog.list();
  }

  async join(request: JoinVoiceRequest): Promise<void> {
    this.clearState(request.guildId);
    await this.voiceGateway.join(request);
  }

  async play(request: PlayRequest): Promise<PlayResult> {
    if (!this.voiceGateway.hasSession(request.guildId)) {
      this.clearState(request.guildId);
      throw new UserFacingError("Join a voice channel first with /join.");
    }

    const audioEntry = await this.audioCatalog.findByName(request.audioName);
    if (!audioEntry) {
      throw new UserFacingError(`Audio "${request.audioName}" was not found.`);
    }

    const state = this.ensureState(request.guildId);
    if (state.current) {
      state.pending.push(audioEntry);

      return {
        audio: audioEntry,
        queuePosition: state.pending.length,
        startedImmediately: false
      };
    }

    await this.startPlayback(request.guildId, state, audioEntry);

    return {
      audio: audioEntry,
      queuePosition: null,
      startedImmediately: true
    };
  }

  getQueue(guildId: string): QueueSnapshot {
    const state = this.getActiveState(guildId);
    if (!state) {
      return {
        current: null,
        pending: []
      };
    }

    return {
      current: state.current,
      pending: [...state.pending]
    };
  }

  async skip(guildId: string): Promise<void> {
    const state = this.getActiveState(guildId);
    if (!state?.current) {
      throw new UserFacingError("Nothing is currently playing.");
    }

    await this.voiceGateway.stop(guildId);
  }

  async stop(guildId: string): Promise<void> {
    this.clearState(guildId);
    await this.voiceGateway.stop(guildId);
  }

  async leave(guildId: string): Promise<void> {
    this.clearState(guildId);
    await this.voiceGateway.leave(guildId);
  }

  private getActiveState(guildId: string): GuildPlaybackState | null {
    if (!this.voiceGateway.hasSession(guildId)) {
      this.clearState(guildId);
      return null;
    }

    return this.playbackStates.get(guildId) ?? null;
  }

  private ensureState(guildId: string): GuildPlaybackState {
    const existing = this.playbackStates.get(guildId);
    if (existing) {
      return existing;
    }

    const state: GuildPlaybackState = {
      current: null,
      handlingPlaybackFinished: false,
      pending: []
    };

    this.playbackStates.set(guildId, state);
    return state;
  }

  private async startPlayback(
    guildId: string,
    state: GuildPlaybackState,
    audioEntry: AudioEntry
  ): Promise<void> {
    state.current = audioEntry;

    try {
      await this.voiceGateway.play(guildId, audioEntry.path);
    } catch (error) {
      state.current = null;
      this.cleanupState(guildId, state);
      throw error;
    }
  }

  private async handlePlaybackFinished(guildId: string): Promise<void> {
    const state = this.getActiveState(guildId);
    if (!state || state.handlingPlaybackFinished) {
      return;
    }

    state.handlingPlaybackFinished = true;
    state.current = null;

    try {
      while (state.pending.length > 0) {
        const nextEntry = state.pending.shift();
        if (!nextEntry) {
          break;
        }

        try {
          await this.startPlayback(guildId, state, nextEntry);
          return;
        } catch (error) {
          logError("playback", "failed to start queued audio", {
            guildId,
            audioName: nextEntry.name,
            error: error instanceof Error ? error.stack ?? error.message : String(error)
          });
        }
      }
    } finally {
      state.handlingPlaybackFinished = false;
      this.cleanupState(guildId, state);
    }
  }

  private clearState(guildId: string): void {
    this.playbackStates.delete(guildId);
  }

  private cleanupState(guildId: string, state: GuildPlaybackState): void {
    if (state.current || state.pending.length > 0 || state.handlingPlaybackFinished) {
      return;
    }

    if (this.playbackStates.get(guildId) === state) {
      this.playbackStates.delete(guildId);
    }
  }
}
