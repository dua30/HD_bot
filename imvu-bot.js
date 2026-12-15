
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
    throw new Error("IMVU settings are missing in Render Environment");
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
    console.log("PARTICIPANT JOIN EVENT FIRED");
    console.log("PARTICIPANT DATA:", participant);
    console.log("PARTICIPANT USER:", participant?.user);

    const joinedUsername =
      participant?.user?.username ||
      participant?.username;

    if (!joinedUsername) {
      console.log("WELCOME: USERNAME NOT FOUND");
      return;
    }

    if (joinedUsername.toLowerCase() === username.toLowerCase()) {
      return;
    }

    console.log("NEW MEMBER:", joinedUsername);

    void room.say(
      `Oyeee ${joinedUsername}! 😍 Finally you're here! Welcome to the family! ❤️\n🎀`
    ).catch(error => {
      console.error("WELCOME ERROR:", error.message);
    });
  });

  // RANDOM WISH FUNCTION
  function randomWish(messages) {
    return messages[Math.floor(Math.random() * messages.length)];
  }

  // ROMANTIC WISHES
  const romanticMessages = [
    "💕 Two hearts, one beautiful story! Stay together, lovebirds!",
    "🥹 May you always be each other's favourite notification!",
    "✨ A little love, a little magic... that's you two!",
    "💗 Together looks beautiful on you both!",
    "❤️ Wishing you endless smiles and beautiful memories!",
    "🌹 Some connections are simply magical!",
    "💞 Keep choosing each other every single day!",
    "🥰 You two make love look so beautiful!",
    "💖 May your bond grow stronger every day!",
    "🦋 A beautiful pair deserves a beautiful forever!",
    "😘 Sending lots of love to this lovely duo!",
    "🌸 May your story always have happy chapters!",
    "💓 Two souls, one sweet connection!",
    "💕 Keep smiling and keep loving!",
    "👑 The cutest duo deserves all the happiness!"
  ];

  // FLIRTY WISHES
  const flirtyMessages = [
    "😏 Ohooo! The chemistry is LOUD!",
    "🔥 Someone's stealing hearts today!",
    "😘 Stop being this cute, lovebirds!",
    "😉 That smile says everything!",
    "💋 Somebody is definitely blushing!",
    "😜 Is it getting hot in here or is it just you two?",
    "❤️‍🔥 This chemistry deserves an award!",
    "🤭 Ohooo, someone has a favourite person!",
    "😍 The flirting game is strong!",
    "😏 We see those sparks flying!",
    "💘 Someone's heart is in trouble!",
    "🔥 You two are giving serious couple vibes!",
    "😉 Keep flirting, we're watching!",
    "💋 Too much cuteness in one place!",
    "🥵 Somebody call the fire department!"
  ];

  // ROMANTIC COMMAND: !R username1 username2
  bot.command("R", {
    description: "Send a romantic wish to two people",
    usage: "<username1> <username2>",
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    const names = ctx.argText.trim().split(/\s+/);

    if (names.length !== 2 || !names[0] || !names[1]) {
      return ctx.reply("Usage: !R username1 username2 💕");
    }

    const [name1, name2] = names;
    const wish = randomWish(romanticMessages);

    await ctx.reply(`💞 @${name1} & @${name2} — ${wish}`);
  });

  // FLIRTY COMMAND: !F username1 username2
  bot.command("F", {
    description: "Send a flirty wish to two people",
    usage: "<username1> <username2>",
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    const names = ctx.argText.trim().split(/\s+/);

    if (names.length !== 2 || !names[0] || !names[1]) {
      return ctx.reply("Usage: !F username1 username2 😏");
    }

    const [name1, name2] = names;
    const wish = randomWish(flirtyMessages);

    await ctx.reply(`😏 @${name1} & @${name2} — ${wish}`);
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
      await ctx.reply("Song nahi mila ya music service unavailable hai.");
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
      .map((song, index) => `${index + 1}. ${song.title}`)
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

  // JOIN ROOM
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
    
