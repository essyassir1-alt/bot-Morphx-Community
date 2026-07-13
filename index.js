const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType, PermissionsBitField, Partials, VoiceChannel } = require('discord.js');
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
const VOICE_REWARD_TIME = 2 * 60 * 60 * 1000;

// رولات التحقق
const DEFAULT_ROLE_ID = "1526250842003476661"; // الرول اللي كيتعطى عند الدخول
const VERIFIED_ROLE_ID = "1525942917674303678"; // الرول اللي كيتعطى بعد التحقق

const INVITES_NEEDED = 5;

const WELCOME_IMAGE_URL = "https://chatgpt.com/backend-api/estuary/content?id=file_00000000eb6072439652c5d349b85508&ts=495537&p=fs&cid=1&sig=7952eac30b4572855fd6544fe2a6809768e3e2e276de58c4aee84021fb43b2b3&v=0";

const LOG_CHANNEL_ID_FIXED = process.env.LOG_CHANNEL_ID || "1511854023127339088";

if (!BOT_TOKEN) {
    console.error('❌ BOT_TOKEN not found in environment variables!');
    process.exit(1);
}

// ============================================
// DATA STORAGE
// ============================================
const DATA_FILE = './accounts_data.json';

const ACCOUNT_TYPES = {
    steam: { name: "Steam", emoji: "🎮", color: "#1B2838" },
    netflix: { name: "Netflix", emoji: "📺", color: "#E50914" },
    spotify: { name: "Spotify", emoji: "🎵", color: "#1DB954" },
    discord: { name: "Discord", emoji: "💬", color: "#5865F2" },
    other: { name: "Other", emoji: "📦", color: "#808080" }
};

let accounts = {
    steam: [],
    netflix: [],
    spotify: [],
    discord: [],
    other: []
};

let invites = {};
let voiceTracking = {};

// ============================================
// FILE FUNCTIONS
// ============================================
function loadData() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
            accounts = data.accounts || accounts;
            invites = data.invites || invites;
            voiceTracking = data.voiceTracking || {};
            console.log('📂 Data loaded successfully');
        } else {
            saveData();
            console.log('📂 New data file created');
        }
    } catch (error) {
        console.error('❌ Failed to load data:', error.message);
        saveData();
    }
}

function saveData() {
    try {
        const data = { accounts, invites, voiceTracking };
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        console.log('💾 Data saved successfully');
    } catch (error) {
        console.error('❌ Failed to save data:', error.message);
    }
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

function getAccountTypeFromName(name) {
    const lower = name.toLowerCase();
    if (lower.includes('steam')) return 'steam';
    if (lower.includes('netflix')) return 'netflix';
    if (lower.includes('spotify')) return 'spotify';
    if (lower.includes('discord')) return 'discord';
    return 'other';
}

function getTotalAccounts() {
    let total = 0;
    for (const type in accounts) {
        total += accounts[type].length;
    }
    return total;
}

function getAccountsByType(type) {
    return accounts[type] || [];
}

function getInviteCount(userId) {
    return invites[userId] || 0;
}

function addInvite(userId) {
    invites[userId] = (invites[userId] || 0) + 1;
    saveData();
}

function resetInvites(userId) {
    invites[userId] = 0;
    saveData();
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
// ACCOUNT DISTRIBUTION
// ============================================
async function giveAccount(user, type, channel, fromVoice = false) {
    const accountType = type || 'any';
    let availableAccounts = [];
    
    if (accountType === 'any') {
        for (const type in accounts) {
            const accountsWithType = accounts[type].map(acc => ({ ...acc, type }));
            availableAccounts = availableAccounts.concat(accountsWithType);
        }
    } else {
        availableAccounts = accounts[accountType] || [];
    }
    
    if (accountType !== 'any') {
        availableAccounts = availableAccounts.map(acc => ({ ...acc, type: accountType }));
    }
    
    if (availableAccounts.length === 0) {
        const embed = new EmbedBuilder()
            .setColor(0xEF4444)
            .setTitle('❌ No Accounts Available')
            .setDescription(`There are no ${accountType === 'any' ? '' : accountType} accounts available at the moment.`)
            .setTimestamp();
        await channel.send({ embeds: [embed] });
        return false;
    }
    
    const account = availableAccounts[0];
    const originalType = account.type || getAccountTypeFromName(account.name);
    
    if (accountType === 'any') {
        const index = accounts[originalType].findIndex(a => {
            if (originalType === 'steam') {
                return a.email === account.email && a.password === account.password;
            } else {
                return a.link === account.link;
            }
        });
        if (index !== -1) {
            accounts[originalType].splice(index, 1);
        }
    } else {
        const index = accounts[accountType].findIndex(a => {
            if (accountType === 'steam') {
                return a.email === account.email && a.password === account.password;
            } else {
                return a.link === account.link;
            }
        });
        if (index !== -1) {
            accounts[accountType].splice(index, 1);
        }
    }
    
    saveData();
    
    const embed = new EmbedBuilder()
        .setColor(0x22C55E)
        .setTitle(`🎉 You Received a ${ACCOUNT_TYPES[originalType]?.name || 'Unknown'} Account!`)
        .setDescription(`**${account.name || 'Account'}**`)
        .setFooter({ text: `Type: ${ACCOUNT_TYPES[originalType]?.name || 'Unknown'}${fromVoice ? ' | Voice Reward' : ''}` })
        .setTimestamp();
    
    if (originalType === 'steam') {
        embed.addFields(
            { name: '📧 Email', value: account.email || 'N/A', inline: true },
            { name: '🔑 Password', value: account.password || 'N/A', inline: true },
            { name: '📝 Notes', value: account.notes || 'No additional notes', inline: false }
        );
    } else {
        embed.addFields(
            { name: '🔗 Link', value: account.link || 'N/A', inline: true },
            { name: '📝 Notes', value: account.notes || 'No additional notes', inline: false }
        );
    }
    
    try {
        await user.send({ embeds: [embed] });
        return true;
    } catch (error) {
        const failEmbed = new EmbedBuilder()
            .setColor(0xEF4444)
            .setTitle('❌ Cannot Send DM')
            .setDescription(`${user}, please enable DMs to receive your account!`)
            .setTimestamp();
        await channel.send({ embeds: [failEmbed] });
        return false;
    }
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

    // إضافة الرول الافتراضي
    const defaultRole = member.guild.roles.cache.get(DEFAULT_ROLE_ID);
    if (defaultRole) {
        try {
            await member.roles.add(defaultRole);
            console.log(`✅ Added default role to ${member.user.tag}`);
        } catch (error) {
            console.error(`❌ Failed to add default role: ${error.message}`);
        }
    } else {
        console.log(`⚠️ Default role ${DEFAULT_ROLE_ID} not found!`);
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
    // مسح الرسائل القديمة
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

// -ban
async function banUser(message, args) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) {
        return message.reply('❌ Please mention a user or provide a valid ID!\nUsage: `-ban @user [reason]`');
    }
    
    if (target.id === message.author.id) {
        return message.reply('❌ You cannot ban yourself!');
    }
    
    if (!target.bannable) {
        return message.reply('❌ I cannot ban this user! They may have higher permissions than me.');
    }
    
    const reason = args.slice(1).join(' ') || 'No reason provided';
    
    try {
        await target.ban({ reason });
        const embed = new EmbedBuilder()
            .setColor(0xEF4444)
            .setTitle('🔨 User Banned')
            .setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Reason:** ${reason}`)
            .setTimestamp();
        await message.reply({ embeds: [embed] });
        
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) {
            await logChannel.send({ embeds: [embed] });
        }
    } catch (error) {
        message.reply(`❌ Failed to ban user: ${error.message}`);
    }
}

// -kick
async function kickUser(message, args) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) {
        return message.reply('❌ Please mention a user or provide a valid ID!\nUsage: `-kick @user [reason]`');
    }
    
    if (target.id === message.author.id) {
        return message.reply('❌ You cannot kick yourself!');
    }
    
    if (!target.kickable) {
        return message.reply('❌ I cannot kick this user! They may have higher permissions than me.');
    }
    
    const reason = args.slice(1).join(' ') || 'No reason provided';
    
    try {
        await target.kick(reason);
        const embed = new EmbedBuilder()
            .setColor(0xF97316)
            .setTitle('👢 User Kicked')
            .setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Reason:** ${reason}`)
            .setTimestamp();
        await message.reply({ embeds: [embed] });
        
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) {
            await logChannel.send({ embeds: [embed] });
        }
    } catch (error) {
        message.reply(`❌ Failed to kick user: ${error.message}`);
    }
}

// -mute
async function muteUser(message, args) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    if (args.length < 2) {
        return message.reply('❌ Usage: `-mute @user <time> [reason]`\nExample: `-mute @user 10m Spamming`');
    }
    
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) {
        return message.reply('❌ User not found!');
    }
    
    if (target.id === message.author.id) {
        return message.reply('❌ You cannot mute yourself!');
    }
    
    const duration = parseTime(args[1]);
    if (!duration) {
        return message.reply('❌ Invalid duration! Use: `10s`, `5m`, `2h`, `1d`');
    }
    
    const reason = args.slice(2).join(' ') || 'No reason provided';
    
    try {
        await target.timeout(duration, reason);
        const embed = new EmbedBuilder()
            .setColor(0xF59E0B)
            .setTitle('🔇 User Muted')
            .setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Duration:** ${fmtTime(duration)}\n**Reason:** ${reason}`)
            .setTimestamp();
        await message.reply({ embeds: [embed] });
        
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) {
            await logChannel.send({ embeds: [embed] });
        }
    } catch (error) {
        message.reply(`❌ Failed to mute user: ${error.message}`);
    }
}

// -unmute
async function unmuteUser(message, args) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) {
        return message.reply('❌ User not found!');
    }
    
    try {
        await target.timeout(null);
        const embed = new EmbedBuilder()
            .setColor(0x22C55E)
            .setTitle('🔊 User Unmuted')
            .setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}`)
            .setTimestamp();
        await message.reply({ embeds: [embed] });
        
        const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
        if (logChannel) {
            await logChannel.send({ embeds: [embed] });
        }
    } catch (error) {
        message.reply(`❌ Failed to unmute user: ${error.message}`);
    }
}

// -warn
async function warnUser(message, args) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    if (!target) {
        return message.reply('❌ User not found!');
    }
    
    const reason = args.slice(1).join(' ') || 'No reason provided';
    
    const embed = new EmbedBuilder()
        .setColor(0xF97316)
        .setTitle('⚠️ User Warned')
        .setDescription(`**User:** ${target.user.tag}\n**Moderator:** ${message.author.tag}\n**Reason:** ${reason}`)
        .setTimestamp();
    await message.reply({ embeds: [embed] });
    
    try {
        await target.send({ embeds: [embed] });
    } catch (error) {
        console.log(`Could not DM ${target.user.tag}`);
    }
    
    const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID_FIXED);
    if (logChannel) {
        await logChannel.send({ embeds: [embed] });
    }
}

// -clear
async function clearMessages(message, args) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    const amount = parseInt(args[0]);
    if (!amount || amount < 1 || amount > 100) {
        return message.reply('❌ Usage: `-clear <1-100>`');
    }
    
    try {
        const deleted = await message.channel.bulkDelete(amount, true);
        const reply = await message.reply(`✅ Deleted ${deleted.size} messages!`);
        setTimeout(() => reply.delete(), 3000);
    } catch (error) {
        message.reply(`❌ Failed to delete messages: ${error.message}`);
    }
}

// -lock
async function lockChannel(message) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    try {
        await message.channel.permissionOverwrites.edit(message.guild.id, {
            SendMessages: false
        });
        await message.reply('🔒 Channel locked!');
    } catch (error) {
        message.reply(`❌ Failed to lock channel: ${error.message}`);
    }
}

// -unlock
async function unlockChannel(message) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    try {
        await message.channel.permissionOverwrites.edit(message.guild.id, {
            SendMessages: null
        });
        await message.reply('🔓 Channel unlocked!');
    } catch (error) {
        message.reply(`❌ Failed to unlock channel: ${error.message}`);
    }
}

// -slowmode
async function setSlowmode(message, args) {
    if (!isStaff(message.member)) {
        return message.reply('❌ You don\'t have permission to use this command!');
    }
    
    const seconds = parseInt(args[0]);
    if (isNaN(seconds) || seconds < 0 || seconds > 21600) {
        return message.reply('❌ Usage: `-slowmode <seconds>` (0-21600)');
    }
    
    try {
        await message.channel.setRateLimitPerUser(seconds);
        await message.reply(`✅ Slowmode set to ${seconds} seconds!`);
    } catch (error) {
        message.reply(`❌ Failed to set slowmode: ${error.message}`);
    }
}

// ============================================
// VOICE STATE TRACKING
// ============================================
client.on('voiceStateUpdate', async (oldState, newState) => {
    const userId = newState.member?.id || oldState.member?.id;
    if (!userId) return;
    
    if (newState.channelId && !oldState.channelId) {
        if (!voiceTracking[userId]) {
            voiceTracking[userId] = {
                startTime: Date.now(),
                channelId: newState.channelId,
                accountClaimed: false
            };
            saveData();
            console.log(`🎤 ${newState.member?.user?.tag || userId} joined voice channel. Tracking started.`);
        }
    }
    
    if (oldState.channelId && !newState.channelId) {
        if (voiceTracking[userId]) {
            const timeSpent = Date.now() - voiceTracking[userId].startTime;
            if (timeSpent >= VOICE_REWARD_TIME && !voiceTracking[userId].accountClaimed) {
                const user = await client.users.fetch(userId).catch(() => null);
                if (user) {
                    const totalAccounts = getTotalAccounts();
                    if (totalAccounts > 0) {
                        try {
                            const success = await giveAccount(user, 'any', { send: (data) => user.send(data) }, true);
                            if (success) {
                                voiceTracking[userId].accountClaimed = true;
                                saveData();
                                console.log(`🎉 ${user.tag} earned a voice reward account!`);
                            }
                        } catch (error) {
                            console.error(`Failed to give voice reward to ${user.tag}:`, error.message);
                        }
                    }
                }
            }
            
            setTimeout(() => {
                if (voiceTracking[userId] && voiceTracking[userId].accountClaimed) {
                    delete voiceTracking[userId];
                    saveData();
                }
            }, 10 * 60 * 1000);
        }
    }
    
    if (newState.channelId && oldState.channelId && newState.channelId !== oldState.channelId) {
        if (voiceTracking[userId]) {
            voiceTracking[userId].channelId = newState.channelId;
            saveData();
        }
    }
});

// ============================================
// CHECK VOICE REWARDS PERIODICALLY
// ============================================
setInterval(async () => {
    const now = Date.now();
    for (const [userId, data] of Object.entries(voiceTracking)) {
        if (data.accountClaimed) continue;
        
        const timeSpent = now - data.startTime;
        if (timeSpent >= VOICE_REWARD_TIME) {
            const user = await client.users.fetch(userId).catch(() => null);
            if (user) {
                const totalAccounts = getTotalAccounts();
                if (totalAccounts > 0) {
                    try {
                        const success = await giveAccount(user, 'any', { send: (data) => user.send(data) }, true);
                        if (success) {
                            voiceTracking[userId].accountClaimed = true;
                            saveData();
                            console.log(`🎉 ${user.tag} earned a voice reward account! (Checked via interval)`);
                        }
                    } catch (error) {
                        console.error(`Failed to give voice reward to ${user.tag}:`, error.message);
                    }
                }
            }
        }
    }
}, 60000);

// ============================================
// WELCOME EVENT
// ============================================
client.on('guildMemberAdd', async (member) => {
    if (member.user.bot) return;
    await sendWelcome(member);
});

// ============================================
// INVITE TRACKING
// ============================================
client.on('inviteCreate', async (invite) => {
    console.log(`📨 New invite created: ${invite.code} by ${invite.inviter.tag}`);
});

client.on('guildMemberAdd', async (member) => {
    try {
        const invites = await member.guild.invites.fetch();
        const usedInvite = invites.find(inv => inv.uses > 0);
        
        if (usedInvite && usedInvite.inviter) {
            addInvite(usedInvite.inviter.id);
            console.log(`✅ ${usedInvite.inviter.tag} earned an invite! (${getInviteCount(usedInvite.inviter.id)} total)`);
            
            const inviteCount = getInviteCount(usedInvite.inviter.id);
            if (inviteCount >= INVITES_NEEDED) {
                const embed = new EmbedBuilder()
                    .setColor(0x22C55E)
                    .setTitle('🎉 You Earned an Invite!')
                    .setDescription(`You now have **${inviteCount}** invites!\n\nYou can claim an account with **${INVITES_NEEDED} invites**.\n\nUse \`-claim\` to claim your account!`)
                    .setTimestamp();
                try {
                    await usedInvite.inviter.send({ embeds: [embed] });
                } catch (error) {
                    console.log(`Could not DM ${usedInvite.inviter.tag}`);
                }
            } else {
                const embed = new EmbedBuilder()
                    .setColor(0x5865F2)
                    .setTitle('📨 You Earned an Invite!')
                    .setDescription(`You now have **${inviteCount}** invites.\n\nNeed **${INVITES_NEEDED} invites** to claim an account.\n\nKeep inviting! 🎯`)
                    .setTimestamp();
                try {
                    await usedInvite.inviter.send({ embeds: [embed] });
                } catch (error) {
                    console.log(`Could not DM ${usedInvite.inviter.tag}`);
                }
            }
        }
    } catch (error) {
        console.error('❌ Error tracking invite:', error.message);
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
    const { member, channel, guild, author } = message;
    
    // ========== ACCOUNT COMMANDS ==========
    
    // تم حذف -stoke
    
    if (cmd === 'add') {
        if (!isStaff(member)) {
            return message.reply('❌ Only staff members can add accounts!');
        }
        
        const fullMessage = args.join(' ');
        if (!fullMessage) {
            return message.reply(`❌ Usage:\n• Steam: \`-add steam, name, email, password, notes\`\n• Other: \`-add type, name, link, notes\``);
        }
        
        let addedCount = 0;
        let lines = fullMessage.includes('\n') ? fullMessage.split('\n').filter(line => line.trim()) : [fullMessage];
        
        for (const line of lines) {
            const parts = line.split(',').map(p => p.trim());
            if (parts.length < 3) continue;
            
            const type = parts[0].toLowerCase();
            const name = parts[1];
            
            if (type === 'steam') {
                const email = parts[2] || '';
                const password = parts[3] || '';
                const notes = parts[4] || '';
                if (!email || !password) continue;
                accounts.steam.push({ name, email, password, notes });
                addedCount++;
            } else if (['netflix', 'spotify', 'discord', 'other'].includes(type)) {
                const link = parts[2] || '';
                const notes = parts[3] || '';
                if (!link) continue;
                accounts[type].push({ name, link, notes });
                addedCount++;
            }
        }
        
        if (addedCount === 0) {
            return message.reply('❌ No valid accounts found!');
        }
        
        saveData();
        const embed = new EmbedBuilder()
            .setColor(0x22C55E)
            .setTitle('✅ Accounts Added')
            .setDescription(`Successfully added **${addedCount}** accounts!`)
            .addFields({ name: '📊 New Stock', value: `Total: ${getTotalAccounts()} accounts`, inline: true })
            .setTimestamp();
        await message.reply({ embeds: [embed] });
        return;
    }
    
    if (cmd === 'claim') {
        const type = args[0] || 'any';
        const inviteCount = getInviteCount(author.id);
        
        if (inviteCount < INVITES_NEEDED) {
            const embed = new EmbedBuilder()
                .setColor(0xEF4444)
                .setTitle('❌ Not Enough Invites')
                .setDescription(`You need **${INVITES_NEEDED} invites** to claim an account!\nYou currently have **${inviteCount}** invites.`)
                .setTimestamp();
            await message.reply({ embeds: [embed] });
            return;
        }
        
        let availableAccounts = [];
        if (type === 'any') {
            for (const t in accounts) {
                availableAccounts = availableAccounts.concat(accounts[t].map(acc => ({ ...acc, type: t })));
            }
        } else {
            availableAccounts = accounts[type] || [];
        }
        
        if (availableAccounts.length === 0) {
            const embed = new EmbedBuilder()
                .setColor(0xEF4444)
                .setTitle('❌ No Accounts Available')
                .setDescription(`There are no ${type === 'any' ? '' : type} accounts available.`)
                .setTimestamp();
            await message.reply({ embeds: [embed] });
            return;
        }
        
        invites[author.id] = inviteCount - INVITES_NEEDED;
        saveData();
        await giveAccount(author, type, channel);
        return;
    }
    
    if (cmd === 'invites') {
        const target = args[0] ? await client.users.fetch(args[0]).catch(() => null) : author;
        if (!target) return message.reply('❌ User not found!');
        
        const inviteCount = getInviteCount(target.id);
        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('📨 Invite Count')
            .setDescription(`${target} has **${inviteCount}** invite${inviteCount !== 1 ? 's' : ''}.`)
            .setTimestamp();
        await message.reply({ embeds: [embed] });
        return;
    }
    
    if (cmd === 'clear' && args[0] && !isNaN(args[0])) {
        await clearMessages(message, args);
        return;
    }
    
    // ========== MODERATION COMMANDS ==========
    if (cmd === 'ban') {
        await banUser(message, args);
        return;
    }
    
    if (cmd === 'kick') {
        await kickUser(message, args);
        return;
    }
    
    if (cmd === 'mute') {
        await muteUser(message, args);
        return;
    }
    
    if (cmd === 'unmute') {
        await unmuteUser(message, args);
        return;
    }
    
    if (cmd === 'warn') {
        await warnUser(message, args);
        return;
    }
    
    if (cmd === 'lock') {
        await lockChannel(message);
        return;
    }
    
    if (cmd === 'unlock') {
        await unlockChannel(message);
        return;
    }
    
    if (cmd === 'slowmode') {
        await setSlowmode(message, args);
        return;
    }
    
    // ========== VERIFICATION PANEL ==========
    if (cmd === 'verif') {
        if (!isStaff(member)) {
            return message.reply('❌ You don\'t have permission to use this command!');
        }
        
        await createVerificationPanel(channel);
        await message.reply('✅ Verification panel created!');
        return;
    }
    
    // ========== CLEAR ALL ACCOUNTS ==========
    if (cmd === 'clearall') {
        if (!isStaff(member)) {
            return message.reply('❌ Only staff members can clear accounts!');
        }
        
        const confirmEmbed = new EmbedBuilder()
            .setColor(0xEF4444)
            .setTitle('⚠️ Confirm Clear All Accounts')
            .setDescription(`⚠️ **WARNING:** This will delete **ALL** accounts from the stock!\n\n📊 Current Stock:\n🎮 Steam: ${accounts.steam.length}\n📺 Netflix: ${accounts.netflix.length}\n🎵 Spotify: ${accounts.spotify.length}\n💬 Discord: ${accounts.discord.length}\n📦 Other: ${accounts.other.length}\n\n**Total: ${getTotalAccounts()} accounts**`)
            .setTimestamp();
        
        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder().setCustomId('confirm_clear').setLabel('✅ Confirm').setStyle(ButtonStyle.Danger),
                new ButtonBuilder().setCustomId('cancel_clear').setLabel('❌ Cancel').setStyle(ButtonStyle.Secondary)
            );
        
        const confirmMsg = await message.reply({ embeds: [confirmEmbed], components: [row] });
        const filter = (i) => i.user.id === message.author.id;
        const collector = confirmMsg.createMessageComponentCollector({ filter, time: 30000, max: 1 });
        
        collector.on('collect', async (interaction) => {
            if (interaction.customId === 'confirm_clear') {
                const beforeCount = getTotalAccounts();
                accounts.steam = [];
                accounts.netflix = [];
                accounts.spotify = [];
                accounts.discord = [];
                accounts.other = [];
                saveData();
                await interaction.update({
                    embeds: [new EmbedBuilder().setColor(0x22C55E).setTitle('✅ All Accounts Cleared').setDescription(`Deleted **${beforeCount}** accounts!`).setTimestamp()],
                    components: []
                });
            } else {
                await interaction.update({
                    embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle('❌ Cancelled').setDescription('No accounts were deleted.').setTimestamp()],
                    components: []
                });
            }
        });
        return;
    }
    
    // ========== HELP ==========
    if (cmd === 'help') {
        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('📋 Bot Commands')
            .setDescription('**Prefix:** `-`')
            .addFields(
                { name: '✅ Verification', value: '`-verif` - Create verification panel (Staff)', inline: false },
                { name: '🎮 Account System', value: '`-claim` - Claim account (5 invites)\n`-invites` - Check invites\n`-add` - Add accounts (Staff)', inline: false },
                { name: '🛡️ Moderation', value: '`-ban @user [reason]`\n`-kick @user [reason]`\n`-mute @user <time> [reason]`\n`-unmute @user`\n`-warn @user [reason]`\n`-clear <1-100>`\n`-lock` / `-unlock`\n`-slowmode <seconds>`', inline: false },
                { name: '🎤 Voice Reward', value: 'Stay **2 hours** in voice channel = 1 free account!', inline: false },
                { name: '🎁 Welcome & Roles', value: 'New members get default role\nVerification gives verified role', inline: false }
            )
            .setFooter({ text: `Requested by ${author.tag}` })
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

    // التحقق من وجود الرول
    const defaultRole = guild.roles.cache.get(DEFAULT_ROLE_ID);
    const verifiedRole = guild.roles.cache.get(VERIFIED_ROLE_ID);

    if (!verifiedRole) {
        return interaction.reply({ 
            content: '❌ Verified role not found! Please contact an administrator.',
            ephemeral: true 
        });
    }

    // إزالة الرول الافتراضي إذا كان موجود
    if (defaultRole && member.roles.cache.has(DEFAULT_ROLE_ID)) {
        try {
            await member.roles.remove(defaultRole);
            console.log(`✅ Removed default role from ${member.user.tag}`);
        } catch (error) {
            console.error(`❌ Failed to remove default role: ${error.message}`);
        }
    }

    // إضافة رول التحقق
    try {
        await member.roles.add(verifiedRole);
        
        const embed = new EmbedBuilder()
            .setColor(0x22C55E)
            .setTitle('✅ Verification Successful!')
            .setDescription(`**${member.user.tag}**, you have been successfully verified!\n\nYou now have access to all channels.\n\nEnjoy your stay in **Morphx Community**! 🎉`)
            .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
            .setTimestamp();

        await interaction.reply({ embeds: [embed], ephemeral: true });

        // Log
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
        console.error(`❌ Failed to verify ${member.user.tag}:`, error.message);
        await interaction.reply({ 
            content: '❌ Failed to verify you. Please contact an administrator.',
            ephemeral: true 
        });
    }
});

// ============================================
// READY EVENT
// ============================================
client.once('ready', async () => {
    console.log(`✨ ${client.user.tag} is online!`);
    console.log(`📊 Account Giveaway Bot - Powered by Invites & Voice`);
    console.log(`🎯 ${INVITES_NEEDED} invites needed for 1 account`);
    console.log(`🎤 2 hours in voice = 1 account`);
    console.log(`📦 Total Accounts: ${getTotalAccounts()}`);
    console.log('');
    console.log('📝 Commands:');
    console.log('  -verif      - Create verification panel (Staff)');
    console.log('  -add        - Add accounts (staff only)');
    console.log('  -claim      - Claim an account');
    console.log('  -invites    - Check invite count');
    console.log('  -ban        - Ban a user');
    console.log('  -kick       - Kick a user');
    console.log('  -mute       - Mute a user');
    console.log('  -unmute     - Unmute a user');
    console.log('  -warn       - Warn a user');
    console.log('  -clear      - Clear messages');
    console.log('  -lock       - Lock channel');
    console.log('  -unlock     - Unlock channel');
    console.log('  -slowmode   - Set slowmode');
    console.log('  -help       - Show help');
    console.log('');
    console.log(`🎁 Welcome System: Active (Channel: ${WELCOME_CHANNEL_ID})`);
    console.log(`👑 Default Role: ${DEFAULT_ROLE_ID}`);
    console.log(`✅ Verified Role: ${VERIFIED_ROLE_ID}`);
    console.log('🚀 Bot is ready!');
    
    client.user.setActivity(`-help | ${INVITES_NEEDED} invites = 1 account`, { type: 3 });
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
// LOGIN
// ============================================
loadData();
client.login(BOT_TOKEN);
