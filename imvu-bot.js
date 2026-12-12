
const { Client } = require("@imvu/client");
const { Bot } = require("@imvu/bot");

async function startImvuBot() {
  const username = process.env.IMVU_USERNAME;
  const password = process.env.IMVU_PASSWORD;
  const roomId = process.env.IMVU_ROOM_ID;

  console.log("Username loaded:", !!username);
  console.log("Password loaded:", !!password);
  console.log("Room ID loaded:", !!roomId);

  if (!username || !password || !roomId) {
    throw new Error("IMVU settings are missing in Render Environment");
  }

  const client = new Client();

  await client.login(username, password);

  console.log("IMVU login successful!");

  const bot = new Bot({ client });

  bot.command("ping", (ctx) => {
    return ctx.reply("HD Bot is online! ❤️");
  });

  bot.on("error", (error, source) => {
    console.error(
      "IMVU error:",
      source?.name,
      error.message
    );
  });

  const { joined, failed } = await bot.joinAll([roomId]);

  console.log("Rooms joined:", joined.length);
  console.log("Rooms failed:", failed.length);

  if (failed.length > 0) {
    console.error("Room join failed:", failed);
  }

  return bot;
}

module.exports = startImvuBot;



              
