require('dotenv').config();

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  ModalBuilder,
  PermissionsBitField,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');

const { readData, writeData } = require('./storage');

const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  throw new Error('DISCORD_TOKEN is missing in .env');
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

function getGuildSetup(guildId) {
  const data = readData();
  return data.setupByGuild[guildId];
}

function upsertRoom(roomData) {
  const data = readData();
  data.roomsByVoice[roomData.voiceId] = roomData;
  writeData(data);
}

function getRoomByVoice(voiceId) {
  const data = readData();
  return data.roomsByVoice[voiceId];
}

function getOwnedRoom(guildId, ownerId) {
  const data = readData();
  return Object.values(data.roomsByVoice).find(
    (room) => room.guildId === guildId && room.ownerId === ownerId
  );
}

function saveSetup(guildId, categoryId) {
  const data = readData();
  data.setupByGuild[guildId] = { categoryId };
  writeData(data);
}

function roomControlRows(voiceId) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`room:add:${voiceId}`)
        .setLabel('Добавить участника')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`room:remove:${voiceId}`)
        .setLabel('Удалить участника')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`room:rename:${voiceId}`)
        .setLabel('Сменить название')
        .setStyle(ButtonStyle.Primary)
    )
  ];
}

function parseRoomControl(customId) {
  const [prefix, action, voiceId] = customId.split(':');
  if (prefix !== 'room' || !action || !voiceId) {
    return null;
  }

  return { action, voiceId };
}

async function ensureOwnerInteraction(interaction, voiceId) {
  const room = getRoomByVoice(voiceId);

  if (!room) {
    await interaction.reply({ content: 'Комната не найдена.', ephemeral: true });
    return null;
  }

  if (room.ownerId !== interaction.user.id) {
    await interaction.reply({ content: 'Только владелец может управлять этой комнатой.', ephemeral: true });
    return null;
  }

  return room;
}

async function processModal(interaction) {
  const [prefix, action, voiceId] = interaction.customId.split(':');
  if (prefix !== 'roomModal') {
    return;
  }

  const room = await ensureOwnerInteraction(interaction, voiceId);
  if (!room) {
    return;
  }

  const guild = interaction.guild;
  const role = await guild.roles.fetch(room.roleId).catch(() => null);
  const channel = await guild.channels.fetch(room.voiceId).catch(() => null);

  if (!role || !channel) {
    await interaction.reply({
      content: 'Роль или канал больше не существуют. Создайте комнату заново.',
      ephemeral: true
    });
    return;
  }

  if (action === 'rename') {
    const nextName = interaction.fields.getTextInputValue('roomName').trim();

    if (!nextName) {
      await interaction.reply({ content: 'Название не может быть пустым.', ephemeral: true });
      return;
    }

    await Promise.all([role.setName(nextName), channel.setName(nextName)]);
    await interaction.reply({ content: `Название изменено на **${nextName}**.`, ephemeral: true });
    return;
  }

  const targetId = interaction.fields.getTextInputValue('memberId').trim();

  const targetMember = await guild.members.fetch(targetId).catch(() => null);
  if (!targetMember) {
    await interaction.reply({ content: 'Участник не найден по указанному ID.', ephemeral: true });
    return;
  }

  if (action === 'add') {
    await targetMember.roles.add(role);
    await interaction.reply({ content: `Роль доступа выдана ${targetMember}.`, ephemeral: true });
    return;
  }

  if (action === 'remove') {
    if (targetMember.id === room.ownerId) {
      await interaction.reply({ content: 'Нельзя снять доступ у владельца комнаты.', ephemeral: true });
      return;
    }

    await targetMember.roles.remove(role);
    await interaction.reply({ content: `Роль доступа снята с ${targetMember}.`, ephemeral: true });
  }
}

client.once(Events.ClientReady, () => {
  console.log(`Bot is ready as ${client.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName !== 'room') {
      return;
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand === 'setup') {
      if (!interaction.memberPermissions.has(PermissionsBitField.Flags.Administrator)) {
        await interaction.reply({ content: 'Нужны права администратора.', ephemeral: true });
        return;
      }

      const category = await interaction.guild.channels.create({
        name: 'Личные румы',
        type: ChannelType.GuildCategory
      });

      saveSetup(interaction.guildId, category.id);
      await interaction.reply(`Категория для личных рум создана: ${category}`);
      return;
    }

    if (subcommand === 'create') {
      if (!interaction.memberPermissions.has(PermissionsBitField.Flags.Administrator)) {
        await interaction.reply({ content: 'Нужны права администратора.', ephemeral: true });
        return;
      }

      const setup = getGuildSetup(interaction.guildId);
      if (!setup?.categoryId) {
        await interaction.reply({
          content: 'Сначала выполните /room setup для создания категории.',
          ephemeral: true
        });
        return;
      }

      const roomName = interaction.options.getString('name', true);
      const owner = interaction.options.getUser('owner', true);

      const category = await interaction.guild.channels.fetch(setup.categoryId).catch(() => null);
      if (!category || category.type !== ChannelType.GuildCategory) {
        await interaction.reply({
          content: 'Категория из setup не найдена. Выполните /room setup снова.',
          ephemeral: true
        });
        return;
      }

      const role = await interaction.guild.roles.create({
        name: roomName,
        mentionable: false,
        reason: `Private room role (${roomName})`
      });

      const voice = await interaction.guild.channels.create({
        name: roomName,
        type: ChannelType.GuildVoice,
        parent: category.id,
        permissionOverwrites: [
          {
            id: interaction.guild.roles.everyone.id,
            deny: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.Connect]
          },
          {
            id: role.id,
            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.Connect]
          }
        ]
      });

      const ownerMember = await interaction.guild.members.fetch(owner.id);
      await ownerMember.roles.add(role);

      upsertRoom({
        guildId: interaction.guildId,
        ownerId: owner.id,
        roleId: role.id,
        voiceId: voice.id
      });

      await interaction.reply(`Создана комната ${voice} с ролью ${role} для владельца ${owner}.`);
      return;
    }

    if (subcommand === 'manage') {
      const ownedRoom = getOwnedRoom(interaction.guildId, interaction.user.id);
      if (!ownedRoom) {
        await interaction.reply({ content: 'У вас нет комнаты для управления.', ephemeral: true });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle('Управление личной комнатой')
        .setDescription('Используйте кнопки ниже для выдачи/снятия доступа и смены названия.')
        .setColor(0x5865f2);

      await interaction.reply({
        embeds: [embed],
        components: roomControlRows(ownedRoom.voiceId),
        ephemeral: true
      });
    }

    return;
  }

  if (interaction.isButton()) {
    const parsed = parseRoomControl(interaction.customId);
    if (!parsed) {
      return;
    }

    const room = await ensureOwnerInteraction(interaction, parsed.voiceId);
    if (!room) {
      return;
    }

    if (parsed.action === 'rename') {
      const modal = new ModalBuilder()
        .setCustomId(`roomModal:rename:${room.voiceId}`)
        .setTitle('Смена названия комнаты');

      const nameInput = new TextInputBuilder()
        .setCustomId('roomName')
        .setLabel('Новое название')
        .setStyle(TextInputStyle.Short)
        .setMinLength(1)
        .setMaxLength(100)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
      await interaction.showModal(modal);
      return;
    }

    const modal = new ModalBuilder()
      .setCustomId(`roomModal:${parsed.action}:${room.voiceId}`)
      .setTitle(parsed.action === 'add' ? 'Добавить участника' : 'Удалить участника');

    const memberIdInput = new TextInputBuilder()
      .setCustomId('memberId')
      .setLabel('ID участника')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    modal.addComponents(new ActionRowBuilder().addComponents(memberIdInput));
    await interaction.showModal(modal);
    return;
  }

  if (interaction.isModalSubmit()) {
    await processModal(interaction);
  }
});

client.login(TOKEN);
