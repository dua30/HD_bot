
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ffmpeg = require("@ffmpeg-installer/ffmpeg").path;
const API_URL = "https://free-music-api2.vercel.app/getSongs";
const playlistFile = path.join(__dirname, "playlist.json");

let queue = readQueue();
let current = null;
let processAudio = null;
let starting = false;

const listeners = new Set();

function readQueue() {
  try {
    const data = JSON.parse(fs.readFileSync(playlistFile, "utf8"));
    return Array.isArray(data) ? data : [];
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
  if (current || processAudio || starting || !queue.length) {
    return;
  }

  if (!ffmpeg) {
    console.error("FFMPEG PATH NOT FOUND");
    return;
  }

  const song = queue.shift();
  saveQueue();

  if (!song.url) {
    console.error("SONG URL MISSING");
    setImmediate(playNext);
    return;
  }

  current = song;
  starting = true;

  console.log("STARTING SONG:", song.title);

  const child = spawn(ffmpeg, [
    "-hide_banner",
    "-loglevel", "error",
    "-reconnect", "1",
    "-reconnect_streamed", "1",
    "-reconnect_delay_max", "5",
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
    console.log("FFMPEG STARTED:", song.title);
  });

  child.stdout.on("data", chunk => {
    console.log("AUDIO DATA:", chunk.length, "bytes");

    for (const res of listeners) {
      if (!res.destroyed && res.writable) {
        try {
          res.write(chunk);
        } catch (error) {
          console.error("STREAM WRITE ERROR:", error.message);
          listeners.delete(res);
        }
      }
    }
  });

  child.stderr.on("data", data => {
    console.error("FFMPEG ERROR:", data.toString());
  });

  child.on("error", error => {
    console.error("FFMPEG SPAWN ERROR:", error.message);
  });

  child.on("close", (code, signal) => {
  console.log("FFMPEG CLOSED. CODE:", code, "SIGNAL:", signal);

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

  res.statusCode = 200;
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", "*");

  res.flushHeaders();

  listeners.add(res);

  console.log("CONNECTED RADIO LISTENERS:", listeners.size);

  res.on("close", () => {
    listeners.delete(res);
    console.log("RADIO STREAM DISCONNECTED");
    console.log("CONNECTED RADIO LISTENERS:", listeners.size);
  });

  res.on("error", error => {
    listeners.delete(res);
    console.error("RADIO RESPONSE ERROR:", error.message);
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
                      
