/**
 * 「再取得して」の合図をまとめる。実行中に何回呼ばれても、終わったあとに 1 回だけ追加で走らせる。
 * Realtime のブロードキャストを大量に送られても API を叩きすぎない。
 */
export function createCoalescedRunner(run: () => Promise<unknown>) {
  let inflight = false;
  let dirty = false;

  const trigger = (): void => {
    if (inflight) {
      dirty = true;
      return;
    }
    inflight = true;
    dirty = false;
    void Promise.resolve()
      .then(run)
      .catch(() => undefined)
      .finally(() => {
        inflight = false;
        if (dirty) trigger();
      });
  };

  return trigger;
}
