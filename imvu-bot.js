
module.exports = async function startImvuBot() {
  const username = process.env.IMVU_USERNAME;
  const password = process.env.IMVU_PASSWORD;
  const roomId = process.env.IMVU_ROOM_ID;

  if (!username || !password || !roomId) {
    throw new Error("IMVU environment variables missing");
  }

  const { Client } = await import("@imvu/client");
  const { Bot } = await import("@imvu/bot");

  const client = new Client();

  await client.login(username, password);

  const bot = new Bot({ client });

  bot.command(
    "ping",
    { description: "Check bot connection" },
    (ctx) => ctx.reply("HD Bot is online! ❤️")
  );

  bot.on("error", (error) => {
    console.error("IMVU bot error:", error.message);
  });

  await bot.start();

  const { joined, failed } = await bot.joinAll([roomId]);

  console.log("IMVU rooms joined:", joined.length);
  console.log("IMVU rooms failed:", failed.length);
};
              
