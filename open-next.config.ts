import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

type IncrementalCache = typeof staticAssetsIncrementalCache;

/**
 * ビルド時に作ったページだけを配り、データの作り置き（unstable_cache / fetch）は使わない。
 *
 * 静的アセットの作り置きは読み取り専用で、期限切れになっても作り直せない。
 * プレイ数やランキングを unstable_cache で包むと、ビルド時の数字のまま止まってしまうため、
 * データの作り置きは常に「なし」として毎回取り直す。
 *
 * name は元のまま残す（populateCache がこの名前を見て、作ったページを静的アセットへ入れるため）。
 */
const pagesOnlyIncrementalCache: IncrementalCache = Object.assign(Object.create(staticAssetsIncrementalCache), {
  async get(...args: Parameters<IncrementalCache["get"]>) {
    const [key, cacheType] = args;
    if (cacheType === "fetch") return null;
    return staticAssetsIncrementalCache.get(key, cacheType);
  },
  async set() {},
  async delete() {},
});

export default defineCloudflareConfig({
  incrementalCache: pagesOnlyIncrementalCache,
  enableCacheInterception: true,
});
