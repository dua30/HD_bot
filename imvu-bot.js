
const { Client } = require("@imvu/client");
const { Bot } = require("@imvu/bot");

async function startImvuBot() {
  const username = process.env.Dodo573633;
  const password = process.env.243655hd;
  const roomId = process.env.364696770-7;
  console.log("Username loaded:", !! username);
console.log("Password loaded:", !! password);
console.log("Room ID loaded:", !!room_id);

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

              
