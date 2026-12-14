
const fs = require("fs");
const path = require("path");

const playlistFile = path.join(__dirname, "playlist.json");

const JIOSAAVN_API =
  "https://jiosaavn-api.jhimank49.workers.dev/api/search/songs";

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
  console.log("SEARCHING:", query);

  const response = await fetch(
    `${JIOSAAVN_API}?query=${encodeURIComponent(query)}&page=0&limit=10`
  );

  if (!response.ok) {
    throw new Error("JioSaavn error: " + response.status);
  }

  const json = await response.json();

  if (!json.success || !Array.isArray(json.data?.results)) {
    throw new Error("Invalid JioSaavn response");
  }

  return json.data.results.map(song => {
    const urls = song.downloadUrl || [];
    const audio =
      urls.find(x => x.quality === "160kbps") || urls[0];

    return {
      _id: song.id,
      songName: song.name,
      singer:
        song.artists?.primary?.map(a => a.name).join(", ") || "Unknown",
      url: audio?.url,
      source: "jiosaavn"
    };
  }).filter(song => song.songName && song.url);
}

async function addToQueue(query, requestedBy = "Unknown") {
  const results = await searchSongs(query);

  if (!results.length) {
    throw new Error("Song not found");
  }

  const song = results[0];

  const item = {
    id: song._id,
    title: song.songName,
    singer: song.singer,
    url: song.url,
    source: "jiosaavn",
    requestedBy
  };

  queue.push(item);
  saveQueue();

  console.log("ADDED:", item.title);

  playNext();

  return item;
}

function broadcast(chunk) {
  for (const res of listeners) {
    if (!res.destroyed && res.writable) {
      try {
        res.write(chunk);
      } catch {
        listeners.delete(res);
      }
    }
  }
}

async function playSong(song, id) {
  const abortController = new AbortController();
  controller = abortController;

  try {
    console.log("STARTING:", song.title);

    if (!song.url) {
      throw new Error("Audio URL missing");
    }

    const response = await fetch(song.url, {
      signal: abortController.signal,
      headers: {
        "User-Agent": "Mozilla/5.0"
      }
    });

    if (!response.ok || !response.body) {
      throw new Error("Audio stream error: " + response.status);
    }

    console.log(
      "AUDIO TYPE:",
      response.headers.get("content-type")
    );

    const reader = response.body.getReader();

    while (true) {
      const { done, value } = await reader.read();

      if (done || id !== playbackId) break;

      broadcast(Buffer.from(value));
    }

    console.log("FINISHED:", song.title);

  } catch (error) {
    if (error.name !== "AbortError") {
      console.error("PLAYBACK ERROR:", error.message);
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
  if (current || starting || !queue.length || !listeners.size) {
    return;
  }

  const song = queue.shift();
  saveQueue();

  current = song;
  starting = true;

  const id = ++playbackId;
  playSong(song, id);
}

function skip() {
  playbackId++;

  if (controller) {
    controller.abort();
  }

  controller = null;
  current = null;
  starting = false;

  playNext();
}

function attachStream(res) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-cache, no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Connection", "keep-alive");

  res.flushHeaders();
  listeners.add(res);

  console.log("RADIO CONNECTED:", listeners.size);

  res.on("close", () => {
    listeners.delete(res);
    console.log("RADIO DISCONNECTED");
  });

  res.on("error", () => {
    listeners.delete(res);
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
  
