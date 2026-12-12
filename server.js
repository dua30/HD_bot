
const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use("/api", require("./queue"));
const player = require("./music/player");
app.use(express.static(path.join(__dirname, "public")));

const startImvuBot = require("./imvu-bot");

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});
app.get("/api/nowplaying", (req, res) => {
  res.json({
    nowPlaying: player.getNowPlaying(),
    queue: player.getQueue()
  });
})

app.get("/live.mp3", (req, res) => {
  const musicFile = path.join(__dirname, "music", "current.mp3");

  if (!fs.existsSync(musicFile)) {
    return res.status(503).send("Music is not ready yet.");
  }

  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-cache");

  const stream = fs.createReadStream(musicFile);
  stream.on("error", () => res.destroy());
  stream.pipe(res);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`HD Bot running on port ${PORT}`);

  startImvuBot().catch((error) => {
    console.error("IMVU BOT START ERROR:", error);
  });
});

