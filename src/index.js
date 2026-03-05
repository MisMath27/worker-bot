import { Telegraf, Markup } from 'telegraf';

// --- Конфигурация ---
const BOT_TOKEN = '7626771035:AAFHO5rLEHgxW-H3VGH17j9riDSsU0WOjKU';
const ADMIN_ID = 8385109981;

// --- Имитация базы данных ---
let users = [];
let orders = [];
let orderCounter = 1;

function generateOrderNumber() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 9000 + 1000);
    return `INV-${year}${month}-${random}`;
}

const bot = new Telegraf(BOT_TOKEN);

// --- Команда /start ---
bot.start(async (ctx) => {
    const userId = ctx.from.id;
    const user = users.find(u => u.id === userId);

    if (!user) {
        await ctx.reply(
            '👋 Добро пожаловать! Для работы с ботом нужно зарегистрироваться.\n' +
            'Пожалуйста, отправьте ваш номер телефона:',
            Markup.keyboard([
                Markup.button.contactRequest('📱 Отправить номер телефона')
            ]).resize().oneTime()
        );
    } else {
        const isAdmin = (userId === ADMIN_ID);
        if (isAdmin) {
            await ctx.reply(
                '👋 **Панель администратора**\n\nВыберите раздел:',
                {
                    parse_mode: 'Markdown',
                    ...Markup.inlineKeyboard([
                        [Markup.button.callback('📋 Все заказы', 'admin_orders')],
                        [Markup.button.callback('📊 Статистика', 'admin_stats')],
                        [Markup.button.callback('👥 Пользователи', 'admin_users')],
                        [Markup.button.callback('◀️ Назад', 'back_to_main')]
                    ])
                }
            );
        } else {
            await ctx.reply(
                '👋 Главное меню:',
                Markup.inlineKeyboard([
                    [Markup.button.callback('📝 Создать заказ', 'new_order')],
                    [Markup.button.callback('📋 Мои заказы', 'my_orders')],
                    [Markup.button.callback('ℹ️ Помощь', 'help')]
                ])
            );
        }
    }
});

// --- Обработка контакта ---
bot.on('contact', async (ctx) => {
    const contact = ctx.message.contact;
    const userId = contact.user_id;
    const username = ctx.from.username;
    const firstName = ctx.from.first_name;
    const phone = contact.phone_number;

    const newUser = {
        id: userId,
        username: username,
        firstName: firstName,
        phone: phone,
        registeredAt: new Date(),
        isAdmin: (userId === ADMIN_ID)
    };
    users.push(newUser);

    await ctx.reply('✅ Регистрация завершена!', Markup.removeKeyboard());
    
    if (userId === ADMIN_ID) {
        await ctx.reply(
            '👋 **Панель администратора**\n\nВыберите раздел:',
            {
                parse_mode: 'Markdown',
                ...Markup.inlineKeyboard([
                    [Markup.button.callback('📋 Все заказы', 'admin_orders')],
                    [Markup.button.callback('📊 Статистика', 'admin_stats')],
                    [Markup.button.callback('👥 Пользователи', 'admin_users')],
                    [Markup.button.callback('◀️ Назад', 'back_to_main')]
                ])
            }
        );
    } else {
        await ctx.reply(
            '👋 Главное меню:',
            Markup.inlineKeyboard([
                [Markup.button.callback('📝 Создать заказ', 'new_order')],
                [Markup.button.callback('📋 Мои заказы', 'my_orders')],
                [Markup.button.callback('ℹ️ Помощь', 'help')]
            ])
        );
    }
});

// --- Создание заказа ---
bot.action('new_order', async (ctx) => {
    await ctx.editMessageText(
        '📝 Опишите, какой чертеж вам нужен:\n' +
        '• Что нужно начертить\n' +
        '• Требования по ГОСТ\n' +
        '• Срочность'
    );
    ctx.session = ctx.session || {};
    ctx.session.waitingForOrderDescription = true;
});

// --- Обработка текста ---
bot.on('text', async (ctx) => {
    ctx.session = ctx.session || {};
    const userId = ctx.from.id;

    if (ctx.session.waitingForOrderDescription) {
        const description = ctx.message.text;
        const orderNumber = generateOrderNumber();

        const newOrder = {
            id: orderCounter++,
            userId: userId,
            orderNumber: orderNumber,
            description: description,
            status: 'new',
            createdAt: new Date()
        };
        orders.push(newOrder);

        await ctx.reply(
            `✅ **Заказ №${orderNumber} создан!**\n\nЯ свяжусь с вами в ближайшее время.`,
            { parse_mode: 'Markdown' }
        );

        await ctx.telegram.sendMessage(
            ADMIN_ID,
            `🔔 **НОВЫЙ ЗАКАЗ!**\n\n📋 Номер: ${orderNumber}\n👤 Клиент: ${ctx.from.first_name}\n🆔 ID: ${userId}`,
            { parse_mode: 'Markdown' }
        );

        delete ctx.session.waitingForOrderDescription;
        return;
    }
});

// --- Мои заказы ---
bot.action('my_orders', async (ctx) => {
    const userId = ctx.from.id;
    const userOrders = orders.filter(o => o.userId === userId);
    
    if (userOrders.length === 0) {
        await ctx.reply('📭 У вас пока нет заказов');
        return;
    }
    
    let text = '📋 **Ваши заказы:**\n\n';
    userOrders.forEach(order => {
        const statusEmoji = { 'new': '🆕', 'in_progress': '🔄', 'completed': '✅', 'cancelled': '❌' }[order.status] || '📝';
        text += `${statusEmoji} **${order.orderNumber}** - ${order.status}\n`;
    });
    await ctx.reply(text, { parse_mode: 'Markdown' });
});

// --- Все заказы (админ) ---
bot.action('admin_orders', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    
    if (orders.length === 0) {
        await ctx.reply('📭 Нет заказов');
        return;
    }
    
    let text = '📋 **Все заказы:**\n\n';
    orders.slice(-10).reverse().forEach(order => {
        const user = users.find(u => u.id === order.userId) || { firstName: 'Неизвестно' };
        const statusEmoji = { 'new': '🆕', 'in_progress': '🔄', 'completed': '✅', 'cancelled': '❌' }[order.status] || '📝';
        text += `${statusEmoji} **${order.orderNumber}** - ${user.firstName}\n`;
    });
    await ctx.reply(text, { parse_mode: 'Markdown' });
});

// --- Статистика ---
bot.action('admin_stats', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    
    const totalUsers = users.length;
    const totalOrders = orders.length;
    const newOrders = orders.filter(o => o.status === 'new').length;
    
    let text = '📊 **Статистика:**\n\n';
    text += `👥 Всего пользователей: ${totalUsers}\n`;
    text += `📋 Всего заказов: ${totalOrders}\n`;
    text += `🆕 Новых заказов: ${newOrders}\n`;
    
    await ctx.reply(text, { parse_mode: 'Markdown' });
});

// --- Пользователи ---
bot.action('admin_users', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    
    if (users.length === 0) {
        await ctx.reply('👥 Пользователей пока нет');
        return;
    }
    
    let text = '👥 **Пользователи:**\n\n';
    users.slice(-5).reverse().forEach(user => {
        text += `👤 ${user.firstName} (@${user.username || 'нет'})\n`;
        text += `📱 ${user.phone}\n`;
        text += `🆔 ${user.id}\n\n`;
    });
    await ctx.reply(text, { parse_mode: 'Markdown' });
});

// --- Помощь ---
bot.action('help', async (ctx) => {
    await ctx.reply(
        'ℹ️ **Помощь**\n\n' +
        '📝 Создать заказ — оформить новый заказ\n' +
        '📋 Мои заказы — посмотреть свои заказы\n\n' +
        'По вопросам: @MisMath29'
    );
});

// --- Назад ---
bot.action('back_to_main', async (ctx) => {
    const userId = ctx.from.id;
    const isAdmin = (userId === ADMIN_ID);
    
    if (isAdmin) {
        await ctx.editMessageText(
            '👋 **Панель администратора**\n\nВыберите раздел:',
            {
                parse_mode: 'Markdown',
                ...Markup.inlineKeyboard([
                    [Markup.button.callback('📋 Все заказы', 'admin_orders')],
                    [Markup.button.callback('📊 Статистика', 'admin_stats')],
                    [Markup.button.callback('👥 Пользователи', 'admin_users')],
                    [Markup.button.callback('◀️ Назад', 'back_to_main')]
                ])
            }
        );
    } else {
        await ctx.editMessageText(
            '👋 Главное меню:',
            Markup.inlineKeyboard([
                [Markup.button.callback('📝 Создать заказ', 'new_order')],
                [Markup.button.callback('📋 Мои заказы', 'my_orders')],
                [Markup.button.callback('ℹ️ Помощь', 'help')]
            ])
        );
    }
});

// --- Обработчик для Cloudflare ---
export default {
    async fetch(request, env, ctx) {
        try {
            return await bot.handleUpdate(request, env, ctx);
        } catch (err) {
            console.error('Error:', err);
            return new Response('Error', { status: 500 });
        }
    }
};