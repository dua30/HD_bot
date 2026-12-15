
const { Client } = require("@imvu/client");
const { Bot } = require("@imvu/bot");
const player = require("./music/player");

async function startImvuBot() {
  const username = process.env.IMVU_USERNAME;
  const password = process.env.IMVU_PASSWORD;
  const roomId = process.env.IMVU_ROOM_ID;

  console.log("Username loaded:", !!username);
  console.log("Password loaded:", !!password);
  console.log("Room ID loaded:", !!roomId);

  if (!username || !password || !roomId) {
    throw new Error(
      "IMVU settings are missing in Render Environment"
    );
  }

  const client = new Client();

  console.log("Starting IMVU login...");

  try {
    await Promise.race([
      client.login(username, password),
      new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error("IMVU login timeout after 30 seconds"));
        }, 30000);
      })
    ]);
  } catch (error) {
    console.error("IMVU LOGIN ERROR:", error.message);
    throw error;
  }

  console.log("IMVU login successful!");

  const bot = new Bot({ client });

  // AUTOMATIC WELCOME MESSAGE
  bot.on("participantJoin", (participant, room) => {
    const joinedUsername = participant.user?.username;

    if (!joinedUsername || joinedUsername === username) {
      return;
    }

    const welcomeMessage =
      `Oyeee ${joinedUsername}! 😍 Finally you're here! Welcome to the family! ❤️\n🎀`;

    console.log("NEW MEMBER:", joinedUsername);

    void room.say(welcomeMessage).catch(error => {
      console.error("WELCOME ERROR:", error.message);
    });
  });

  // PING COMMAND
  bot.command("ping", (ctx) => {
    return ctx.reply("HD Bot is online! ❤️");
  });

  // PLAY COMMAND
  bot.command("play", {
    description: "Play a song",
    usage: "<song name>",
    sources: ["room"],
    cooldown: 1000
  }, async (ctx) => {
    const query = ctx.argText.trim();

    if (!query) {
      return ctx.reply("Usage: !play song name");
    }

    try {
      const song = await player.addToQueue(
        query,
        ctx.author.username
      );

      await ctx.reply(
        `Added to queue: ${song.title} - ${song.singer} 🎵`
      );
    } catch (error) {
      console.error("PLAY ERROR:", error.message);

      await ctx.reply(
        "Song nahi mila ya music service unavailable hai."
      );
    }
  });

  // SKIP COMMAND
  bot.command("skip", {
    description: "Skip current song",
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    player.skip();
    await ctx.reply("Skipping song... ⏭️");
  });

  // QUEUE COMMAND
  bot.command("queue", {
    description: "Show upcoming songs",
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    const songs = player.getQueue();

    if (!songs.length) {
      return ctx.reply("Queue is empty. 🎵");
    }

    const list = songs
      .slice(0, 5)
      .map((song, index) =>
        `${index + 1}. ${song.title}`
      )
      .join(" | ");

    await ctx.reply(`Upcoming songs: ${list}`);
  });

  // NOW PLAYING COMMAND
  bot.command("nowplaying", {
    description: "Show current song",
    aliases: ["np"],
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    const song = player.getNowPlaying();

    if (!song) {
      return ctx.reply("Nothing is playing right now.");
    }

    await ctx.reply(
      `Now Playing: ${song.title} - ${song.singer} 🎧`
    );
  });

  // ERROR HANDLING
  bot.on("error", (error, source) => {
    console.error(
      "IMVU error:",
      source?.name,
      error.message
    );
  });

  bot.on("commandError", (error) => {
    console.error("COMMAND ERROR:", error);
  });

  console.log("Joining IMVU room...");

  const { joined, failed } = await bot.joinAll([roomId]);

  console.log("Rooms joined:", joined.length);
  console.log("Rooms failed:", failed.length);

  if (failed.length > 0) {
    console.error("Room join failed:", failed);
  }

  return bot;
}

module.exports = startImvuBot;
      
