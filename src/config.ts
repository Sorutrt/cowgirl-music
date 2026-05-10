export interface BotConfig {
  token: string;
  clientId: string;
  guildIds: string[];
  audioDir: string;
}

type EnvSource = Record<string, string | undefined>;

export function resolveBotConfig(env: EnvSource = process.env): BotConfig {
  const missing: string[] = [];

  const token = readRequired(env, "DISCORD_TOKEN", missing);
  const clientId = readRequired(env, "DISCORD_CLIENT_ID", missing);
  const guildIds = readGuildIds(env, missing);
  const audioDir = readRequired(env, "AUDIO_DIR", missing);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  return {
    token,
    clientId,
    guildIds,
    audioDir
  };
}

function readRequired(env: EnvSource, key: keyof EnvSource, missing: string[]): string {
  const value = readOptional(env, key);
  if (!value) {
    missing.push(key);
    return "";
  }

  return value;
}

function readGuildIds(env: EnvSource, missing: string[]): string[] {
  const rawGuildIds =
    readOptional(env, "DISCORD_GUILD_IDS") || readOptional(env, "DISCORD_GUILD_ID");

  if (!rawGuildIds) {
    missing.push("DISCORD_GUILD_IDS");
    return [];
  }

  const guildIds = [
    ...new Set(
      rawGuildIds
        .split(",")
        .map((guildId) => guildId.trim())
        .filter(Boolean)
    )
  ];

  if (guildIds.length === 0) {
    missing.push("DISCORD_GUILD_IDS");
  }

  return guildIds;
}

function readOptional(env: EnvSource, key: keyof EnvSource): string {
  return env[key]?.trim() ?? "";
}
