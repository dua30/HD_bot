
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { PassThrough } = require("stream");

const ffmpeg = require("ffmpeg-static");
const API_URL = "https://free-music-api2.vercel.app/getSongs";
const playlistFile = path.join(__dirname, "playlist.json");

let queue = readQueue();
let current = null;
let processAudio = null;
let starting = false;

const broadcast = new PassThrough();

function readQueue() {
  try {
    return JSON.parse(fs.readFileSync(playlistFile, "utf8"));
  } catch {
    return [];
  }
}

function saveQueue() {
  fs.writeFileSync(playlistFile, JSON.stringify(queue, null, 2));
}

async function searchSongs(query) {
  const response = await fetch(API_URL);

  if (!response.ok) {
    throw new Error("Music API unavailable");
  }

  const data = await response.json();
  const songs = Array.isArray(data)
    ? data
    : data.songs || data.data || [];

  const q = query.toLowerCase().trim();

  return songs.filter(song => {
    return song.songName &&
      song.url &&
      `${song.songName} ${song.singer || ""}`
        .toLowerCase()
        .includes(q);
  });
}

async function addToQueue(query, requestedBy = "Unknown") {
  const results = await searchSongs(query);

  if (!results.length) {
    throw new Error("Song not found");
  }

  const song = results[0];

  const item = {
    id: song._id,
    title: song.songName.trim(),
    singer: song.singer || "Unknown",
    url: song.url,
    requestedBy
  };

  queue.push(item);
  saveQueue();

  playNext();

  return item;
}

function playNext() {
  if (current || processAudio || starting || !queue.length) {
    return;
  }

  if (!ffmpeg) {
    console.error("FFmpeg unavailable");
    return;
  }

  const song = queue.shift();
  console.log("STARTING SONG:", song.title);
  saveQueue();

  current = song;
  starting = true;

  const child = spawn(ffmpeg, [
    "-hide_banner",
    "-loglevel", "error",
    "-re",
    "-i", song.url,
    "-vn",
    "-codec:a", "libmp3lame",
    "-b:a", "128k",
    "-ar", "44100",
    "-ac", "2",
    "-f", "mp3",
    "pipe:1"
  ]);

  processAudio = child;

  child.once("spawn", () => {
    starting = false;
    console.log("Now playing:", song.title);
  });

  child.stdout.pipe(broadcast, { end: false });

  child.stderr.on("data", data => {
    console.error("FFmpeg:", data.toString());
  });

  child.on("error", error => {
    console.error("Player error:", error.message);
  });

  child.on("close", code => {
    if (processAudio === child) {
      processAudio = null;
      current = null;
      starting = false;

      console.log("Song ended. FFmpeg code:", code);

      setImmediate(playNext);
    }
  });
}

function skip() {
  if (processAudio) {
    processAudio.kill("SIGKILL");
  } else {
    current = null;
    starting = false;
    playNext();
  }
}

function attachStream(res) {
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-cache, no-store");
  res.setHeader("Connection", "keep-alive");

  broadcast.pipe(res);

  res.on("close", () => {
    broadcast.unpipe(res);
  });

  playNext();
}

function getQueue() {
  return queue;
}

function getNowPlaying() {
  return current;
}

module.exports = {
  searchSongs,
  addToQueue,
  skip,
  playNext,
  attachStream,
  getQueue,
  getNowPlaying
};
  
