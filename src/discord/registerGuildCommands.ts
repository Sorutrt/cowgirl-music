import { Routes } from "discord.js";

interface CommandRegistrationRestClient {
  put(
    route: ReturnType<typeof Routes.applicationGuildCommands>,
    options: { body: unknown }
  ): Promise<unknown>;
}

interface RegisterGuildCommandsOptions {
  rest: CommandRegistrationRestClient;
  clientId: string;
  guildIds: readonly string[];
  commands: unknown;
}

export async function registerGuildCommands({
  rest,
  clientId,
  guildIds,
  commands
}: RegisterGuildCommandsOptions): Promise<void> {
  for (const guildId of guildIds) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
      body: commands
    });
  }
}
