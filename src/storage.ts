import type { Project } from "./model";
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("spritelab-studio", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("project");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function load(): Promise<Project | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction("project"),
      r = t.objectStore("project").get("active");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => d.close();
  });
}
export async function save(p: Project) {
  const d = await db();
  return new Promise<void>((resolve, reject) => {
    const t = d.transaction("project", "readwrite");
    t.objectStore("project").put(p, "active");
    t.oncomplete = () => {
      d.close();
      resolve();
    };
    t.onerror = () => {
      d.close();
      reject(t.error);
    };
  });
}
