
const LISTENFREE_API = "https://listenfree.in";

async function listenFreeSearch(query) {
  const response = await fetch(
    `${LISTENFREE_API}/search?q=${encodeURIComponent(query)}`
  );

  if (!response.ok) {
    throw new Error("ListenFree search failed: " + response.status);
  }

  return response.json();
}

async function listenFreeStream(songId) {
  const response = await fetch(
    `${LISTENFREE_API}/songs/${encodeURIComponent(songId)}/stream`
  );

  if (!response.ok) {
    throw new Error("ListenFree stream failed: " + response.status);
  }

  return response.json();
}

module.exports = {
  listenFreeSearch,
  listenFreeStream
};
