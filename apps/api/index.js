import express from "express";
import "dotenv/config";

import connectRoutes from "./routes/connect.js";
import payRoutes from "./routes/pay.js";
import webhookRoutes from "./routes/webhook.js";

const app = express();

// ⚠️ webhook 需要 raw body，必須放在 express.json() 之前
app.use("/webhook", webhookRoutes);

app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ ok: true, service: "api", time: new Date().toISOString() });
});

app.use("/api/connect", connectRoutes);
app.use("/api/pay", payRoutes);

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`✅ API listening on http://localhost:${port}`);
});