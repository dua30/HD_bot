
const express = require("express");
const fs = require("fs");
const path = require("path");
const player = require("./music/player");

const router = express.Router();
const file = path.join(__dirname, "music", "playlist.json");

function readQueue() {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

router.get("/queue", (req, res) => {
  res.json(readQueue());
});

router.get("/search", async (req, res) => {
  try {
    const query = req.query.q;

    if (!query) {
      return res.status(400).json({ error: "Song name required" });
    }

    const songs = await player.searchSongs(query);
    res.json(songs);
  } catch (error) {
    console.error("SEARCH ERROR:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.post("/requests", async (req, res) => {
  try {
    const { title, requestedBy } = req.body;

    if (!title) {
      return res.status(400).json({ error: "Song title required" });
    }

    const song = await player.addToQueue(title, requestedBy || "Unknown");

    res.json({ status: "added", song, queue: player.getQueue() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/skip", (req, res) => {
  player.skip();
  res.json({ status: "skipped" });
});

module.exports = router;
