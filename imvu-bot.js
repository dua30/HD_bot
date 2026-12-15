
const { Client } = require("@imvu/client");
const { Bot } = require("@imvu/bot");
const player = require("./music/player");

async function startImvuBot() {
  const username = process.env.IMVU_USERNAME;
  const password = process.env.IMVU_PASSWORD;
  const roomId = process.env.IMVU_ROOM_ID;

  const stationUrl =
    process.env.RADIO_STREAM_URL ||
    "https://hd-bot-1.onrender.com/live.mp3";

  if (!username || !password || !roomId) {
    throw new Error("IMVU settings missing in Render Environment");
  }

  const client = new Client();

  console.log("Starting IMVU login...");
  await client.login(username, password);
  console.log("IMVU LOGIN SUCCESSFUL");

  const bot = new Bot({ client });

  let radioWatch = null;
  let radioBusy = false;
  let roomRadio = null;

  function sameStreamEndpoint(a, b) {
    try {
      const first = new URL(a);
      const second = new URL(b);

      return (
        first.origin === second.origin &&
        first.pathname === second.pathname
      );
    } catch {
      return a === b;
    }
  }

  async function setupRadio() {
    if (radioBusy) return;

    radioBusy = true;

    try {
      console.log("SETTING UP ROOM RADIO...");

      const roomResource = await client.rooms.fetch(roomId);
      const radio = await roomResource.radio();

      if (!radio) {
        throw new Error("This room does not have a RoomRadio.");
      }

      roomRadio = radio;

      if (
        !radio.stationUrl ||
        !sameStreamEndpoint(radio.stationUrl, stationUrl)
      ) {
        await radio.setStation(stationUrl, "HD Bot Radio");
        console.log("RADIO STATION SET:", stationUrl);
      }

      if (!radio.playing) {
        await radio.start();
        console.log("ROOM RADIO STARTED");
      } else {
        console.log("ROOM RADIO ALREADY ON AIR");
      }

      if (!radioWatch) {
        try {
          radioWatch = await radio.watch();

          radioWatch.on("invalidate", async () => {
            try {
              await radio.refresh();

              if (
                !radio.stationUrl ||
                !sameStreamEndpoint(radio.stationUrl, stationUrl)
              ) {
                await radio.setStation(
                  stationUrl,
                  "HD Bot Radio"
                );
              }

              if (!radio.playing) {
                await radio.start();
                console.log("RADIO AUTO RECOVERED");
              }
            } catch (error) {
              console.error(
                "RADIO RECOVERY ERROR:",
                error.message
              );
            }
          });
        } catch (error) {
          console.error("RADIO WATCH ERROR:", error.message);
        }
      }
    } catch (error) {
      console.error("ROOM RADIO ERROR:", error);
    } finally {
      radioBusy = false;
    }
  }

  // AUTOMATIC WELCOME
  const welcomedUsers = new Set();

  bot.on("participantJoin", (participant, room) => {
    const joinedUsername =
      participant?.user?.username ||
      participant?.username;

    console.log("JOIN DETECTED:", joinedUsername);

    if (!joinedUsername || !room) return;

    if (
      joinedUsername.toLowerCase() === username.toLowerCase()
    ) {
      return;
    }

    const roomKey = room.id || roomId;
    const welcomeKey =
      `${roomKey}:${joinedUsername.toLowerCase()}`;

    if (welcomedUsers.has(welcomeKey)) {
      console.log("WELCOME ALREADY SENT:", joinedUsername);
      return;
    }

    welcomedUsers.add(welcomeKey);

    setTimeout(async () => {
      try {
        const targetRoom =
          bot.rooms?.get(room.id) || room;

        if (
          !targetRoom ||
          typeof targetRoom.say !== "function"
        ) {
          throw new Error("Room chat method is unavailable");
        }

        const welcome =
          `Welcome ${joinedUsername}! 😍 Finally you're here! Welcome to the family! ❤️ 🎀`;

        console.log("SENDING WELCOME:", joinedUsername);

        await targetRoom.say(welcome);

        console.log(
          "WELCOME SEND COMPLETED:",
          joinedUsername
        );
      } catch (error) {
        welcomedUsers.delete(welcomeKey);

        console.error(
          "WELCOME ERROR:",
          joinedUsername,
          error
        );
      }
    }, 2500);
  });

  function randomWish(messages) {
    return messages[
      Math.floor(Math.random() * messages.length)
    ];
  }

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

  // ROMANTIC COMMAND
  bot.command("R", {
    description: "Send romantic wishes",
    usage: "<username1> <username2>",
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    const names = ctx.argText.trim().split(/\s+/);

    if (names.length !== 2 || !names[0] || !names[1]) {
      return ctx.reply("Usage: !R username1 username2 💕");
    }

    const wish = randomWish(romanticMessages);

    await ctx.reply(
      `💞 @${names[0]} & @${names[1]} — ${wish}`
    );
  });

  // FLIRTY COMMAND
  bot.command("F", {
    description: "Send flirty wishes",
    usage: "<username1> <username2>",
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    const names = ctx.argText.trim().split(/\s+/);

    if (names.length !== 2 || !names[0] || !names[1]) {
      return ctx.reply("Usage: !F username1 username2 😏");
    }

    const wish = randomWish(flirtyMessages);

    await ctx.reply(
      `😏 @${names[0]} & @${names[1]} — ${wish}`
    );
  });

  // PING
  bot.command("ping", (ctx) => {
    return ctx.reply("HD Bot is online! ❤️");
  });

  // PLAY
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
      console.error("PLAY ERROR:", error);

      await ctx.reply(
        "Song nahi mila ya music service unavailable hai."
      );
    }
  });

  // SKIP
  bot.command("skip", {
    description: "Skip current song",
    sources: ["room"],
    cooldown: 5000
  }, async (ctx) => {
    try {
      player.skip();

      await ctx.reply("Skipping song... ⏭️");
    } catch (error) {
      console.error("SKIP ERROR:", error);

      await ctx.reply("Skip error! Please try again.");
    }
  });

  // QUEUE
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

  // NOW PLAYING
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
    console.error("IMVU ERROR:", source?.name, error);
  });

  bot.on("commandError", (error) => {
    console.error("COMMAND ERROR:", error);
  });

  // RADIO RECOVERY AFTER ROOM REJOIN
  bot.on("roomRejoin", () => {
    console.log("BOT REJOINED ROOM. CHECKING RADIO...");
    setupRadio();
  });

  // JOIN ROOM
  console.log("Joining IMVU room...");

  const { joined, failed } = await bot.joinAll([roomId]);

  console.log("ROOMS JOINED:", joined.length);
  console.log("ROOMS FAILED:", failed.length);

  if (failed.length) {
    console.error("ROOM JOIN FAILURES:", failed);
  }

  if (joined.length) {
    await setupRadio();
  }

  return bot;
}

module.exports = startImvuBot;
                
