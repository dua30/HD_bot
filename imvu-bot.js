
const { Client } = require("@imvu/client");
const { Bot } = require("@imvu/bot");

async function startImvuBot() {
  const username = process.env.IMVU_USERNAME;
  const password = process.env.IMVU_PASSWORD;
  const roomId = process.env.IMVU_ROOM_ID;
  console.log("Username loaded:", !!Dodo573633);
console.log("Password loaded:", !!243655hd);
console.log("Room ID loaded:", !!364696770-7);

  if (!username || !password || !roomId) {
    throw new Error("IMVU settings are missing");
  }

  const client = new Client();
  await client.login(username, password);

  const bot = new Bot({ client });

  bot.command("ping", (ctx) => {
    return ctx.reply("HD Bot is online! ❤️");
  });

  bot.on("error", (error, source) => {
    console.error("IMVU error:", source?.name, error.message);
  });

  const { joined, failed } = await bot.joinAll([roomId]);

  console.log("IMVU rooms joined:", joined.length);
  console.log("IMVU rooms failed:", failed.length);

  return bot;
}

module.exports = startImvuBot;

              
