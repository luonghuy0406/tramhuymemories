/** Lưu thư chưa gửi vào máy khách: lỡ đóng trang hay rớt mạng thì lần mở sau gửi tiếp. */
export type Letter = {
  id: string;
  name: string;
  message: string;
  width: number;
  height: number;
  photo: Blob;
  thumb: Blob;
};

const STORE = "letters";

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const req = indexedDB.open("wedding-outbox", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, job: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction(STORE, mode);
      const req = job(tx.objectStore(STORE));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}

// Chế độ ẩn danh có thể chặn IndexedDB: khi đó vẫn gửi bình thường, chỉ không lưu dự phòng.
export const saveLetter = (letter: Letter) => run("readwrite", (s) => s.put(letter)).catch(() => {});
export const dropLetter = (id: string) => run("readwrite", (s) => s.delete(id)).catch(() => {});
export const pendingLetters = () => run<Letter[]>("readonly", (s) => s.getAll()).catch(() => []);
