let opening;

function database() {
  return opening ??= new Promise((resolve, reject) => {
    const path = new URL("./", location.href).pathname;
    const request = indexedDB.open("love-space-notebook:" + path, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("entries", { keyPath: "id" });
      request.result.createObjectStore("settings");
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("请关闭此站点的其他标签页后再试。"));
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        opening = undefined;
      };
      resolve(request.result);
    };
  }).catch((error) => { opening = undefined; throw error; });
}

async function run(stores, mode, operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    transaction.onabort = () => reject(transaction.error ?? new Error("无法完成本地保存。"));
    try {
      const request = operation(transaction);
      transaction.oncomplete = () => resolve(request?.result);
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export const listEntries = () => run(["entries"], "readonly", (tx) => tx.objectStore("entries").getAll());
export const putEntry = (entry) => run(["entries"], "readwrite", (tx) => tx.objectStore("entries").put(entry));
export const removeEntry = (id) => run(["entries"], "readwrite", (tx) => tx.objectStore("entries").delete(id));
export const getSettings = () => run(["settings"], "readonly", (tx) => tx.objectStore("settings").get("notebook"));
export const putSettings = (settings) => run(["settings"], "readwrite", (tx) => tx.objectStore("settings").put(settings, "notebook"));

export const importEntries = (entries, settings) => run(["entries", "settings"], "readwrite", (tx) => {
  const store = tx.objectStore("entries");
  for (const entry of entries) store.put(entry);
  if (settings) tx.objectStore("settings").put(settings, "notebook");
});
