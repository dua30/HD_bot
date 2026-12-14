const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "catalog.json");

function getSongs() {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(data.songs) ? data.songs : [];
  } catch (error) {
    console.error("CATALOG ERROR:", error.message);
    return [];
  }
}

function search(query) {
  const q = String(query || "").toLowerCase().trim();

  if (!q) return [];

  return getSongs().filter(song =>
    `${song.title || ""} ${song.artist || ""}`
      .toLowerCase()
      .includes(q)
  );
}

module.exports = {
  getSongs,
  search
};
