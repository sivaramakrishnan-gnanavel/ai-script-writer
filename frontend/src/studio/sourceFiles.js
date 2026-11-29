import { API_BASE, currentAccount } from "./api";
let database;
function openStore() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open("movie-labs-source-files", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("files");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        database = null;
        reject(request.error);
      };
    });
  return database;
}
async function localFile(action, id, file) {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "files",
      action === "get" ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("files");
    const request = action === "put" ? store.put(file, id) : store[action](id);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || Error("File storage unavailable"));
  });
}

export async function sourceFile(action, id, file) {
  const url = API_BASE + "/files/" + encodeURIComponent(id);
  if (action === "get") {
    const response = await fetch(url);
    if (response.ok) return response.blob();
    if (response.status !== 404) throw Error("Original file unavailable");
    if (currentAccount !== "local") return null;
    const legacy = await localFile("get", id);
    if (legacy) {
      await sourceFile("put", id, legacy);
      return legacy;
    }
    return null;
  }
  const response = await fetch(url, {
    method: action === "put" ? "PUT" : "DELETE",
    ...(action === "put"
      ? { headers: { "Content-Type": file.type }, body: file }
      : {}),
  });
  if (!response.ok)
    throw Error("Could not save the original file to the server");
  if (action !== "delete") return;
  const result = await response.json();
  if (result.deleted && currentAccount === "local")
    await localFile("delete", id).catch(() => {});
  return result;
}
