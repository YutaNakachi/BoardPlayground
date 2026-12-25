/** トップに期間限定で出す特集。期間は日本時間の日付で、両端を含む */
const SEASONAL_FEATURE = {
  startsAt: "2026-12-17",
  /** お知らせ帯の feature-new-year-family-games と同じ日に終える */
  endsAt: "2027-01-12",
  href: "/articles/new-year-family-games",
  label: "年末年始",
  title: "家族や友だちと、スマホ1台で遊ぼう",
  scenes: ["3〜4人で", "子どもと", "離れた家族とオンラインで"],
};

export function getSeasonalFeature(today: string): typeof SEASONAL_FEATURE | null {
  return today >= SEASONAL_FEATURE.startsAt && today <= SEASONAL_FEATURE.endsAt ? SEASONAL_FEATURE : null;
}
