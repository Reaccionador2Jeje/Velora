import "dotenv/config";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "0.0.0.0";
const { app, db } = await createApp();

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await db.end({ timeout: 5 });
  process.exit(1);
}
