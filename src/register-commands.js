require('dotenv').config();

const { REST, Routes, SlashCommandBuilder } = require('discord.js');

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;

if (!token || !clientId || !guildId) {
  throw new Error('Set DISCORD_TOKEN, DISCORD_CLIENT_ID and DISCORD_GUILD_ID in .env');
}

const room = new SlashCommandBuilder()
  .setName('room')
  .setDescription('Управление личными румами')
  .addSubcommand((subcommand) =>
    subcommand.setName('setup').setDescription('Создает категорию для личных рум')
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('create')
      .setDescription('Создает роль и голосовую комнату')
      .addStringOption((option) =>
        option
          .setName('name')
          .setDescription('Название роли и комнаты')
          .setRequired(true)
      )
      .addUserOption((option) =>
        option
          .setName('owner')
          .setDescription('Владелец комнаты')
          .setRequired(true)
      )
  )
  .addSubcommand((subcommand) =>
    subcommand.setName('manage').setDescription('Панель управления комнатой владельца')
  );

const rest = new REST({ version: '10' }).setToken(token);

(async () => {
  await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
    body: [room.toJSON()]
  });

  console.log('Guild commands updated.');
})();
