const fs = require("fs");
const path = require("path");

const playlistFile = path.join(__dirname, "playlist.json");
const musicFile = path.join(__dirname, "current.mp3");

function getQueue() {
  return JSON.parse(fs.readFileSync(playlistFile, "utf8"));
}

function getNowPlaying() {
  return fs.existsSync(musicFile) ? "Audio file ready" : "No music";
}

module.exports = {
  getQueue,
  getNowPlaying
};
