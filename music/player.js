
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
  console.log("SEARCHING SONG:", query);

  const response = await fetch(API_URL);

  if (!response.ok) {
    throw new Error("Music API unavailable: " + response.status);
  }

  const data = await response.json();
  const songs = Array.isArray(data)
    ? data
    : data.songs || data.data || [];

  const q = query.toLowerCase().trim();

  return songs.filter(song =>
    song.songName &&
    song.url &&
    `${song.songName} ${song.singer || ""}`
      .toLowerCase()
      .includes(q)
  );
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

  console.log("ADDED TO QUEUE:", item.title);
  console.log("QUEUE LENGTH:", queue.length);

  playNext();

  return item;
}

function playNext() {
  console.log("PLAYNEXT CALLED");

  if (current || processAudio || starting || !queue.length) {
    console.log("PLAYER BUSY OR QUEUE EMPTY");
    return;
  }

  if (!ffmpeg) {
    console.error("FFMPEG PATH NOT FOUND");
    return;
  }

  const song = queue.shift();
  saveQueue();

  console.log("STARTING SONG:", song.title);
  console.log("SONG URL:", song.url);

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
    console.log("FFMPEG PROCESS STARTED:", song.title);
  });

  child.stdout.on("data", chunk => {
    console.log("AUDIO DATA RECEIVED:", chunk.length, "bytes");
  });

  child.stdout.pipe(broadcast, { end: false });

  child.stderr.on("data", data => {
    console.error("FFMPEG ERROR:", data.toString());
  });

  child.on("error", error => {
    console.error("FFMPEG SPAWN ERROR:", error);
  });

  child.on("close", code => {
    console.log("FFMPEG CLOSED. EXIT CODE:", code);

    if (processAudio === child) {
      processAudio = null;
      current = null;
      starting = false;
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
  console.log("RADIO STREAM CONNECTED");

  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-cache, no-store");
  res.setHeader("Connection", "keep-alive");

  broadcast.pipe(res);

  res.on("close", () => {
    broadcast.unpipe(res);
    console.log("RADIO STREAM DISCONNECTED");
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
    
