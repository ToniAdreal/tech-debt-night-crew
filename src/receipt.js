import { createHash } from "node:crypto";
export function sealReceipt(receipt) {
  const payload = JSON.stringify({ ...receipt, seal: undefined });
  const seal = createHash("sha256").update(payload).digest("hex");
  return { ...receipt, seal, sealedAt: new Date().toISOString() };
}
export function verifyReceipt(receipt) {
  const { seal, sealedAt, ...rest } = receipt;
  const expect = createHash("sha256").update(JSON.stringify({ ...rest, seal: undefined })).digest("hex");
  return expect === seal;
}
