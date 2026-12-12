
const express = require("express");
const router = express.Router();
const player = require("./music/player");

router.get("/queue", (req, res) => {
  res.json(player.getQueue());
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
    res.status(500).json({ error: error.message });
  }
});

router.post("/requests", async (req, res) => {
  try {
    const { title, requestedBy } = req.body;

    if (!title) {
      return res.status(400).json({ error: "Song name required" });
    }

    const song = await player.addToQueue(title, requestedBy);

    res.json({
      status: "added",
      song,
      queue: player.getQueue()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/skip", (req, res) => {
  player.skip();
  res.json({ status: "skipped" });
});

module.exports = router;

                                  
