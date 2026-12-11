
const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();

const file = path.join(__dirname, "music", "playlist.json");

function readQueue() {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

router.get("/queue", (req, res) => {
  res.json(readQueue());
});

router.post("/requests", (req, res) => {
  const { title, url } = req.body;

  if (!title || !url) {
    return res.status(400).json({
      error: "Song title and audio URL required"
    });
  }

  try {
    const audioUrl = new URL(url);

    if (audioUrl.protocol !== "https:") {
      return res.status(400).json({
        error: "HTTPS URL required"
      });
    }

    const queue = readQueue();

    queue.push({
      id: Date.now(),
      title,
      url: audioUrl.href
    });

    fs.writeFileSync(
      file,
      JSON.stringify(queue, null, 2)
    );

    res.json({ status: "added", queue });
  } catch {
    res.status(400).json({
      error: "Invalid URL"
    });
  }
});

module.exports = router;
                                  
