type Props = {
  /** schema.org の JSON-LD オブジェクト（配列で複数可） */
  data: Record<string, unknown> | Record<string, unknown>[];
};

/** 構造化データ（JSON-LD）を `<script type="application/ld+json">` で出力する。 */
export function JsonLd({ data }: Props) {
  // `</script>` などで抜けられないよう `<` をエスケープする
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
