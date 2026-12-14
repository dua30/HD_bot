
const fs = require("fs");
const path = require("path");

const API_URL = "https://free-music-api2.vercel.app/getSongs";
const playlistFile = path.join(__dirname, "playlist.json");

let queue = readQueue();
let current = null;
let controller = null;
let listeners = new Set();
let starting = false;
let playbackId = 0;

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
  if (!response.ok) throw new Error("Music API unavailable");

  const data = await response.json();
  const songs = Array.isArray(data) ? data : data.songs || data.data || [];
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
  if (!results.length) throw new Error("Song not found");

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

function broadcast(chunk) {
  for (const res of listeners) {
    if (!res.destroyed && res.writable) {
      try {
        res.write(chunk);
      } catch (error) {
        listeners.delete(res);
      }
    }
  }
}

async function playSong(song, id) {
  controller = new AbortController();

  try {
    console.log("STARTING DIRECT MP3:", song.title);

    const response = await fetch(song.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0"
      }
    });

    if (!response.ok || !response.body) {
      throw new Error("Song audio URL unavailable: " + response.status);
    }

    console.log("DIRECT MP3 CONNECTED:", song.title);

    const reader = response.body.getReader();

    while (true) {
      const { done, value } = await reader.read();

      if (done || id !== playbackId) break;

      const chunk = Buffer.from(value);
      broadcast(chunk);
      console.log("AUDIO DATA:", chunk.length, "bytes");
    }

    if (id === playbackId) {
      console.log("SONG FINISHED:", song.title);
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error("AUDIO STREAM ERROR:", error.message);
    }
  } finally {
    if (id === playbackId) {
      current = null;
      controller = null;
      starting = false;
      setImmediate(playNext);
    }
  }
}

function playNext() {
  if (current || starting || !queue.length || listeners.size === 0) {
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
  const id = ++playbackId;

  playSong(song, id);
}

function skip() {
  if (controller) {
    playbackId++;
    controller.abort();
    controller = null;
    current = null;
    starting = false;
    playNext();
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
  
