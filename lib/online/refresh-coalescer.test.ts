import { createCoalescedRunner } from "./refresh-coalescer";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

async function main() {
  let runs = 0;
  let release: (() => void) | null = null;
  const trigger = createCoalescedRunner(
    () =>
      new Promise<void>((resolve) => {
        runs++;
        release = resolve;
      })
  );

  const flush = () => new Promise((r) => setTimeout(r, 0));

  trigger();
  await flush();
  assert(runs === 1, "1 回目は即実行");
  for (let i = 0; i < 50; i++) trigger();
  await flush();
  assert(runs === 1, "実行中の合図はまとめる");
  release!();
  await flush();
  await flush();
  assert(runs === 2, "終わったら 1 回だけ追加で実行");
  release!();
  await flush();
  await flush();
  assert(runs === 2, "追加の合図が無ければ止まる");

  let failing = 0;
  const failTrigger = createCoalescedRunner(async () => {
    failing++;
    throw new Error("network");
  });
  failTrigger();
  await flush();
  await flush();
  failTrigger();
  await flush();
  await flush();
  assert(failing === 2, "失敗しても次の合図で再実行できる");

  console.log("refresh-coalescer.test.ts: ok");
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
