import {
  ChannelType,
  type Guild,
  GuildMember,
  MessageFlags,
  type ChatInputCommandInteraction,
  type Interaction
} from "discord.js";
import type { PlaybackService } from "../application/playbackService.js";
import { UserFacingError } from "../application/errors.js";
import { logError, logInfo } from "../logging.js";

type GuildCommandInteraction = ChatInputCommandInteraction<"cached" | "raw">;

export function createInteractionHandler(playbackService: PlaybackService) {
  return async (interaction: Interaction): Promise<void> => {
    if (!interaction.isChatInputCommand()) {
      return;
    }

    logInfo("interaction", "received command", {
      command: interaction.commandName,
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      userId: interaction.user.id
    });

    try {
      switch (interaction.commandName) {
        case "join":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleJoin(interaction, playbackService);
          return;
        case "list":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleList(interaction, playbackService);
          return;
        case "play":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handlePlay(interaction, playbackService);
          return;
        case "queue":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleQueue(interaction, playbackService);
          return;
        case "skip":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleSkip(interaction, playbackService);
          return;
        case "stop":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleStop(interaction, playbackService);
          return;
        case "leave":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleLeave(interaction, playbackService);
          return;
        default:
          return;
      }
    } catch (error) {
      await replyWithError(interaction, error);
    }
  };
}

async function handleJoin(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  const guild = await resolveGuild(interaction);
  const member = await resolveMember(interaction, guild);
  const channel = member.voice.channel;

  if (!channel || channel.type !== ChannelType.GuildVoice) {
    throw new UserFacingError("Join a voice channel before using /join.");
  }

  logInfo("interaction", "joining voice channel", {
    guildId: interaction.guildId,
    voiceChannelId: channel.id,
    voiceChannelName: channel.name
  });

  await playbackService.join({
    guildId: interaction.guildId,
    channelId: channel.id,
    adapterCreator: guild.voiceAdapterCreator
  });

  await interaction.editReply({
    content: `Joined ${channel.name}.`
  });
}

async function handleList(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  logInfo("interaction", "listing audio entries", {
    guildId: interaction.guildId
  });
  const entries = await playbackService.listAudio();
  const content =
    entries.length === 0
      ? "No audio files were found in AUDIO_DIR."
      : `Available audio:\n${entries.map((entry) => `- \`${entry.name}\``).join("\n")}`;

  await interaction.editReply({
    content
  });
}

async function handlePlay(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  const audioName = interaction.options.getString("name", true);

  logInfo("interaction", "play requested", {
    guildId: interaction.guildId,
    audioName
  });

  const result = await playbackService.play({
    guildId: interaction.guildId,
    requestedByChannelId: interaction.channelId,
    audioName
  });

  await interaction.editReply({
    content: result.startedImmediately
      ? `Playing \`${result.audio.name}\`.`
      : `Queued \`${result.audio.name}\` at position ${result.queuePosition}.`
  });
}

async function handleQueue(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);

  logInfo("interaction", "queue requested", {
    guildId: interaction.guildId
  });

  const queue = playbackService.getQueue(interaction.guildId);
  await interaction.editReply({
    content: formatQueue(queue)
  });
}

async function handleSkip(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);

  logInfo("interaction", "skip requested", {
    guildId: interaction.guildId
  });

  await playbackService.skip(interaction.guildId);

  await interaction.editReply({
    content: "Skipped the current track."
  });
}

async function handleStop(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  logInfo("interaction", "stop requested", {
    guildId: interaction.guildId
  });
  await playbackService.stop(interaction.guildId);

  await interaction.editReply({
    content: "Stopped playback."
  });
}

async function handleLeave(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  logInfo("interaction", "leave requested", {
    guildId: interaction.guildId
  });
  await playbackService.leave(interaction.guildId);

  await interaction.editReply({
    content: "Disconnected from the voice channel."
  });
}

function ensureGuildInteraction(
  interaction: ChatInputCommandInteraction
): asserts interaction is GuildCommandInteraction {
  if (!interaction.inGuild()) {
    throw new UserFacingError("This command can only be used in a server.");
  }
}

async function resolveGuild(interaction: GuildCommandInteraction): Promise<Guild> {
  return interaction.guild ?? interaction.client.guilds.fetch(interaction.guildId);
}

async function resolveMember(
  interaction: GuildCommandInteraction,
  guild: Guild
): Promise<GuildMember> {
  if (interaction.member instanceof GuildMember) {
    return interaction.member;
  }

  return guild.members.fetch(interaction.user.id);
}

async function replyWithError(interaction: ChatInputCommandInteraction, error: unknown): Promise<void> {
  const message =
    error instanceof UserFacingError
      ? error.message
      : error instanceof Error
        ? error.message
        : "Unexpected error";

  logError("interaction", "command failed", {
    command: interaction.commandName,
    guildId: interaction.guildId,
    message,
    error: error instanceof Error ? error.stack ?? error.message : String(error)
  });

  if (interaction.deferred || interaction.replied) {
    if (interaction.deferred && !interaction.replied) {
      await interaction.editReply({ content: message });
      return;
    }

    await interaction.followUp({ content: message, flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply({
    content: message,
    flags: MessageFlags.Ephemeral
  });
}

function formatQueue(queue: ReturnType<PlaybackService["getQueue"]>): string {
  if (!queue.current && queue.pending.length === 0) {
    return "The queue is empty.";
  }

  const lines: string[] = [];

  if (queue.current) {
    lines.push(`Current: \`${queue.current.name}\``);
  }

  lines.push("Up next:");

  if (queue.pending.length === 0) {
    lines.push("(nothing)");
    return lines.join("\n");
  }

  lines.push(...queue.pending.map((entry, index) => `${index + 1}. \`${entry.name}\``));
  return lines.join("\n");
}
