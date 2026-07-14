const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionsBitField, Partials } = require('discord.js');
const fs = require('fs');
require('dotenv').config();

// ============================================
// CONFIGURATION
// ============================================
const BOT_TOKEN = process.env.BOT_TOKEN;
const GUILD_ID = process.env.GUILD_ID;
const LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID;
const STAFF_ROLE_ID = process.env.STAFF_ROLE_ID || "1511853901937119322";
const WELCOME_CHANNEL_ID = "1525993415593168916";

// رولات التحقق
const DEFAULT_ROLE_ID = "1526250842003476661";
const VERIFIED_ROLE_ID = "1525942917674303678";

const WELCOME_IMAGE_URL = "https://chatgpt.com/backend-api/estuary/content?id=file_00000000eb6072439652c5d349b85508&ts=495537&p=fs&cid=1&sig=7952eac30b4572855fd6544fe2a6809768e3e2e276de58c4aee84021fb43b2b3&v=0";

const LOG_CHANNEL_ID_FIXED = process.env.LOG_CHANNEL_ID || "1511854023127339088";

if (!BOT_TOKEN) {
    console.error('❌ BOT_TOKEN not found in environment variables!');
    process.exit(1);
}

// ============================================
// WHITELIST (JSON Storage)
// ============================================
const WHITELIST_FILE = './whitelist.json';

let whitelist = new Set(); // تخزين IDs المستخدمين المسموح لهم

function loadWhitelist() {
    try {
        if (fs.existsSync(WHITELIST_FILE)) {
            const data = JSON.parse(fs.readFileSync(WHITELIST_FILE, 'utf8'));
            whitelist = new Set(data);
            console.log(`📂 Whitelist loaded: ${whitelist.size} users`);
        } else {
            saveWhitelist();
            console.log('📂 New whitelist file created');
        }
    } catch (error) {
        console.error('❌ Failed to load whitelist:', error.message);
        saveWhitelist();
    }
}

function saveWhitelist() {
    try {
        fs.writeFileSync(WHITELIST_FILE, JSON.stringify([...whitelist], null, 2));
        console.log('💾 Whitelist saved');
    } catch (error) {
        console.error('❌ Failed to save whitelist:', error.message);
    }
}

function isWhitelisted(userId) {
    return whitelist.has(userId);
}

function addToWhitelist(userId) {
    whitelist.add(userId);
    saveWhitelist();
}

function removeFromWhitelist(userId) {
    whitelist.delete(userId);
    saveWhitelist();
}

// ============================================
// CLIENT INITIALIZATION
// ============================================
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildInvites,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildModeration
    ],
    partials: [Partials.Channel, Partials.Message]
});

// ============================================
// HELPER FUNCTIONS
// ============================================
function isStaff(member) {
    if (!member) return false;
    if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
    if (STAFF_ROLE_ID && member.roles.cache.has(STAFF_ROLE_ID)) return true;
    return false;
}

function parseTime(t) {
    const m = t.match(/^(\d+)([smhd])$/);
    if (!m) return null;
    const v = parseInt(m[1]), u = m[2];
    if (u === 's') return v * 1000;
    if (u === 'm') return v * 60000;
    if (u === 'h') return v * 3600000;
    if (u === 'd') return v * 86400000;
    return null;
}

function fmtTime(ms) {
    const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d > 0) return `${d} day(s)`;
    if (h > 0) return `${h} hour(s)`;
    if (m > 0) return `${m} minute(s)`;
    return `${Math.floor(ms / 1000)} second(s)`;
}

// ============================================
// WELCOME SYSTEM
// ============================================
async function sendWelcome(member) {
    const welcomeChannel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
    if (!welcomeChannel) {
        console.log(`⚠️ Welcome channel ${WELCOME_CHANNEL_ID} not found!`);
        return;
    }

    const defaultRole = member.guild.roles.cache.get(DEFAULT_ROLE_ID);
    if (defaultRole) {
        try {
            await member.roles.add(defaultRole);
            console.log(`✅ Added default role to ${member.user.tag}`);
        } catch (error) {
            console.error(`❌ Failed to add default role: ${error.message}`);
        }
    }

    const welcomeEmbed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle(`🎉 Welcome ${member.user.username} to **Morphx Community**!`)
        .setDescription(
            `Thank you for joining us.\n` +
            `Please read the rules, grab your roles, and enjoy your stay.\n\n` +
            `We hope you have an amazing time here! 🚀`
        )
        .setImage(WELCOME_IMAGE_URL)
        .setThumbnail(member.user.displayAvatarURL({ size: 1024, dynamic: true }))
        .addFields(
            { name: '📅 Joined', value: `<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true },
            { name: '👋 Total Members', value: `${member.guild.memberCount}`, inline: true },
            { name: '📚 Useful Commands', value: 'Use `-help` to see all available commands!', inline: false }
        )
        .setFooter({ text: `Welcome ${member.user.username}!`, iconURL: member.guild.iconURL() })
        .setTimestamp();

    await welcomeChannel.send({ content: `${member.toString()}`, embeds: [welcomeEmbed] });
}

// ============================================
// VERIFICATION PANEL
// ============================================
async function createVerificationPanel(channel) {
    try {
        const messages = await channel.messages.fetch({ limit: 10 });
        await channel.bulkDelete(messages);
    } catch (error) {
        console.log('Could not delete old messages');
    }

    const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle('✅ VERIFICATION')
        .setDescription(
            `> **Welcome to Morphx Community!**\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `**📌 HOW TO VERIFY**\n` +
            `• Click the **Verify** button below\n` +
            `• You will receive the verified role\n` +
            `• Access all channels and features\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `**⚡ REQUIREMENTS**\n` +
            `• Read the rules\n` +
            `• Be respectful to others\n` +
            `• Have fun! 🎉\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `*Click the button below to verify your account*`
        )
        .setImage(WELCOME_IMAGE_URL)
        .setThumbnail(channel.guild.iconURL({ dynamic: true, size: 256 }))
        .setFooter({ text: "Morphx Community • Verification System" })
        .setTimestamp();

    const row = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('verify_button')
                .setLabel('✅ Verify')
                .setStyle(ButtonStyle.Success)
                .setEmoji('✅')
        );

    await channel.send({ embeds: [embed], components: [row] });
}

// ============================================
// MODERATION COMMANDS
// ============================================

async function banUser(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) return message.reply('❌ User not found!');
    if (target.id === message.author.id) return message.reply('❌ You cannot ban yourself!');
    if (!target.bannable) return message.reply('❌ I cannot ban this user!');
    const reason = args.slice(1).join(' ') || 'No reason';
    try {
        await target.ban({ reason });
        const embed = new EmbedBuilder().setColor(0xEF4444).setTitle('🔨 Banned').setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Reason:** ${reason}`).setTimestamp();
        await message.reply({ embeds: [embed] });
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) await logChannel.send({ embeds: [embed] });
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

async function kickUser(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) return message.reply('❌ User not found!');
    if (target.id === message.author.id) return message.reply('❌ You cannot kick yourself!');
    if (!target.kickable) return message.reply('❌ I cannot kick this user!');
    const reason = args.slice(1).join(' ') || 'No reason';
    try {
        await target.kick(reason);
        const embed = new EmbedBuilder().setColor(0xF97316).setTitle('👢 Kicked').setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Reason:** ${reason}`).setTimestamp();
        await message.reply({ embeds: [embed] });
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) await logChannel.send({ embeds: [embed] });
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

async function muteUser(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    if (args.length < 2) return message.reply('❌ Usage: `-mute @user <time> [reason]`');
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) return message.reply('❌ User not found!');
    if (target.id === message.author.id) return message.reply('❌ You cannot mute yourself!');
    const duration = parseTime(args[1]);
    if (!duration) return message.reply('❌ Invalid duration! Use: `10s`, `5m`, `2h`, `1d`');
    const reason = args.slice(2).join(' ') || 'No reason';
    try {
        await target.timeout(duration, reason);
        const embed = new EmbedBuilder().setColor(0xF59E0B).setTitle('🔇 Muted').setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Duration:** ${fmtTime(duration)}\n**Reason:** ${reason}`).setTimestamp();
        await message.reply({ embeds: [embed] });
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) await logChannel.send({ embeds: [embed] });
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

async function unmuteUser(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) return message.reply('❌ User not found!');
    try {
        await target.timeout(null);
        const embed = new EmbedBuilder().setColor(0x22C55E).setTitle('🔊 Unmuted').setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}`).setTimestamp();
        await message.reply({ embeds: [embed] });
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) await logChannel.send({ embeds: [embed] });
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

async function warnUser(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) return message.reply('❌ User not found!');
    const reason = args.slice(1).join(' ') || 'No reason';
    const embed = new EmbedBuilder().setColor(0xF97316).setTitle('⚠️ Warned').setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Reason:** ${reason}`).setTimestamp();
    await message.reply({ embeds: [embed] });
    try { await target.send({ embeds: [embed] }); } catch (e) {}
    const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
    if (logChannel) await logChannel.send({ embeds: [embed] });
}

async function clearMessages(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const amount = parseInt(args[0]);
    if (!amount || amount < 1 || amount > 100) return message.reply('❌ Usage: `-clear <1-100>`');
    try {
        const deleted = await message.channel.bulkDelete(amount, true);
        const reply = await message.reply(`✅ Deleted ${deleted.size} messages!`);
        setTimeout(() => reply.delete(), 3000);
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

async function lockChannel(message) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    try {
        await message.channel.permissionOverwrites.edit(message.guild.id, { SendMessages: false });
        await message.reply('🔒 Locked!');
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

async function unlockChannel(message) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    try {
        await message.channel.permissionOverwrites.edit(message.guild.id, { SendMessages: null });
        await message.reply('🔓 Unlocked!');
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

async function setSlowmode(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const seconds = parseInt(args[0]);
    if (isNaN(seconds) || seconds < 0 || seconds > 21600) return message.reply('❌ Usage: `-slowmode <seconds>` (0-21600)');
    try {
        await message.channel.setRateLimitPerUser(seconds);
        await message.reply(`✅ Slowmode set to ${seconds}s`);
    } catch (error) {
        message.reply(`❌ ${error.message}`);
    }
}

// ============================================
// WHITELIST COMMANDS
// ============================================
async function addToWhitelistCmd(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const userId = args[0];
    const code = args[1];
    if (!userId || code !== '213') {
        return message.reply('❌ Usage: `-3tih <user_id> 213`');
    }
    const user = await client.users.fetch(userId).catch(() => null);
    if (!user) return message.reply('❌ User not found!');
    if (isWhitelisted(userId)) return message.reply('⚠️ This user is already whitelisted.');
    addToWhitelist(userId);
    const embed = new EmbedBuilder()
        .setColor(0x22C55E)
        .setTitle('✅ User Added to Whitelist')
        .setDescription(`**User:** ${user.tag} (<@${userId}>)\n**Added by:** ${message.author.tag}\n**Permissions:** Can post links and add bots`)
        .setTimestamp();
    await message.reply({ embeds: [embed] });
    const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
    if (logChannel) await logChannel.send({ embeds: [embed] });
}

async function removeFromWhitelistCmd(message, args) {
    if (!isStaff(message.member)) return message.reply('❌ Permission denied!');
    const userId = args[0];
    if (!userId) return message.reply('❌ Usage: `-removewl <user_id>`');
    const user = await client.users.fetch(userId).catch(() => null);
    if (!user) return message.reply('❌ User not found!');
    if (!isWhitelisted(userId)) return message.reply('⚠️ This user is not whitelisted.');
    removeFromWhitelist(userId);
    const embed = new EmbedBuilder()
        .setColor(0xEF4444)
        .setTitle('🗑️ User Removed from Whitelist')
        .setDescription(`**User:** ${user.tag} (<@${userId}>)\n**Removed by:** ${message.author.tag}`)
        .setTimestamp();
    await message.reply({ embeds: [embed] });
    const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
    if (logChannel) await logChannel.send({ embeds: [embed] });
}

// ============================================
// ANTI-LINK SYSTEM
// ============================================
const LINK_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|discord\.gg\/[^\s]+|discord\.com\/invite\/[^\s]+|steamcommunity\.com\/[^\s]+|twitch\.tv\/[^\s]+|youtube\.com\/[^\s]+|youtu\.be\/[^\s]+|twitter\.com\/[^\s]+|x\.com\/[^\s]+|t\.me\/[^\s]+|telegram\.me\/[^\s]+|roblox\.com\/[^\s]+)/i;

client.on('messageCreate', async (message) => {
    if (message.author.bot) return;
    if (!message.guild) return;
    if (message.content.startsWith('-')) return; // تجاهل الأوامر

    // التحقق من القائمة البيضاء
    if (isWhitelisted(message.author.id)) return;

    // التحقق من الستاف (الستاف أيضاً مسموح لهم)
    if (isStaff(message.member)) return;

    if (LINK_REGEX.test(message.content)) {
        await message.delete().catch(() => {});
        const warning = await message.channel.send(`${message.author} ry7 t9wd`);
        setTimeout(() => warning.delete().catch(() => {}), 5000);
        
        // تسجيل في اللوغ
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) {
            const logEmbed = new EmbedBuilder()
                .setColor(0xEF4444)
                .setTitle('🔗 Link Blocked')
                .setDescription(`**User:** ${message.author.tag}\n**Channel:** ${message.channel}\n**Content:** ${message.content.substring(0, 500)}`)
                .setTimestamp();
            await logChannel.send({ embeds: [logEmbed] });
        }
    }
});

// ============================================
// ANTI-BOT SYSTEM
// ============================================
client.on('guildMemberAdd', async (member) => {
    if (!member.user.bot) return;

    // محاولة معرفة المستخدم الذي أضاف البوت
    let inviter = null;
    try {
        const invites = await member.guild.invites.fetch();
        // نبحث عن الدعوة التي زاد استخدامها
        const usedInvite = invites.find(inv => inv.uses > 0);
        if (usedInvite) {
            inviter = usedInvite.inviter;
        }
    } catch (error) {
        console.log('Could not fetch invites');
    }

    // إذا كان الداعي في القائمة البيضاء أو ستاف، نسمح بدخول البوت
    if (inviter) {
        const inviterMember = await member.guild.members.fetch(inviter.id).catch(() => null);
        if (inviterMember && (isWhitelisted(inviter.id) || isStaff(inviterMember))) {
            console.log(`✅ Bot ${member.user.tag} allowed by ${inviter.tag}`);
            return;
        }
    }

    // إذا لم نعرف الداعي، نمنع البوت
    try {
        await member.ban({ reason: 'Anti-Bot Protection - Bots are not allowed' });
        console.log(`🤖 Banned bot: ${member.user.tag}`);
        const logChannel = member.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) {
            const embed = new EmbedBuilder()
                .setColor(0xEF4444)
                .setTitle('🤖 Bot Banned')
                .setDescription(`**Bot:** ${member.user.tag}\n**Reason:** Anti-Bot Protection`)
                .setTimestamp();
            await logChannel.send({ embeds: [embed] });
        }
    } catch (error) {
        console.error(`Failed to ban bot: ${error.message}`);
    }
});

// ============================================
// MAIN COMMAND HANDLER
// ============================================
client.on('messageCreate', async (message) => {
    if (message.author.bot) return;
    if (!message.content.startsWith('-')) return;

    const args = message.content.slice(1).trim().split(/ +/);
    const cmd = args.shift().toLowerCase();
    const { member, channel } = message;

    // ===== WHITELIST =====
    if (cmd === '3tih') {
        await addToWhitelistCmd(message, args);
        return;
    }
    if (cmd === 'removewl') {
        await removeFromWhitelistCmd(message, args);
        return;
    }

    // ===== MODERATION =====
    if (cmd === 'ban') { await banUser(message, args); return; }
    if (cmd === 'kick') { await kickUser(message, args); return; }
    if (cmd === 'mute') { await muteUser(message, args); return; }
    if (cmd === 'unmute') { await unmuteUser(message, args); return; }
    if (cmd === 'warn') { await warnUser(message, args); return; }
    if (cmd === 'clear') { await clearMessages(message, args); return; }
    if (cmd === 'lock') { await lockChannel(message); return; }
    if (cmd === 'unlock') { await unlockChannel(message); return; }
    if (cmd === 'slowmode') { await setSlowmode(message, args); return; }

    // ===== VERIFICATION =====
    if (cmd === 'verif') {
        if (!isStaff(member)) return message.reply('❌ Permission denied!');
        await createVerificationPanel(channel);
        await message.reply('✅ Verification panel created!');
        return;
    }

    // ===== HELP =====
    if (cmd === 'help') {
        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('📋 Bot Commands')
            .setDescription('**Prefix:** `-`')
            .addFields(
                { name: '✅ Verification', value: '`-verif` - Create verification panel (Staff)', inline: false },
                { name: '🛡️ Moderation', value: '`-ban @user [reason]`\n`-kick @user [reason]`\n`-mute @user <time> [reason]`\n`-unmute @user`\n`-warn @user [reason]`\n`-clear <1-100>`\n`-lock` / `-unlock`\n`-slowmode <seconds>`', inline: false },
                { name: '👑 Whitelist', value: '`-3tih <user_id> 213` - Add user to whitelist (Staff)\n`-removewl <user_id>` - Remove from whitelist (Staff)', inline: false },
                { name: '🛡️ Protection', value: '• Anti-Link: Deletes links and warns (`ry7 t9wd`)\n• Anti-Bot: Bans bots (except from whitelisted users)', inline: false },
                { name: '🎁 Welcome & Roles', value: 'New members get default role\nVerification gives verified role', inline: false }
            )
            .setFooter({ text: `Requested by ${message.author.tag}` })
            .setTimestamp();
        await message.reply({ embeds: [embed] });
        return;
    }
});

// ============================================
// VERIFICATION BUTTON HANDLER
// ============================================
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton()) return;
    if (interaction.customId !== 'verify_button') return;

    const member = interaction.member;
    const guild = interaction.guild;

    const defaultRole = guild.roles.cache.get(DEFAULT_ROLE_ID);
    const verifiedRole = guild.roles.cache.get(VERIFIED_ROLE_ID);

    if (!verifiedRole) {
        return interaction.reply({ content: '❌ Verified role not found!', ephemeral: true });
    }

    if (defaultRole && member.roles.cache.has(DEFAULT_ROLE_ID)) {
        try { await member.roles.remove(defaultRole); } catch (e) {}
    }

    try {
        await member.roles.add(verifiedRole);
        const embed = new EmbedBuilder()
            .setColor(0x22C55E)
            .setTitle('✅ Verification Successful!')
            .setDescription(`**${member.user.tag}**, you have been successfully verified!\n\nYou now have access to all channels.\n\nEnjoy your stay in **Morphx Community**! 🎉`)
            .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
            .setTimestamp();
        await interaction.reply({ embeds: [embed], ephemeral: true });

        const logChannel = guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) {
            const logEmbed = new EmbedBuilder()
                .setColor(0x22C55E)
                .setTitle('✅ User Verified')
                .setDescription(`**User:** ${member.user.tag} (<@${member.id}>)\n**Time:** <t:${Math.floor(Date.now() / 1000)}:F>`)
                .setTimestamp();
            await logChannel.send({ embeds: [logEmbed] });
        }
    } catch (error) {
        console.error(`❌ Failed to verify: ${error.message}`);
        await interaction.reply({ content: '❌ Failed to verify. Contact admin.', ephemeral: true });
    }
});

// ============================================
// WELCOME EVENT
// ============================================
client.on('guildMemberAdd', async (member) => {
    if (member.user.bot) return;
    await sendWelcome(member);
});

// ============================================
// READY EVENT
// ============================================
client.once('ready', async () => {
    console.log(`✨ ${client.user.tag} is online!`);
    console.log(`📋 Bot with Moderation, Verification & Security`);
    console.log(`👑 Whitelist loaded: ${whitelist.size} users`);
    console.log(`🛡️ Anti-Link: ACTIVE`);
    console.log(`🤖 Anti-Bot: ACTIVE`);
    console.log(`📝 Commands: -help for list`);
    client.user.setActivity(`-help | Security Active`, { type: 3 });
});

// ============================================
// ERROR HANDLING
// ============================================
process.on('unhandledRejection', (error) => {
    console.error('❌ Unhandled rejection:', error);
});
process.on('uncaughtException', (error) => {
    console.error('❌ Uncaught exception:', error);
});

// ============================================
// LOAD WHITELIST & LOGIN
// ============================================
loadWhitelist();
client.login(BOT_TOKEN);
