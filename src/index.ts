import express from "express";
import identifyRouter from "./routes/identify";

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──
app.use(express.json());

// ── Health check ──
app.get("/", (_req, res) => {
    res.json({ status: "ok", service: "Identity Reconciliation" });
});

// ── Routes ──
app.use("/identify", identifyRouter);

// ── Start server ──
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});

export default app;
