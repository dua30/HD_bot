
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

const player = require("./music/player");
const startImvuBot = require("./imvu-bot");

app.use("/api", require("./queue"));

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    bot: "HD Bot"
  });
});

app.get("/api/nowplaying", (req, res) => {
  res.json({
    nowPlaying: player.getNowPlaying(),
    queue: player.getQueue()
  });
});

app.get("/live.mp3", (req, res) => {
  player.attachStream(res);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`HD Bot running on port ${PORT}`);

  startImvuBot().catch(error => {
    console.error("IMVU BOT START ERROR:", error);
  });
});


