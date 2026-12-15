
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { Readable } = require("stream");
const ffmpegPath = require("@ffmpeg-installer/ffmpeg").path;

const playlistFile = path.join(__dirname, "playlist.json");
const JIOSAAVN_API =
  "https://jiosaavn-api.jhimank49.workers.dev/api/search/songs";

let queue = readQueue();
let current = null;
let listeners = new Set();
let starting = false;
let playbackId = 0;
let controller = null;
let ffmpeg = null;

const MAX_BUFFER = 512 * 1024;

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

  if (!response.ok) throw new Error("Music search failed: " + response.status);

  const json = await response.json();

  if (!json.success || !Array.isArray(json.data?.results)) {
    throw new Error("Invalid music search response");
  }

  return json.data.results.map(song => {
    const urls = song.downloadUrl || [];
    const audio =
      urls.find(x => x.quality === "160kbps") ||
      urls[urls.length - 1];

    return {
      id: song.id,
      title: song.name,
      singer: song.artists?.primary?.map(a => a.name).join(", ") || "Unknown",
      url: audio?.url
    };
  }).filter(song => song.title && song.url);
}

async function addToQueue(query, requestedBy = "Unknown") {
  const results = await searchSongs(query);
  if (!results.length) throw new Error("Song not found");

  const song = { ...results[0], requestedBy };

  queue.push(song);
  saveQueue();

  console.log("ADDED TO QUEUE:", song.title);
  console.log("QUEUE LENGTH:", queue.length);

  playNext();
  return song;
}

function broadcast(chunk, id) {
  if (id !== playbackId) return;

  for (const res of listeners) {
    if (res.destroyed || !res.writable) {
      listeners.delete(res);
      continue;
    }

    if (res.writableLength > MAX_BUFFER) {
      console.log("SLOW RADIO CONNECTION: disconnecting buffered listener");
      listeners.delete(res);
      res.destroy();
      continue;
    }

    const accepted = res.write(chunk);

    if (!accepted && res.writableLength > MAX_BUFFER) {
      console.log("RADIO BUFFER LIMIT REACHED");
      listeners.delete(res);
      res.destroy();
    }
  }
}

async function playSong(song, id) {
  const abort = new AbortController();
  controller = abort;

  try {
    console.log("STARTING:", song.title);

    const response = await fetch(song.url, {
      signal: abort.signal,
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    if (!response.ok || !response.body) {
      throw new Error("Audio download failed: " + response.status);
    }

    console.log("SOURCE AUDIO TYPE:", response.headers.get("content-type"));

    if (id !== playbackId) return;

    const proc = spawn(ffmpegPath, [
      "-hide_banner",
      "-loglevel", "error",
      "-fflags", "nobuffer",
      "-i", "pipe:0",
      "-vn",
      "-ac", "2",
      "-ar", "44100",
      "-b:a", "128k",
      "-codec:a", "libmp3lame",
      "-flush_packets", "1",
      "-f", "mp3",
      "pipe:1"
    ]);

    ffmpeg = proc;

    proc.stdout.on("data", chunk => broadcast(chunk, id));

    proc.stderr.on("data", data => {
      console.error("FFMPEG:", data.toString().trim());
    });

    proc.stdin.on("error", () => {});

    const input = Readable.fromWeb(response.body);

    input.on("error", error => {
      if (id === playbackId) {
        console.error("AUDIO INPUT ERROR:", error.message);
      }
      proc.kill("SIGKILL");
    });

    input.pipe(proc.stdin);

    await new Promise((resolve, reject) => {
      proc.once("error", reject);
      proc.once("close", code => {
        if (code === 0 || id !== playbackId) resolve();
        else reject(new Error("FFmpeg exited with code " + code));
      });
    });

    console.log("FINISHED:", song.title);

  } catch (error) {
    if (error.name !== "AbortError" && id === playbackId) {
      console.error("PLAYBACK ERROR:", error.message);
    }
  } finally {
    if (id === playbackId) {
      current = null;
      controller = null;
      ffmpeg = null;
      starting = false;
      setImmediate(playNext);
    }
  }
}

function playNext() {
  if (current || starting || queue.length === 0) return;

  if (listeners.size === 0) {
    console.log("Waiting for radio connection...");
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
  console.log("SKIP REQUESTED");

  if (!current && !starting) {
    console.log("No active song to skip.");
    playNext();
    return;
  }

  const oldController = controller;
  const oldProcess = ffmpeg;

  playbackId++;

  current = null;
  controller = null;
  ffmpeg = null;
  starting = false;

  if (oldController) oldController.abort();

  if (oldProcess) {
    try {
      oldProcess.stdout.removeAllListeners("data");
      oldProcess.kill("SIGKILL");
    } catch {}
  }

  console.log("SKIPPED. NEXT SONG STARTING...");
  setImmediate(playNext);
}

function attachStream(res) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-cache, no-store, no-transform");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  listeners.add(res);
  console.log("RADIO CONNECTED:", listeners.size);

  res.on("close", () => {
    listeners.delete(res);
    console.log("RADIO DISCONNECTED:", listeners.size);
  });

  res.on("error", () => listeners.delete(res));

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
      
