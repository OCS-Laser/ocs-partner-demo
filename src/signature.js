import { createHmac } from "node:crypto"

// Values are decoded, validated strings. Preserve repeated item_id occurrences.
export function signatureMessage(slug, values) {
  const pairs = ["v", "item_id", "coupon_code", "external_reference"].flatMap((name) =>
    (values[name] || []).map((value) => `${name}=${value}`))
  return ["GET", `/p/${slug}/import`, pairs.join("&")].join("\n")
}

export function signEntry(key, slug, values) {
  // The 43-character key is literal UTF-8, never Base64url-decoded.
  return createHmac("sha256", Buffer.from(key, "utf8"))
    .update(signatureMessage(slug, values), "utf8").digest("hex")
}
