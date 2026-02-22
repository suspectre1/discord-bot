const {
    Client,
    GatewayIntentBits,
    ChannelType,
    PermissionsBitField,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    EmbedBuilder,
    Events,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const fs = require("fs");
require('dotenv').config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

const YETKILI_ROL_ID = "1422650531083587645";
const KATEGORI_ID = "1475047107214839860";
const LOG_KANAL_ID = "1475054821076897903";

const DATA_FILE = "./tickets.json";
const CODES_FILE = "./codes.json";

let data = { cooldowns: {}, activeTickets: {} };
if (fs.existsSync(DATA_FILE)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE));
}

function saveData() {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function getCodes() {
    return JSON.parse(fs.readFileSync(CODES_FILE));
}

function saveCodes(newData) {
    fs.writeFileSync(CODES_FILE, JSON.stringify(newData, null, 2));
}

client.once('ready', () => {
    console.log(`${client.user.tag} aktif!`);
});

client.on(Events.InteractionCreate, async interaction => {

    // PANEL KUR
    if (interaction.isChatInputCommand()) {
        if (interaction.commandName === "susticket-kur") {

            const activeCount = Object.keys(data.activeTickets).length;

            const embed = new EmbedBuilder()
                .setColor("#111214")
                .setTitle("SUSPECTRE | Support Center")
                .setDescription(`
**Premium Support System**

Select a category below to open a ticket.

━━━━━━━━━━━━━━━━━━━━

📊 Active Tickets: ${activeCount}

📌 Rules
• 1 active ticket per user
• 1 ticket per hour cooldown
• Support requires valid code
• Do not spam staff

⏱ Avg response: 1-30 min
━━━━━━━━━━━━━━━━━━━━
                `)
                .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
                .setFooter({
                    text: `Powered by SUSPECTRE`,
                    iconURL: interaction.guild.iconURL({ dynamic: true })
                })
                .setTimestamp();

            const menu = new StringSelectMenuBuilder()
                .setCustomId("ticket-menu")
                .setPlaceholder("Select ticket category...")
                .addOptions([
                    { label: "Payment Issue", value: "payment", emoji: "💳" },
                    { label: "Media Application", value: "media", emoji: "🎥" },
                    { label: "Reseller Application", value: "reseller", emoji: "🤝" },
                    { label: "HWID Reset", value: "hwid", emoji: "🔄" },
                    { label: "General Support (Code Required)", value: "support", emoji: "🛠️" }
                ]);

            await interaction.reply({ content: "Panel kuruldu.", ephemeral: true });

            interaction.channel.send({
                embeds: [embed],
                components: [new ActionRowBuilder().addComponents(menu)]
            });
        }
    }

    // DROPDOWN
    if (interaction.isStringSelectMenu()) {

        const userId = interaction.user.id;
        const secim = interaction.values[0];

        if (data.activeTickets[userId]) {
            return interaction.reply({
                content: "❌ Zaten açık bir ticketın var.",
                ephemeral: true
            });
        }

        if (data.cooldowns[userId] && data.cooldowns[userId] > Date.now()) {
            const minutes = Math.ceil((data.cooldowns[userId] - Date.now()) / 60000);
            return interaction.reply({
                content: `⏱ ${minutes} dakika beklemelisin.`,
                ephemeral: true
            });
        }

        // SUPPORT → KOD İSTER
        if (secim === "support") {

            const modal = new ModalBuilder()
                .setCustomId("support-code-modal")
                .setTitle("Support Access Code");

            const input = new TextInputBuilder()
                .setCustomId("supportCodeInput")
                .setLabel("Enter your support code")
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            modal.addComponents(new ActionRowBuilder().addComponents(input));

            return interaction.showModal(modal);
        }

        return openTicket(interaction, secim);
    }

    // MODAL
    if (interaction.isModalSubmit()) {

        if (interaction.customId === "support-code-modal") {

            const userId = interaction.user.id;
            const girilenKod = interaction.fields.getTextInputValue("supportCodeInput");

            let codesData = getCodes();

            if (!codesData.codes.includes(girilenKod)) {
                return interaction.reply({
                    content: "❌ Invalid or already used code.",
                    ephemeral: true
                });
            }

            // Kod geçerli → sil
            codesData.codes = codesData.codes.filter(c => c !== girilenKod);
            saveCodes(codesData);

            return openTicket(interaction, "support");
        }
    }

    // BUTTONS
    if (interaction.isButton()) {

        const userId = Object.keys(data.activeTickets)
            .find(id => data.activeTickets[id] === interaction.channel.id);

        if (interaction.customId === "close") {
            await interaction.reply("🔒 Closing ticket...");
            setTimeout(() => {
                delete data.activeTickets[userId];
                saveData();
                interaction.channel.delete();
            }, 5000);
        }

        if (interaction.customId === "delete") {
            await interaction.reply("🗑 Deleting ticket...");
            delete data.activeTickets[userId];
            saveData();
            interaction.channel.delete();
        }
    }
});

async function openTicket(interaction, secim) {

    const userId = interaction.user.id;

    const channel = await interaction.guild.channels.create({
        name: `${secim}-${interaction.user.username}`,
        type: ChannelType.GuildText,
        parent: KATEGORI_ID,
        permissionOverwrites: [
            {
                id: interaction.guild.id,
                deny: [PermissionsBitField.Flags.ViewChannel]
            },
            {
                id: userId,
                allow: [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages
                ]
            },
            {
                id: YETKILI_ROL_ID,
                allow: [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages
                ]
            }
        ]
    });

    data.activeTickets[userId] = channel.id;
    data.cooldowns[userId] = Date.now() + 60 * 60 * 1000;
    saveData();

    const buttons = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("close")
            .setLabel("🔒 Close")
            .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
            .setCustomId("delete")
            .setLabel("🗑 Delete")
            .setStyle(ButtonStyle.Secondary)
    );

    await interaction.reply({
        content: `✅ Ticket opened: ${channel}`,
        ephemeral: true
    });

    channel.send({
        content: `Welcome ${interaction.user}, support will assist you shortly.`,
        components: [buttons]
    });

    const logChannel = interaction.guild.channels.cache.get(LOG_KANAL_ID);
    if (logChannel) {
        logChannel.send(`📥 Ticket opened by ${interaction.user.tag} | Type: ${secim}`);
    }
}

client.login(process.env.TOKEN);