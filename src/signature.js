import { createHmac } from "node:crypto"

function encode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
}

export function signatureMessage(slug, values) {
  const pairs = Object.keys(values).filter((name) => name !== "sig").sort().flatMap((name) =>
    values[name].map((value) => `${encode(name)}=${encode(value)}`))
  return ["GET", `/p/${slug}/import`, pairs.join("&")].join("\n")
}

export function signEntry(key, slug, values) {
  // The 43-character key is literal UTF-8, never Base64url-decoded.
  return createHmac("sha256", Buffer.from(key, "utf8"))
    .update(signatureMessage(slug, values), "utf8").digest("hex")
}
