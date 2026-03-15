import type { AudioCatalog, AudioEntry } from "../audio/audioCatalog.js";
import { UserFacingError } from "./errors.js";
import type { JoinVoiceRequest, VoiceGateway } from "../discord/voiceGateway.js";

export interface PlayRequest {
  guildId: string;
  requestedByChannelId: string;
  audioName: string;
}

export class PlaybackService {
  constructor(
    private readonly audioCatalog: AudioCatalog,
    private readonly voiceGateway: VoiceGateway
  ) {}

  listAudio(): Promise<AudioEntry[]> {
    return this.audioCatalog.list();
  }

  async join(request: JoinVoiceRequest): Promise<void> {
    await this.voiceGateway.join(request);
  }

  async play(request: PlayRequest): Promise<void> {
    if (!this.voiceGateway.hasSession(request.guildId)) {
      throw new UserFacingError("Join a voice channel first with /join.");
    }

    const audioEntry = await this.audioCatalog.findByName(request.audioName);
    if (!audioEntry) {
      throw new UserFacingError(`Audio "${request.audioName}" was not found.`);
    }

    await this.voiceGateway.play(request.guildId, audioEntry.path);
  }

  stop(guildId: string): Promise<void> {
    return this.voiceGateway.stop(guildId);
  }

  leave(guildId: string): Promise<void> {
    return this.voiceGateway.leave(guildId);
  }
}
