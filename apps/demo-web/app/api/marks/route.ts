import { appendFile, mkdir } from "node:fs/promises";

/** Milestone 1 only: collects timings from the phone in `.data/marks.jsonl`. */
export async function POST(request: Request) {
  const line = JSON.stringify(await request.json());
  await mkdir(".data", { recursive: true });
  await appendFile(".data/marks.jsonl", `${line}\n`);
  return new Response(null, { status: 204 });
}
