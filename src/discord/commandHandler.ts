import {
  ActionRowBuilder,
  ChannelType,
  type Guild,
  GuildMember,
  MessageFlags,
  StringSelectMenuBuilder,
  type ChatInputCommandInteraction,
  type Interaction,
  type StringSelectMenuInteraction
} from "discord.js";
import type { PlaybackService } from "../application/playbackService.js";
import { UserFacingError } from "../application/errors.js";
import type { AudioEntry } from "../audio/audioCatalog.js";
import { logError, logInfo } from "../logging.js";

type GuildCommandInteraction = ChatInputCommandInteraction<"cached" | "raw">;
type GuildSelectMenuInteraction = StringSelectMenuInteraction<"cached" | "raw">;
type PlaybackInteraction = GuildCommandInteraction | GuildSelectMenuInteraction;

export const AUDIO_SELECT_CUSTOM_ID = "audio-select";
const MAX_SELECT_OPTIONS = 25;

export function createInteractionHandler(playbackService: PlaybackService) {
  return async (interaction: Interaction): Promise<void> => {
    if (interaction.isStringSelectMenu()) {
      if (interaction.customId !== AUDIO_SELECT_CUSTOM_ID) {
        return;
      }

      logInfo("interaction", "received audio select menu", {
        customId: interaction.customId,
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        userId: interaction.user.id
      });

      try {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await handleAudioSelect(interaction, playbackService);
      } catch (error) {
        await replyWithError(interaction, error);
      }

      return;
    }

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
  if (entries.length === 0) {
    await interaction.editReply({
      content: "No audio files were found in AUDIO_DIR.",
      components: []
    });
    return;
  }

  await interaction.editReply({
    content: formatAudioSelectMessage(entries.length),
    components: [buildAudioSelectRow(entries)]
  });
}

async function handlePlay(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  const audioName = interaction.options.getString("name", true);

  await playAudio(interaction, playbackService, audioName);
}

async function handleAudioSelect(
  interaction: StringSelectMenuInteraction,
  playbackService: PlaybackService
) {
  ensureGuildInteraction(interaction);
  const audioName = interaction.values[0];
  if (!audioName) {
    throw new UserFacingError("Select an audio track before playing.");
  }

  await playAudio(interaction, playbackService, audioName);
}

function buildAudioSelectRow(entries: readonly AudioEntry[]): ActionRowBuilder<StringSelectMenuBuilder> {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(AUDIO_SELECT_CUSTOM_ID)
    .setPlaceholder("Select audio")
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      entries.slice(0, MAX_SELECT_OPTIONS).map((entry) => ({
        label: formatSelectLabel(entry.name),
        value: entry.name
      }))
    );

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);
}

function formatAudioSelectMessage(entryCount: number): string {
  if (entryCount <= MAX_SELECT_OPTIONS) {
    return "Choose audio to play.";
  }

  return `Choose audio to play.\nShowing the first ${MAX_SELECT_OPTIONS} of ${entryCount} audio files.`;
}

function formatSelectLabel(value: string): string {
  if (value.length <= 100) {
    return value;
  }

  return `${value.slice(0, 97)}...`;
}

async function playAudio(
  interaction: PlaybackInteraction,
  playbackService: PlaybackService,
  audioName: string
) {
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
): asserts interaction is GuildCommandInteraction;
function ensureGuildInteraction(
  interaction: StringSelectMenuInteraction
): asserts interaction is GuildSelectMenuInteraction;
function ensureGuildInteraction(
  interaction: ChatInputCommandInteraction | StringSelectMenuInteraction
): void {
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

async function replyWithError(
  interaction: ChatInputCommandInteraction | StringSelectMenuInteraction,
  error: unknown
): Promise<void> {
  const message =
    error instanceof UserFacingError
      ? error.message
      : error instanceof Error
        ? error.message
        : "Unexpected error";
  const interactionName = interaction.isChatInputCommand()
    ? interaction.commandName
    : interaction.customId;

  logError("interaction", "command failed", {
    command: interactionName,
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
