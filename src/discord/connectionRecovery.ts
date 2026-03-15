import { VoiceConnectionStatus, entersState, type VoiceConnection } from "@discordjs/voice";

type EntersStateLike = (
  connection: VoiceConnection,
  status: VoiceConnectionStatus,
  timeout: number
) => Promise<unknown>;

export async function recoverOrDestroyConnection(
  connection: VoiceConnection,
  guildId: string,
  onPermanentDisconnect: (guildId: string) => void,
  entersStateLike: EntersStateLike = entersState
): Promise<void> {
  try {
    await Promise.race([
      entersStateLike(connection, VoiceConnectionStatus.Signalling, 5_000),
      entersStateLike(connection, VoiceConnectionStatus.Connecting, 5_000)
    ]);
  } catch {
    onPermanentDisconnect(guildId);
    connection.destroy();
  }
}
