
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
const listeners = new Set();

let starting = false;
let playbackId = 0;
let controller = null;
let ffmpeg = null;

let recentAudio = [];
let recentAudioBytes = 0;
const MAX_RECENT_BYTES = 24 * 1024;

function readQueue() {
  try {
    const data = JSON.parse(fs.readFileSync(playlistFile, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveQueue() {
  try {
    fs.writeFileSync(playlistFile, JSON.stringify(queue, null, 2));
  } catch (error) {
    console.error("QUEUE SAVE ERROR:", error.message);
  }
}

async function searchSongs(query) {
  console.log("SEARCHING:", query);

  const response = await fetch(
    `${JIOSAAVN_API}?query=${encodeURIComponent(query)}&page=0&limit=10`
  );

  if (!response.ok) {
    throw new Error("Music search failed: " + response.status);
  }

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
      singer:
        song.artists?.primary?.map(a => a.name).join(", ") ||
        "Unknown",
      url: audio?.url
    };
  }).filter(song => song.title && song.url);
}

async function addToQueue(query, requestedBy = "Unknown") {
  const results = await searchSongs(query);

  if (!results.length) {
    throw new Error("Song not found");
  }

  const song = {
    ...results[0],
    requestedBy,
    retries: 0
  };

  queue.push(song);
  saveQueue();

  console.log("ADDED TO QUEUE:", song.title);
  console.log("QUEUE LENGTH:", queue.length);

  playNext();

  return song;
}

function rememberAudio(chunk) {
  recentAudio.push(chunk);
  recentAudioBytes += chunk.length;

  while (recentAudioBytes > MAX_RECENT_BYTES && recentAudio.length) {
    const first = recentAudio.shift();
    recentAudioBytes -= first.length;
  }
}

function clearRecentAudio() {
  recentAudio = [];
  recentAudioBytes = 0;
}

function removeListener(res) {
  if (listeners.delete(res)) {
    console.log("RADIO DISCONNECTED:", listeners.size);
  }
}

function broadcast(chunk, id) {
  if (id !== playbackId) return;

  rememberAudio(chunk);

  for (const res of listeners) {
    if (res.destroyed || res.writableEnded || !res.writable) {
      removeListener(res);
      continue;
    }

    // Disconnect a client that is falling too far behind.
    if (res.writableLength > 1024 * 1024) {
      res.destroy();
      removeListener(res);
      continue;
    }

    try {
      res.write(chunk);
    } catch {
      res.destroy();
      removeListener(res);
    }
  }
}

async function playSong(song, id) {
  const abort = new AbortController();
  let proc = null;
  let input = null;

  if (id !== playbackId) return;

  controller = abort;

  try {
    console.log("STARTING:", song.title);

    const response = await fetch(song.url, {
      signal: abort.signal,
      headers: {
        "User-Agent": "Mozilla/5.0"
      }
    });

    if (!response.ok || !response.body) {
      throw new Error("Audio download failed: " + response.status);
    }

    if (id !== playbackId) {
      await response.body.cancel().catch(() => {});
      return;
    }

    console.log(
      "SOURCE AUDIO TYPE:",
      response.headers.get("content-type")
    );

    proc = spawn(ffmpegPath, [
      "-hide_banner",
      "-loglevel", "error",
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

    if (id !== playbackId) {
      proc.kill("SIGKILL");
      return;
    }

    ffmpeg = proc;

    proc.stdout.on("data", chunk => {
      broadcast(chunk, id);
    });

    proc.stderr.on("data", data => {
      console.error("FFMPEG:", data.toString().trim());
    });

    proc.stdin.on("error", () => {});

    input = Readable.fromWeb(response.body);

    input.on("error", error => {
      if (id === playbackId && error.name !== "AbortError") {
        console.error("AUDIO INPUT ERROR:", error.message);
      }

      if (proc && !proc.killed) {
        proc.kill("SIGKILL");
      }
    });

    input.pipe(proc.stdin);

    await new Promise((resolve, reject) => {
      proc.once("error", reject);

      proc.once("close", code => {
        if (code === 0 || id !== playbackId) {
          resolve();
        } else {
          reject(new Error("FFmpeg exited with code " + code));
        }
      });
    });

    if (id === playbackId) {
      console.log("FINISHED:", song.title);
    }

  } catch (error) {
    if (id === playbackId && error.name !== "AbortError") {
      console.error("PLAYBACK ERROR:", error.message);

      if ((song.retries || 0) < 2) {
        song.retries = (song.retries || 0) + 1;
        queue.unshift(song);
        saveQueue();

        console.log("RETRYING SONG:", song.title, song.retries);
      }
    }

  } finally {
    if (input && !input.destroyed) {
      input.destroy();
    }

    // An older song must never clear the newer song's state.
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
  if (current || starting || queue.length === 0) {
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

  // Invalidate the previous playback before stopping it.
  playbackId++;

  current = null;
  controller = null;
  ffmpeg = null;
  starting = false;

  clearRecentAudio();

  if (oldController) {
    oldController.abort();
  }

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
  res.setHeader(
    "Cache-Control",
    "no-cache, no-store, no-transform"
  );
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Content-Type-Options", "nosniff");

  res.flushHeaders();

  listeners.add(res);

  res.on("close", () => removeListener(res));
  res.on("error", () => removeListener(res));

  for (const chunk of recentAudio) {
    if (res.destroyed || !res.writable) break;

    try {
      res.write(chunk);
    } catch {
      res.destroy();
      removeListener(res);
      break;
    }
  }

  console.log("RADIO CONNECTED:", listeners.size);

  playNext();
}

function getQueue() {
  return queue;
}

function getNowPlaying() {
  return current;
}

function getListenerCount() {
  return listeners.size;
}

module.exports = {
  searchSongs,
  addToQueue,
  skip,
  playNext,
  attachStream,
  getQueue,
  getNowPlaying,
  getListenerCount
};
    
