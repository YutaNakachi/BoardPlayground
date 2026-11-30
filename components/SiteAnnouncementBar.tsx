import { AnnouncementDismissible } from "@/components/AnnouncementDismissible";
import { AnnouncementRotator } from "@/components/AnnouncementRotator";
import { SITE_CONTAINER_CLASS } from "@/lib/site-layout";
import { getActiveAnnouncements } from "@/lib/site-announcements";

export function SiteAnnouncementBar() {
  const items = getActiveAnnouncements();
  if (items.length === 0) return null;
  const ids = items.map((item) => item.id);

  return (
    <AnnouncementDismissible
      ids={ids}
      className="border-b border-surface-border bg-accent/10"
      innerClassName={`${SITE_CONTAINER_CLASS} flex items-center py-1.5 text-sm`}
    >
      <AnnouncementRotator key={ids.join("\u0000")} items={items} />
    </AnnouncementDismissible>
  );
}
