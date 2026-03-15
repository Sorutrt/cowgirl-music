export interface BotConfig {
  token: string;
  clientId: string;
  guildId: string;
  audioDir: string;
}

type EnvSource = Record<string, string | undefined>;

export function resolveBotConfig(env: EnvSource = process.env): BotConfig {
  const missing: string[] = [];

  const token = readRequired(env, "DISCORD_TOKEN", missing);
  const clientId = readRequired(env, "DISCORD_CLIENT_ID", missing);
  const guildId = readRequired(env, "DISCORD_GUILD_ID", missing);
  const audioDir = readRequired(env, "AUDIO_DIR", missing);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  return {
    token,
    clientId,
    guildId,
    audioDir
  };
}

function readRequired(env: EnvSource, key: keyof EnvSource, missing: string[]): string {
  const value = env[key]?.trim();
  if (!value) {
    missing.push(key);
    return "";
  }

  return value;
}
